import React, { useRef, useState } from "react";

const API_BASE = "http://localhost:8000";

const LANGUAGES = [
  { code: "en", label: "English", sttLocale: "en-IN" },
  { code: "hi", label: "Hindi", sttLocale: "hi-IN" },
  { code: "gu", label: "Gujarati", sttLocale: "gu-IN" },
];

export default function App() {
  const fileRef = useRef();
  const recognitionRef = useRef(null);

  // State
  const [darkMode, setDarkMode] = useState(false);
  const [language, setLanguage] = useState("en");

  const [uploadInfo, setUploadInfo] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [contexts, setContexts] = useState([]);
  const [audioUrl, setAudioUrl] = useState(null);

  const [loadingStep, setLoadingStep] = useState(null);
  const [isRecording, setIsRecording] = useState(false);

  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");

  const isUploading = loadingStep === "upload";
  const isAnswering = loadingStep === "ask";
  const isTTS = loadingStep === "tts";

  // Drag & drop state
  const [isDragActive, setIsDragActive] = useState(false);

  // ---------- Upload ----------
  async function onUpload(file) {
    setError("");
    if (!file) {
      setError("Please select a PDF file to upload.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("File must be a PDF.");
      return;
    }

    const fd = new FormData();
    fd.append("file", file);

    const url = URL.createObjectURL(file);
    setPdfUrl(url);

    setLoadingStep("upload");
    try {
      const res = await fetch(`${API_BASE}/upload_pdf`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();

      setUploadInfo({
        doc_id: data.doc_id,
        num_pages: data.num_pages,
        file_name: file.name,
      });
      setCurrentPage(1);
      setAnswer("");
      setContexts([]);
      setAudioUrl(null);
      setError("");
    } catch (e) {
      setError("Upload failed: " + (e.message || "Unknown error"));
    } finally {
      setLoadingStep(null);
    }
  }

  // Drag & drop handlers
  function handleDrop(e) {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUpload(e.dataTransfer.files[0]);
      e.dataTransfer.clearData();
    }
  }
  function handleDrag(e) {
    e.preventDefault();
    setIsDragActive(e.type === "dragenter");
  }

  function handleFileSelect(e) {
    if (e.target.files && e.target.files.length > 0) {
      onUpload(e.target.files[0]);
    }
  }

  // Add language-specific instruction for answer
  function decorateQuestionForLanguage(q, lang) {
    if (lang === "hi") return `${q}\n\nPlease answer in simple Hindi language.`;
    if (lang === "gu") return `${q}\n\nPlease answer in simple Gujarati language.`;
    return q;
  }

  // ---------- Ask ----------
  async function onAsk() {
    setError("");
    if (!question.trim()) {
      setError("Question cannot be empty.");
      return;
    }
    if (!uploadInfo?.doc_id) {
      setError("Please upload a PDF first.");
      return;
    }
    const finalQuestion = decorateQuestionForLanguage(question, language);

    setLoadingStep("ask");
    try {
      const res = await fetch(`${API_BASE}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_id: uploadInfo.doc_id,
          question: finalQuestion,
          answer_style: "simple",
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();

      setAnswer(data.answer || "");
      setContexts(data.sources || []);
      setAudioUrl(null);

      setHistory((prev) => [
        {
          id: Date.now(),
          question,
          answer: data.answer || "",
          language,
          timestamp: new Date().toISOString(),
          confidence: data.confidence,
        },
        ...prev,
      ]);
      setError("");
    } catch (e) {
      setError("Ask failed: " + (e.message || "Unknown error"));
    } finally {
      setLoadingStep(null);
    }
  }

  // ---------- Text-to-Speech ----------
  async function onTTS() {
    setError("");
    if (!answer) {
      setError("No answer to read aloud.");
      return;
    }
    setLoadingStep("tts");
    try {
      const res = await fetch(`${API_BASE}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: answer, lang: language }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();

      if (!data.audio_b64) throw new Error("No audio received from API.");

      const blob = b64ToBlob(data.audio_b64, data.mime_type || "audio/mpeg");
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      setError("");
    } catch (e) {
      setError("Audio generation failed: " + (e.message || "Unknown error"));
    } finally {
      setLoadingStep(null);
    }
  }

  // ---------- Speech-to-Text ----------
  function toggleRecording() {
    setError("");
    if (isRecording) stopRecording();
    else startRecording();
  }

  function startRecording() {
    setError("");
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Speech recognition not supported in your browser.");
      return;
    }

    const currentLang = LANGUAGES.find((l) => l.code === language);
    const recogLocale = currentLang?.sttLocale || "en-IN";

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = recogLocale;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setQuestion((prev) =>
          prev ? `${prev.trim()} ${transcript}` : transcript
        );
      };

      recognition.onerror = (event) => {
        setError("Speech recognition error: " + event.error);
        setIsRecording(false);
      };

      recognition.onend = () => setIsRecording(false);

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch (e) {
      setError("Speech recognition failed: " + e.message);
    }
  }

  function stopRecording() {
    const recognition = recognitionRef.current;
    if (recognition) recognition.stop();
    setIsRecording(false);
  }

  function loadFromHistory(item) {
    setQuestion(item.question);
    setAnswer(item.answer);
    setContexts([]);
    setAudioUrl(null);
  }

  // ---------- Feedback ----------
  function saveFeedback(val) {
    setHistory((prev) =>
      prev.map((h, i) =>
        i === 0 ? { ...h, feedback: val } : h
      )
    );
  }

  // ---------- Export Chat History ----------
  function exportHistory() {
    if (!history.length) return;
    const header = ['Timestamp', 'Language', 'Question', 'Answer', 'Confidence', 'Feedback'].join(',');
    const rows = history.map(h =>
      [h.timestamp, h.language, `"${h.question.replace(/"/g, '""')}"`, `"${h.answer.replace(/"/g, '""')}"`, h.confidence || "", h.feedback || ""].join(',')
    );
    const csv = [header, ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chat_history.csv';
    a.click();
  }

  // ---------- UI ----------
  return (
    <div className={`app${darkMode ? " dark" : ""}`}>
      <header className="header">
        <div className="brand">
          <div className="logo" />
          <div>
            <div className="title">Voice QA Document</div>
            <div className="subtitle">
              Upload a PDF, ask by voice or text, get spoken answers.
            </div>
          </div>
        </div>
        <div className="kpi">
          <select
            className="lang-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Select answer and TTS language"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <button
            className="btn btn-ghost"
            type="button"
            aria-label="Toggle dark mode"
            onClick={() => setDarkMode((d) => !d)}
            style={{ marginLeft: 8 }}
          >
            {darkMode ? "☀️ Light" : "🌙 Dark"}
          </button>
          {uploadInfo && (
            <>
              <span className="kpill">Pages: {uploadInfo.num_pages}</span>
              <span className="kpill">Doc ID: {uploadInfo.doc_id}</span>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="error-box" role="alert" style={{ margin: "16px auto", padding: "8px", maxWidth: 600, border: "1px solid #c00", background: "#fee", color: "#c00" }}>
          {error}
        </div>
      )}

      <main className="grid">
        {/* Left column */}
        <section>
          {/* Upload card */}
          <div className="card">
            <div className="body">
              <h2>1) Upload PDF</h2>
              <div
                className={`upload-area${isDragActive ? " drag-active" : ""}`}
                style={{ border: "2px dashed #aaa", padding: "12px", marginBottom: "12px", cursor: "pointer" }}
                onDrop={handleDrop}
                onDragOver={handleDrag}
                onDragEnter={handleDrag}
                onDragLeave={() => setIsDragActive(false)}
                onClick={() => fileRef.current.click()}
              >
                <span style={{ opacity: isDragActive ? 1 : 0.5 }}>
                  {isDragActive ? "Drop PDF here!" : "Drag PDF here or click to select"}
                </span>
                <input
                  ref={fileRef}
                  className="input"
                  type="file"
                  accept="application/pdf"
                  style={{ display: "none" }}
                  onChange={handleFileSelect}
                />
              </div>
              {uploadInfo && (
                <div className="muted" style={{ marginTop: 8 }}>
                  Uploaded: {uploadInfo.file_name}
                </div>
              )}
            </div>
          </div>

          {/* Question + mic */}
          <div className="card">
            <div className="body">
              <h2>2) Ask a question</h2>
              <textarea
                className="textarea"
                rows={5}
                placeholder="Ask a question about the uploaded PDF..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <div className="row" style={{ marginTop: 10, gap: 8 }}>
                <button
                  className="btn btn-primary"
                  onClick={onAsk}
                  disabled={isAnswering || !uploadInfo}
                >
                  {isAnswering ? "Answering..." : "Ask"}
                </button>
                <button
                  className={`btn ${isRecording ? "btn-ghost recording" : "btn-secondary"}`}
                  type="button"
                  onClick={toggleRecording}
                  disabled={isUploading || isAnswering}
                >
                  {isRecording ? (
                    <>
                      ⏺ Recording
                      <span className="wave">
                        <span />
                        <span />
                        <span />
                      </span>
                    </>
                  ) : (
                    "🎤 Speak Question"
                  )}
                </button>
                {!uploadInfo && (
                  <span className="muted small">Upload a PDF first</span>
                )}
              </div>
            </div>
          </div>

          {/* Chat history + Export */}
          <div className="card">
            <div className="body">
              <h2>3) Chat history</h2>
              <button className="btn btn-ghost" onClick={exportHistory} style={{ marginBottom: 8 }}>
                Export Chat (CSV)
              </button>
              {history.length === 0 ? (
                <div className="muted small">No previous questions yet.</div>
              ) : (
                <ul className="history-list">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      className="history-item"
                      onClick={() => loadFromHistory(item)}
                      style={{ borderLeft: `5px solid ${
                        item.confidence === "high"
                          ? "green"
                          : item.confidence === "medium"
                          ? "orange"
                          : "red"
                      }` }}
                    >
                      <div className="history-q">
                        [{LANGUAGES.find((l) => l.code === item.language)?.label || item.language}]
                        {item.question}
                      </div>
                      <div className="history-a">{item.answer.slice(0, 80)}{item.answer.length > 80 ? "…" : ""}</div>
                      {item.feedback && (
                        <div style={{ marginTop: 4 }}>
                          Feedback: {item.feedback === "yes" ? "👍" : "👎"}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Right column */}
        <section>
          {/* PDF preview */}
          <div className="card">
            <div className="body">
              <h2>PDF Preview</h2>
              {pdfUrl && uploadInfo ? (
                <>
                  <iframe
                    src={pdfUrl + "#page=" + currentPage}
                    title="PDF preview"
                    className="pdf-frame"
                  />
                  <div style={{ marginTop: 8 }}>
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                    >Prev</button>
                    <span style={{ padding: "0 1em" }}>Page {currentPage} of {uploadInfo.num_pages}</span>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(uploadInfo.num_pages, p + 1))}
                      disabled={currentPage === uploadInfo.num_pages}
                    >Next</button>
                  </div>
                </>
              ) : (
                <div className="muted small">Upload a PDF to see a preview here.</div>
              )}
            </div>
          </div>

          {/* Answer */}
          <div className="card">
            <div className="body">
              <h2>Answer</h2>
              {isAnswering ? (
                <div className="answer-skeleton">
                  <div className="line" />
                  <div className="line" />
                  <div className="line short" />
                </div>
              ) : answer ? (
                <>
                  <div className="code">{answer}</div>
                  <div className={`confidence-bar confidence-${history[0]?.confidence || "low"}`} style={{ marginTop: 8 }}>
                    Confidence: {history[0]?.confidence || "low"}
                  </div>
                  {answer && (
                    <div style={{ marginTop: 12 }}>
                      <span>Was this answer helpful? </span>
                      <button className="btn btn-small" onClick={() => saveFeedback('yes')}>👍</button>
                      <button className="btn btn-small" onClick={() => saveFeedback('no')}>👎</button>
                    </div>
                  )}
                </>
              ) : (
                <div className="muted">No answer yet. Ask a question above.</div>
              )}

              {/* Evidence context */}
              {contexts && contexts.length > 0 && (
                <details className="contexts" style={{ marginTop: 10 }}>
                  <summary className="small muted">
                    Show evidence ({contexts.length} chunks)
                  </summary>
                  <ul>
                    {contexts.map((c, i) => (
                      <li key={i}>
                        <strong>[Page {c.page_number}] </strong>
                        {c.snippet.slice(0, 350)}
                        {c.snippet.length > 350 ? "…" : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              <div className="row" style={{ marginTop: 10 }}>
                <button
                  className="btn btn-ghost"
                  onClick={onTTS}
                  disabled={!answer || isTTS}
                >
                  {isTTS ? "Generating audio..." : "Audio Answer (optional)"}
                </button>
                {audioUrl && (
                  <div className="audio">
                    <audio controls src={audioUrl} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>RAG demo • Gemini + FAISS + local embeddings</span>
        <span className="muted">
          Backend: http://localhost:8000 • Frontend: http://localhost:5173
        </span>
      </footer>
    </div>
  );
}

// Helper
function b64ToBlob(b64, mime) {
  const byteChars = atob(b64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++)
    byteNumbers[i] = byteChars.charCodeAt(i);
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mime });
}
