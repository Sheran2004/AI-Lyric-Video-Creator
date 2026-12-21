import { useState, useEffect } from "react";

import {
  Video,
  WandSparkles,
  Image as ImageIcon,
  Film,
  Download,
  Trash2,
  LoaderCircle,
  Sparkles,
  Clock,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Upload,
} from "lucide-react";

import "./AIVideoStudioPage.css";

const BASE_URL = "http://127.0.0.1:8765";
const API = `${BASE_URL}/api/ai-video`;

const MODES = [
  {
    name: "Text to Motion",
    key: "text-to-motion",
    status: "motion_graphics",
    icon: WandSparkles,
    description: "Create animated text and motion graphics.",
  },
  {
    name: "Text to Video",
    key: "text-to-video",
    status: "text_to_video",
    icon: Video,
    description: "Generate cinematic videos from text.",
  },
  {
    name: "Image to Video",
    key: "image-to-video",
    status: "image_to_video",
    icon: ImageIcon,
    description: "Animate your images using AI.",
  },
  {
    name: "Storyboard to Video",
    key: "storyboard-to-video",
    status: "storyboard_to_video",
    icon: Film,
    description: "Convert storyboard scenes into AI videos.",
  },
];

const EXAMPLES = {
  "text-to-motion": [
    "Golden particles around cinematic title text",
    "Neon purple futuristic motion graphics",
    "Elegant Islamic geometric animation",
  ],
  "text-to-video": [
    "Cinematic ocean waves at golden sunset",
    "A waterfall flowing through a green forest",
    "Rain falling on a futuristic city at night",
  ],
  "image-to-video": [
    "Smooth cinematic camera movement",
    "Gentle wind and natural environmental movement",
    "Slow cinematic dolly forward, consistent subject",
  ],
};

async function readResponse(response) {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : JSON.stringify(data.detail || "Request failed")
    );
  }

  return data;
}

function formatSize(bytes) {
  if (!bytes) return "Unknown";

  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

function modeName(key) {
  return MODES.find((item) => item.key === key)?.name
    || "Generated Video";
}

export default function AIVideoStudioPage() {
  const [mode, setMode] = useState("text-to-video");

  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);

  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [title, setTitle] = useState("");

  const [ratio, setRatio] = useState("1:1");
  const [motionDuration, setMotionDuration] = useState(5);
  const [duration, setDuration] = useState(1);
  const [fps, setFps] = useState(8);
  const [steps, setSteps] = useState(10);
  const [strength, setStrength] = useState(0.65);
  const [seed, setSeed] = useState("");

  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [sceneNumbers, setSceneNumbers] = useState([]);

  const [videos, setVideos] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("all");

  const [generating, setGenerating] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isMotion = mode === "text-to-motion";
  const isText = mode === "text-to-video";
  const isImage = mode === "image-to-video";
  const isStoryboard = mode === "storyboard-to-video";

  const currentMode = MODES.find(
    (item) => item.key === mode
  );

  const ready = Boolean(status?.[currentMode.status]);

  const currentProject = projects.find(
    (item) => item.id === projectId
  );

  const scenes = currentProject?.storyboard?.scenes || [];

  const frames = duration * fps;

  async function refreshStatus() {
    setChecking(true);

    try {
      const response = await fetch(`${API}/status`);
      setStatus(await readResponse(response));
    } catch (err) {
      setStatus(null);
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  async function loadLibrary() {
    try {
      const response = await fetch(`${API}/library`);
      const data = await readResponse(response);

      const items = data.videos || [];

      setVideos(items);

      setSelected((previous) =>
        items.find((item) => item.id === previous?.id)
        || items[0]
        || null
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadProjects() {
    try {
      const response = await fetch(
        `${BASE_URL}/api/projects`
      );

      const data = await readResponse(response);

      const items = Array.isArray(data)
        ? data
        : data.projects || [];

      setProjects(items);

      setProjectId((previous) =>
        items.some((item) => item.id === previous)
          ? previous
          : items[0]?.id || ""
      );
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshStatus();
      loadLibrary();
      loadProjects();
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!generating) return;

    const started = Date.now();

    const timer = setInterval(() => {
      setElapsed(
        Math.floor((Date.now() - started) / 1000)
      );
    }, 1000);

    return () => clearInterval(timer);
  }, [generating]);

  useEffect(() => {
    if (!imagePreview) return;

    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  function changeMode(value) {
    setMode(value);
    setPrompt("");
    setNegativePrompt("");
    setError("");
    setMessage("");

    if (value === "storyboard-to-video") {
      loadProjects();
    }
  }

  function changeDuration(value) {
    setDuration(value);

    if (value === 2) {
      setFps(4);
    }
  }

  function handleImage(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (![
      "image/png",
      "image/jpeg",
      "image/webp",
    ].includes(file.type)) {
      setError("Please select PNG, JPEG or WEBP.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Maximum image size is 10 MB.");
      event.target.value = "";
      return;
    }

    setError("");
    setImage(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function toggleScene(number) {
    setSceneNumbers((previous) =>
      previous.includes(number)
        ? previous.filter((item) => item !== number)
        : [...previous, number]
    );
  }

  function selectAllScenes() {
    setSceneNumbers(
      scenes.map((scene) => scene.scene_number)
    );
  }

  const canGenerate =
    ready &&
    !generating &&
    !status?.generating &&
    (
      isStoryboard
        ? Boolean(projectId && sceneNumbers.length)
        : isImage
        ? Boolean(image)
        : prompt.trim().length >= 3
    );

  async function generateVideo() {
    if (!canGenerate) return;

    setError("");
    setMessage("");

    if (!isMotion && frames > 8) {
      setError("Maximum 8 frames allowed.");
      return;
    }

    if (
      isText &&
      seed !== "" &&
      (
        !Number.isInteger(Number(seed)) ||
        Number(seed) < 0 ||
        Number(seed) > 4294967295
      )
    ) {
      setError("Invalid seed.");
      return;
    }

    setGenerating(true);
    setElapsed(0);

    try {
      let endpoint;
      let options;

      const common = {
        aspect_ratio: ratio,
        duration,
        fps,
        steps,
      };

      if (isMotion) {
        endpoint = `${API}/motion/generate`;

        options = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: prompt.trim(),
            title: title.trim(),
            aspect_ratio: ratio,
            duration: motionDuration,
          }),
        };
      }

      if (isText) {
        endpoint = `${API}/text/generate`;

        options = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...common,
            prompt: prompt.trim(),
            negative_prompt: negativePrompt.trim(),
            seed: seed === "" ? null : Number(seed),
          }),
        };
      }

      if (isImage) {
        endpoint = `${API}/image/generate`;

        const form = new FormData();

        form.append("image", image);
        form.append("prompt", prompt.trim());
        form.append(
          "negative_prompt",
          negativePrompt.trim()
        );

        Object.entries({
          ...common,
          strength,
        }).forEach(([key, value]) => {
          form.append(key, String(value));
        });

        options = {
          method: "POST",
          body: form,
        };
      }

      if (isStoryboard) {
        endpoint = `${API}/storyboard/generate`;

        options = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...common,
            strength,
            project_id: projectId,
            scene_numbers: sceneNumbers,
          }),
        };
      }

      const response = await fetch(endpoint, options);

      const data = await readResponse(response);

      const generated = (
        data.videos ||
        (data.video ? [data.video] : [])
      ).map((item) => ({
        ...item,
        mode: item.mode || mode,
      }));

      if (generated.length) {
        setVideos((previous) => [
          ...generated,
          ...previous.filter(
            (item) => !generated.some(
              (video) => video.id === item.id
            )
          ),
        ]);

        setSelected(generated[0]);
        setFilter("all");

        setMessage(
          `${generated.length} video(s) generated successfully.`
        );
      }

      if (data.failed?.length) {
        setError(
          data.failed.map(
            (item) =>
              `Scene ${item.scene_number}: ${item.error}`
          ).join("\n")
        );
      } else if (!generated.length) {
        setError("No video was generated.");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
      refreshStatus();
    }
  }

  function category(video) {
    return video.mode === "text-to-motion"
      ? "motion"
      : "generated";
  }

  function downloadUrl(video) {
    return video.download_url
      ? `${BASE_URL}${video.download_url}`
      : `${API}/${category(video)}/${video.id}/download`;
  }

  async function deleteVideo(video) {
    if (generating) return;

    if (!window.confirm("Delete this video permanently?")) {
      return;
    }

    try {
      const response = await fetch(
        `${API}/${category(video)}/${video.id}`,
        { method: "DELETE" }
      );

      await readResponse(response);

      await loadLibrary();

      setMessage("Video deleted.");
    } catch (err) {
      setError(err.message);
    }
  }

  const filteredVideos = videos.filter(
    (video) => filter === "all" || video.mode === filter
  );

  return (
    <div className="avs-page">
      <div className="avs-header">
        <div>
          <h2>
            <Sparkles size={26} />
            AI Video Studio
          </h2>

          <p>
            Create cinematic AI videos and motion graphics.
          </p>
        </div>

        <button
          className="avs-secondary-btn"
          disabled={checking || generating}
          onClick={refreshStatus}
        >
          <RefreshCw size={16} />
          {checking ? "Checking..." : "Refresh Engine"}
        </button>
      </div>

      <div className="avs-engine-status">
        <div>
          {status?.text_to_video ? (
            <CheckCircle2 size={19} color="#22c55e" />
          ) : (
            <AlertCircle size={19} color="#f59e0b" />
          )}

          <strong>
            AnimateDiff: {
              status?.text_to_video
                ? "Connected"
                : "Not Ready"
            }
          </strong>
        </div>

        <span>Local GPU Generation</span>
        <span>Low Memory Mode</span>
        <span>No Video API Charges</span>
      </div>

      <div className="avs-modes">
        {MODES.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.key}
              disabled={generating}
              className={
                `avs-mode ${mode === item.key ? "active" : ""}`
              }
              onClick={() => changeMode(item.key)}
            >
              <Icon size={25} />

              <strong>{item.name}</strong>

              <p>{item.description}</p>

              <span className={
                status?.[item.status]
                  ? "avs-ready-label"
                  : "avs-pending-label"
              }>
                {status?.[item.status]
                  ? "Available"
                  : "Not Ready"}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="avs-error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {message && (
        <div className="avs-success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      <div className="avs-grid">
        <section className="avs-panel">
          <h3>
            <WandSparkles size={21} />
            {currentMode.name}
          </h3>

          {isImage && (
            <>
              <label>
                <Upload size={16} /> Upload Source Image
              </label>

              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={generating}
                onChange={handleImage}
              />

              {imagePreview && (
                <div className="avs-source-image">
                  <img
                    src={imagePreview}
                    alt="Source preview"
                  />

                  <p>{image?.name}</p>

                  <button
                    className="avs-secondary-btn"
                    disabled={generating}
                    onClick={() => {
                      setImage(null);
                      setImagePreview("");
                    }}
                  >
                    <Trash2 size={15} />
                    Remove Image
                  </button>
                </div>
              )}
            </>
          )}

          {isStoryboard ? (
            <>
              <label>Select Project</label>

              <select
                value={projectId}
                disabled={generating}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setSceneNumbers([]);
                }}
              >
                <option value="">Select project</option>

                {projects.map((project) => (
                  <option
                    key={project.id}
                    value={project.id}
                  >
                    {project.name}
                  </option>
                ))}
              </select>

              <label>
                Select Scenes ({sceneNumbers.length})
              </label>

              <div className="avs-options">
                <button
                  disabled={generating || !scenes.length}
                  onClick={selectAllScenes}
                >
                  Select All
                </button>

                <button
                  disabled={generating}
                  onClick={() => setSceneNumbers([])}
                >
                  Clear
                </button>
              </div>

              <div className="avs-scene-list">
                {scenes.map((scene) => {
                  const hasImage = (
                    currentProject?.visuals || []
                  ).some(
                    (visual) =>
                      visual.scene_number === scene.scene_number
                  );

                  return (
                    <label
                      key={scene.scene_number}
                      className="avs-scene-option"
                    >
                      <input
                        type="checkbox"
                        disabled={generating}
                        checked={sceneNumbers.includes(
                          scene.scene_number
                        )}
                        onChange={() =>
                          toggleScene(scene.scene_number)
                        }
                      />

                      <div>
                        <strong>
                          Scene {scene.scene_number}:{" "}
                          {scene.title}
                        </strong>

                        <small>
                          {hasImage
                            ? "Animate scene image"
                            : "Generate from scene prompt"}
                        </small>
                      </div>
                    </label>
                  );
                })}

                {!scenes.length && (
                  <p className="avs-muted">
                    Generate a storyboard first.
                  </p>
                )}
              </div>

              <div className="avs-info">
                <strong>Sequential Generation</strong>

                <p>
                  {sceneNumbers.length} selected scene(s).
                  Each scene generates a separate AI clip.
                </p>

                <small>
                  Existing scene images are preferred.
                  Missing images use storyboard prompts.
                </small>
              </div>
            </>
          ) : (
            <>
              <label>
                {isImage
                  ? "Motion Prompt (Optional)"
                  : "Describe Your Video"}
              </label>

              <textarea
                value={prompt}
                disabled={generating}
                maxLength={2000}
                rows={5}
                placeholder={
                  isImage
                    ? "Describe how the image should move..."
                    : "Describe your cinematic video..."
                }
                onChange={(event) =>
                  setPrompt(event.target.value)
                }
              />

              <div className="avs-character-count">
                {prompt.length}/2000
              </div>

              {isMotion ? (
                <>
                  <label>Title Text (Optional)</label>

                  <input
                    value={title}
                    maxLength={100}
                    disabled={generating}
                    onChange={(event) =>
                      setTitle(event.target.value)
                    }
                  />
                </>
              ) : (
                <>
                  <label>Negative Prompt (Optional)</label>

                  <textarea
                    value={negativePrompt}
                    disabled={generating}
                    maxLength={2000}
                    rows={3}
                    placeholder="Blurry, distorted, flickering..."
                    onChange={(event) =>
                      setNegativePrompt(event.target.value)
                    }
                  />
                </>
              )}
            </>
          )}

          <label>Aspect Ratio</label>

          <div className="avs-options">
            {["16:9", "9:16", "1:1"].map((value) => (
              <button
                key={value}
                disabled={generating}
                className={ratio === value ? "active" : ""}
                onClick={() => setRatio(value)}
              >
                {value}
              </button>
            ))}
          </div>

          <label>Duration Per Clip</label>

          <div className="avs-options">
            {(isMotion ? [3, 5, 10, 15] : [1, 2]).map(
              (value) => (
                <button
                  key={value}
                  disabled={generating}
                  className={
                    (isMotion ? motionDuration : duration)
                      === value ? "active" : ""
                  }
                  onClick={() =>
                    isMotion
                      ? setMotionDuration(value)
                      : changeDuration(value)
                  }
                >
                  {value}s
                </button>
              )
            )}
          </div>

          {!isMotion && (
            <>
              <label>Frame Rate</label>

              <div className="avs-options">
                {[4, 8].map((value) => (
                  <button
                    key={value}
                    disabled={
                      generating || duration * value > 8
                    }
                    className={fps === value ? "active" : ""}
                    onClick={() => setFps(value)}
                  >
                    {value} FPS
                  </button>
                ))}
              </div>

              <label>Sampling Steps: {steps}</label>

              <input
                type="range"
                min="5"
                max="20"
                value={steps}
                disabled={generating}
                onChange={(event) =>
                  setSteps(Number(event.target.value))
                }
              />

              {(isImage || isStoryboard) && (
                <>
                  <label>
                    Motion Strength: {
                      Math.round(strength * 100)
                    }%
                  </label>

                  <input
                    type="range"
                    min="0.2"
                    max="0.9"
                    step="0.05"
                    value={strength}
                    disabled={generating}
                    onChange={(event) =>
                      setStrength(Number(event.target.value))
                    }
                  />

                  <small className="avs-muted">
                    Lower values preserve the source image.
                    Higher values allow greater visual changes.
                  </small>
                </>
              )}

              {isText && (
                <>
                  <label>Seed (Optional)</label>

                  <input
                    type="number"
                    min="0"
                    max="4294967295"
                    value={seed}
                    disabled={generating}
                    placeholder="Random seed"
                    onChange={(event) =>
                      setSeed(event.target.value)
                    }
                  />
                </>
              )}

              <div className="avs-info">
                <strong>Low Memory Mode</strong>

                <p>
                  AnimateDiff · {frames} frames · {fps} FPS
                </p>

                <small>
                  Maximum 8 generated frames per clip.
                </small>
              </div>
            </>
          )}

          <button
            className="avs-generate-btn"
            disabled={!canGenerate}
            onClick={generateVideo}
          >
            {generating ? (
              <>
                <LoaderCircle
                  size={20}
                  className="avs-spin"
                />

                Generating... {elapsed}s
              </>
            ) : (
              <>
                <Sparkles size={20} />

                {isStoryboard
                  ? `Generate ${sceneNumbers.length} Scene(s)`
                  : isImage
                  ? "Animate Image"
                  : isMotion
                  ? "Generate Motion Video"
                  : "Generate AI Video"}
              </>
            )}
          </button>

          {generating && (
            <div className="avs-generating">
              <div className="avs-progress-track">
                <div className="avs-progress-animation" />
              </div>

              <p>
                {isStoryboard
                  ? "Generating selected scenes sequentially..."
                  : "Generating your video..."}
                {" "}Keep the backend running.
              </p>
            </div>
          )}

          {!isStoryboard && (
            <div className="avs-examples">
              <h4>Prompt Examples</h4>

              {(EXAMPLES[mode] || []).map((example) => (
                <button
                  key={example}
                  disabled={generating}
                  onClick={() => setPrompt(example)}
                >
                  <Sparkles size={14} />
                  {example}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="avs-panel">
          <h3>
            <Video size={21} />
            Video Preview
          </h3>

          {selected ? (
            <>
              <div className="avs-preview">
                <video
                  key={selected.id}
                  src={`${BASE_URL}${selected.video_url}`}
                  controls
                  loop
                  playsInline
                  preload="metadata"
                />
              </div>

              <div className="avs-video-details">
                <h4>
                  {selected.title || "Generated Video"}
                </h4>

                <span className="avs-mode-tag">
                  {modeName(selected.mode)}
                </span>

                <p>{selected.prompt}</p>

                <div className="avs-detail-grid">
                  {[
                    [
                      "Engine",
                      selected.engine || "Motion Graphics",
                    ],
                    ["Duration", `${selected.duration}s`],
                    [
                      "Resolution",
                      `${selected.width} × ${selected.height}`,
                    ],
                    ["Frame Rate", `${selected.fps} FPS`],
                    ["File Size", formatSize(selected.size)],
                    [
                      "Generation Time",
                      selected.generation_time != null
                        ? `${selected.generation_time}s`
                        : "Not recorded",
                    ],
                    [
                      "Scene",
                      selected.scene_number || "Standalone",
                    ],
                    [
                      "Source",
                      selected.source || modeName(selected.mode),
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <a
                className="avs-download-btn"
                href={downloadUrl(selected)}
              >
                <Download size={19} />
                Download MP4
              </a>
            </>
          ) : (
            <div className="avs-empty">
              <Video size={50} />

              <h3>No Video Selected</h3>

              <p>
                Generate or select a video to preview.
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="avs-gallery">
        <div className="avs-gallery-header">
          <h3>
            <Film size={22} />
            Generated Videos ({videos.length})
          </h3>

          <div className="avs-gallery-tools">
            <button
              className="avs-secondary-btn"
              onClick={loadLibrary}
            >
              <RefreshCw size={15} />
              Refresh
            </button>

            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value)
              }
            >
              <option value="all">All Videos</option>

              {MODES.map((item) => (
                <option
                  key={item.key}
                  value={item.key}
                >
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!filteredVideos.length ? (
          <div className="avs-empty">
            <Film size={35} />
            <p>No videos in this category.</p>
          </div>
        ) : (
          <div className="avs-gallery-grid">
            {filteredVideos.map((video) => (
              <article
                key={video.id}
                className={
                  `avs-video-card ${
                    selected?.id === video.id
                      ? "selected"
                      : ""
                  }`
                }
              >
                <button
                  className="avs-thumbnail"
                  onClick={() => setSelected(video)}
                >
                  <video
                    src={`${BASE_URL}${video.video_url}#t=0.1`}
                    muted
                    playsInline
                    preload="metadata"
                  />

                  <span className="avs-duration">
                    <Clock size={12} />
                    {video.duration}s
                  </span>
                </button>

                <div className="avs-card-content">
                  <span className="avs-mode-tag">
                    {modeName(video.mode)}
                  </span>

                  <h4>
                    {video.title || "Generated Video"}
                  </h4>

                  <p>
                    {video.width} × {video.height}
                    {" · "}
                    {video.fps} FPS
                  </p>

                  <div className="avs-card-actions">
                    <button
                      onClick={() => setSelected(video)}
                    >
                      <Video size={15} />
                      Preview
                    </button>

                    <a
                      href={downloadUrl(video)}
                      title="Download"
                    >
                      <Download size={17} />
                    </a>

                    <button
                      disabled={generating}
                      onClick={() => deleteVideo(video)}
                      title="Delete"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}