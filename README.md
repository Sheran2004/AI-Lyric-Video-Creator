
# AI Lyric Video Creator

An AI-powered platform for creating lyric videos, music videos,
animated scenes, and motion graphics using local AI models and
an integrated video editing workflow.

Built with React, FastAPI, ComfyUI, Stable Diffusion,
AnimateDiff, Whisper, Groq, and FFmpeg.

![Python](https://img.shields.io/badge/Python-3.12-blue)
![React](https://img.shields.io/badge/React-19-61DAFB)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688)
![FFmpeg](https://img.shields.io/badge/FFmpeg-Video_Processing-green)
![ComfyUI](https://img.shields.io/badge/ComfyUI-Local_AI-purple)
![Platform](https://img.shields.io/badge/Platform-Windows-blue)

## Overview

AI Lyric Video Creator combines audio analysis, automatic
transcription, AI-assisted storytelling, image generation,
video generation, motion graphics, timeline editing, and
video rendering into a single web application.

The platform is designed to reduce dependence on paid
video-generation services by using locally hosted AI models
and open-source multimedia tools where possible.

## Features

### Project Management

- Create and manage video projects
- Upload audio files
- Save project progress
- Manage generated images and videos

### Audio Analysis

- Audio duration detection
- BPM estimation
- Beat detection
- Interactive audio waveform
- Audio playback controls

### Lyrics Studio

- Automatic audio transcription
- Timestamped lyrics
- AI-assisted lyrics correction
- Editable lyrics
- TXT and SRT export
- Multilingual text support

### AI Storyboard

- AI-assisted storyboard generation
- Scene descriptions
- Camera directions
- Scene duration management
- Mood and visual style suggestions
- Image generation prompts
- Editable storyboard scenes

### Visual Studio

- Local AI image generation
- Stable Diffusion integration through ComfyUI
- Custom image uploads
- Scene-specific image selection
- Multiple aspect ratios
- Generated image history

### AI Video Studio

Four video creation modes:

1. Text to Motion
2. Text to Video
3. Image to Video
4. Storyboard to Video

Additional capabilities:

- AnimateDiff integration
- Prompt-based video generation
- Image animation
- Storyboard scene animation
- Configurable generation settings
- Generated video library
- MP4 preview and download

### Video Editor

- Multi-track timeline
- Audio synchronization
- Image and video scene selection
- Automatic storyboard video assignment
- Scene duration adjustment
- Video clip looping
- Camera motion effects for images
- Cut and fade transitions
- Subtitle editing and styling
- Aspect ratio and resolution controls

### Export Studio

- FFmpeg-based MP4 rendering
- H.264 video encoding
- AAC audio encoding
- 480p, 720p and 1080p export options
- Configurable frame rate
- Subtitle rendering
- Render progress tracking
- Export history
- Video preview and download

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, JavaScript, CSS, Webpack |
| Backend | Python, FastAPI, Uvicorn |
| Audio Processing | Whisper, FFmpeg, audio analysis tools |
| AI Text Processing | Groq API |
| Image Generation | ComfyUI, Stable Diffusion |
| Video Generation | AnimateDiff, ComfyUI |
| Motion Graphics | Pillow, FFmpeg |
| Video Rendering | FFmpeg |
| Storage | Local JSON and filesystem |
| UI Icons | Lucide React |

## Application Architecture

```mermaid
flowchart TD
    A[React Frontend] --> B[FastAPI Backend]
    B --> C[Audio Analysis]
    B --> D[Whisper Transcription]
    B --> E[Groq API]
    B --> F[ComfyUI]
    B --> G[FFmpeg]
    B --> H[Local Project Storage]
    F --> I[Stable Diffusion]
    F --> J[AnimateDiff]
    C --> K[Video Editor]
    D --> K
    E --> K
    I --> K
    J --> K
    K --> G
    G --> L[Final MP4 Video]
```

## Project Structure

```text
AI-Lyric-Video-Creator/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── services/
│   │   └── main.py
│   └── storage/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── App.jsx
│   │   └── App.css
│   └── package.json
├── .env.example
├── .gitignore
├── requirements.txt
├── START.bat
└── README.md
```

## Prerequisites

- Windows 10 or Windows 11
- Python 3.12
- Node.js 22 or compatible version
- npm
- Git
- FFmpeg and FFprobe available in PATH
- ComfyUI for local image and video generation
- Groq API key for AI-assisted text features
- Compatible Whisper transcription setup

For local AI generation, a compatible NVIDIA GPU is
recommended. Generation settings should be adjusted
according to available RAM and VRAM.

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/Sheran2004/AI-Lyric-Video-Creator.git
cd AI-Lyric-Video-Creator
```

### 2. Create a Python virtual environment

```powershell
py -3.12 -m venv venv
.\venv\Scripts\Activate.ps1
```

### 3. Install backend dependencies

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Install frontend dependencies

```powershell
cd frontend
npm install
cd ..
```

### 5. Configure environment variables

```powershell
Copy-Item .env.example .env
```

Open `.env` and configure the required API key and
ComfyUI settings.

Never commit your actual `.env` file.

### 6. Configure local AI models

Install ComfyUI and the following custom nodes:

- ComfyUI-AnimateDiff-Evolved
- ComfyUI-VideoHelperSuite

Required model files:

- v1-5-pruned-emaonly-fp16.safetensors
- mm_sd_v15_v2.ckpt

Model files are not included in this repository.

Configure the checkpoint and motion model paths
according to your ComfyUI installation.

The Whisper executable and transcription model must
also be configured for the local environment.

## Running the Application

### Start the backend

From the project root:

```powershell
.\venv\Scripts\Activate.ps1

python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8765
```

Backend API:

http://127.0.0.1:8765

Swagger documentation:

http://127.0.0.1:8765/docs

### Start the frontend

Open another terminal:

```powershell
cd frontend
npm run dev
```

Application:

http://127.0.0.1:5173

### Start ComfyUI

Launch your configured ComfyUI installation on:

http://127.0.0.1:8188

ComfyUI is required for local AI image and video generation,
but is not required for editing or exporting existing media.

### Windows launcher

Run `START.bat` to access the startup menu.

The included launcher uses the original development
machine's ComfyUI Desktop configuration. Update its
paths before using it on another computer.

## Production Build

```powershell
cd frontend
npm run build
```

For memory-constrained systems:

```powershell
$env:NODE_OPTIONS="--max-old-space-size=1536"
npm run build -- --no-optimization-minimize
```

The low-memory build disables JavaScript minification
and produces a larger bundle.

## Video Creation Workflow

1. Create a project.
2. Upload an audio file.
3. Analyze the audio.
4. Generate and edit lyrics.
5. Generate an AI storyboard.
6. Generate or upload scene images.
7. Generate AI video clips.
8. Arrange scenes in the Video Editor.
9. Configure subtitles and export settings.
10. Render and download the final MP4.

## Hardware and Performance

The project was developed using:

- NVIDIA GeForce RTX 2050 with 4GB VRAM
- 8GB system RAM
- 11th Gen Intel processor
- Windows
- Low-VRAM AI generation settings

The application uses short AI-generated video clips
that can be repeated within longer timeline scenes.

## Current Limitations

- Local AI video generation is limited to short clips
  in the current low-memory configuration.
- AI-generated clips may have limited native resolution.
- Longer scenes may repeat generated video clips.
- Groq-powered features require internet access and
  are subject to provider usage limits.
- Motion graphics currently use predefined animation styles.
- Dissolve transitions are not currently supported.
- Project storage is local rather than cloud-based.
- The application is intended for local, single-user use.
- Production deployment, authentication, and multi-user
  security are outside the current project scope.

## Privacy

Audio files, generated media, and project data are stored
locally. Features using external AI APIs may send relevant
text or prompts to the configured service provider.

API keys, AI models, generated media, and private project
data are excluded from version control.

## Future Improvements

- Longer AI video generation
- Higher-resolution AI models
- Advanced transitions
- Improved subtitle animations
- GPU-accelerated export
- Advanced timeline editing
- Portable installation and configuration

## Author

**Mohammad Sheran Asgar**

B.Tech Computer Science and Engineering

GitHub: https://github.com/Sheran2004

## Acknowledgements

- React
- FastAPI
- ComfyUI
- Stable Diffusion
- AnimateDiff
- Whisper
- Groq
- FFmpeg
- Pillow
- Lucide React
- WaveSurfer.js

Third-party tools and AI models are subject to their
respective licenses and usage terms.
