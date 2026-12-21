import math
import json
from uuid import UUID
from pathlib import Path
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.app.services.video_editor_service import (
    VideoEditorService
)


router = APIRouter(
    prefix="/api/projects",
    tags=["Video Editor"]
)

STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"
AUDIO_DIR = STORAGE_DIR / "audio"


class TimelineScene(BaseModel):
    id: str
    scene_number: int = Field(ge=1)
    title: str
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    duration: float = Field(gt=0)
    visual_id: str | None = None
    image_url: str | None = None
    video_id: str | None = None
    video_url: str | None = None

    motion: Literal[
        "none",
        "zoom-in",
        "zoom-out",
        "pan-left",
        "pan-right"
    ] = "none"

    transition: Literal[
        "cut",
        "fade",
        "dissolve"
    ] = "cut"

    transition_duration: float = Field(
        default=0.5, ge=0, le=3
    )


class SubtitleItem(BaseModel):
    id: str
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    text: str


class VideoSettings(BaseModel):

    aspect_ratio: Literal[
        "16:9", "9:16", "1:1"
    ] = "16:9"

    resolution: Literal[
        "480p", "720p", "1080p"
    ] = "720p"

    fps: Literal[24, 25, 30, 60] = 30

    audio_volume: int = Field(
        default=100, ge=0, le=100
    )

    background_color: str = Field(
        default="#000000",
        pattern=r"^#[0-9a-fA-F]{6}$"
    )

    subtitles_enabled: bool = True

    subtitle_font: str = "Arial"

    subtitle_size: int = Field(
        default=36, ge=12, le=120
    )

    subtitle_color: str = Field(
        default="#FFFFFF",
        pattern=r"^#[0-9a-fA-F]{6}$"
    )

    subtitle_position: Literal[
        "top", "center", "bottom"
    ] = "bottom"

    subtitle_outline: bool = True


class SaveTimelineRequest(BaseModel):
    duration: float = Field(ge=0)
    scenes: list[TimelineScene]
    subtitles: list[SubtitleItem] = Field(
        default_factory=list
    )
    settings: VideoSettings = Field(
        default_factory=VideoSettings
    )


def find_project(projects, project_id):

    project = next(
        (
            item for item in projects
            if item.get("id") == project_id
        ),
        None
    )

    if project is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    return project


@router.get("/{project_id}/editor/status")
def editor_status(project_id: str):

    from backend.app.main import read_projects

    project = find_project(
        read_projects(), project_id
    )

    return {
        "success": True,
        "dependencies": (
            VideoEditorService.check_dependencies()
        ),
        "has_audio": bool(project.get("audio_file")),
        "has_storyboard": bool(
            (project.get("storyboard") or {}).get("scenes")
        ),
        "has_visuals": bool(project.get("visuals")),
        "has_saved_timeline": bool(
            project.get("video_editor")
        ),
    }


@router.get("/{project_id}/editor")
def get_editor(project_id: str):

    from backend.app.main import read_projects

    project = find_project(
        read_projects(), project_id
    )

    editor = project.get("video_editor")

    if not editor:
        editor = VideoEditorService.build_timeline(
            project
        )

    return {
        "success": True,
        "editor": editor,
    }


@router.post("/{project_id}/editor/import")
def import_timeline(project_id: str):

    from backend.app.main import (
        read_projects, save_projects
    )

    projects = read_projects()

    project = find_project(projects, project_id)

    editor = VideoEditorService.build_timeline(project)

    if not editor["scenes"]:
        raise HTTPException(
            status_code=400,
            detail="Generate a storyboard first"
        )

    editor["updated_at"] = (
        datetime.now(timezone.utc).isoformat()
    )

    project["video_editor"] = editor

    save_projects(projects)

    return {
        "success": True,
        "message": "Timeline imported successfully",
        "editor": editor,
    }


@router.put("/{project_id}/editor")
def save_editor(
    project_id: str,
    request: SaveTimelineRequest
):

    from backend.app.main import (
        read_projects, save_projects
    )

    projects = read_projects()
    project = find_project(projects, project_id)

    editor = request.model_dump()

    visuals = {
        visual["id"]: visual
        for visual in project.get("visuals") or []
    }

    current_time = 0.0

    for scene in editor["scenes"]:

        duration = scene["duration"]

        if not math.isfinite(duration) or duration <= 0:
            raise HTTPException(
                status_code=400,
                detail="Invalid scene duration"
            )

        visual_id = scene.get("visual_id")

        if visual_id:

            visual = visuals.get(visual_id)

            if (
                visual is None
                or visual.get("scene_number")
                != scene["scene_number"]
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Invalid scene image"
                )

            scene["image_url"] = visual.get("image_url")

        else:
            scene["image_url"] = None

        video_id = scene.get("video_id")

        if video_id:
            try:
                video_id = str(UUID(video_id))
            except ValueError:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid video ID"
                )

            video_dir = STORAGE_DIR / "ai_videos"
            category = "generated"

            if not (video_dir / f"{video_id}.mp4").is_file():
                video_dir = STORAGE_DIR / "motion"
                category = "motion"

            video_path = video_dir / f"{video_id}.mp4"
            metadata_path = video_dir / f"{video_id}.json"

            if not video_path.is_file() or not metadata_path.is_file():
                raise HTTPException(
                    status_code=400,
                    detail="Selected video is missing"
                )

            metadata = json.loads(
                metadata_path.read_text(encoding="utf-8")
            )

            if metadata.get("project_id") not in (None, project_id):
                raise HTTPException(
                    status_code=400,
                    detail="Video belongs to another project"
                )

            scene["video_id"] = video_id
            scene["video_url"] = (
                f"/api/ai-video/{category}/{video_id}/video"
            )
        else:
            scene["video_url"] = None

        scene["start"] = round(current_time, 3)

        current_time += duration

        scene["end"] = round(current_time, 3)

    for subtitle in editor["subtitles"]:

        if (
            not math.isfinite(subtitle["start"])
            or not math.isfinite(subtitle["end"])
            or subtitle["end"] <= subtitle["start"]
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid subtitle timing"
            )

    editor["duration"] = round(current_time, 3)

    editor["updated_at"] = (
        datetime.now(timezone.utc).isoformat()
    )

    project["video_editor"] = editor

    save_projects(projects)

    return {
        "success": True,
        "message": "Video editor saved successfully",
        "editor": editor,
    }


@router.get("/{project_id}/editor/audio")
def get_editor_audio(project_id: str):

    from backend.app.main import read_projects

    project = find_project(
        read_projects(), project_id
    )

    audio = project.get("audio_file") or {}
    filename = audio.get("filename")

    if not filename:
        raise HTTPException(
            status_code=404,
            detail="Audio not found"
        )

    path = AUDIO_DIR / Path(filename).name

    if not path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Audio file missing"
        )

    return FileResponse(path)