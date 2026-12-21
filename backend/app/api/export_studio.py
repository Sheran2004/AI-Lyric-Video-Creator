import json
import uuid
from datetime import datetime, timezone
from threading import Lock, Thread
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from backend.app.services.video_render_service import (
    VideoRenderService
)

from backend.app.services.video_editor_service import (
    VideoEditorService
)


router = APIRouter(
    prefix="/api/projects",
    tags=["Export Studio"]
)

EXPORT_DIR = VideoRenderService.EXPORT_DIR

EXPORT_DIR.mkdir(
    parents=True,
    exist_ok=True
)

JOBS_FILE = EXPORT_DIR / "jobs.json"

jobs_lock = Lock()
render_lock = Lock()


def load_jobs():

    if not JOBS_FILE.exists():
        return []

    return json.loads(
        JOBS_FILE.read_text(encoding="utf-8")
    )


def save_jobs(jobs):

    temporary = JOBS_FILE.with_suffix(".tmp")

    temporary.write_text(
        json.dumps(
            jobs,
            ensure_ascii=False,
            indent=2
        ),
        encoding="utf-8"
    )

    temporary.replace(JOBS_FILE)


def update_job(export_id, **changes):

    with jobs_lock:

        jobs = load_jobs()

        for job in jobs:

            if job["id"] == export_id:

                job.update(changes)

                job["updated_at"] = (
                    datetime.now(
                        timezone.utc
                    ).isoformat()
                )

                save_jobs(jobs)

                return


def find_project(project_id):

    from backend.app.main import read_projects

    project = next(
        (
            item for item in read_projects()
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


def find_job(project_id, export_id):

    with jobs_lock:

        jobs = load_jobs()

    job = next(
        (
            item for item in jobs
            if item["id"] == export_id
            and item["project_id"] == project_id
        ),
        None
    )

    if job is None:

        raise HTTPException(
            status_code=404,
            detail="Export not found"
        )

    return job


def render_worker(project, editor, export_id):

    try:

        update_job(
            export_id,
            status="rendering",
            progress=1,
            message="Starting rendering engine"
        )

        def progress_callback(progress, message):

            update_job(
                export_id,
                progress=progress,
                message=message
            )

        result = VideoRenderService.render(
            project,
            editor,
            export_id,
            progress_callback
        )

        update_job(
            export_id,
            status="completed",
            progress=100,
            message="Video exported successfully",
            **result
        )

    except Exception as error:

        update_job(
            export_id,
            status="failed",
            message=str(error)
        )

    finally:

        render_lock.release()


@router.get("/{project_id}/exports")
def list_exports(project_id: str):

    find_project(project_id)

    with jobs_lock:

        jobs = load_jobs()

    exports = [
        job for job in jobs
        if job["project_id"] == project_id
    ]

    return {
        "success": True,
        "exports": list(reversed(exports))
    }


@router.post("/{project_id}/exports/render")
def start_export(project_id: str):

    project = find_project(project_id)

    editor = (
        project.get("video_editor")
        or VideoEditorService.build_timeline(
            project
        )
    )

    if not editor.get("scenes"):

        raise HTTPException(
            status_code=400,
            detail="Create a video timeline first"
        )

    if not project.get("audio_file"):

        raise HTTPException(
            status_code=400,
            detail="Project audio is missing"
        )

    if any(
        scene.get("transition") == "dissolve"
        for scene in editor["scenes"]
    ):

        raise HTTPException(
            status_code=400,
            detail=(
                "Dissolve is not supported yet. "
                "Select Cut or Fade in Video Editor."
            )
        )

    if not render_lock.acquire(blocking=False):

        raise HTTPException(
            status_code=409,
            detail="Another video is rendering"
        )

    try:

        export_id = str(uuid.uuid4())

        job = {
            "id": export_id,
            "project_id": project_id,
            "project_name": project["name"],
            "status": "queued",
            "progress": 0,
            "message": "Waiting to render",
            "settings": editor["settings"],
            "created_at": datetime.now(
                timezone.utc
            ).isoformat()
        }

        with jobs_lock:

            jobs = load_jobs()

            for old_job in jobs:

                if old_job["status"] in (
                    "queued", "rendering"
                ):

                    old_job["status"] = "failed"

                    old_job["message"] = (
                        "Previous render was interrupted"
                    )

            jobs.append(job)

            save_jobs(jobs)

        Thread(
            target=render_worker,
            args=(project, editor, export_id),
            daemon=True
        ).start()

        return {
            "success": True,
            "export": job
        }

    except Exception:

        render_lock.release()

        raise


@router.get("/{project_id}/exports/{export_id}")
def export_status(
    project_id: str,
    export_id: str
):

    return {
        "success": True,
        "export": find_job(
            project_id, export_id
        )
    }


@router.get(
    "/{project_id}/exports/{export_id}/video"
)
def preview_export(
    project_id: str,
    export_id: str
):

    job = find_job(
        project_id, export_id
    )

    if job["status"] != "completed":

        raise HTTPException(
            status_code=400,
            detail="Video is not ready"
        )

    path = EXPORT_DIR / Path(
        job["filename"]
    ).name

    if not path.is_file():

        raise HTTPException(
            status_code=404,
            detail="Exported video missing"
        )

    return FileResponse(
        path,
        media_type="video/mp4"
    )


@router.get(
    "/{project_id}/exports/{export_id}/download"
)
def download_export(
    project_id: str,
    export_id: str
):

    job = find_job(
        project_id, export_id
    )

    if job["status"] != "completed":

        raise HTTPException(
            status_code=400,
            detail="Video is not ready"
        )

    path = EXPORT_DIR / Path(
        job["filename"]
    ).name

    if not path.is_file():

        raise HTTPException(
            status_code=404,
            detail="Exported video missing"
        )

    return FileResponse(
        path,
        media_type="video/mp4",
        filename=f"LyricVideo-{export_id[:8]}.mp4"
    )


@router.delete(
    "/{project_id}/exports/{export_id}"
)
def delete_export(
    project_id: str,
    export_id: str
):

    job = find_job(
        project_id, export_id
    )

    if job["status"] in (
        "queued", "rendering"
    ):

        raise HTTPException(
            status_code=409,
            detail="Cannot delete an active render"
        )

    with jobs_lock:

        jobs = load_jobs()

        if job.get("filename"):

            path = EXPORT_DIR / Path(
                job["filename"]
            ).name

            path.unlink(missing_ok=True)

        save_jobs([
            item for item in jobs
            if item["id"] != export_id
        ])

    return {
        "success": True,
        "message": "Export deleted"
    }