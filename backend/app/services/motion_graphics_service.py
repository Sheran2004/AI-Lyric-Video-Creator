import os
import json
import math
import random
import subprocess
import tempfile
import uuid
from pathlib import Path

from dotenv import load_dotenv
from groq import Groq
from PIL import Image, ImageDraw, ImageFont

load_dotenv()


class MotionGraphicsService:

    STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"
    OUTPUT_DIR = STORAGE_DIR / "motion"

    DIMENSIONS = {
        "16:9": (854, 480),
        "9:16": (480, 854),
        "1:1": (480, 480)
    }

    @staticmethod
    def parse_color(value, default):

        try:
            value = str(value).lstrip("#")

            if len(value) != 6:
                return default

            return tuple(
                int(value[i:i + 2], 16)
                for i in (0, 2, 4)
            )

        except ValueError:
            return default

    @classmethod
    def understand_prompt(cls, prompt, title):

        client = Groq(
            api_key=os.getenv("GROQ_API_KEY")
        )

        response = client.chat.completions.create(
            model=os.getenv(
                "GROQ_TEXT_MODEL",
                "openai/gpt-oss-120b"
            ),
            messages=[
                {
                    "role": "system",
                    "content": """
You are a motion graphics designer.

Convert the user's request into a JSON object.

Return only these fields:

{
  "title": "short display title",
  "subtitle": "optional subtitle",
  "background": "#080B16",
  "accent": "#D4AF37",
  "text_color": "#FFFFFF",
  "animation": "particles"
}

Allowed animation values:
particles, waves, neon, minimal, stars.

Preserve the requested language.
Keep display text short.
Use valid six-digit hexadecimal colors.
Do not return code or markdown.
"""
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            response_format={
                "type": "json_object"
            },
            temperature=0.4
        )

        config = json.loads(
            response.choices[0].message.content
        )

        if title.strip():
            config["title"] = title.strip()

        return config

    @staticmethod
    def load_font(size, text):

        fonts = Path("C:/Windows/Fonts")

        unicode_text = any(
            ord(character) > 127
            for character in text
        )

        candidates = (
            ["Nirmala.ttc", "arial.ttf"]
            if unicode_text
            else ["arialbd.ttf", "arial.ttf"]
        )

        for filename in candidates:

            path = fonts / filename

            if path.exists():
                return ImageFont.truetype(
                    str(path), size
                )

        return ImageFont.load_default()

    @classmethod
    def fit_font(cls, draw, text, size, max_width):

        while size > 12:

            font = cls.load_font(size, text)

            if draw.textlength(
                text, font=font
            ) <= max_width:

                return font

            size -= 2

        return cls.load_font(12, text)

    @classmethod
    def generate(
        cls,
        prompt,
        title="",
        aspect_ratio="16:9",
        duration=5
    ):

        cls.OUTPUT_DIR.mkdir(
            parents=True,
            exist_ok=True
        )

        config = cls.understand_prompt(
            prompt, title
        )

        width, height = cls.DIMENSIONS[
            aspect_ratio
        ]

        fps = 24
        total_frames = duration * fps

        background = cls.parse_color(
            config.get("background"),
            (8, 11, 22)
        )

        accent = cls.parse_color(
            config.get("accent"),
            (212, 175, 55)
        )

        text_color = cls.parse_color(
            config.get("text_color"),
            (255, 255, 255)
        )

        animation = config.get(
            "animation", "particles"
        )

        title = str(
            config.get("title") or "Motion Studio"
        )[:100].replace("\n", " ")

        subtitle = str(
            config.get("subtitle") or ""
        )[:150].replace("\n", " ")

        video_id = str(uuid.uuid4())

        destination = (
            cls.OUTPUT_DIR / f"{video_id}.mp4"
        )

        rng = random.Random(42)

        particles = [
            (
                rng.uniform(0, width),
                rng.uniform(0, height),
                rng.uniform(10, 65),
                rng.uniform(1, 4),
                rng.uniform(0, math.pi * 2)
            )
            for _ in range(85)
        ]

        base = Image.new(
            "RGB",
            (width, height),
            background
        )

        draw = ImageDraw.Draw(base)

        title_font = cls.fit_font(
            draw,
            title,
            int(min(width, height) * 0.12),
            width * 0.86
        )

        subtitle_font = cls.fit_font(
            draw,
            subtitle,
            int(min(width, height) * 0.045),
            width * 0.85
        )

        command = [
            "ffmpeg",
            "-hide_banner",
            "-loglevel", "error",
            "-y",
            "-f", "rawvideo",
            "-pix_fmt", "rgb24",
            "-s", f"{width}x{height}",
            "-r", str(fps),
            "-i", "pipe:0",
            "-an",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "23",
            "-threads", "2",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(destination)
        ]

        try:

            with tempfile.TemporaryFile() as log:

                process = subprocess.Popen(
                    command,
                    stdin=subprocess.PIPE,
                    stdout=subprocess.DEVNULL,
                    stderr=log,
                    creationflags=getattr(
                        subprocess,
                        "CREATE_NO_WINDOW",
                        0
                    )
                )

                try:

                    for frame in range(total_frames):

                        t = frame / fps

                        image = base.copy()
                        draw = ImageDraw.Draw(image)

                        if animation in (
                            "particles", "stars"
                        ):

                            for x, y, speed, size, phase in particles:

                                px = (
                                    x + math.sin(t + phase) * 25
                                ) % width

                                py = (
                                    y - t * speed
                                ) % height

                                brightness = (
                                    0.45 + 0.4 *
                                    math.sin(t * 2 + phase)
                                )

                                color = tuple(
                                    int(
                                        background[i] +
                                        (accent[i] - background[i])
                                        * brightness
                                    )
                                    for i in range(3)
                                )

                                draw.ellipse(
                                    (
                                        px - size,
                                        py - size,
                                        px + size,
                                        py + size
                                    ),
                                    fill=color
                                )

                        elif animation == "waves":

                            for line in range(8):

                                points = []

                                for x in range(0, width + 10, 10):

                                    y = (
                                        height * 0.7
                                        + line * 12
                                        + math.sin(
                                            x / 70 + t * 2 + line
                                        ) * 25
                                    )

                                    points.append((x, y))

                                draw.line(
                                    points,
                                    fill=accent,
                                    width=2
                                )

                        elif animation == "neon":

                            for index in range(5):

                                radius = (
                                    min(width, height) *
                                    (0.15 + index * 0.08)
                                )

                                radius += (
                                    math.sin(t * 2 + index) * 12
                                )

                                cx = width / 2
                                cy = height / 2

                                draw.ellipse(
                                    (
                                        cx - radius,
                                        cy - radius,
                                        cx + radius,
                                        cy + radius
                                    ),
                                    outline=accent,
                                    width=2
                                )

                        else:

                            line_width = (
                                width * 0.35 *
                                min(1, t / 1.5)
                            )

                            draw.line(
                                (
                                    width / 2 - line_width / 2,
                                    height * 0.65,
                                    width / 2 + line_width / 2,
                                    height * 0.65
                                ),
                                fill=accent,
                                width=3
                            )

                        opacity = max(
                            0,
                            min(
                                1,
                                t / 0.7,
                                (duration - t) / 0.7
                            )
                        )

                        color = tuple(
                            int(
                                background[i] +
                                (text_color[i] - background[i])
                                * opacity
                            )
                            for i in range(3)
                        )

                        offset = (
                            30 * (1 - min(1, t / 0.8))
                        )

                        draw.text(
                            (
                                width / 2,
                                height * 0.45 + offset
                            ),
                            title,
                            font=title_font,
                            fill=color,
                            anchor="mm"
                        )

                        if subtitle:

                            draw.text(
                                (
                                    width / 2,
                                    height * 0.58 + offset
                                ),
                                subtitle,
                                font=subtitle_font,
                                fill=color,
                                anchor="mm"
                            )

                        process.stdin.write(
                            image.tobytes()
                        )

                    process.stdin.close()

                    return_code = process.wait()

                    if return_code != 0:

                        log.seek(0)

                        raise RuntimeError(
                            log.read().decode(
                                "utf-8",
                                errors="replace"
                            )
                        )

                finally:

                    if process.poll() is None:

                        process.kill()
                        process.wait()

        except Exception:

            destination.unlink(missing_ok=True)
            raise

        return {
            "id": video_id,
            "filename": destination.name,
            "prompt": prompt,
            "title": title,
            "animation": animation,
            "duration": duration,
            "width": width,
            "height": height,
            "fps": fps,
            "size": destination.stat().st_size,
            "video_url": (
                f"/api/ai-video/motion/{video_id}/video"
            )
        }