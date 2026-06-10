import os
import uuid
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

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
        result = ingest_document(
            file_path=str(upload_path),
            doc_type=doc_type,
            title=title,
            company=company or None,
            circular_number=circular_number or None,
            year=year or None,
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
