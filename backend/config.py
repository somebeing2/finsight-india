import os
from dotenv import load_dotenv

load_dotenv()

GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL: str = "llama-3.3-70b-versatile"

CHROMA_PERSIST_DIR: str = os.getenv("CHROMA_PERSIST_DIR", "./chroma_db")
DATA_DIR: str = "./data"

ANNUAL_REPORTS_COLLECTION: str = "annual_reports"
RBI_CIRCULARS_COLLECTION: str = "rbi_circulars"

CHUNK_SIZE: int = 1000
CHUNK_OVERLAP: int = 200

TOP_K_DENSE: int = 8
TOP_K_BM25: int = 8
TOP_K_FINAL: int = 6
