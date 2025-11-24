# 📄 Voice QA Document — RAG over PDF with Voice Input & Audio Output

**AI Assignment — ArgyleEnigma Tech Labs (FinDocGPT)**
Built using **FastAPI**, **LangChain**, **FAISS**, **sentence-transformers**, **Gemini**, **React**, and browser-based **Speech Recognition**.

---

## 🚀 Overview

This project implements a **Voice-based Q&A system** over an uploaded PDF (10–15 pages).
It allows the user to:

* Upload a PDF
* Ask questions via **text or microphone**
* Get answers generated **only from the document** using a RAG pipeline
* View source snippets with page numbers
* Convert the answer into **speech audio (TTS)**

This meets and exceeds the requirements of **Task 3** from the assignment.

---

## 🛠️ Tech Stack

### **Backend**

* FastAPI
* LangChain
* FAISS Vector Store
* `sentence-transformers/all-MiniLM-L6-v2` embeddings
* Google Gemini (`ChatGoogleGenerativeAI`)
* PyPDFLoader
* gTTS (Text-to-Speech)

### **Frontend**

* React + Vite
* Web Speech API (Speech-to-Text)
* Fetch API
* Audio player for TTS output

---

## 📁 Folder Structure

```
Voice_QA_Document/
│── README.md
│
├── src/
│   ├── backend/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── requirements.txt
│   │   ├── .env   (not committed)
│   │   └── uploads/   (auto-created)
│   │
│   └── frontend/
│       ├── package.json
│       ├── vite.config.js
│       └── src/
│           ├── App.jsx
│           ├── main.jsx
│           └── index.css
│
├── input_pdfs/
│   ├── sample1.pdf
│   └── sample2.pdf
│
└── screenshots/
    ├── upload.png
    ├── ask.png
    └── audio.png
```

---

## ⚙️ 1. Backend Setup

### **1.1 Create and activate virtual environment**

```bash
cd Voice_QA_Document
python -m venv venv
.\venv\Scripts\Activate.ps1
```

### **1.2 Install dependencies**

```bash
pip install -r src/backend/requirements.txt
```

### **1.3 Add your Gemini API key**

Create `src/backend/.env`:

```
GOOGLE_API_KEY=YOUR_API_KEY
GEMINI_MODEL_NAME=gemini-1.5-flash
```

### **1.4 Start the backend**

```bash
cd src/backend
python -m uvicorn main:app --reload
```

Backend runs on:

```
http://localhost:8000
```

Swagger docs:

```
http://localhost:8000/docs
```

---

## 💻 2. Frontend Setup

### **2.1 Install dependencies**

```bash
cd src/frontend
npm install
```

### **2.2 Start development server**

```bash
npm run dev
```

Runs on:

```
http://localhost:5173
```

---

## 🎙️ 3. Features

### ✔️ PDF Upload

* Upload a single PDF (10–15+ pages)
* Extract text using `PyPDFLoader`
* Chunk using `RecursiveCharacterTextSplitter`
* Embed chunks using `all-MiniLM-L6-v2`
* Store vectors inside FAISS (in-memory)

### ✔️ Question Answering (RAG)

* Retrieve top-k relevant chunks
* Build a custom prompt with "simple" or "detailed" explanation styles
* Generate answer using Gemini
* Return:

  * Answer
  * Source snippets
  * Page numbers
  * Confidence level

### ✔️ Voice Input (Speech-to-Text)

* Uses **Web Speech API**
* Browser listens to user & converts speech → text
* No backend cost, no API usage

### ✔️ Audio Output (Text-to-Speech)

* Backend uses **gTTS**
* Returns MP3 audio as base64
* Frontend plays it directly in `<audio controls>`

---

## 🎮 4. How to Use

### **Step 1 — Start backend**

```bash
python -m uvicorn main:app --reload
```

### **Step 2 — Start frontend**

```bash
npm run dev
```

### **Step 3 — Upload PDF**

* Go to: `http://localhost:5173`
* Choose a PDF → click **Upload**

### **Step 4 — Ask Questions**

* Type question OR
* Click **🎤 Speak** and ask using voice
* Click **Ask**

### **Step 5 — View Results**

* Answer appears on right
* Expand “Show Evidence” to view retrieved chunks

### **Step 6 — Get Audio Answer**

* Click **Audio Answer**
* Listen to generated speech

---

## 📌 5. Architecture — How It Works

### **Pipeline**

```
PDF → Text Extraction → Chunking → Embeddings → FAISS → Retriever → Prompt → Gemini → Answer
```

### **Components**

* FAISS: Fast similarity search
* MiniLM Embeddings: Lightweight, fast, accurate
* Gemini: Final reasoning and answer generation
* gTTS: Optional audio output

