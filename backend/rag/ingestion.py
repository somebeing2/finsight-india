import os
import uuid
import json
from pathlib import Path
from typing import Optional

import pypdf
import chromadb
from chromadb import PersistentClient, EmbeddingFunction, Documents, Embeddings

import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (
    CHROMA_PERSIST_DIR,
    ANNUAL_REPORTS_COLLECTION,
    RBI_CIRCULARS_COLLECTION,
    CHUNK_SIZE,
    CHUNK_OVERLAP,
    DATA_DIR,
)


class FastEmbedFunction(EmbeddingFunction[Documents]):
    """Lightweight embedding function using fastembed (ONNX, no torch required)."""

    def __init__(self):
        self._model = None

    @staticmethod
    def name() -> str:
        return "fastembed-bge-small-en-v1.5"

    def _get_model(self):
        if self._model is None:
            from fastembed import TextEmbedding
            self._model = TextEmbedding("BAAI/bge-small-en-v1.5")
        return self._model

    def __call__(self, input: Documents) -> Embeddings:
        model = self._get_model()
        embeddings = list(model.embed(list(input)))
        return [e.tolist() for e in embeddings]

    def get_config(self) -> dict:
        return {"model_name": "BAAI/bge-small-en-v1.5"}

    @staticmethod
    def build_from_config(config: dict) -> "FastEmbedFunction":
        return FastEmbedFunction()


_ef = FastEmbedFunction()
_chroma_client: Optional[PersistentClient] = None


def get_chroma_client() -> PersistentClient:
    global _chroma_client
    if _chroma_client is None:
        os.makedirs(CHROMA_PERSIST_DIR, exist_ok=True)
        _chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    return _chroma_client


def get_collection(collection_name: str):
    client = get_chroma_client()
    return client.get_or_create_collection(
        name=collection_name,
        embedding_function=_ef,
        metadata={"hnsw:space": "cosine"},
    )


def extract_text_from_pdf(file_path: str) -> list[dict]:
    """Extract text per page from a PDF file."""
    pages = []
    with open(file_path, "rb") as f:
        reader = pypdf.PdfReader(f)
        for i, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            text = text.strip()
            if text:
                pages.append({"page_num": i + 1, "text": text})
    return pages


def chunk_text(
    text: str,
    page_num: int,
    chunk_size: int = CHUNK_SIZE,
    overlap: int = CHUNK_OVERLAP,
) -> list[dict]:
    """Split text into overlapping character-level chunks with sentence boundary awareness."""
    chunks = []
    if not text.strip():
        return chunks

    start = 0
    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end]

        if end < len(text):
            last_period = chunk.rfind(".")
            last_newline = chunk.rfind("\n")
            boundary = max(last_period, last_newline)
            if boundary > chunk_size // 2:
                end = start + boundary + 1
                chunk = text[start:end]

        chunk = chunk.strip()
        if chunk:
            chunks.append({"text": chunk, "page_num": page_num})

        start = end - overlap
        if start >= len(text):
            break

    return chunks


def ingest_document(
    file_path: str,
    doc_type: str,
    title: str,
    company: Optional[str] = None,
    circular_number: Optional[str] = None,
    year: Optional[str] = None,
) -> dict:
    """Full ingestion pipeline: extract → chunk → embed → store in ChromaDB."""
    source = Path(file_path).name
    doc_id = str(uuid.uuid4())

    collection_name = (
        ANNUAL_REPORTS_COLLECTION
        if doc_type == "annual_report"
        else RBI_CIRCULARS_COLLECTION
    )
    collection = get_collection(collection_name)

    pages = extract_text_from_pdf(file_path)

    all_chunks: list[dict] = []
    for page in pages:
        chunks = chunk_text(page["text"], page["page_num"])
        all_chunks.extend(chunks)

    if not all_chunks:
        return {"error": "No text could be extracted from the PDF"}

    ids, documents, metadatas = [], [], []
    for i, chunk in enumerate(all_chunks):
        chunk_id = f"{doc_id}_chunk_{i}"
        ids.append(chunk_id)
        documents.append(chunk["text"])
        meta: dict = {
            "doc_id": doc_id,
            "source": source,
            "title": title,
            "doc_type": doc_type,
            "page_num": chunk["page_num"],
            "chunk_index": i,
            "year": year or "",
            "company": company or "",
            "circular_number": circular_number or "",
        }
        metadatas.append(meta)

    batch_size = 100
    for i in range(0, len(ids), batch_size):
        collection.add(
            ids=ids[i : i + batch_size],
            documents=documents[i : i + batch_size],
            metadatas=metadatas[i : i + batch_size],
        )

    doc_meta = {
        "id": doc_id,
        "source": source,
        "title": title,
        "doc_type": doc_type,
        "company": company,
        "circular_number": circular_number,
        "year": year,
        "chunk_count": len(all_chunks),
        "collection": collection_name,
    }

    meta_file = Path(DATA_DIR) / "documents.json"
    meta_file.parent.mkdir(parents=True, exist_ok=True)
    existing: list = []
    if meta_file.exists():
        try:
            with open(meta_file) as fh:
                existing = json.load(fh)
        except (json.JSONDecodeError, OSError):
            existing = []
    existing.append(doc_meta)
    with open(meta_file, "w") as fh:
        json.dump(existing, fh, indent=2)

    return doc_meta


def get_all_document_metadata() -> list[dict]:
    meta_file = Path(DATA_DIR) / "documents.json"
    if not meta_file.exists():
        return []
    try:
        with open(meta_file) as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError):
        return []


def delete_document(doc_id: str) -> bool:
    docs = get_all_document_metadata()
    doc = next((d for d in docs if d["id"] == doc_id), None)
    if not doc:
        return False

    collection = get_collection(doc["collection"])
    results = collection.get(where={"doc_id": doc_id}, include=["metadatas"])
    if results["ids"]:
        collection.delete(ids=results["ids"])

    remaining = [d for d in docs if d["id"] != doc_id]
    meta_file = Path(DATA_DIR) / "documents.json"
    with open(meta_file, "w") as f:
        json.dump(remaining, f, indent=2)

    return True
