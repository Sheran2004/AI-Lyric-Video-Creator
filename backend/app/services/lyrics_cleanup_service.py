
import os

from dotenv import load_dotenv
from groq import Groq

load_dotenv()


class LyricsCleanupService:
    def __init__(self):
        api_key = os.getenv("GROQ_API_KEY")

        if not api_key:
            raise ValueError("GROQ_API_KEY is missing from .env")

        self.client = Groq(api_key=api_key)
        self.model = os.getenv(
            "GROQ_TEXT_MODEL",
            "openai/gpt-oss-120b"
        )

    def clean_lyrics(self, text: str, target_script: str = "hi"):
        if not text or not text.strip():
            raise ValueError("Lyrics text cannot be empty.")

        script_instructions = {
            "hi": "Write the corrected narration in Hindi Devanagari script.",
            "ur": "Write the corrected narration in Urdu script.",
            "roman": "Write the corrected narration in Roman Urdu/Hindi."
        }

        if target_script not in script_instructions:
            raise ValueError("Unsupported target script.")

        prompt = f"""
You are an expert Urdu, Hindi and Islamic historical transcription editor.

Your task is to clean the supplied speech-to-text transcription.

TARGET SCRIPT:
{script_instructions[target_script]}

STRICT RULES:
1. Correct obvious speech recognition errors.
2. Correct spelling of historical names when the intended name
   is clear from context.
3. Pay special attention to Islamic historical names and places.
4. Preserve the original meaning, sequence and narration style.
5. Add natural punctuation and paragraph breaks.
6. Do not summarize, shorten or expand the narration.
7. Do not invent historical events, quotations or facts.
8. If a name or phrase is ambiguous, preserve it as closely
   as possible instead of guessing.
9. Do not add explanations, headings or commentary.
10. Return only the cleaned narration.

TRANSCRIPTION:
{text}
"""

        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.1,
            max_completion_tokens=8192
        )

        cleaned_text = response.choices[0].message.content

        if not cleaned_text:
            raise ValueError("AI returned an empty correction.")

        return cleaned_text.strip()
