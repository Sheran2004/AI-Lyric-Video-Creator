
import os
from pathlib import Path

from dotenv import load_dotenv
from groq import Groq

load_dotenv()

class TranscriptionService:
    def __init__(self):
        api_key = os.getenv("GROQ_API_KEY")

        if not api_key:
            raise ValueError("GROQ_API_KEY is missing from .env")

        self.client = Groq(api_key=api_key)

    def transcribe(self, audio_path: str, language: str = "hi"):
        audio_file = Path(audio_path)

        if not audio_file.exists():
            raise FileNotFoundError(f"Audio file not found: {audio_path}")

        with audio_file.open("rb") as file:
            result = self.client.audio.transcriptions.create(
                file=(audio_file.name, file),
                model="whisper-large-v3",
                response_format="verbose_json",
                timestamp_granularities=["word", "segment"],
                language=language,
                temperature=0.0,
            )

        
        return {
            "text": result.text,
            "language": result.language,
            "duration": result.duration,
            "segments": [
                {
                    "start": segment.get("start"),
                    "end": segment.get("end"),
                    "text": segment.get("text"),
                }
                for segment in (result.segments or [])
            ],
            "words": [
                {
                    "word": word.get("word"),
                    "start": word.get("start"),
                    "end": word.get("end"),
                }
                for word in (result.words or [])
            ],
        }
