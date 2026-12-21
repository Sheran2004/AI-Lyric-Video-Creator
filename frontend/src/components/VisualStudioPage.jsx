import { useState, useRef } from "react";

import {
  Image as ImageIcon,
  Sparkles,
  RefreshCw,
  Download,
  Trash2,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Maximize2,
  X,
  Clapperboard,
  Settings2,
  Wifi,
  WifiOff,
  Upload,
  Square,
  Palette,
} from "lucide-react";

import "./VisualStudioPage.css";

const SERVER_URL = "http://127.0.0.1:8765";
const API_URL = `${SERVER_URL}/api`;

export default function VisualStudioPage({
  projects,
  setProjects,
}) {
  const [projectId, setProjectId] = useState("");

  const selectedProject =
    projects.find((p) => p.id === projectId) ||
    projects[0];

  return (
    <div className="vs-page">
      <div className="vs-header">
        <div className="vs-header-icon">
          <ImageIcon size={28} />
        </div>

        <div>
          <h2>Visual Studio</h2>
          <p>
            Transform storyboard scenes into AI-generated visuals.
          </p>
        </div>
      </div>

      <div className="vs-panel">
        <label>Select Project</label>

        <select
          value={selectedProject?.id || ""}
          onChange={(e) => setProjectId(e.target.value)}
        >
          {!projects.length && (
            <option value="">No projects available</option>
          )}

          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>

      {selectedProject ? (
        <VisualWorkspace
          key={selectedProject.id}
          project={selectedProject}
          setProjects={setProjects}
        />
      ) : (
        <div className="vs-empty">
          <ImageIcon size={42} />
          <h3>No project selected</h3>
          <p>Create a project to start generating visuals.</p>
        </div>
      )}
    </div>
  );
}

function VisualWorkspace({ project, setProjects }) {
  const scenes = project.storyboard?.scenes || [];
  const visuals = project.visuals || [];

  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [steps, setSteps] = useState(20);
  const [seed, setSeed] = useState("");
  const [negativePrompt, setNegativePrompt] = useState(
    "blurry, low quality, watermark, text, distorted"
  );

  const [prompts, setPrompts] = useState({});
  const [selectedImages, setSelectedImages] = useState(project.selected_visuals || {});
  const [generatingScene, setGeneratingScene] = useState(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const stopRequested = useRef(false);
    const [stopping, setStopping] = useState(false);
    const [visualStyle, setVisualStyle] = useState("Storyboard Default");
    const [customStyle, setCustomStyle] = useState("");
  const [connection, setConnection] = useState("unknown");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(null);
  const [uploadingScene, setUploadingScene] = useState(null);

  const busy =
  generatingScene !== null ||
  batchGenerating ||
  uploadingScene !== null;

  const completedScenes = scenes.filter((scene) =>
    visuals.some(
      (visual) => visual.scene_number === scene.scene_number
    )
  ).length;

  function getPrompt(scene) {
    return (
      prompts[scene.scene_number] ??
      scene.image_prompt ??
      scene.visual_description ??
      ""
    );
  }

  function getStyledPrompt(scene) {
  const originalPrompt = getPrompt(scene).trim();

  const styles = {
    "Storyboard Default": "",
    "Cinematic Realistic":
      "photorealistic cinematic photography, realistic textures, cinematic lighting, natural colors, film composition",

    "Historical Cinematic":
      "historical cinematic realism, authentic period architecture, realistic clothing, atmospheric lighting, detailed environments",

    "Dark Cinematic":
      "dark cinematic atmosphere, dramatic shadows, moody lighting, deep contrast, realistic details",

    "Anime":
      "high quality anime illustration, expressive composition, detailed backgrounds, cinematic anime lighting",

    "3D Animation":
      "cinematic 3D animation, detailed materials, soft global illumination, expressive composition",

    "Digital Illustration":
      "professional digital illustration, detailed artwork, artistic lighting, cohesive color palette",

    "Fantasy":
      "epic fantasy environment, magical atmosphere, dramatic lighting, detailed cinematic composition",

    "Custom": customStyle.trim(),
  };

  const style = styles[visualStyle] || "";

  return [originalPrompt, style]
    .filter(Boolean)
    .join(", ");
}

  function updateVisuals(newVisuals) {
    setProjects((previous) =>
      previous.map((item) =>
        item.id === project.id
          ? { ...item, visuals: newVisuals }
          : item
      )
    );
  }

  async function readResponse(response) {
    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Request failed."
      );
    }

    return data;
  }

  async function checkConnection() {
    setChecking(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/projects/visual-studio/status`
      );

      const data = await readResponse(response);

      setConnection(data.connected ? "online" : "offline");

      if (!data.connected) {
        setError("ComfyUI is not running.");
      }
    } catch {
      setConnection("offline");
      setError("Unable to connect to the backend.");
    } finally {
      setChecking(false);
    }
  }

  async function requestGeneration(scene) {
    const prompt = getStyledPrompt(scene);

    if (!prompt) {
      throw new Error(
        `Scene ${scene.scene_number} has no image prompt.`
      );
    }

    const body = {
      scene_number: scene.scene_number,
      prompt,
      negative_prompt: negativePrompt,
      aspect_ratio: aspectRatio,
      steps: Number(steps),
    };

    if (seed !== "") {
      const numericSeed = Number(seed);

      if (
        !Number.isInteger(numericSeed) ||
        numericSeed < 0 ||
        numericSeed > 4294967295
      ) {
        throw new Error("Enter a valid seed.");
      }

      body.seed = numericSeed;
    }

    const response = await fetch(
      `${API_URL}/projects/${project.id}/visuals/generate`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );

    const data = await readResponse(response);

    updateVisuals(data.visuals);

    await selectPreferredImage(
    scene.scene_number,
    data.visual.id
    );

    setConnection("online");

    return data;
  }

  async function generateScene(scene) {
    if (busy) return;

    setGeneratingScene(scene.scene_number);
    setError("");
    setMessage("");

    try {
      await requestGeneration(scene);

      setMessage(
        `Scene ${scene.scene_number} generated successfully.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setGeneratingScene(null);
    }
  }

  async function generateAll(missingOnly = false) {
  if (busy || !scenes.length) return;

  const targetScenes = missingOnly
    ? scenes.filter(
        (scene) =>
          !visuals.some(
            (visual) =>
              visual.scene_number === scene.scene_number
          )
      )
    : scenes;

  if (!targetScenes.length) {
    setMessage("All scenes already have images.");
    return;
  }

  stopRequested.current = false;

  setStopping(false);
  setBatchGenerating(true);
  setProgress(0);
  setError("");
  setMessage("");

  let completed = 0;

  try {
    for (const scene of targetScenes) {
      if (stopRequested.current) {
        break;
      }

      setGeneratingScene(scene.scene_number);

      await requestGeneration(scene);

      completed += 1;

      setProgress(
        Math.round(
          (completed / targetScenes.length) * 100
        )
      );
    }

    if (completed === targetScenes.length) {
      setMessage(
        `Successfully generated ${completed} scene(s).`
      );
    } else if (stopRequested.current) {
      setMessage(
        `Generation stopped. ${completed} of ${targetScenes.length} scenes completed.`
      );
    }
  } catch (err) {
    setError(
      `Stopped after ${completed} scenes: ${err.message}`
    );
  } finally {
    setGeneratingScene(null);
    setBatchGenerating(false);
    setStopping(false);

    stopRequested.current = false;
  }
}

function stopBatchGeneration() {
  stopRequested.current = true;
  setStopping(true);

  setMessage(
    "Stopping after the current image finishes..."
  );
}

  async function selectPreferredImage(sceneNumber, visualId) {
    setError("");
    setMessage("");

    try {
        const response = await fetch(
        `${API_URL}/projects/${project.id}/visuals/select`,
        {
            method: "PUT",
            headers: {
            "Content-Type": "application/json",
            },
            body: JSON.stringify({
            scene_number: sceneNumber,
            visual_id: visualId,
            }),
        }
        );

        const data = await readResponse(response);

        setSelectedImages(data.selected_visuals);

        setProjects((previous) =>
        previous.map((item) =>
            item.id === project.id
            ? {
                ...item,
                selected_visuals: data.selected_visuals,
                }
            : item
        )
        );

        setMessage(
        `Preferred image saved for Scene ${sceneNumber}.`
        );
    } catch (err) {
        setError(err.message);
    }
    }

  async function deleteImage(visual) {
    if (busy) return;

    if (!window.confirm("Delete this image permanently?")) {
      return;
    }

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/projects/${project.id}/visuals/${visual.id}`,
        {
          method: "DELETE",
        }
      );

      const data = await readResponse(response);

      setSelectedImages(data.selected_visuals || {});

        setProjects((previous) =>
        previous.map((item) =>
            item.id === project.id
            ? {
                ...item,
                visuals: data.visuals,
                selected_visuals: data.selected_visuals || {},
                }
            : item
        )
        );

        setMessage("Image deleted.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function uploadImage(scene, file) {
    if (!file || busy) return;

    const allowedTypes = [
        "image/png",
        "image/jpeg",
        "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
        setError("Only PNG, JPG and WebP images are allowed.");
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        setError("Maximum image size is 10 MB.");
        return;
    }

    setUploadingScene(scene.scene_number);
    setError("");
    setMessage("");

    try {
        const formData = new FormData();

        formData.append("scene_number", scene.scene_number);
        formData.append("file", file);

        const response = await fetch(
        `${API_URL}/projects/${project.id}/visuals/upload`,
        {
            method: "POST",
            body: formData,
        }
        );

        const data = await readResponse(response);

        updateVisuals(data.visuals);

        await selectPreferredImage(
        scene.scene_number,
        data.visual.id
        );

        setMessage(
        `Image uploaded successfully for Scene ${scene.scene_number}.`
        );
    } catch (err) {
        setError(err.message);
    } finally {
        setUploadingScene(null);
    }
    }

  async function downloadImage(visual) {
    try {
      const response = await fetch(
        `${SERVER_URL}${visual.image_url}`
      );

      if (!response.ok) {
        throw new Error("Unable to download image.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        `scene-${visual.scene_number}-${visual.id}.png`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="vs-stats">
        <div className="vs-stat">
          <Clapperboard size={22} />
          <span>Total Scenes</span>
          <strong>{scenes.length}</strong>
        </div>

        <div className="vs-stat">
          <CheckCircle2 size={22} />
          <span>Scenes Ready</span>
          <strong>{completedScenes}</strong>
        </div>

        <div className="vs-stat">
          <ImageIcon size={22} />
          <span>Generated Images</span>
          <strong>{visuals.length}</strong>
        </div>

        <div className="vs-stat">
          <Sparkles size={22} />
          <span>AI Model</span>
          <strong className="vs-model-name">SD 1.5</strong>
        </div>
      </div>

      <div className="vs-panel">
        <div className="vs-panel-heading">
          <div>
            <h3>
              <Settings2 size={19} />
              Generation Settings
            </h3>

            <p>Local AI image generation powered by ComfyUI.</p>
          </div>

          <button
            className={`vs-button vs-connection ${connection}`}
            onClick={checkConnection}
            disabled={checking || busy}
          >
            {checking ? (
              <LoaderCircle className="vs-spin" size={16} />
            ) : connection === "online" ? (
              <Wifi size={16} />
            ) : (
              <WifiOff size={16} />
            )}

            {checking
              ? "Checking..."
              : connection === "online"
              ? "Connected"
              : connection === "offline"
              ? "Reconnect"
              : "Check Connection"}
          </button>
        </div>

        <div className="vs-settings-grid">
          <div>
            <label>Aspect Ratio</label>

            <div className="vs-ratios">
              {["16:9", "9:16", "1:1"].map((ratio) => (
                <button
                  key={ratio}
                  disabled={busy}
                  className={`vs-ratio ${
                    aspectRatio === ratio ? "selected" : ""
                  }`}
                  onClick={() => setAspectRatio(ratio)}
                >
                  <span
                    className={`vs-ratio-shape ratio-${ratio.replace(
                      ":",
                      "-"
                    )}`}
                  />
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label>Sampling Steps: {steps}</label>

            <input
              type="range"
              min="10"
              max="30"
              value={steps}
              disabled={busy}
              onChange={(e) => setSteps(Number(e.target.value))}
            />
          </div>

          <div>
            <label>Seed (Optional)</label>

            <input
              type="number"
              min="0"
              max="4294967295"
              value={seed}
              placeholder="Random seed"
              disabled={busy}
              onChange={(e) => setSeed(e.target.value)}
            />
          </div>
        </div>

<div className="vs-style-settings">
  <label>
    <Palette size={16} />
    Common Visual Style
  </label>

  <select
    value={visualStyle}
    disabled={busy}
    onChange={(e) => setVisualStyle(e.target.value)}
  >
    <option>Storyboard Default</option>
    <option>Cinematic Realistic</option>
    <option>Historical Cinematic</option>
    <option>Dark Cinematic</option>
    <option>Anime</option>
    <option>3D Animation</option>
    <option>Digital Illustration</option>
    <option>Fantasy</option>
    <option>Custom</option>
  </select>

  {visualStyle === "Custom" && (
    <textarea
      rows={3}
      value={customStyle}
      disabled={busy}
      placeholder="Describe your preferred visual style..."
      onChange={(e) => setCustomStyle(e.target.value)}
    />
  )}

  <p>
    Apply a common artistic direction to newly generated
    storyboard visuals.
  </p>
</div>

        <label>Negative Prompt</label>

        <textarea
          rows={2}
          value={negativePrompt}
          disabled={busy}
          onChange={(e) => setNegativePrompt(e.target.value)}
        />

        <div className="vs-generation-footer">
  <span>
    Local generation • No paid image API
  </span>

  <div className="vs-batch-actions">
    {batchGenerating ? (
      <button
        className="vs-button vs-stop-button"
        disabled={stopping}
        onClick={stopBatchGeneration}
      >
        {stopping ? (
          <LoaderCircle
            className="vs-spin"
            size={17}
          />
        ) : (
          <Square size={17} />
        )}

        {stopping ? "Stopping..." : "Stop Batch"}
      </button>
    ) : (
      <button
        className="vs-button vs-missing-button"
        disabled={
          busy ||
          !scenes.length ||
          completedScenes === scenes.length
        }
        onClick={() => generateAll(true)}
      >
        <ImageIcon size={17} />
        Generate Missing ({scenes.length - completedScenes})
      </button>
    )}

    <button
      className="vs-button vs-primary"
      disabled={busy || !scenes.length}
      onClick={() => generateAll(false)}
    >
      {batchGenerating ? (
        <LoaderCircle
          className="vs-spin"
          size={18}
        />
      ) : (
        <Sparkles size={18} />
      )}

      {batchGenerating
        ? `Generating... ${progress}%`
        : "Generate All Scenes"}
    </button>
  </div>
</div>

        {batchGenerating && (
          <div className="vs-progress">
            <div style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>

      {error && (
        <div className="vs-alert vs-error">
          <AlertCircle size={19} />
          {error}
        </div>
      )}

      {message && (
        <div className="vs-alert vs-success">
          <CheckCircle2 size={19} />
          {message}
        </div>
      )}

      {!scenes.length ? (
        <div className="vs-empty">
          <Clapperboard size={42} />
          <h3>No storyboard available</h3>
          <p>Generate a storyboard in AI Storyboard first.</p>
        </div>
      ) : (
        <div className="vs-scene-grid">
          {scenes.map((scene) => {
            const history = visuals.filter(
              (item) => item.scene_number === scene.scene_number
            );

            const current =
              history.find(
                (item) =>
                  item.id === selectedImages[scene.scene_number]
              ) || history[history.length - 1];

            const isGenerating =
              generatingScene === scene.scene_number;

            return (
              <div
                className="vs-scene-card"
                key={scene.scene_number}
              >
                <div className="vs-scene-heading">
                  <span className="vs-scene-number">
                    Scene {scene.scene_number}
                  </span>

                  <span
                    className={`vs-scene-status ${
                      current ? "ready" : ""
                    }`}
                  >
                    {isGenerating
                      ? "Generating"
                      : current
                      ? "Ready"
                      : "Pending"}
                  </span>
                </div>

                <h3>{scene.title}</h3>

                <div className="vs-image-preview">
                  {current ? (
                    <>
                      <img
                        src={`${SERVER_URL}${current.image_url}`}
                        alt={scene.title}
                        loading="lazy"
                      />

                      <button
                        className="vs-expand"
                        onClick={() => setPreview(current)}
                        title="Full preview"
                      >
                        <Maximize2 size={18} />
                      </button>
                    </>
                  ) : (
                    <div className="vs-placeholder">
                      <ImageIcon size={44} />
                      <span>No image generated</span>
                    </div>
                  )}

                  {isGenerating && (
                    <div className="vs-generating-overlay">
                      <LoaderCircle
                        className="vs-spin"
                        size={38}
                      />
                      <strong>Generating visual...</strong>
                      <span>Please wait</span>
                    </div>
                  )}
                </div>

                <label>Image Prompt</label>

                <textarea
                  rows={4}
                  value={getPrompt(scene)}
                  disabled={busy}
                  onChange={(e) =>
                    setPrompts((previous) => ({
                      ...previous,
                      [scene.scene_number]: e.target.value,
                    }))
                  }
                />

                {current && (
                  <div className="vs-image-meta">
                    <span>
                      {current.width} × {current.height}
                    </span>
                    <span>{current.aspect_ratio}</span>
                    <span>{history.length} version(s)</span>
                    {selectedImages[scene.scene_number] === current.id && (
                    <span className="vs-preferred-badge">
                        <CheckCircle2 size={13} />
                        Preferred Image
                    </span>
                    )}
                  </div>
                )}

                {history.length > 1 && (
                  <div className="vs-history">
                    {history.map((item) => (
                      <button
                        key={item.id}
                        className={
                          current?.id === item.id ? "active" : ""
                        }
                        disabled={busy}
                        onClick={() =>
                        selectPreferredImage(
                            scene.scene_number,
                            item.id
                        )
                        }
                      >
                        <img
                          src={`${SERVER_URL}${item.image_url}`}
                          alt="Generated version"
                          loading="lazy"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="vs-scene-actions">
                    <input
                        type="file"
                        id={`vs-upload-${project.id}-${scene.scene_number}`}
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: "none" }}
                        disabled={busy}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";

                            if (file) {
                            uploadImage(scene, file);
                            }
                        }}
                        />

                        <button
                        className="vs-button vs-icon-button"
                        disabled={busy}
                        title="Upload custom image"
                        onClick={() =>
                            document
                            .getElementById(
                                `vs-upload-${project.id}-${scene.scene_number}`
                            )
                            ?.click()
                        }
                        >
                        {uploadingScene === scene.scene_number ? (
                            <LoaderCircle className="vs-spin" size={18} />
                        ) : (
                            <Upload size={18} />
                        )}
                        </button>
                  <button
                    className="vs-button vs-primary"
                    disabled={busy}
                    onClick={() => generateScene(scene)}
                  >
                    {isGenerating ? (
                      <LoaderCircle
                        className="vs-spin"
                        size={16}
                      />
                    ) : current ? (
                      <RefreshCw size={16} />
                    ) : (
                      <Sparkles size={16} />
                    )}

                    {isGenerating
                      ? "Generating..."
                      : current
                      ? "Regenerate"
                      : "Generate"}
                  </button>

                  {current && (
                    <>
                      <button
                        className="vs-button vs-icon-button"
                        onClick={() => downloadImage(current)}
                        title="Download image"
                      >
                        <Download size={18} />
                      </button>

                      <button
                        className="vs-button vs-icon-button vs-danger"
                        disabled={busy}
                        onClick={() => deleteImage(current)}
                        title="Delete image"
                      >
                        <Trash2 size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {preview && (
        <div
          className="vs-modal"
          onClick={() => setPreview(null)}
        >
          <div
            className="vs-modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="vs-modal-close"
              onClick={() => setPreview(null)}
            >
              <X size={24} />
            </button>

            <img
              src={`${SERVER_URL}${preview.image_url}`}
              alt={preview.scene_title || "Generated visual"}
            />

            <div className="vs-modal-footer">
              <strong>{preview.scene_title}</strong>

              <button
                className="vs-button vs-primary"
                onClick={() => downloadImage(preview)}
              >
                <Download size={17} />
                Download
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
