from __future__ import annotations
from dataclasses import dataclass
from typing import List, Tuple, Optional
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer


@dataclass
class RAGIndex:
    tfidf_matrix: any  # sparse matrix (docs x features)
    vectorizer: TfidfVectorizer
    chunks: List[str]


class RAGPipeline:
    def __init__(self):
        self.vectorizer: Optional[TfidfVectorizer] = None
        self.index: Optional[RAGIndex] = None

    def build(self, chunks: List[str]):
        if not chunks:
            self.vectorizer = TfidfVectorizer(stop_words='english')
            # Fit on empty list to initialize vocabulary; scikit doesn't allow that, so set empty index
            self.index = RAGIndex(tfidf_matrix=None, vectorizer=self.vectorizer, chunks=[])
            return
        self.vectorizer = TfidfVectorizer(stop_words='english')
        matrix = self.vectorizer.fit_transform(chunks)  # (n_docs x n_feats), l2-normalized by default
        self.index = RAGIndex(tfidf_matrix=matrix, vectorizer=self.vectorizer, chunks=chunks)

    def retrieve(self, query: str, top_k: int = 4) -> List[Tuple[str, float]]:
        if self.index is None or not self.index.chunks:
            return []
        q_vec = self.index.vectorizer.transform([query])  # (1 x n_feats)
        sims = (q_vec @ self.index.tfidf_matrix.T).toarray()[0]  # cosine due to l2 norm
        idx = np.argsort(-sims)[:top_k]
        return [(self.index.chunks[i], float(sims[i])) for i in idx]

    def generate(self, question: str, contexts: List[str]) -> str:
        if not contexts:
            return "No context available to answer the question."
        context_joined = "\n\n".join(contexts)
        answer = (
            "Based on the documents, here's relevant information:\n\n" + context_joined +
            "\n\n(Answer synthesized from the most relevant document chunks.)"
        )
        return answer
