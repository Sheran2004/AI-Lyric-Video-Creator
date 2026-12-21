
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.services.lyrics_cleanup_service import (
    LyricsCleanupService
)

router = APIRouter(
    prefix="/api/projects",
    tags=["Lyrics Cleanup"]
)


class LyricsCleanupRequest(BaseModel):
    text: str = Field(min_length=1, max_length=50000)
    target_script: str = "hi"


@router.post("/{project_id}/clean-lyrics")
def clean_project_lyrics(
    project_id: str,
    request: LyricsCleanupRequest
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
            detail="Project not found."
        )

    try:
        service = LyricsCleanupService()

        cleaned_text = service.clean_lyrics(
            request.text,
            request.target_script
        )

        project["cleaned_lyrics"] = {
            "text": cleaned_text,
            "target_script": request.target_script
        }

        save_projects(projects)

        return {
            "success": True,
            "project_id": project_id,
            "cleaned_text": cleaned_text,
            "target_script": request.target_script
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Lyrics cleanup failed: {error}"
        )
