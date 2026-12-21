
import uuid
from pathlib import Path
from datetime import datetime, timezone
from threading import Lock
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.app.services.comfyui_service import ComfyUIService

from io import BytesIO
from fastapi import UploadFile, File, Form
from PIL import Image, UnidentifiedImageError


router = APIRouter(
    prefix="/api/projects",
    tags=["Visual Studio"]
)

STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"
VISUALS_DIR = STORAGE_DIR / "visuals"

VISUALS_DIR.mkdir(parents=True, exist_ok=True)

generation_lock = Lock()


class GenerateImageRequest(BaseModel):
    scene_number: int = Field(ge=1)
    prompt: Optional[str] = None
    negative_prompt: str = ""
    aspect_ratio: Literal["1:1", "16:9", "9:16"] = "1:1"
    steps: int = Field(default=20, ge=10, le=30)
    seed: Optional[int] = Field(
        default=None,
        ge=0,
        le=4294967295
    )


def find_project(projects, project_id):
    project = next(
        (p for p in projects if p["id"] == project_id),
        None
    )

    if project is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found"
        )

    return project


@router.get("/visual-studio/status")
def check_comfyui_status():
    service = ComfyUIService()
    result = service.check_connection()

    return {
        "success": result["connected"],
        **result
    }


@router.get("/{project_id}/visuals")
def get_visuals(project_id: str):
    from backend.app.main import read_projects

    projects = read_projects()
    project = find_project(projects, project_id)

    return {
        "success": True,
        "visuals": project.get("visuals") or []
    }


@router.post("/{project_id}/visuals/generate")
def generate_scene_image(
    project_id: str,
    request: GenerateImageRequest
):
    from backend.app.main import read_projects, save_projects

    projects = read_projects()
    project = find_project(projects, project_id)

    storyboard = project.get("storyboard") or {}
    scenes = storyboard.get("scenes") or []

    scene = next(
        (
            item for item in scenes
            if item.get("scene_number") == request.scene_number
        ),
        None
    )

    if scene is None:
        raise HTTPException(
            status_code=404,
            detail="Storyboard scene not found"
        )

    prompt = (
        request.prompt
        or scene.get("image_prompt")
        or scene.get("visual_description")
        or ""
    ).strip()

    if not prompt:
        raise HTTPException(
            status_code=400,
            detail="Image prompt is required"
        )

    if not generation_lock.acquire(blocking=False):
        raise HTTPException(
            status_code=409,
            detail="Another image is generating. Please wait."
        )

    try:
        service = ComfyUIService()

        connection = service.check_connection()

        if not connection["connected"]:
            raise HTTPException(
                status_code=503,
                detail="ComfyUI is not running"
            )

        image_data = service.generate_image(
            prompt=prompt,
            negative_prompt=request.negative_prompt,
            aspect_ratio=request.aspect_ratio,
            steps=request.steps,
            seed=request.seed
        )

        visual_id = str(uuid.uuid4())
        filename = f"{visual_id}.png"

        destination = (
            VISUALS_DIR / project_id / filename
        )

        service.download_image(
            image_data,
            destination
        )

        visual = {
            "id": visual_id,
            "scene_number": request.scene_number,
            "scene_title": scene.get("title", ""),
            "prompt": prompt,
            "negative_prompt": request.negative_prompt,
            "filename": filename,
            "aspect_ratio": request.aspect_ratio,
            "width": image_data["width"],
            "height": image_data["height"],
            "seed": image_data["seed"],
            "steps": request.steps,
            "source": "comfyui",
            "created_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "image_url": (
                f"/api/projects/{project_id}"
                f"/visuals/{visual_id}/image"
            )
        }

        # Reload projects after generation to reduce
        # the chance of overwriting recent changes.
        projects = read_projects()
        project = find_project(projects, project_id)

        visuals = project.get("visuals") or []
        visuals.append(visual)

        project["visuals"] = visuals

        save_projects(projects)

        return {
            "success": True,
            "message": "Image generated successfully",
            "visual": visual,
            "visuals": visuals
        }

    except HTTPException:
        raise

    except TimeoutError as exc:
        raise HTTPException(
            status_code=504,
            detail=str(exc)
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=str(exc)
        )

    finally:
        generation_lock.release()


@router.get("/{project_id}/visuals/{visual_id}/image")
def get_visual_image(
    project_id: str,
    visual_id: str
):
    from backend.app.main import read_projects

    projects = read_projects()
    project = find_project(projects, project_id)

    visual = next(
        (
            item for item in project.get("visuals", [])
            if item["id"] == visual_id
        ),
        None
    )

    if visual is None:
        raise HTTPException(
            status_code=404,
            detail="Visual not found"
        )

    image_path = (
        VISUALS_DIR / project_id / visual["filename"]
    )

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Image file not found"
        )

    return FileResponse(
        path=image_path,
        media_type="image/png"
    )


@router.delete("/{project_id}/visuals/{visual_id}")
def delete_visual(
    project_id: str,
    visual_id: str
):
    from backend.app.main import read_projects, save_projects

    projects = read_projects()
    project = find_project(projects, project_id)

    visuals = project.get("visuals") or []

    visual = next(
        (
            item for item in visuals
            if item["id"] == visual_id
        ),
        None
    )

    if visual is None:
        raise HTTPException(
            status_code=404,
            detail="Visual not found"
        )

    image_path = (
        VISUALS_DIR / project_id / visual["filename"]
    )

    project["visuals"] = [
        item for item in visuals
        if item["id"] != visual_id
    ]

    selected_visuals = project.get("selected_visuals") or {}

    scene_key = str(visual["scene_number"])

    if selected_visuals.get(scene_key) == visual_id:

        remaining = [
            item for item in project["visuals"]
            if item["scene_number"] == visual["scene_number"]
        ]

        if remaining:
            selected_visuals[scene_key] = remaining[-1]["id"]
        else:
            selected_visuals.pop(scene_key, None)

    project["selected_visuals"] = selected_visuals

    save_projects(projects)

    if image_path.is_file():
        image_path.unlink()

    return {
        "success": True,
        "message": "Visual deleted successfully",
        "visuals": project["visuals"],
        "selected_visuals": selected_visuals
    }

@router.post("/{project_id}/visuals/upload")
async def upload_scene_image(
    project_id: str,
    scene_number: int = Form(..., ge=1),
    file: UploadFile = File(...)
):
    from backend.app.main import read_projects, save_projects

    projects = read_projects()
    project = find_project(projects, project_id)

    storyboard = project.get("storyboard") or {}
    scenes = storyboard.get("scenes") or []

    scene = next(
        (
            item for item in scenes
            if item.get("scene_number") == scene_number
        ),
        None
    )

    if scene is None:
        raise HTTPException(
            status_code=404,
            detail="Storyboard scene not found"
        )

    max_size = 10 * 1024 * 1024

    data = await file.read(max_size + 1)
    await file.close()

    if len(data) > max_size:
        raise HTTPException(
            status_code=413,
            detail="Maximum image size is 10 MB"
        )

    try:
        with Image.open(BytesIO(data)) as image:
            image.verify()

        with Image.open(BytesIO(data)) as image:
            if image.format not in ("PNG", "JPEG", "WEBP"):
                raise HTTPException(
                    status_code=400,
                    detail="Only PNG, JPG and WebP are allowed"
                )

            if image.width * image.height > 20_000_000:
                raise HTTPException(
                    status_code=400,
                    detail="Image dimensions are too large"
                )

            converted = image.convert("RGB")
            width, height = converted.size

            output = BytesIO()
            converted.save(output, format="PNG")

    except HTTPException:
        raise

    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image"
        )

    visual_id = str(uuid.uuid4())
    filename = f"{visual_id}.png"

    destination = VISUALS_DIR / project_id / filename
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(output.getvalue())

    visual = {
        "id": visual_id,
        "scene_number": scene_number,
        "scene_title": scene.get("title", ""),
        "prompt": "",
        "negative_prompt": "",
        "filename": filename,
        "aspect_ratio": f"{width}:{height}",
        "width": width,
        "height": height,
        "seed": None,
        "steps": None,
        "source": "upload",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "image_url": (
            f"/api/projects/{project_id}"
            f"/visuals/{visual_id}/image"
        )
    }

    projects = read_projects()
    project = find_project(projects, project_id)

    visuals = project.get("visuals") or []
    visuals.append(visual)

    project["visuals"] = visuals
    save_projects(projects)

    return {
        "success": True,
        "message": "Image uploaded successfully",
        "visual": visual,
        "visuals": visuals
    }

class SelectVisualRequest(BaseModel):
    scene_number: int = Field(ge=1)
    visual_id: str


@router.put("/{project_id}/visuals/select")
def select_preferred_visual(
    project_id: str,
    request: SelectVisualRequest
):
    from backend.app.main import read_projects, save_projects

    projects = read_projects()
    project = find_project(projects, project_id)

    visuals = project.get("visuals") or []

    visual = next(
        (
            item for item in visuals
            if item["id"] == request.visual_id
            and item["scene_number"] == request.scene_number
        ),
        None
    )

    if visual is None:
        raise HTTPException(
            status_code=404,
            detail="Image not found for this scene"
        )

    selected_visuals = project.get("selected_visuals") or {}

    selected_visuals[str(request.scene_number)] = request.visual_id

    project["selected_visuals"] = selected_visuals

    save_projects(projects)

    return {
        "success": True,
        "message": "Preferred image saved successfully",
        "selected_visuals": selected_visuals
    }