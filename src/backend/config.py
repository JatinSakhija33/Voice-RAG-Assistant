# config.py
import os
from dotenv import load_dotenv

load_dotenv()  # loads .env if present

GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

# LLM + embedding models for Gemini via LangChain
GEMINI_MODEL_NAME = os.getenv("GEMINI_MODEL_NAME", "gemini-2.0-flash-lite")
