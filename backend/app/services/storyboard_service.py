import os
import json
import re

from dotenv import load_dotenv
from groq import Groq

load_dotenv()


class StoryboardService:
    def __init__(self):
        api_key = os.getenv("GROQ_API_KEY")

        if not api_key:
            raise ValueError("GROQ_API_KEY is missing from .env")

        self.client = Groq(api_key=api_key)
        self.model = os.getenv(
            "GROQ_TEXT_MODEL",
            "openai/gpt-oss-120b"
        )

    def generate_storyboard(
        self,
        lyrics: str,
        style: str = "Cinematic",
        scene_count: int = 8,
        duration: float = 180
    ):
        if not lyrics or not lyrics.strip():
            raise ValueError("Lyrics are required.")

        scene_count = max(2, min(scene_count, 20))

        prompt = f"""
You are a professional music video director and cinematic storyboard artist.

Create a detailed visual storyboard for a music video.

LYRICS:
{lyrics}

VISUAL STYLE:
{style}

TOTAL VIDEO DURATION:
{duration} seconds

NUMBER OF SCENES:
{scene_count}

REQUIREMENTS:
1. Follow the emotion and progression of the lyrics.
2. Create a connected visual story, not unrelated random scenes.
3. Distribute scene durations across the total video duration.
4. Every scene must have a distinct visual purpose.
5. Include detailed image generation prompts.
6. Describe camera movement and framing.
7. Keep characters and locations visually consistent.
8. Avoid text, subtitles, watermarks and logos inside generated visuals.
9. Do not invent lyrics or claim that visuals represent literal historical facts.
10. Return valid JSON only. No Markdown or explanations.

Return this exact JSON structure:

{{
  "title": "Music video title",
  "concept": "Short overall visual concept",
  "visual_style": "{style}",
  "scenes": [
    {{
      "scene_number": 1,
      "title": "Scene title",
      "duration": 15,
      "visual_description": "Detailed description of what appears on screen",
      "camera_direction": "Camera angle and movement",
      "mood": "Emotional atmosphere",
      "image_prompt": "Detailed standalone image generation prompt",
      "transition": "Transition to the next scene"
    }}
  ]
}}
"""

        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.7,
            max_completion_tokens=8192
        )

        content = response.choices[0].message.content

        if not content:
            raise ValueError("AI returned an empty storyboard.")

        content = content.strip()

        # Remove Markdown code fences if present.
        content = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            content,
            flags=re.IGNORECASE
        )

        try:
            storyboard = json.loads(content)
        except json.JSONDecodeError as error:
            raise ValueError(
                f"AI returned invalid storyboard JSON: {error}"
            )

        scenes = storyboard.get("scenes")

        if not isinstance(scenes, list) or not scenes:
            raise ValueError("AI did not generate any scenes.")

        storyboard["scenes"] = scenes[:scene_count]

        return storyboard