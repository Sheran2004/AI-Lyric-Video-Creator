from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pathlib import Path
from datetime import datetime, timezone
import json
import uuid
from fastapi import UploadFile, File
import shutil
from fastapi.responses import FileResponse
import librosa
import numpy as np
from backend.app.api.transcription import router as transcription_router
from backend.app.api.lyrics_cleanup import router as lyrics_cleanup_router
from backend.app.api.lyrics_save import router as lyrics_save_router
from backend.app.api.storyboard import router as storyboard_router
from backend.app.api.visual_studio import router as visual_studio_router
from backend.app.api.video_editor import (
    router as video_editor_router
)
from backend.app.api.export_studio import (
    router as export_studio_router
)
from backend.app.api.ai_video_studio import (
    router as ai_video_studio_router
)

app = FastAPI(
    title="AI Lyric Video Creator",
    description="AI-powered cinematic lyric video creation platform",
    version="1.0.0"
)

app.include_router(transcription_router)
app.include_router(lyrics_cleanup_router)
app.include_router(lyrics_save_router)
app.include_router(storyboard_router)
app.include_router(visual_studio_router)
app.include_router(video_editor_router)
app.include_router(export_studio_router)
app.include_router(ai_video_studio_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Project storage
STORAGE_DIR = Path(__file__).resolve().parents[1] / "storage"
PROJECTS_FILE = STORAGE_DIR / "projects.json"

STORAGE_DIR.mkdir(parents=True, exist_ok=True)

AUDIO_DIR = STORAGE_DIR / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

if not PROJECTS_FILE.exists():
    PROJECTS_FILE.write_text("[]", encoding="utf-8")


class ProjectCreate(BaseModel):
    name: str


def read_projects():
    try:
        return json.loads(PROJECTS_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        raise HTTPException(
            status_code=500,
            detail="Could not read project storage"
        )


def save_projects(projects):
    PROJECTS_FILE.write_text(
        json.dumps(projects, indent=4),
        encoding="utf-8"
    )


@app.get("/")
async def home():
    return {
        "message": "AI Lyric Video Creator API is running!",
        "version": "1.0.0",
        "status": "online"
    }


@app.get("/api/health")
async def health():
    return {
        "status": "healthy",
        "application": "AI Lyric Video Creator",
        "backend": "FastAPI"
    }


@app.get("/api/projects")
async def get_projects():
    projects = read_projects()

    return {
        "success": True,
        "total": len(projects),
        "projects": projects
    }


@app.post("/api/projects")
async def create_project(data: ProjectCreate):

    name = data.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Project name cannot be empty"
        )

    projects = read_projects()

    project = {
        "id": str(uuid.uuid4()),
        "name": name,
        "status": "Draft",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "audio_file": None
    }

    projects.append(project)
    save_projects(projects)

    return {
        "success": True,
        "message": "Project created successfully",
        "project": project
    }


@app.delete("/api/projects/{project_id}")
async def delete_project(project_id: str):

    projects = read_projects()

    updated_projects = [
        project for project in projects
        if project["id"] != project_id
    ]

    if len(updated_projects) == len(projects):
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    save_projects(updated_projects)

    return {
        "success": True,
        "message": "Project deleted successfully"
    }

@app.post("/api/projects/{project_id}/audio")
async def upload_audio(
    project_id: str,
    file: UploadFile = File(...)
):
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

    # Validate file extension
    original_name = Path(file.filename or "").name
    extension = Path(original_name).suffix.lower()

    if extension not in [".mp3", ".wav"]:
        raise HTTPException(
            status_code=400,
            detail="Only MP3 and WAV files are supported"
        )

    # Validate file size: maximum 100 MB
    max_size = 100 * 1024 * 1024
    file_id = str(uuid.uuid4())
    safe_filename = f"{file_id}{extension}"
    file_path = AUDIO_DIR / safe_filename

    size = 0

    try:
        with file_path.open("wb") as buffer:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)

                if size > max_size:
                    raise HTTPException(
                        status_code=413,
                        detail="Audio file must be smaller than 100 MB"
                    )

                buffer.write(chunk)

    except Exception:
        file_path.unlink(missing_ok=True)
        raise

    finally:
        await file.close()

    # Remove previous audio if replacing it
    previous_audio = project.get("audio_file")

    if previous_audio and previous_audio.get("filename"):
        old_path = AUDIO_DIR / previous_audio["filename"]
        old_path.unlink(missing_ok=True)

    project["audio_file"] = {
        "filename": safe_filename,
        "original_name": original_name,
        "size": size,
        "format": extension.replace(".", "").upper(),
    }

    save_projects(projects)

    return {
        "success": True,
        "message": "Audio uploaded successfully",
        "audio": project["audio_file"]
    }

@app.get("/api/projects/{project_id}/audio")
async def get_project_audio(project_id: str):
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

    audio = project.get("audio_file")

    if not audio:
        raise HTTPException(
            status_code=404,
            detail="No audio uploaded for this project"
        )

    filename = audio.get("filename", "")
    file_path = AUDIO_DIR / filename

    if not file_path.is_file() or file_path.parent != AUDIO_DIR:
        raise HTTPException(
            status_code=404,
            detail="Audio file not found"
        )

    extension = file_path.suffix.lower()

    media_type = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav"
    }.get(extension)

    if not media_type:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio format"
        )

    return FileResponse(
        path=file_path,
        media_type=media_type,
        filename=audio.get("original_name", filename)
    )

@app.post("/api/projects/{project_id}/analyze")
async def analyze_audio(project_id: str):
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

    audio = project.get("audio_file")

    if not audio:
        raise HTTPException(
            status_code=404,
            detail="Please upload audio first"
        )

    audio_path = AUDIO_DIR / audio["filename"]

    if not audio_path.is_file() or audio_path.parent != AUDIO_DIR:
        raise HTTPException(
            status_code=404,
            detail="Audio file not found"
        )

    try:
        # Load audio in mono at 22050 Hz
        y, sr = librosa.load(
            str(audio_path),
            sr=22050,
            mono=True
        )

        if len(y) == 0:
            raise HTTPException(
                status_code=400,
                detail="Audio file is empty"
            )

        # Duration
        duration = librosa.get_duration(y=y, sr=sr)

        # Beat and tempo detection
        tempo, beat_frames = librosa.beat.beat_track(
            y=y,
            sr=sr,
            units="frames"
        )

        bpm = float(np.asarray(tempo).reshape(-1)[0])

        beat_times = librosa.frames_to_time(
            beat_frames,
            sr=sr
        )

        # Audio energy
        rms = librosa.feature.rms(y=y)[0]
        average_energy = float(np.mean(rms))
        peak_energy = float(np.max(rms))

        # Tempo category
        if bpm < 80:
            tempo_category = "Slow"
        elif bpm < 120:
            tempo_category = "Moderate"
        elif bpm < 160:
            tempo_category = "Fast"
        else:
            tempo_category = "Very Fast"

        # Beat timestamps
        beats = [
            round(float(t), 3)
            for t in beat_times[:5000]
        ]

        analysis_data = {
            "duration_seconds": round(duration, 2),
            "bpm": round(bpm, 2),
            "tempo_category": tempo_category,
            "total_beats_detected": len(beat_times),
            "beat_timestamps": beats,
            "average_energy": round(average_energy, 4),
            "peak_energy": round(peak_energy, 4)
        }

        for project in projects:
            if project["id"] == project_id:
                project["analysis"] = analysis_data
                break

        PROJECTS_FILE.write_text(
            json.dumps(projects, indent=4),
            encoding="utf-8"
        )

        print("ANALYSIS SAVED TO:", PROJECTS_FILE.resolve())
        print("SAVED PROJECT:", project["name"])
        print("ANALYSIS DATA:", project.get("analysis"))

        return {
            "success": True,
            "project_id": project_id,
            "analysis": analysis_data
        }

    except HTTPException:
        raise

    except Exception as e:
        print("Audio analysis error:", str(e))

        raise HTTPException(
            status_code=500,
            detail="Audio analysis failed. Check the audio file and dependencies."
        )

