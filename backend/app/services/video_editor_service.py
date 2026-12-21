from pathlib import Path
import shutil
import math


class VideoEditorService:

    STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"
    VIDEO_DIR = STORAGE_DIR / "videos"

    RESOLUTIONS = {
        "16:9": {
            "480p": (854, 480),
            "720p": (1280, 720),
            "1080p": (1920, 1080),
        },
        "9:16": {
            "480p": (480, 854),
            "720p": (720, 1280),
            "1080p": (1080, 1920),
        },
        "1:1": {
            "480p": (480, 480),
            "720p": (720, 720),
            "1080p": (1080, 1080),
        },
    }

    @classmethod
    def check_dependencies(cls):
        return {
            "ffmpeg": shutil.which("ffmpeg") is not None,
            "ffprobe": shutil.which("ffprobe") is not None,
        }

    @classmethod
    def build_timeline(cls, project):

        storyboard = project.get("storyboard") or {}
        scenes = storyboard.get("scenes") or []

        visuals = project.get("visuals") or []
        selected = project.get("selected_visuals") or {}

        analysis = project.get("analysis") or {}
        transcription = project.get("transcription") or {}

        duration = float(
            analysis.get("duration_seconds")
            or transcription.get("duration")
            or 0
        )

        timeline = []

        durations = []

        for scene in scenes:
            try:
                value = float(scene.get("duration") or 5)

                if not math.isfinite(value) or value <= 0:
                    value = 5

            except (TypeError, ValueError):
                value = 5

            durations.append(value)

        total_scene_duration = sum(durations)

        if duration <= 0:
            duration = total_scene_duration

        current_time = 0.0

        for index, scene in enumerate(scenes):

            scene_number = scene.get(
                "scene_number", index + 1
            )

            scene_visuals = [
                visual for visual in visuals
                if visual.get("scene_number") == scene_number
            ]

            preferred_id = selected.get(str(scene_number))

            preferred = next(
                (
                    visual for visual in scene_visuals
                    if visual.get("id") == preferred_id
                ),
                None
            )

            if preferred is None and scene_visuals:
                preferred = scene_visuals[-1]

            scene_duration = (
                durations[index]
                / total_scene_duration
                * duration
            )

            end_time = current_time + scene_duration

            timeline.append({
                "id": f"scene-{scene_number}",
                "scene_number": scene_number,
                "title": scene.get(
                    "title", f"Scene {scene_number}"
                ),
                "start": round(current_time, 3),
                "end": round(end_time, 3),
                "duration": round(scene_duration, 3),
                "visual_id": (
                    preferred.get("id")
                    if preferred else None
                ),
                "image_url": (
                    preferred.get("image_url")
                    if preferred else None
                ),
                "motion": "none",
                "transition": "cut",
                "transition_duration": 0.5,
            })

            current_time = end_time

        subtitles = []

        for index, segment in enumerate(
            transcription.get("segments") or []
        ):
            text = str(segment.get("text") or "").strip()

            if not text:
                continue

            start = float(segment.get("start") or 0)
            end = float(segment.get("end") or start)

            if end <= start:
                continue

            subtitles.append({
                "id": f"subtitle-{index + 1}",
                "start": round(start, 3),
                "end": round(end, 3),
                "text": text,
            })

        return {
            "duration": round(duration, 3),
            "scenes": timeline,
            "subtitles": subtitles,
            "settings": {
                "aspect_ratio": "16:9",
                "resolution": "720p",
                "fps": 30,
                "audio_volume": 100,
                "background_color": "#000000",
                "subtitles_enabled": True,
                "subtitle_font": "Arial",
                "subtitle_size": 36,
                "subtitle_color": "#FFFFFF",
                "subtitle_position": "bottom",
                "subtitle_outline": True,
            }
        }

    @classmethod
    def get_resolution(cls, aspect_ratio, resolution):
        return cls.RESOLUTIONS[aspect_ratio][resolution]