
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(
    prefix="/api/projects",
    tags=["Lyrics Saving"]
)


class LyricsSaveRequest(BaseModel):
    text: str = Field(min_length=1, max_length=50000)
    target_script: str = "hi"


@router.put("/{project_id}/save-lyrics")
def save_edited_lyrics(
    project_id: str,
    request: LyricsSaveRequest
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

    project["edited_lyrics"] = {
        "text": request.text,
        "target_script": request.target_script
    }

    save_projects(projects)

    return {
        "success": True,
        "message": "Lyrics saved successfully.",
        "project_id": project_id,
        "edited_lyrics": project["edited_lyrics"]
    }
