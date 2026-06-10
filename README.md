# FinSight India 🇮🇳📊
### Agentic AI Financial Research Assistant

> **The Arch: RAG and Agentic AI Hackathon** — Finance Domain

FinSight India is a production-ready Agentic RAG system that enables deep financial research over Indian company annual reports and RBI regulatory circulars. It combines **hybrid retrieval** (dense semantic + BM25 sparse) with **Groq-powered agentic tool-calling** to deliver precise, cited answers in real time.

---

## 🏗️ Architecture

```
User Query
    ↓
[Query Decomposition Agent]  ← Groq Llama 3.3 70B + Tool Calling
    ↓              ↓
[Annual Reports]  [RBI Circulars]
    ↓              ↓
[Hybrid Retriever: Dense (fastembed BGE) + BM25 → RRF Fusion]
    ↓
[Streamed Answer with Inline Citations]
```

**Key Technical Features:**
- **Hybrid RAG**: Dense (cosine similarity via ChromaDB) + Sparse (BM25) with Reciprocal Rank Fusion
- **Agentic**: Multi-step Groq tool-calling — agent decides which knowledge bases to query
- **Streaming**: Real-time SSE showing thinking steps, tool calls, and answer generation
- **Indian Context**: Optimized for NSE/BSE annual reports, RBI circulars, SEBI regulations

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| LLM | Groq — Llama 3.3 70B Versatile |
| Embeddings | fastembed — BAAI/bge-small-en-v1.5 (ONNX) |
| Vector DB | ChromaDB (persistent, cosine similarity) |
| Sparse Retrieval | BM25 (rank-bm25) |
| Backend | FastAPI + Uvicorn |
| Frontend | Next.js 14 + TailwindCSS |
| PDF Parsing | pypdf |

---

## 🚀 Quick Start

### Prerequisites
- Python 3.11+ 
- Node.js 18+
- [Groq API Key](https://console.groq.com) (free)

### Backend Setup

```bash
cd backend

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env and add your GROQ_API_KEY

# Start server
python main.py
# → Running at http://localhost:8000
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
# → Running at http://localhost:3000
```

### Usage

1. Open `http://localhost:3000`
2. Click **Add Document** in the sidebar
3. Upload any Indian company annual report (PDF) or RBI circular
4. Ask questions — the agent will search the knowledge base and cite sources

---

## 📂 Project Structure

```
FinSight-India/
├── backend/
│   ├── main.py              # FastAPI application & endpoints
│   ├── config.py            # Configuration & constants
│   ├── requirements.txt     # Python dependencies
│   ├── .env.example         # Environment template
│   └── rag/
│       ├── ingestion.py     # PDF → chunks → ChromaDB pipeline
│       ├── retriever.py     # Hybrid retriever (dense + BM25 + RRF)
│       └── agent.py         # Groq agentic loop with streaming SSE
└── frontend/
    ├── app/
    │   ├── page.tsx          # Main chat interface
    │   └── layout.tsx        # Root layout
    └── components/
        ├── Sidebar.tsx           # Document knowledge base panel
        ├── ThinkingSteps.tsx     # Real-time agent thinking display
        ├── CitationPanel.tsx     # Source citations
        └── DocumentUploadModal.tsx
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/chat` | Streaming SSE chat (Agentic RAG) |
| `POST` | `/api/documents/upload` | Upload & ingest PDF |
| `GET` | `/api/documents` | List knowledge base documents |
| `DELETE` | `/api/documents/{id}` | Remove document |
| `GET` | `/api/health` | Health check |

---

## ⚠️ Disclaimer

FinSight India is for **research and educational purposes only**. It does not constitute financial, investment, or legal advice. Always consult a SEBI-registered financial advisor for investment decisions.

---

## 👥 Team

Built for **The Arch: RAG and Agentic AI Hackathon** hosted on Unstop.
