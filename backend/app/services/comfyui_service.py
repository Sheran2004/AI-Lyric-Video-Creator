
import os
import time
import random
import uuid
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv()


class ComfyUIService:

    def __init__(self):
        self.base_url = os.getenv(
            "COMFYUI_URL",
            "http://127.0.0.1:8188"
        ).rstrip("/")

        self.checkpoint = os.getenv(
            "COMFYUI_CHECKPOINT",
            "v1-5-pruned-emaonly-fp16.safetensors"
        )

    def check_connection(self):
        try:
            response = requests.get(
                f"{self.base_url}/system_stats",
                timeout=10
            )
            response.raise_for_status()

            return {
                "connected": True,
                "details": response.json()
            }

        except requests.RequestException as exc:
            return {
                "connected": False,
                "error": str(exc)
            }

    def build_workflow(
        self,
        prompt,
        negative_prompt="",
        width=512,
        height=512,
        steps=20,
        seed=None
    ):
        if seed is None:
            seed = random.randint(0, 2**32 - 1)

        if not negative_prompt:
            negative_prompt = (
                "blurry, low quality, distorted, "
                "bad anatomy, watermark, text, "
                "extra fingers, deformed"
            )

        workflow = {
            "1": {
                "class_type": "CheckpointLoaderSimple",
                "inputs": {
                    "ckpt_name": self.checkpoint
                }
            },

            "2": {
                "class_type": "CLIPTextEncode",
                "inputs": {
                    "text": prompt,
                    "clip": ["1", 1]
                }
            },

            "3": {
                "class_type": "CLIPTextEncode",
                "inputs": {
                    "text": negative_prompt,
                    "clip": ["1", 1]
                }
            },

            "4": {
                "class_type": "EmptyLatentImage",
                "inputs": {
                    "width": width,
                    "height": height,
                    "batch_size": 1
                }
            },

            "5": {
                "class_type": "KSampler",
                "inputs": {
                    "model": ["1", 0],
                    "positive": ["2", 0],
                    "negative": ["3", 0],
                    "latent_image": ["4", 0],
                    "seed": seed,
                    "steps": steps,
                    "cfg": 7.0,
                    "sampler_name": "euler",
                    "scheduler": "normal",
                    "denoise": 1.0
                }
            },

            "6": {
                "class_type": "VAEDecode",
                "inputs": {
                    "samples": ["5", 0],
                    "vae": ["1", 2]
                }
            },

            "7": {
                "class_type": "SaveImage",
                "inputs": {
                    "images": ["6", 0],
                    "filename_prefix": "LyricVideo"
                }
            }
        }

        return workflow, seed

    def generate_image(
        self,
        prompt,
        negative_prompt="",
        aspect_ratio="1:1",
        steps=20,
        seed=None
    ):
        dimensions = {
            "1:1": (512, 512),
            "16:9": (640, 360),
            "9:16": (360, 640)
        }

        if aspect_ratio not in dimensions:
            raise ValueError("Unsupported aspect ratio")

        width, height = dimensions[aspect_ratio]

        workflow, seed = self.build_workflow(
            prompt=prompt,
            negative_prompt=negative_prompt,
            width=width,
            height=height,
            steps=steps,
            seed=seed
        )

        response = requests.post(
            f"{self.base_url}/prompt",
            json={
                "prompt": workflow,
                "client_id": str(uuid.uuid4())
            },
            timeout=30
        )

        response.raise_for_status()

        prompt_id = response.json()["prompt_id"]

        deadline = time.monotonic() + 600

        while time.monotonic() < deadline:

            history_response = requests.get(
                f"{self.base_url}/history/{prompt_id}",
                timeout=15
            )

            history_response.raise_for_status()

            history = history_response.json()

            if prompt_id in history:
                result = history[prompt_id]

                status = result.get("status", {})

                if status.get("status_str") == "error":
                    raise RuntimeError(
                        f"ComfyUI generation failed: {status}"
                    )

                outputs = result.get("outputs", {})

                for output in outputs.values():
                    images = output.get("images", [])

                    if images:
                        image = images[0]

                        return {
                            "success": True,
                            "prompt_id": prompt_id,
                            "filename": image["filename"],
                            "subfolder": image.get("subfolder", ""),
                            "type": image.get("type", "output"),
                            "seed": seed,
                            "width": width,
                            "height": height,
                            "aspect_ratio": aspect_ratio
                        }

                if status.get("completed"):
                    raise RuntimeError(
                        "Generation completed without an image."
                    )

            time.sleep(2)

        raise TimeoutError(
            "Image generation timed out after 10 minutes."
        )

    def download_image(self, image_data, destination):
        response = requests.get(
            f"{self.base_url}/view",
            params={
                "filename": image_data["filename"],
                "subfolder": image_data.get("subfolder", ""),
                "type": image_data.get("type", "output")
            },
            timeout=60
        )

        response.raise_for_status()

        destination = Path(destination)

        destination.parent.mkdir(
            parents=True,
            exist_ok=True
        )

        destination.write_bytes(response.content)

        return str(destination)
