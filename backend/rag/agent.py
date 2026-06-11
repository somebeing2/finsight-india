import json
import os
import sys
from typing import AsyncGenerator

from groq import AsyncGroq

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import GROQ_API_KEY, GROQ_MODEL, ANNUAL_REPORTS_COLLECTION, RBI_CIRCULARS_COLLECTION
from rag.retriever import get_retriever

SYSTEM_PROMPT = """You are FinSight India, an expert AI financial research assistant specializing in:
- Indian publicly listed company annual reports (BSE/NSE)
- Reserve Bank of India (RBI) circulars and monetary policy documents
- SEBI regulations and market guidelines
- Indian banking, NBFC, and capital markets landscape

You have access to a curated knowledge base of ingested financial documents. Always use the provided search tools to retrieve relevant information before answering. Never rely solely on your training data for specific facts, numbers, or dates.

ANSWER FORMAT RULES:
1. Use [Source N] notation to reference specific retrieved passages
2. Include precise figures, dates, and regulatory references from the sources
3. Structure long answers with clear headings
4. If information is not found in the documents, explicitly state: "This information was not found in the ingested documents."
5. Always end with: "⚠️ Disclaimer: This analysis is for research and educational purposes only and does not constitute investment advice."
"""

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "search_annual_reports",
            "description": (
                "Search through ingested Indian company annual reports for financial data, "
                "revenue figures, profit & loss, balance sheet items, management discussion, "
                "business segments, risk factors, ESG disclosures, and corporate governance."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Detailed search query to find relevant information in annual reports",
                    },
                    "company": {
                        "type": "string",
                        "description": "Optional: specific company name to filter results (e.g., 'Reliance Industries', 'TCS', 'HDFC Bank')",
                    },
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_rbi_circulars",
            "description": (
                "Search through RBI circulars, monetary policy statements, master directions, "
                "NBFC regulations, banking guidelines, foreign exchange management rules, "
                "and other Reserve Bank of India regulatory documents."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "Detailed search query to find relevant RBI circulars or policy guidelines",
                    },
                    "topic": {
                        "type": "string",
                        "description": "Optional: specific regulatory topic or circular reference number",
                    },
                },
                "required": ["query"],
            },
        },
    },
]


def _format_context(results: list[dict]) -> tuple[str, list[dict]]:
    """Convert retrieved chunks into a formatted context string and citation objects."""
    if not results:
        return "No relevant documents found in the knowledge base.", []

    context_parts = []
    citations = []

    for i, result in enumerate(results):
        meta = result["metadata"]
        title = meta.get("title", meta.get("source", "Unknown"))
        page = meta.get("page_num", "?")
        company = meta.get("company", "")
        circular_num = meta.get("circular_number", "")
        year = meta.get("year", "")

        if company:
            label = f"{company} Annual Report {year}".strip()
        elif circular_num:
            label = f"RBI Circular {circular_num}"
        else:
            label = title

        context_parts.append(
            f"[Source {i + 1}: {label}, Page {page}]\n{result['text']}"
        )
        citations.append(
            {
                "index": i + 1,
                "label": label,
                "source": meta.get("source", ""),
                "title": title,
                "page": page,
                "doc_type": meta.get("doc_type", "document"),
                "company": company,
                "circular_number": circular_num,
                "year": year,
                "excerpt": (
                    result["text"][:300] + "..."
                    if len(result["text"]) > 300
                    else result["text"]
                ),
            }
        )

    return "\n\n---\n\n".join(context_parts), citations


def _message_to_dict(message) -> dict:
    """Safely convert a Groq ChatCompletionMessage to a serializable dict."""
    d: dict = {
        "role": message.role,
        "content": message.content or "",
    }
    if getattr(message, "tool_calls", None):
        d["tool_calls"] = [
            {
                "id": tc.id,
                "type": "function",
                "function": {
                    "name": tc.function.name,
                    "arguments": tc.function.arguments,
                },
            }
            for tc in message.tool_calls
        ]
    return d


async def run_agent(query: str) -> AsyncGenerator[str, None]:
    """
    Agentic RAG pipeline with streaming Server-Sent Events (SSE).

    Pipeline:
      1. Query decomposition via Groq tool calling
      2. Hybrid retrieval (dense + BM25 + RRF) from relevant collections
      3. Streamed answer synthesis with inline citations
    """
    client = AsyncGroq(api_key=GROQ_API_KEY)
    all_citations: list[dict] = []

    messages: list[dict] = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": query},
    ]

    yield f"data: {json.dumps({'type': 'thinking', 'content': 'Analyzing your query and planning research strategy...'})}\n\n"

    for _iteration in range(3):
        response = await client.chat.completions.create(
            model=GROQ_MODEL,
            messages=messages,
            tools=TOOLS,
            tool_choice="auto",
            max_tokens=4096,
        )

        message = response.choices[0].message

        if not message.tool_calls:
            break  # Don't append — streaming call will generate fresh answer

        messages.append(_message_to_dict(message))

        for tool_call in message.tool_calls:
            func_name = tool_call.function.name
            func_args = json.loads(tool_call.function.arguments)
            search_query = func_args.get("query", query)
            company = func_args.get("company", "")

            if func_name == "search_annual_reports":
                display = f"Searching annual reports: \"{search_query}\""
                if company:
                    display += f"  •  Company filter: {company}"
                yield f"data: {json.dumps({'type': 'tool_call', 'tool': 'search_annual_reports', 'content': display})}\n\n"

                retriever = get_retriever(ANNUAL_REPORTS_COLLECTION)
                where_filter = {"company": company} if company else None
                results = retriever.hybrid_search(
                    search_query, where_filter=where_filter, company_filter=company or None
                )

            elif func_name == "search_rbi_circulars":
                display = f"Searching RBI circulars: \"{search_query}\""
                yield f"data: {json.dumps({'type': 'tool_call', 'tool': 'search_rbi_circulars', 'content': display})}\n\n"

                retriever = get_retriever(RBI_CIRCULARS_COLLECTION)
                results = retriever.hybrid_search(search_query)
            else:
                results = []

            context, citations = _format_context(results)
            all_citations.extend(citations)

            yield f"data: {json.dumps({'type': 'tool_result', 'count': len(results), 'content': f'Retrieved {len(results)} relevant passages'})}\n\n"

            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": context,
                }
            )

    yield f"data: {json.dumps({'type': 'answer_start'})}\n\n"

    stream = await client.chat.completions.create(
        model=GROQ_MODEL,
        messages=messages,
        max_tokens=2048,
        stream=True,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta
        if delta.content:
            yield f"data: {json.dumps({'type': 'answer_chunk', 'content': delta.content})}\n\n"

    seen: set = set()
    unique_citations: list[dict] = []
    for c in all_citations:
        key = (c["source"], c["page"])
        if key not in seen:
            seen.add(key)
            unique_citations.append(c)

    yield f"data: {json.dumps({'type': 'citations', 'citations': unique_citations})}\n\n"
    yield f"data: {json.dumps({'type': 'done'})}\n\n"
