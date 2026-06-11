import os
import uuid
from pathlib import Path
from typing import Optional

import asyncio
from concurrent.futures import ThreadPoolExecutor

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

_executor = ThreadPoolExecutor(max_workers=2)

from config import DATA_DIR
from rag.ingestion import delete_document, get_all_document_metadata, ingest_document
from rag.retriever import refresh_all_retrievers
from rag.agent import run_agent

app = FastAPI(title="FinSight India API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(f"{DATA_DIR}/uploads", exist_ok=True)


class ChatRequest(BaseModel):
    query: str
    session_id: Optional[str] = None


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "FinSight India"}


@app.post("/api/chat")
async def chat(request: ChatRequest):
    """Streaming chat endpoint using Server-Sent Events (SSE)."""
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty")
    return StreamingResponse(
        run_agent(request.query),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    doc_type: str = Form(...),
    company: Optional[str] = Form(None),
    circular_number: Optional[str] = Form(None),
    year: Optional[str] = Form(None),
):
    """Upload and ingest a PDF document into the knowledge base."""
    if not (file.filename or "").endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")

    upload_id = str(uuid.uuid4())
    upload_path = Path(DATA_DIR) / "uploads" / f"{upload_id}_{file.filename}"

    with open(upload_path, "wb") as f:
        content = await file.read()
        f.write(content)

    try:
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            _executor,
            lambda: ingest_document(
                file_path=str(upload_path),
                doc_type=doc_type,
                title=title,
                company=company or None,
                circular_number=circular_number or None,
                year=year or None,
            ),
        )
        if "error" in result:
            raise HTTPException(status_code=400, detail=result["error"])

        refresh_all_retrievers()
        return {"success": True, "document": result}

    except HTTPException:
        raise
    except Exception as e:
        if upload_path.exists():
            upload_path.unlink()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/documents/extract-metadata")
async def extract_metadata(file: UploadFile = File(...)):
    """Extract document metadata from a PDF using LLM — title, type, year, company, circular number."""
    import tempfile, pypdf
    from groq import AsyncGroq
    from config import GROQ_API_KEY, GROQ_MODEL

    content = await file.read()
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        reader = pypdf.PdfReader(tmp_path)
        pages_to_read = min(3, len(reader.pages))
        raw_text = ""
        for i in range(pages_to_read):
            raw_text += reader.pages[i].extract_text() or ""
        raw_text = raw_text[:3000]
    finally:
        os.unlink(tmp_path)

    if not raw_text.strip():
        return {"title": "", "doc_type": "annual_report", "year": "", "company": "", "circular_number": ""}

    client = AsyncGroq(api_key=GROQ_API_KEY)
    prompt = f"""You are analyzing an Indian financial document. Extract the following metadata from the text below.
Return ONLY a valid JSON object with these exact keys:
- "title": full descriptive title of the document
- "doc_type": either "annual_report" or "rbi_circular" (or "annual_report" if unsure)
- "year": financial year or calendar year (e.g. "FY2024", "2024-25", "2024")
- "company": company name if annual report, else empty string
- "circular_number": RBI circular reference number if RBI circular (e.g. "RBI/2024-25/42"), else empty string

Document text (first 3 pages):
{raw_text}

Respond with ONLY the JSON object, no explanation."""

    try:
        resp = await client.chat.completions.create(
            model=GROQ_MODEL,
            messages=[{"role": "user", "content": prompt}],
            max_tokens=200,
            temperature=0,
        )
        import json, re
        text = resp.choices[0].message.content.strip()
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if match:
            metadata = json.loads(match.group())
            return {
                "title": metadata.get("title", ""),
                "doc_type": metadata.get("doc_type", "annual_report"),
                "year": metadata.get("year", ""),
                "company": metadata.get("company", ""),
                "circular_number": metadata.get("circular_number", ""),
            }
    except Exception:
        pass

    return {"title": file.filename or "", "doc_type": "annual_report", "year": "", "company": "", "circular_number": ""}


@app.get("/api/documents")
async def list_documents():
    """List all ingested documents in the knowledge base."""
    docs = get_all_document_metadata()
    return {"documents": docs, "total": len(docs)}


@app.delete("/api/documents/{doc_id}")
async def remove_document(doc_id: str):
    """Remove a document and all its chunks from the knowledge base."""
    success = delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    refresh_all_retrievers()
    return {"success": True}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
