
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from pathlib import Path

from backend.app.services.transcription_service import TranscriptionService

router = APIRouter(prefix="/api/projects", tags=["Transcription"])


class TranscriptionRequest(BaseModel):
    language: str = "hi"


@router.post("/{project_id}/transcribe")
def transcribe_audio(project_id: str, request: TranscriptionRequest):
    from backend.app.main import read_projects, save_projects, AUDIO_DIR
    projects = read_projects()

    project = next(
        (p for p in projects if p["id"] == project_id),
        None
    )

    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    audio = project.get("audio_file")

    if not audio:
        raise HTTPException(status_code=404, detail="Please upload audio first")

    audio_path = AUDIO_DIR / audio["filename"]

    if not audio_path.is_file() or audio_path.parent != AUDIO_DIR:
        raise HTTPException(status_code=404, detail="Audio file not found")

    try:
        service = TranscriptionService()
        result = service.transcribe(str(audio_path), request.language)
        project["transcription"] = result
        save_projects(projects)

        return {
            "success": True,
            "project_id": project_id,
            "transcription": result
        }

    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error))

    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {error}")
