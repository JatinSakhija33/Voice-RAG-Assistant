from __future__ import annotations
from typing import List
from PyPDF2 import PdfReader


def load_pdf_texts(file_paths: List[str]) -> List[str]:
    texts: List[str] = []
    for path in file_paths:
        reader = PdfReader(path)
        for page in reader.pages:
            txt = page.extract_text() or ""
            if txt.strip():
                texts.append(txt)
    return texts


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> List[str]:
    words = text.split()
    chunks: List[str] = []
    if not words:
        return chunks
    start = 0
    while start < len(words):
        end = min(len(words), start + chunk_size)
        chunk = " ".join(words[start:end])
        chunks.append(chunk)
        if end == len(words):
            break
        start = max(0, end - overlap)
    return chunks


def chunk_texts(texts: List[str], chunk_size: int = 800, overlap: int = 100) -> List[str]:
    all_chunks: List[str] = []
    for t in texts:
        all_chunks.extend(chunk_text(t, chunk_size, overlap))
    return all_chunks
