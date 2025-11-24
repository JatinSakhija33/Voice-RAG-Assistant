from __future__ import annotations
from typing import List, Optional
from pydantic import BaseModel

class UploadResponse(BaseModel):
    files: List[str]
    num_pages: int
    num_chunks: int

class AskRequest(BaseModel):
    question: str
    top_k: int = 4
    stream: bool = False

class QAAnswer(BaseModel):
    answer: str
    contexts: List[str]

class TTSRequest(BaseModel):
    text: str
    voice: Optional[str] = None

class TTSResponse(BaseModel):
    audio_b64: str
    mime_type: str = "audio/wav"
