import os
import time
import uuid
import random
import json

from pathlib import Path
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv

load_dotenv()


class AIVideoService:

    STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"

    OUTPUT_DIR = STORAGE_DIR / "ai_videos"

    DIMENSIONS = {
        "1:1": (256, 256),
        "16:9": (320, 192),
        "9:16": (192, 320)
    }

    def __init__(self):

        self.base_url = os.getenv(
            "COMFYUI_URL",
            "http://127.0.0.1:8188"
        ).rstrip("/")

        self.checkpoint = os.getenv(
            "COMFYUI_CHECKPOINT",
            "v1-5-pruned-emaonly-fp16.safetensors"
        )

        self.motion_model = os.getenv(
            "COMFYUI_MOTION_MODEL",
            "mm_sd_v15_v2.ckpt"
        )

        self.OUTPUT_DIR.mkdir(
            parents=True,
            exist_ok=True
        )

    def check_status(self):

        try:

            response = requests.get(
                f"{self.base_url}/object_info",
                timeout=20
            )

            response.raise_for_status()

            nodes = response.json()

            required_nodes = [
                "CheckpointLoaderSimple",
                "ADE_AnimateDiffLoaderGen1",
                "CLIPTextEncode",
                "EmptyLatentImage",
                "KSampler",
                "VAEDecodeTiled",
                "VHS_VideoCombine"
            ]

            missing = [
                name for name in required_nodes
                if name not in nodes
            ]

            motion_models = (
                nodes.get("ADE_AnimateDiffLoaderGen1", {})
                .get("input", {})
                .get("required", {})
                .get("model_name", [])
            )

            available_models = []

            if motion_models:

                if isinstance(motion_models[0], list):

                    available_models = motion_models[0]

                elif len(motion_models) > 1:

                    available_models = motion_models[1].get(
                        "options", []
                    )

            checkpoints = (
                nodes.get("CheckpointLoaderSimple", {})
                .get("input", {})
                .get("required", {})
                .get("ckpt_name", [[]])[0]
            )

            model_available = (
                self.motion_model in available_models
            )

            checkpoint_available = (
                self.checkpoint in checkpoints
            )

            return {
                "connected": True,
                "ready": (
                    not missing
                    and model_available
                    and checkpoint_available
                ),
                "missing_nodes": missing,
                "motion_model": self.motion_model,
                "model_available": model_available,
                "checkpoint_available": checkpoint_available,
                "checkpoint": self.checkpoint
            }

        except Exception as error:

            return {
                "connected": False,
                "ready": False,
                "error": str(error)
            }

    def build_workflow(
        self,
        prompt,
        negative_prompt,
        width,
        height,
        frames,
        fps,
        steps,
        seed,
        video_id
    ):

        return {

            "1": {
                "class_type": "CheckpointLoaderSimple",
                "inputs": {
                    "ckpt_name": self.checkpoint
                }
            },

            "2": {
                "class_type": "ADE_AnimateDiffLoaderGen1",
                "inputs": {
                    "model": ["1", 0],
                    "model_name": self.motion_model,
                    "beta_schedule": "autoselect"
                }
            },

            "3": {
                "class_type": "CLIPTextEncode",
                "inputs": {
                    "text": prompt,
                    "clip": ["1", 1]
                }
            },

            "4": {
                "class_type": "CLIPTextEncode",
                "inputs": {
                    "text": negative_prompt,
                    "clip": ["1", 1]
                }
            },

            "5": {
                "class_type": "EmptyLatentImage",
                "inputs": {
                    "width": width,
                    "height": height,
                    "batch_size": frames
                }
            },

            "6": {
                "class_type": "KSampler",
                "inputs": {
                    "model": ["2", 0],
                    "positive": ["3", 0],
                    "negative": ["4", 0],
                    "latent_image": ["5", 0],
                    "seed": seed,
                    "steps": steps,
                    "cfg": 6.0,
                    "sampler_name": "euler",
                    "scheduler": "normal",
                    "denoise": 1.0
                }
            },

            "7": {
                "class_type": "VAEDecodeTiled",
                "inputs": {
                    "samples": ["6", 0],
                    "vae": ["1", 2],
                    "tile_size": 256,
                    "overlap": 32,
                    "temporal_size": 8,
                    "temporal_overlap": 4
                }
            },

            "8": {
                "class_type": "VHS_VideoCombine",
                "inputs": {
                    "images": ["7", 0],
                    "frame_rate": fps,
                    "loop_count": 0,
                    "filename_prefix": f"LyricVideo_{video_id}",
                    "format": "video/h264-mp4",
                    "pix_fmt": "yuv420p",
                    "crf": 19,
                    "save_metadata": True,
                    "trim_to_audio": False,
                    "pingpong": False,
                    "save_output": True
                }
            }
        }

    def wait_for_result(
        self,
        prompt_id,
        timeout=900
    ):

        deadline = time.monotonic() + timeout

        while time.monotonic() < deadline:

            response = requests.get(
                f"{self.base_url}/history/{prompt_id}",
                timeout=20
            )

            response.raise_for_status()

            history = response.json()

            if prompt_id in history:

                result = history[prompt_id]

                status = result.get("status", {})

                if status.get("status_str") == "error":

                    raise RuntimeError(
                        f"AI generation failed: {status}"
                    )

                outputs = result.get("outputs", {})

                for output in outputs.values():

                    for video in output.get("gifs", []):

                        if video.get(
                            "filename", ""
                        ).lower().endswith(".mp4"):

                            return video

                if status.get("completed"):

                    raise RuntimeError(
                        "Generation completed without MP4 output."
                    )

            time.sleep(3)

        raise TimeoutError(
            f"Generation timed out. Prompt ID: {prompt_id}. "
            "Check the ComfyUI queue before retrying."
        )

    def download_video(
        self,
        video_data,
        destination
    ):

        temporary = destination.with_suffix(".part")

        try:

            with requests.get(
                f"{self.base_url}/view",
                params={
                    "filename": video_data["filename"],
                    "subfolder": video_data.get("subfolder", ""),
                    "type": video_data.get("type", "output")
                },
                stream=True,
                timeout=120
            ) as response:

                response.raise_for_status()

                with open(temporary, "wb") as file:

                    for chunk in response.iter_content(
                        chunk_size=1024 * 1024
                    ):

                        if chunk:

                            file.write(chunk)

            if temporary.stat().st_size == 0:

                raise RuntimeError("Downloaded video is empty.")

            temporary.replace(destination)

        finally:

            temporary.unlink(missing_ok=True)

        return destination

    def generate_text_video(
        self,
        prompt,
        negative_prompt="",
        aspect_ratio="1:1",
        duration=1,
        fps=8,
        steps=10,
        seed=None
    ):

        prompt = prompt.strip()

        if not prompt:

            raise ValueError("Prompt is required.")

        if aspect_ratio not in self.DIMENSIONS:

            raise ValueError("Unsupported aspect ratio.")

        if fps not in (4, 8):

            raise ValueError("FPS must be 4 or 8.")

        if duration not in (1, 2):

            raise ValueError("Duration must be 1 or 2 seconds.")

        if not 5 <= steps <= 20:

            raise ValueError("Steps must be between 5 and 20.")

        frames = duration * fps

        if frames > 8:

            raise ValueError(
                "Maximum 8 frames allowed in low-memory mode."
            )

        status = self.check_status()

        if not status.get("ready"):

            raise RuntimeError(
                f"AnimateDiff is not ready: {status}"
            )

        if seed is None:

            seed = random.randint(0, 2**32 - 1)

        if not negative_prompt.strip():

            negative_prompt = (
                "blurry, low quality, distorted, flickering, "
                "watermark, text, artifacts, bad anatomy"
            )

        width, height = self.DIMENSIONS[aspect_ratio]

        video_id = str(uuid.uuid4())

        workflow = self.build_workflow(
            prompt=prompt,
            negative_prompt=negative_prompt,
            width=width,
            height=height,
            frames=frames,
            fps=fps,
            steps=steps,
            seed=seed,
            video_id=video_id
        )

        started = time.monotonic()

        response = requests.post(
            f"{self.base_url}/prompt",
            json={
                "prompt": workflow,
                "client_id": str(uuid.uuid4())
            },
            timeout=30
        )

        if not response.ok:

            raise RuntimeError(
                f"ComfyUI rejected workflow: {response.text}"
            )

        prompt_id = response.json()["prompt_id"]

        video_data = self.wait_for_result(prompt_id)

        filename = f"{video_id}.mp4"

        destination = self.OUTPUT_DIR / filename

        self.download_video(
            video_data,
            destination
        )

        metadata = {
            "id": video_id,
            "filename": filename,
            "prompt_id": prompt_id,
            "prompt": prompt,
            "negative_prompt": negative_prompt,
            "title": prompt[:60],
            "mode": "text-to-video",
            "engine": "AnimateDiff",
            "aspect_ratio": aspect_ratio,
            "width": width,
            "height": height,
            "duration": frames / fps,
            "frames": frames,
            "fps": fps,
            "steps": steps,
            "seed": seed,
            "size": destination.stat().st_size,
            "generation_time": round(
                time.monotonic() - started, 2
            ),
            "created_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "video_url": (
                f"/api/ai-video/generated/{video_id}/video"
            ),
            "download_url": (
                f"/api/ai-video/generated/{video_id}/download"
            )
        }

        metadata_path = (
            self.OUTPUT_DIR / f"{video_id}.json"
        )

        metadata_path.write_text(
            json.dumps(
                metadata,
                ensure_ascii=False,
                indent=2
            ),
            encoding="utf-8"
        )

        return metadata

    def upload_input_image(self, image_bytes):

        import io
        from PIL import Image, ImageOps

        if len(image_bytes) > 10 * 1024 * 1024:
            raise ValueError("Maximum image size is 10 MB.")

        with Image.open(io.BytesIO(image_bytes)) as image:

            image = ImageOps.exif_transpose(image)
            image = image.convert("RGB")
            image.thumbnail((1024, 1024))

            buffer = io.BytesIO()
            image.save(buffer, format="PNG")

        filename = f"LyricInput_{uuid.uuid4()}.png"

        response = requests.post(
            f"{self.base_url}/upload/image",
            files={
                "image": (
                    filename,
                    buffer.getvalue(),
                    "image/png"
                )
            },
            data={
                "type": "input",
                "overwrite": "false"
            },
            timeout=60
        )

        response.raise_for_status()

        result = response.json()

        subfolder = result.get("subfolder", "")

        return (
            f"{subfolder}/{result['name']}"
            if subfolder
            else result["name"]
        )

    def generate_image_video(
        self,
        image_bytes,
        prompt,
        negative_prompt="",
        aspect_ratio="1:1",
        duration=1,
        fps=8,
        steps=10,
        strength=0.65,
        seed=None,
        project_id=None,
        scene_number=None
    ):

        if aspect_ratio not in self.DIMENSIONS:
            raise ValueError("Invalid aspect ratio.")

        if duration not in (1, 2) or fps not in (4, 8):
            raise ValueError("Invalid duration or FPS.")

        frames = duration * fps

        if frames > 8:
            raise ValueError("Maximum 8 frames allowed.")

        if not 5 <= steps <= 20:
            raise ValueError("Invalid sampling steps.")

        if not 0.2 <= strength <= 0.9:
            raise ValueError("Invalid motion strength.")

        if not self.check_status().get("ready"):
            raise RuntimeError("AnimateDiff is not ready.")

        started = time.monotonic()

        image_name = self.upload_input_image(image_bytes)

        width, height = self.DIMENSIONS[aspect_ratio]

        if seed is None:
            seed = random.randint(0, 2**32 - 1)

        video_id = str(uuid.uuid4())

        prompt = prompt.strip() or (
            "Cinematic scene, smooth natural movement, "
            "consistent subject, detailed environment"
        )

        negative_prompt = negative_prompt.strip() or (
            "blurry, distorted, flickering, watermark, "
            "bad anatomy, low quality"
        )

        workflow = self.build_workflow(
            prompt=prompt,
            negative_prompt=negative_prompt,
            width=width,
            height=height,
            frames=frames,
            fps=fps,
            steps=steps,
            seed=seed,
            video_id=video_id
        )

        workflow["9"] = {
            "class_type": "LoadImage",
            "inputs": {
                "image": image_name
            }
        }

        workflow["10"] = {
            "class_type": "ImageScale",
            "inputs": {
                "image": ["9", 0],
                "upscale_method": "bicubic",
                "width": width,
                "height": height,
                "crop": "center"
            }
        }

        workflow["11"] = {
            "class_type": "VAEEncode",
            "inputs": {
                "pixels": ["10", 0],
                "vae": ["1", 2]
            }
        }

        workflow["12"] = {
            "class_type": "RepeatLatentBatch",
            "inputs": {
                "samples": ["11", 0],
                "amount": frames
            }
        }

        workflow.pop("5", None)

        workflow["6"]["inputs"]["latent_image"] = ["12", 0]

        workflow["6"]["inputs"]["denoise"] = strength

        response = requests.post(
            f"{self.base_url}/prompt",
            json={
                "prompt": workflow,
                "client_id": str(uuid.uuid4())
            },
            timeout=30
        )

        if not response.ok:
            raise RuntimeError(response.text)

        prompt_id = response.json()["prompt_id"]

        video_data = self.wait_for_result(prompt_id)

        filename = f"{video_id}.mp4"

        destination = self.OUTPUT_DIR / filename

        self.download_video(video_data, destination)

        mode = (
            "storyboard-to-video"
            if project_id is not None
            else "image-to-video"
        )

        metadata = {
            "id": video_id,
            "filename": filename,
            "prompt_id": prompt_id,
            "prompt": prompt,
            "negative_prompt": negative_prompt,
            "title": prompt[:60],
            "mode": mode,
            "engine": "AnimateDiff",
            "aspect_ratio": aspect_ratio,
            "width": width,
            "height": height,
            "duration": frames / fps,
            "frames": frames,
            "fps": fps,
            "steps": steps,
            "seed": seed,
            "strength": strength,
            "project_id": project_id,
            "scene_number": scene_number,
            "size": destination.stat().st_size,
            "generation_time": round(
                time.monotonic() - started, 2
            ),
            "created_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "video_url": (
                f"/api/ai-video/generated/{video_id}/video"
            ),
            "download_url": (
                f"/api/ai-video/generated/{video_id}/download"
            )
        }

        metadata_path = (
            self.OUTPUT_DIR / f"{video_id}.json"
        )

        metadata_path.write_text(
            json.dumps(
                metadata,
                ensure_ascii=False,
                indent=2
            ),
            encoding="utf-8"
        )

        return metadata