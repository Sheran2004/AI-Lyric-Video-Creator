import math
from uuid import UUID
import shutil
import subprocess
import tempfile
from pathlib import Path

from backend.app.services.video_editor_service import (
    VideoEditorService
)


class VideoRenderService:

    STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"

    EXPORT_DIR = STORAGE_DIR / "exports"
    AUDIO_DIR = STORAGE_DIR / "audio"
    VISUALS_DIR = STORAGE_DIR / "visuals"

    @staticmethod
    def run_ffmpeg(arguments, cwd=None):

        command = [
            "ffmpeg",
            "-hide_banner",
            "-loglevel", "error",
            "-nostdin",
            "-y",
            *arguments
        ]

        result = subprocess.run(
            command,
            cwd=cwd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=getattr(
                subprocess,
                "CREATE_NO_WINDOW",
                0
            )
        )

        if result.returncode != 0:
            raise RuntimeError(
                result.stderr[-3000:]
                or "FFmpeg rendering failed"
            )

    @staticmethod
    def subtitle_time(seconds):

        centiseconds = max(
            0, round(float(seconds) * 100)
        )

        hours, remainder = divmod(
            centiseconds, 360000
        )

        minutes, remainder = divmod(
            remainder, 6000
        )

        secs, cs = divmod(remainder, 100)

        return (
            f"{hours}:{minutes:02}:"
            f"{secs:02}.{cs:02}"
        )

    @staticmethod
    def ass_color(color):

        color = color.lstrip("#")

        red = color[0:2]
        green = color[2:4]
        blue = color[4:6]

        return f"&H00{blue}{green}{red}"

    @classmethod
    def create_subtitles(
        cls,
        subtitles,
        settings,
        width,
        height,
        destination
    ):

        font = settings.get(
            "subtitle_font", "Arial"
        )

        font = (
            font.replace(",", "")
            .replace("\n", "")
            .replace("\r", "")
        )

        font_size = settings.get(
            "subtitle_size", 36
        )

        color = cls.ass_color(
            settings.get(
                "subtitle_color", "#FFFFFF"
            )
        )

        alignment = {
            "bottom": 2,
            "center": 5,
            "top": 8
        }.get(
            settings.get("subtitle_position"),
            2
        )

        outline = (
            2 if settings.get(
                "subtitle_outline", True
            ) else 0
        )

        lines = [
            "[Script Info]",
            "ScriptType: v4.00+",
            f"PlayResX: {width}",
            f"PlayResY: {height}",
            "WrapStyle: 0",
            "ScaledBorderAndShadow: yes",
            "",
            "[V4+ Styles]",
            (
                "Format: Name, Fontname, Fontsize, "
                "PrimaryColour, SecondaryColour, "
                "OutlineColour, BackColour, Bold, "
                "Italic, Underline, StrikeOut, "
                "ScaleX, ScaleY, Spacing, Angle, "
                "BorderStyle, Outline, Shadow, "
                "Alignment, MarginL, MarginR, "
                "MarginV, Encoding"
            ),
            (
                f"Style: Default,{font},{font_size},"
                f"{color},&H000000FF,&H00000000,"
                f"&H80000000,-1,0,0,0,100,100,"
                f"0,0,1,{outline},0,{alignment},"
                f"35,35,40,1"
            ),
            "",
            "[Events]",
            (
                "Format: Layer, Start, End, Style, "
                "Name, MarginL, MarginR, MarginV, "
                "Effect, Text"
            )
        ]

        for subtitle in subtitles:

            start = float(subtitle["start"])
            end = float(subtitle["end"])

            if end <= start:
                continue

            text = str(
                subtitle.get("text", "")
            ).strip()

            text = (
                text.replace("\\", "＼")
                .replace("{", "｛")
                .replace("}", "｝")
                .replace("\r", "")
                .replace("\n", "\\N")
            )

            if not text:
                continue

            lines.append(
                "Dialogue: 0,"
                f"{cls.subtitle_time(start)},"
                f"{cls.subtitle_time(end)},"
                f"Default,,0,0,0,,{text}"
            )

        destination.write_text(
            "\n".join(lines),
            encoding="utf-8-sig"
        )

    @classmethod
    def render_scene(
        cls,
        image_path,
        scene,
        settings,
        width,
        height,
        output,
        frames
    ):

        fps = int(settings.get("fps", 30))

        duration = frames / fps

        motion = scene.get("motion", "none")

        background = settings.get(
            "background_color", "#000000"
        ).replace("#", "0x")

        filters = []

        video_id = scene.get("video_id")
        video_path = None

        if video_id:
            video_id = str(UUID(video_id))

            for folder in ("ai_videos", "motion"):
                candidate = (
                    cls.STORAGE_DIR / folder / f"{video_id}.mp4"
                )

                if candidate.is_file():
                    video_path = candidate
                    break

            if video_path is None:
                raise ValueError("Selected AI video is missing")

        if video_path:
            inputs = [
                "-stream_loop", "-1",
                "-i", str(video_path)
            ]

            filters.extend([
                f"fps={fps}",
                (
                    f"scale={width}:{height}:"
                    "force_original_aspect_ratio=decrease:"
                    "force_divisible_by=2"
                ),
                (
                    f"pad={width}:{height}:"
                    f"(ow-iw)/2:(oh-ih)/2:{background}"
                )
            ])

        elif image_path and image_path.is_file():

            if motion == "none":

                inputs = [
                    "-loop", "1",
                    "-framerate", str(fps),
                    "-i", str(image_path)
                ]

                filters.append(
                    f"scale={width}:{height}:"
                    "force_original_aspect_ratio=decrease"
                )

                filters.append(
                    f"pad={width}:{height}:"
                    f"(ow-iw)/2:(oh-ih)/2:{background}"
                )

            else:

                inputs = [
                    "-i", str(image_path)
                ]

                filters.extend([
                    (
                        f"scale={width * 2}:{height * 2}:"
                        "force_original_aspect_ratio=increase"
                    ),
                    f"crop={width * 2}:{height * 2}"
                ])

                denominator = max(1, frames - 1)

                zoom = "1.15"
                x = "iw/2-iw/zoom/2"
                y = "ih/2-ih/zoom/2"

                if motion == "zoom-in":
                    zoom = (
                        f"1+0.18*on/{denominator}"
                    )

                elif motion == "zoom-out":
                    zoom = (
                        f"1.18-0.18*on/{denominator}"
                    )

                elif motion == "pan-left":
                    x = (
                        f"(iw-iw/zoom)*"
                        f"(1-on/{denominator})"
                    )

                elif motion == "pan-right":
                    x = (
                        f"(iw-iw/zoom)*"
                        f"on/{denominator}"
                    )

                filters.append(
                    f"zoompan=z='{zoom}':"
                    f"x='{x}':y='{y}':"
                    f"d={frames}:"
                    f"s={width}x{height}:fps={fps}"
                )

        else:

            inputs = [
                "-f", "lavfi",
                "-i",
                (
                    f"color=c={background}:"
                    f"s={width}x{height}:r={fps}"
                )
            ]

        transition = scene.get(
            "transition", "cut"
        )

        transition_duration = min(
            float(
                scene.get(
                    "transition_duration", 0.5
                )
            ),
            duration / 2
        )

        if (
            transition == "fade"
            and transition_duration > 0
        ):

            filters.extend([
                (
                    "fade=t=in:st=0:"
                    f"d={transition_duration}"
                ),
                (
                    "fade=t=out:"
                    f"st={duration - transition_duration}:"
                    f"d={transition_duration}"
                )
            ])

        filters.extend([
            "setsar=1",
            "format=yuv420p"
        ])

        cls.run_ffmpeg([
            "-filter_threads", "2",
            *inputs,
            "-vf", ",".join(filters),
            "-frames:v", str(frames),
            "-r", str(fps),
            "-an",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "23",
            "-threads", "2",
            "-pix_fmt", "yuv420p",
            str(output)
        ])

    @classmethod
    def render(
        cls,
        project,
        editor,
        export_id,
        progress_callback
    ):

        cls.EXPORT_DIR.mkdir(
            parents=True, exist_ok=True
        )

        settings = editor["settings"]
        scenes = editor.get("scenes") or []

        if not scenes:
            raise ValueError(
                "No scenes available to render"
            )

        width, height = (
            VideoEditorService.get_resolution(
                settings["aspect_ratio"],
                settings["resolution"]
            )
        )

        fps = int(settings.get("fps", 30))

        audio = project.get("audio_file") or {}

        audio_path = cls.AUDIO_DIR / Path(
            audio.get("filename") or ""
        ).name

        if not audio_path.is_file():
            raise ValueError(
                "Project audio file not found"
            )

        visuals = {
            visual["id"]: visual
            for visual in project.get("visuals") or []
        }

        destination = (
            cls.EXPORT_DIR / f"{export_id}.mp4"
        )

        progress_callback(
            2, "Preparing video render"
        )

        try:

            with tempfile.TemporaryDirectory(
                prefix="lyric_render_"
            ) as temporary:

                workdir = Path(temporary)

                clip_names = []
                cumulative_duration = 0.0
                previous_frames = 0

                for index, scene in enumerate(scenes):

                    duration = float(
                        scene["duration"]
                    )

                    if (
                        not math.isfinite(duration)
                        or duration <= 0
                    ):
                        raise ValueError(
                            "Invalid scene duration"
                        )

                    cumulative_duration += duration

                    target_frames = round(
                        cumulative_duration * fps
                    )

                    frames = max(
                        1,
                        target_frames - previous_frames
                    )

                    previous_frames += frames

                    visual = visuals.get(
                        scene.get("visual_id")
                    )

                    image_path = None

                    if visual:

                        filename = Path(
                            visual["filename"]
                        ).name

                        image_path = (
                            cls.VISUALS_DIR
                            / project["id"]
                            / filename
                        )

                    clip_name = (
                        f"scene_{index + 1:04}.mp4"
                    )

                    progress_callback(
                        5 + round(
                            index / len(scenes) * 70
                        ),
                        (
                            f"Rendering scene "
                            f"{index + 1}/{len(scenes)}"
                        )
                    )

                    cls.render_scene(
                        image_path,
                        scene,
                        settings,
                        width,
                        height,
                        workdir / clip_name,
                        frames
                    )

                    clip_names.append(clip_name)

                concat_file = workdir / "concat.txt"

                concat_file.write_text(
                    "\n".join(
                        f"file '{name}'"
                        for name in clip_names
                    ),
                    encoding="utf-8"
                )

                progress_callback(
                    78, "Combining scenes"
                )

                cls.run_ffmpeg([
                    "-f", "concat",
                    "-safe", "0",
                    "-i", "concat.txt",
                    "-c", "copy",
                    "combined.mp4"
                ], cwd=workdir)

                arguments = [
                    "-filter_threads", "2",
                    "-i", "combined.mp4",
                    "-i", str(audio_path),
                    "-map", "0:v:0",
                    "-map", "1:a:0"
                ]

                if (
                    settings.get(
                        "subtitles_enabled", True
                    )
                    and editor.get("subtitles")
                ):

                    progress_callback(
                        85, "Rendering subtitles"
                    )

                    cls.create_subtitles(
                        editor["subtitles"],
                        settings,
                        width,
                        height,
                        workdir / "subtitles.ass"
                    )

                    arguments.extend([
                        "-vf", "ass=subtitles.ass",
                        "-c:v", "libx264",
                        "-preset", "veryfast",
                        "-crf", "23",
                        "-threads", "2",
                        "-pix_fmt", "yuv420p"
                    ])

                else:

                    arguments.extend([
                        "-c:v", "copy"
                    ])

                volume = (
                    settings.get("audio_volume", 100)
                    / 100
                )

                arguments.extend([
                    "-af", f"volume={volume},apad",
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-shortest",
                    "-movflags", "+faststart",
                    str(destination)
                ])

                progress_callback(
                    90, "Finalizing MP4"
                )

                cls.run_ffmpeg(
                    arguments,
                    cwd=workdir
                )

            return {
                "filename": destination.name,
                "size": destination.stat().st_size,
                "width": width,
                "height": height,
                "duration": previous_frames / fps,
                "fps": fps
            }

        except Exception:

            destination.unlink(missing_ok=True)

            raise