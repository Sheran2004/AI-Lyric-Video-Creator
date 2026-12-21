import json
import uuid

from typing import Literal, Optional
from threading import Lock

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.app.services.motion_graphics_service import (
    MotionGraphicsService
)

from backend.app.services.comfyui_service import (
    ComfyUIService
)

from backend.app.services.ai_video_service import (
    AIVideoService
)

from fastapi import UploadFile, File, Form
from pathlib import Path


router = APIRouter(
    prefix="/api/ai-video",
    tags=["AI Video Studio"]
)

MOTION_DIR = MotionGraphicsService.OUTPUT_DIR
AI_VIDEO_DIR = AIVideoService.OUTPUT_DIR

MOTION_DIR.mkdir(parents=True, exist_ok=True)
AI_VIDEO_DIR.mkdir(parents=True, exist_ok=True)

generation_lock = Lock()


# =====================================
# REQUEST MODELS
# =====================================

class MotionRequest(BaseModel):

    prompt: str = Field(
        min_length=3,
        max_length=2000
    )

    title: str = Field(
        default="",
        max_length=100
    )

    aspect_ratio: Literal[
        "16:9", "9:16", "1:1"
    ] = "16:9"

    duration: int = Field(
        default=5,
        ge=3,
        le=15
    )


class TextVideoRequest(BaseModel):

    prompt: str = Field(
        min_length=3,
        max_length=2000
    )

    negative_prompt: str = Field(
        default="",
        max_length=2000
    )

    aspect_ratio: Literal[
        "16:9", "9:16", "1:1"
    ] = "1:1"

    duration: Literal[1, 2] = 1

    fps: Literal[4, 8] = 8

    steps: int = Field(
        default=10,
        ge=5,
        le=20
    )

    seed: Optional[int] = Field(
        default=None,
        ge=0,
        le=4294967295
    )


# =====================================
# COMMON HELPERS
# =====================================

def acquire_generation_lock():

    if not generation_lock.acquire(
        blocking=False
    ):

        raise HTTPException(
            status_code=409,
            detail="Another video is generating. Please wait."
        )


def read_video_library(directory):

    videos = []

    for path in directory.glob("*.json"):

        try:

            video = json.loads(
                path.read_text(encoding="utf-8")
            )

            video_id = str(uuid.UUID(video["id"]))

            video_path = directory / f"{video_id}.mp4"

            if video_path.is_file():

                videos.append(video)

        except (
            ValueError,
            OSError,
            KeyError,
            TypeError
        ):

            continue

    return sorted(
        videos,
        key=lambda video: video.get("created_at", ""),
        reverse=True
    )


def get_video_path(directory, video_id):

    path = directory / f"{video_id}.mp4"

    if not path.is_file():

        raise HTTPException(
            status_code=404,
            detail="Video not found."
        )

    return path


def remove_video(directory, video_id):

    path = get_video_path(
        directory,
        video_id
    )

    path.unlink()

    (
        directory / f"{video_id}.json"
    ).unlink(missing_ok=True)

    return {
        "success": True,
        "message": "Video deleted."
    }


# =====================================
# STUDIO STATUS
# =====================================

@router.get("/status")
def studio_status():

    comfy = ComfyUIService()

    ai_status = AIVideoService().check_status()

    return {
        "success": True,
        "motion_graphics": True,
        "comfyui": comfy.check_connection(),
        "animatediff": ai_status,
        "text_to_video": ai_status.get(
            "ready", False
        ),
        "image_to_video": ai_status.get("ready", False),
        "storyboard_to_video": ai_status.get("ready", False),
        "generating": generation_lock.locked(),
        "low_memory_mode": True,
        "limits": {
            "max_frames": 8,
            "fps_options": [4, 8],
            "duration_options": [1, 2],
            "min_steps": 5,
            "max_steps": 20
        }
    }


# =====================================
# TEXT TO MOTION
# =====================================

@router.post("/motion/generate")
def generate_motion(request: MotionRequest):

    acquire_generation_lock()

    try:

        video = MotionGraphicsService.generate(
            prompt=request.prompt,
            title=request.title,
            aspect_ratio=request.aspect_ratio,
            duration=request.duration
        )

        video["mode"] = "text-to-motion"

        metadata = (
            MOTION_DIR / f"{video['id']}.json"
        )

        metadata.write_text(
            json.dumps(
                video,
                ensure_ascii=False,
                indent=2
            ),
            encoding="utf-8"
        )

        return {
            "success": True,
            "video": video
        }

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

    finally:

        generation_lock.release()


@router.get("/motion")
def list_motion():

    return {
        "success": True,
        "videos": read_video_library(
            MOTION_DIR
        )
    }


@router.get("/motion/{video_id}/video")
def preview_motion(video_id: uuid.UUID):

    return FileResponse(
        get_video_path(
            MOTION_DIR,
            video_id
        ),
        media_type="video/mp4"
    )


@router.get("/motion/{video_id}/download")
def download_motion(video_id: uuid.UUID):

    return FileResponse(
        get_video_path(
            MOTION_DIR,
            video_id
        ),
        media_type="video/mp4",
        filename=f"Motion-{video_id}.mp4"
    )


@router.delete("/motion/{video_id}")
def delete_motion(video_id: uuid.UUID):

    return remove_video(
        MOTION_DIR,
        video_id
    )


# =====================================
# TEXT TO VIDEO
# =====================================

@router.post("/text/generate")
def generate_text_video(
    request: TextVideoRequest
):

    if not request.prompt.strip():

        raise HTTPException(
            status_code=400,
            detail="Prompt is required."
        )

    if request.duration * request.fps > 8:

        raise HTTPException(
            status_code=400,
            detail=(
                "Maximum 8 frames allowed. "
                "For 2-second videos, select 4 FPS."
            )
        )

    acquire_generation_lock()

    try:

        service = AIVideoService()

        video = service.generate_text_video(
            prompt=request.prompt,
            negative_prompt=request.negative_prompt,
            aspect_ratio=request.aspect_ratio,
            duration=request.duration,
            fps=request.fps,
            steps=request.steps,
            seed=request.seed
        )

        return {
            "success": True,
            "video": video
        }

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except TimeoutError as error:

        raise HTTPException(
            status_code=504,
            detail=str(error)
        )

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

    finally:

        generation_lock.release()


# =====================================
# GENERATED AI VIDEO LIBRARY
# =====================================

@router.get("/generated")
def list_generated_videos():

    videos = read_video_library(
        AI_VIDEO_DIR
    )

    return {
        "success": True,
        "total": len(videos),
        "videos": videos
    }


@router.get("/generated/{video_id}/video")
def preview_generated_video(
    video_id: uuid.UUID
):

    return FileResponse(
        get_video_path(
            AI_VIDEO_DIR,
            video_id
        ),
        media_type="video/mp4"
    )


@router.get("/generated/{video_id}/download")
def download_generated_video(
    video_id: uuid.UUID
):

    return FileResponse(
        get_video_path(
            AI_VIDEO_DIR,
            video_id
        ),
        media_type="video/mp4",
        filename=f"AI-Video-{video_id}.mp4"
    )


@router.delete("/generated/{video_id}")
def delete_generated_video(
    video_id: uuid.UUID
):

    return remove_video(
        AI_VIDEO_DIR,
        video_id
    )


# =====================================
# COMBINED VIDEO LIBRARY
# =====================================

@router.get("/library")
def video_library():

    motion_videos = read_video_library(
        MOTION_DIR
    )

    ai_videos = read_video_library(
        AI_VIDEO_DIR
    )

    for video in motion_videos:

        video.setdefault(
            "mode",
            "text-to-motion"
        )

        video.setdefault(
            "download_url",
            f"/api/ai-video/motion/{video['id']}/download"
        )

    videos = motion_videos + ai_videos

    videos.sort(
        key=lambda video: video.get("created_at", ""),
        reverse=True
    )

    return {
        "success": True,
        "total": len(videos),
        "motion_count": len(motion_videos),
        "ai_video_count": len(ai_videos),
        "videos": videos
    }

# =====================================
# IMAGE TO VIDEO
# =====================================

@router.post("/image/generate")
def generate_image_video(
    image: UploadFile = File(...),
    prompt: str = Form(""),
    negative_prompt: str = Form(""),
    aspect_ratio: Literal["1:1", "16:9", "9:16"] = Form("1:1"),
    duration: int = Form(1, ge=1, le=2),
    fps: int = Form(8, ge=4, le=8),
    steps: int = Form(10, ge=5, le=20),
    strength: float = Form(0.65, ge=0.2, le=0.9)
):

    if fps not in (4, 8):
        raise HTTPException(
            status_code=400,
            detail="FPS must be 4 or 8."
        )

    if duration * fps > 8:
        raise HTTPException(
            status_code=400,
            detail="Maximum 8 frames allowed."
        )

    if image.content_type not in (
        "image/png",
        "image/jpeg",
        "image/webp"
    ):
        raise HTTPException(
            status_code=400,
            detail="Upload PNG, JPEG or WEBP."
        )

    acquire_generation_lock()

    try:

        image_bytes = image.file.read(
            10 * 1024 * 1024 + 1
        )

        video = AIVideoService().generate_image_video(
            image_bytes=image_bytes,
            prompt=prompt,
            negative_prompt=negative_prompt,
            aspect_ratio=aspect_ratio,
            duration=duration,
            fps=fps,
            steps=steps,
            strength=strength
        )

        return {
            "success": True,
            "video": video
        }

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

    finally:

        image.file.close()
        generation_lock.release()


# =====================================
# STORYBOARD TO VIDEO
# =====================================

class StoryboardVideoRequest(BaseModel):

    project_id: uuid.UUID

    scene_numbers: list[int] = Field(
        default_factory=list
    )

    aspect_ratio: Literal[
        "1:1", "16:9", "9:16"
    ] = "1:1"

    duration: Literal[1, 2] = 1

    fps: Literal[4, 8] = 8

    steps: int = Field(
        default=10,
        ge=5,
        le=20
    )

    strength: float = Field(
        default=0.65,
        ge=0.2,
        le=0.9
    )


@router.post("/storyboard/generate")
def generate_storyboard_video(
    request: StoryboardVideoRequest
):

    from backend.app.main import read_projects

    project_id = str(request.project_id)

    projects = read_projects()

    project = next(
        (
            item for item in projects
            if str(item["id"]) == project_id
        ),
        None
    )

    if project is None:

        raise HTTPException(
            status_code=404,
            detail="Project not found."
        )

    scenes = (
        project.get("storyboard") or {}
    ).get("scenes", [])

    if not scenes:

        raise HTTPException(
            status_code=400,
            detail="Generate a storyboard first."
        )

    if request.duration * request.fps > 8:

        raise HTTPException(
            status_code=400,
            detail="Maximum 8 frames allowed."
        )

    if request.scene_numbers:

        scenes = [
            scene for scene in scenes
            if scene.get("scene_number")
            in request.scene_numbers
        ]

    if not scenes:

        raise HTTPException(
            status_code=400,
            detail="No matching scenes."
        )

    acquire_generation_lock()

    generated = []
    failed = []

    try:

        service = AIVideoService()

        visuals = project.get("visuals") or []

        selected = project.get("selected_visuals") or {}

        visual_directory = (
            AIVideoService.STORAGE_DIR
            / "visuals"
            / project_id
        )

        for scene in scenes:

            number = scene["scene_number"]

            try:

                prompt = ", ".join(
                    str(value)
                    for value in [
                        scene.get("image_prompt"),
                        scene.get("visual_description"),
                        scene.get("camera_direction"),
                        scene.get("mood"),
                        "smooth cinematic movement"
                    ]
                    if value
                )

                scene_visuals = [
                    visual for visual in visuals
                    if visual.get("scene_number") == number
                ]

                preferred = selected.get(str(number))

                visual = next(
                    (
                        item for item in scene_visuals
                        if item.get("id") == preferred
                    ),
                    None
                )

                if visual is None and scene_visuals:

                    visual = scene_visuals[-1]

                image_path = None

                if visual:

                    filename = Path(
                        visual["filename"]
                    ).name

                    image_path = (
                        visual_directory / filename
                    )

                if image_path and image_path.is_file():

                    video = service.generate_image_video(
                        image_bytes=image_path.read_bytes(),
                        prompt=prompt,
                        aspect_ratio=request.aspect_ratio,
                        duration=request.duration,
                        fps=request.fps,
                        steps=request.steps,
                        strength=request.strength,
                        project_id=project_id,
                        scene_number=number
                    )

                    video["source"] = "scene-image"

                else:

                    video = service.generate_text_video(
                        prompt=prompt,
                        aspect_ratio=request.aspect_ratio,
                        duration=request.duration,
                        fps=request.fps,
                        steps=request.steps
                    )

                    video["source"] = "scene-prompt"

                video.update({
                    "mode": "storyboard-to-video",
                    "project_id": project_id,
                    "scene_number": number,
                    "title": scene.get(
                        "title",
                        f"Scene {number}"
                    )
                })

                metadata_path = (
                    AI_VIDEO_DIR / f"{video['id']}.json"
                )

                metadata_path.write_text(
                    json.dumps(
                        video,
                        ensure_ascii=False,
                        indent=2
                    ),
                    encoding="utf-8"
                )

                generated.append(video)

            except Exception as error:

                failed.append({
                    "scene_number": number,
                    "error": str(error)
                })

                # Stop on failure to avoid repeated
                # GPU or memory errors.
                break

        return {
            "success": not failed,
            "total": len(generated),
            "videos": generated,
            "failed": failed
        }

    finally:

        generation_lock.release()