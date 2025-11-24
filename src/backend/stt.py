from __future__ import annotations
import base64
from io import BytesIO
import wave


def text_to_wav_base64(text: str, sample_rate: int = 16000) -> str:
    # Placeholder TTS: generate a 0.25s of silence as WAV; replace with real TTS as needed.
    duration_sec = 0.25
    n_frames = int(sample_rate * duration_sec)
    buf = BytesIO()
    with wave.open(buf, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)  # 16-bit PCM
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * n_frames)
    audio_b64 = base64.b64encode(buf.getvalue()).decode('ascii')
    return audio_b64
