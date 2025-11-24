from pathlib import Path
import shutil
import uuid
from typing import Dict, Any, List

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import FAISS
from langchain_core.prompts import PromptTemplate

from config import GOOGLE_API_KEY, GEMINI_MODEL_NAME
import base64
from io import BytesIO
from gtts import gTTS

# -------------------------------------------------------------------
# SAFETY CHECK
# -------------------------------------------------------------------
if not GOOGLE_API_KEY:
    raise RuntimeError("GOOGLE_API_KEY not set. Add it in src/backend/.env.")

# -------------------------------------------------------------------
# FASTAPI SETUP
# -------------------------------------------------------------------
app = FastAPI(title="LangChain + Gemini RAG Voice PDF QA")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

# -------------------------------------------------------------------
# LLM + EMBEDDINGS
# -------------------------------------------------------------------
llm = ChatGoogleGenerativeAI(
    model=GEMINI_MODEL_NAME,
    temperature=0.2,
    convert_system_message_to_human=True,
)

embeddings = HuggingFaceEmbeddings(
    model_name="sentence-transformers/all-MiniLM-L6-v2"
)

# In-memory store
DOC_STORE: Dict[str, Dict[str, Any]] = {}

# -------------------------------------------------------------------
# SCHEMAS
# -------------------------------------------------------------------
class UploadResponse(BaseModel):
    message: str
    doc_id: str
    num_pages: int
class TTSRequest(BaseModel):
    text: str

class TTSResponse(BaseModel):
    audio_b64: str
    mime_type: str = "audio/mpeg"


class AskRequest(BaseModel):
    doc_id: str
    question: str
    answer_style: str = "simple"

class SourceSnippet(BaseModel):
    page_number: int
    snippet: str

class AskResponse(BaseModel):
    question: str
    answer: str
    answer_style: str
    confidence: str
    sources: List[SourceSnippet]

# -------------------------------------------------------------------
# PROMPT TEMPLATE BUILDER
# -------------------------------------------------------------------
def build_prompt_template(answer_style: str) -> PromptTemplate:
    style_map = {
        "simple": (
            "Explain in very simple, clear language. Use short sentences and bullet points. "
            "Assume the user is not familiar with legal or financial jargon."
        ),
        "detailed": (
            "Explain in detail, clearly mentioning important conditions, limits, and exceptions. "
            "Avoid hallucinating anything not present in the context."
        ),
    }

    style_instruction = style_map.get(
        answer_style, "Answer clearly and concisely using only the given context."
    )

    template = f"""
You are a document question-answering AI.

Rules:
- Use ONLY information from the context.
- If the answer is not clearly present, say you are not sure.
- Do NOT invent facts, numbers, or legal terms.

Context:
{{context}}

Question:
{{question}}

Instructions:
{style_instruction}
"""
    return PromptTemplate.from_template(template)

# -------------------------------------------------------------------
# RAG: RETRIEVAL + ANSWERING
# -------------------------------------------------------------------
def retrieve_and_answer(doc_id: str, question: str, answer_style: str):
    """Manual RAG pipeline compatible with LangChain 1.x."""
    store = DOC_STORE.get(doc_id)
    if not store:
        raise ValueError("Unknown doc_id")

    vectordb: FAISS = store["vectordb"]

    # new retrieval API — safe across versions
    retriever = vectordb.as_retriever(search_kwargs={"k": 5})
    docs = retriever.invoke(question)

    if not docs:
        raise ValueError("No relevant document chunks found.")

    # merge context
    context_text = "\n\n".join(d.page_content.strip() for d in docs[:5])

    # prompt
    prompt = build_prompt_template(answer_style).format(
        context=context_text,
        question=question
    )

    # llm output (Gemini returns .content)
    result = llm.invoke(prompt)
    answer = result.content if hasattr(result, "content") else str(result)

    return answer, docs

# -------------------------------------------------------------------
# ROUTES
# -------------------------------------------------------------------
@app.post("/upload_pdf", response_model=UploadResponse)
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed.")

    save_path = UPLOADS_DIR / file.filename
    with open(save_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # load PDF
    try:
        loader = PyPDFLoader(str(save_path))
        docs = loader.load()
        if not docs:
            raise ValueError
    except Exception:
        raise HTTPException(400, "Unable to read PDF. File may be corrupted.")

    # chunking
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=800,
        chunk_overlap=200,
        separators=["\n\n", "\n", " ", ""],
    )
    split_docs = splitter.split_documents(docs)

    # build FAISS index
    vectordb = FAISS.from_documents(split_docs, embeddings)

    doc_id = f"{uuid.uuid4()}_{file.filename}"
    DOC_STORE[doc_id] = {
        "vectordb": vectordb,
        "docs": split_docs,
    }

    return UploadResponse(
        message="PDF uploaded and indexed successfully.",
        doc_id=doc_id,
        num_pages=len(docs),
    )

@app.post("/ask", response_model=AskResponse)
async def ask(payload: AskRequest):
    if not payload.question.strip():
        raise HTTPException(400, "Question cannot be empty.")

    if payload.doc_id not in DOC_STORE:
        raise HTTPException(404, "Unknown doc_id. Upload the PDF again.")

    # RAG + answer
    try:
        answer, src_docs = retrieve_and_answer(
            payload.doc_id,
            payload.question,
            payload.answer_style
        )
    except Exception as e:
        raise HTTPException(500, str(e))

    # confidence heuristic
    n = len(src_docs)
    confidence = "high" if n >= 4 else "medium" if n >= 2 else "low"

    # sources
    sources = []
    for d in src_docs[:5]:
        meta = d.metadata or {}
        page = meta.get("page", -1)
        page = page + 1 if page >= 0 else 1

        snippet = d.page_content.replace("\n", " ").strip()
        sources.append(
            SourceSnippet(
                page_number=page,
                snippet=snippet[:400],
            )
        )

    return AskResponse(
        question=payload.question,
        answer=answer.strip(),
        answer_style=payload.answer_style,
        confidence=confidence,
        sources=sources,
    )

@app.post("/tts", response_model=TTSResponse)
async def tts(req: TTSRequest):
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text for TTS cannot be empty.")

    try:
        tts = gTTS(text=text, lang="en")
        buf = BytesIO()
        tts.write_to_fp(buf)
        buf.seek(0)
        audio_bytes = buf.read()
        audio_b64 = base64.b64encode(audio_bytes).decode("utf-8")
        return TTSResponse(audio_b64=audio_b64, mime_type="audio/mpeg")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"TTS failed: {e}")
