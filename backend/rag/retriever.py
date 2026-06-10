import re
import os
import sys
from typing import Optional

from rank_bm25 import BM25Okapi

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (
    ANNUAL_REPORTS_COLLECTION,
    RBI_CIRCULARS_COLLECTION,
    TOP_K_DENSE,
    TOP_K_BM25,
    TOP_K_FINAL,
)
from rag.ingestion import get_collection


def tokenize(text: str) -> list[str]:
    return re.findall(r"\b[a-zA-Z0-9]+\b", text.lower())


class HybridRetriever:
    """
    Combines dense (ChromaDB cosine similarity) and sparse (BM25) retrieval
    using Reciprocal Rank Fusion (RRF) for improved recall and precision.
    """

    def __init__(self, collection_name: str):
        self.collection_name = collection_name
        self.collection = get_collection(collection_name)
        self._bm25: Optional[BM25Okapi] = None
        self._bm25_ids: list[str] = []
        self._bm25_texts: list[str] = []
        self._bm25_metas: list[dict] = []
        self._rebuild_bm25()

    def _rebuild_bm25(self):
        """Rebuild BM25 index from all documents in ChromaDB."""
        try:
            results = self.collection.get(
                include=["documents", "metadatas"]
            )
            self._bm25_ids = results["ids"]
            self._bm25_texts = results["documents"]
            self._bm25_metas = results["metadatas"]
            if self._bm25_texts:
                tokenized = [tokenize(t) for t in self._bm25_texts]
                self._bm25 = BM25Okapi(tokenized)
            else:
                self._bm25 = None
        except Exception:
            self._bm25 = None

    def dense_search(
        self,
        query: str,
        top_k: int = TOP_K_DENSE,
        where_filter: Optional[dict] = None,
    ) -> list[dict]:
        """Semantic similarity search via ChromaDB."""
        count = self.collection.count()
        if count == 0:
            return []
        n = min(top_k, count)
        kwargs: dict = {
            "query_texts": [query],
            "n_results": n,
            "include": ["documents", "metadatas", "distances"],
        }
        if where_filter:
            kwargs["where"] = where_filter
        try:
            results = self.collection.query(**kwargs)
        except Exception:
            return []

        if not results["ids"] or not results["ids"][0]:
            return []

        out = []
        for i, doc_id in enumerate(results["ids"][0]):
            out.append(
                {
                    "id": doc_id,
                    "text": results["documents"][0][i],
                    "metadata": results["metadatas"][0][i],
                    "score": 1 - results["distances"][0][i],
                    "retrieval_type": "dense",
                }
            )
        return out

    def bm25_search(
        self,
        query: str,
        top_k: int = TOP_K_BM25,
        company_filter: Optional[str] = None,
    ) -> list[dict]:
        """BM25 sparse keyword search."""
        if self._bm25 is None or not self._bm25_texts:
            return []

        scores = self._bm25.get_scores(tokenize(query))
        ranked_indices = sorted(
            range(len(scores)), key=lambda i: scores[i], reverse=True
        )

        out = []
        for idx in ranked_indices:
            if scores[idx] <= 0:
                break
            meta = self._bm25_metas[idx]
            if company_filter and meta.get("company", "").lower() != company_filter.lower():
                continue
            out.append(
                {
                    "id": self._bm25_ids[idx],
                    "text": self._bm25_texts[idx],
                    "metadata": meta,
                    "score": float(scores[idx]),
                    "retrieval_type": "bm25",
                }
            )
            if len(out) >= top_k:
                break
        return out

    def hybrid_search(
        self,
        query: str,
        top_k: int = TOP_K_FINAL,
        where_filter: Optional[dict] = None,
        company_filter: Optional[str] = None,
    ) -> list[dict]:
        """
        Hybrid retrieval: dense + BM25 fused with Reciprocal Rank Fusion (RRF).
        RRF score = sum(1 / (k + rank)) across both ranked lists.
        """
        dense_results = self.dense_search(query, TOP_K_DENSE, where_filter)
        bm25_results = self.bm25_search(query, TOP_K_BM25, company_filter)

        rrf_k = 60
        scores: dict[str, float] = {}
        id_to_result: dict[str, dict] = {}

        for rank, result in enumerate(dense_results):
            rid = result["id"]
            scores[rid] = scores.get(rid, 0) + 1 / (rrf_k + rank + 1)
            id_to_result[rid] = result

        for rank, result in enumerate(bm25_results):
            rid = result["id"]
            scores[rid] = scores.get(rid, 0) + 1 / (rrf_k + rank + 1)
            if rid not in id_to_result:
                id_to_result[rid] = result

        sorted_ids = sorted(scores, key=lambda x: scores[x], reverse=True)

        final = []
        for rid in sorted_ids[:top_k]:
            r = id_to_result[rid].copy()
            r["rrf_score"] = scores[rid]
            final.append(r)
        return final

    def refresh(self):
        """Refresh BM25 index after new documents are ingested."""
        self.collection = get_collection(self.collection_name)
        self._rebuild_bm25()


_retrievers: dict[str, HybridRetriever] = {}


def get_retriever(collection_name: str) -> HybridRetriever:
    if collection_name not in _retrievers:
        _retrievers[collection_name] = HybridRetriever(collection_name)
    return _retrievers[collection_name]


def refresh_all_retrievers():
    for retriever in _retrievers.values():
        retriever.refresh()
