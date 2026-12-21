from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

from backend.app.services.storyboard_service import StoryboardService

router = APIRouter(
    prefix="/api/projects",
    tags=["AI Storyboard"]
)


class StoryboardGenerateRequest(BaseModel):
    lyrics: Optional[str] = None
    style: str = "Cinematic"
    scene_count: int = Field(default=8, ge=2, le=20)


class StoryboardSaveRequest(BaseModel):
    storyboard: dict


@router.post("/{project_id}/storyboard/generate")
def generate_storyboard(
    project_id: str,
    request: StoryboardGenerateRequest
):
    from backend.app.main import read_projects, save_projects

    projects = read_projects()

    project = next(
        (p for p in projects if p["id"] == project_id),
        None
    )

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    edited_lyrics = project.get("edited_lyrics") or {}

    lyrics = (
        request.lyrics
        or edited_lyrics.get("text")
        or project.get("transcription", {}).get("text")
    )

    if not lyrics or not lyrics.strip():
        raise HTTPException(
            status_code=400,
            detail="Please add or transcribe lyrics first."
        )

    duration = (
        project.get("analysis", {}).get("duration_seconds")
        or project.get("transcription", {}).get("duration")
        or 180
    )

    try:
        service = StoryboardService()

        storyboard = service.generate_storyboard(
            lyrics=lyrics,
            style=request.style,
            scene_count=request.scene_count,
            duration=float(duration)
        )

        project["storyboard"] = storyboard
        save_projects(projects)

        return {
            "success": True,
            "project_id": project_id,
            "storyboard": storyboard
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Storyboard generation failed: {error}"
        )


@router.put("/{project_id}/storyboard")
def save_storyboard(
    project_id: str,
    request: StoryboardSaveRequest
):
    from backend.app.main import read_projects, save_projects

    projects = read_projects()

    project = next(
        (p for p in projects if p["id"] == project_id),
        None
    )

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    storyboard = request.storyboard

    if not isinstance(storyboard.get("scenes"), list):
        raise HTTPException(
            status_code=400,
            detail="Invalid storyboard scenes."
        )

    project["storyboard"] = storyboard
    save_projects(projects)

    return {
        "success": True,
        "message": "Storyboard saved successfully",
        "storyboard": project["storyboard"]
    }