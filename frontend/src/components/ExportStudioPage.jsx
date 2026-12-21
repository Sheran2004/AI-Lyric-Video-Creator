
import { useState, useEffect } from "react";

import {
  Download,
  Film,
  Play,
  Trash2,
  RefreshCw,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Settings2,
} from "lucide-react";

import "./ExportStudioPage.css";

const BASE = "http://127.0.0.1:8765";

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Request failed"
    );
  }

  return data;
}

function formatSize(bytes) {
  return bytes
    ? `${(bytes / 1048576).toFixed(2)} MB`
    : "-";
}

function ExportWorkspace({ project }) {
  const endpoint =
    `${BASE}/api/projects/${project.id}/exports`;

  const [editor, setEditor] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [starting, setStarting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadJobs() {
    const data = await request(endpoint);

    const items = Array.isArray(data)
      ? data
      : data.exports || data.jobs || [];

    setJobs(items);
  }

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const [editorData, exportData] = await Promise.all([
          request(
            `${BASE}/api/projects/${project.id}/editor`
          ),
          request(endpoint),
        ]);

        if (ignore) return;

        setEditor(editorData.editor);

        setJobs(
          Array.isArray(exportData)
            ? exportData
            : exportData.exports || exportData.jobs || []
        );
      } catch (err) {
        if (!ignore) setError(err.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [endpoint, project.id]);

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const data = await request(endpoint);

        setJobs(
          Array.isArray(data)
            ? data
            : data.exports || data.jobs || []
        );
      } catch {
        // Keep the last available job status.
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [endpoint]);

  const settings = editor?.settings || {};
  const scenes = editor?.scenes || [];

  const activeJob = jobs.find(
    (job) =>
      job.status === "queued" ||
      job.status === "rendering"
  );

  const selected =
    jobs.find(
      (job) =>
        job.id === selectedId &&
        job.status === "completed"
    ) ||
    jobs.find((job) => job.status === "completed");

  const missingScenes = scenes.filter(
    (scene) => !scene.visual_id && !scene.video_id
  ).length;

  async function startRender() {
    setError("");
    setMessage("");

    if (!scenes.length) {
      setError("Import a storyboard in Video Editor first.");
      return;
    }

    if (!project.audio_file) {
      setError("Upload project audio first.");
      return;
    }

    if (
      missingScenes &&
      !window.confirm(
        `${missingScenes} scenes have no visuals. ` +
        "These scenes will use the background color. Continue?"
      )
    ) {
      return;
    }

    setStarting(true);

    try {
      const data = await request(`${endpoint}/render`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      if (data.export) {
        setJobs((previous) => [
          data.export,
          ...previous.filter(
            (job) => job.id !== data.export.id
          ),
        ]);
      }

      setMessage("Video rendering started.");

      await loadJobs();
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  }

  async function deleteExport(job) {
    if (!window.confirm("Delete this exported video?")) {
      return;
    }

    try {
      await request(`${endpoint}/${job.id}`, {
        method: "DELETE",
      });

      if (selectedId === job.id) {
        setSelectedId("");
      }

      await loadJobs();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="es-empty">
        <LoaderCircle className="es-spin" size={32} />
        Loading Export Studio...
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="es-alert es-error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {message && (
        <div className="es-alert es-success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      <div className="es-grid">
        <section className="es-panel">
          <h3>
            <Settings2 size={21} />
            Export Settings
          </h3>

          <p className="es-muted">
            Uses your saved Video Editor timeline and settings.
          </p>

          <div className="es-settings">
            {[
              ["Project", project.name],
              ["Format", "MP4 (H.264 + AAC)"],
              ["Aspect Ratio", settings.aspect_ratio || "-"],
              ["Resolution", settings.resolution || "-"],
              ["Frame Rate", `${settings.fps || 30} FPS`],
              [
                "Duration",
                `${Number(editor?.duration || 0).toFixed(2)}s`,
              ],
              ["Scenes", scenes.length],
              [
                "AI Video Clips",
                scenes.filter((scene) => scene.video_id).length,
              ],
              [
                "Subtitles",
                settings.subtitles_enabled
                  ? "Enabled"
                  : "Disabled",
              ],
              ["Audio Volume", `${settings.audio_volume ?? 100}%`],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          {missingScenes > 0 && (
            <div className="es-alert es-warning">
              {missingScenes} scenes have no image or video.
            </div>
          )}

          <button
            className="es-primary"
            disabled={
              starting ||
              Boolean(activeJob) ||
              !scenes.length
            }
            onClick={startRender}
          >
            {starting || activeJob ? (
              <>
                <LoaderCircle
                  size={20}
                  className="es-spin"
                />
                Rendering Video...
              </>
            ) : (
              <>
                <Film size={20} />
                Render Final Video
              </>
            )}
          </button>

          {activeJob && (
            <div className="es-progress">
              <div className="es-progress-label">
                <span>
                  {activeJob.message || "Rendering..."}
                </span>

                <strong>{activeJob.progress || 0}%</strong>
              </div>

              <div className="es-progress-track">
                <div
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, activeJob.progress || 0)
                    )}%`,
                  }}
                />
              </div>

              <p className="es-muted">
                Keep the backend running until rendering finishes.
              </p>
            </div>
          )}
        </section>

        <section className="es-panel">
          <h3>
            <Play size={21} />
            Final Video Preview
          </h3>

          {selected ? (
            <>
              <video
                key={selected.id}
                className="es-preview"
                src={`${endpoint}/${selected.id}/video`}
                controls
                playsInline
                preload="metadata"
              />

              <div className="es-settings">
                <div>
                  <span>File Size</span>
                  <strong>{formatSize(selected.size)}</strong>
                </div>

                <div>
                  <span>Resolution</span>
                  <strong>
                    {selected.width && selected.height
                      ? `${selected.width} × ${selected.height}`
                      : "-"}
                  </strong>
                </div>
              </div>

              <a
                className="es-primary"
                href={`${endpoint}/${selected.id}/download`}
              >
                <Download size={20} />
                Download Final MP4
              </a>
            </>
          ) : (
            <div className="es-empty">
              <Film size={50} />
              <h3>No completed video</h3>
              <p>Render your timeline to preview the final video.</p>
            </div>
          )}
        </section>
      </div>

      <section className="es-panel es-history">
        <div className="es-heading">
          <h3>Export History ({jobs.length})</h3>

          <button
            className="es-secondary"
            onClick={() =>
              loadJobs().catch((err) => setError(err.message))
            }
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {!jobs.length && (
          <div className="es-empty">
            No exports yet.
          </div>
        )}

        {jobs.map((job) => (
          <article className="es-job" key={job.id}>
            <div className="es-job-icon">
              <Film size={24} />
            </div>

            <div className="es-job-info">
              <strong>{job.project_name || project.name}</strong>

              <span>
                {job.status} | {job.progress || 0}%
              </span>

              <small>{job.message}</small>

              {job.error && (
                <small className="es-job-error">
                  {job.error}
                </small>
              )}
            </div>

            <div className="es-job-actions">
              {job.status === "completed" && (
                <>
                  <button
                    className="es-secondary"
                    onClick={() => setSelectedId(job.id)}
                  >
                    <Play size={16} />
                    Preview
                  </button>

                  <a
                    className="es-secondary"
                    href={`${endpoint}/${job.id}/download`}
                  >
                    <Download size={17} />
                  </a>
                </>
              )}

              {!["queued", "rendering"].includes(job.status) && (
                <button
                  className="es-secondary"
                  onClick={() => deleteExport(job)}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
    </>
  );
}

export default function ExportStudioPage({ projects = [] }) {
  const [projectId, setProjectId] = useState("");

  const project =
    projects.find((item) => item.id === projectId) ||
    projects[0];

  return (
    <div className="es-page">
      <header className="es-header">
        <div className="es-header-icon">
          <Download size={28} />
        </div>

        <div>
          <h2>Export Studio</h2>
          <p>Render and download your finished music video.</p>
        </div>
      </header>

      <div className="es-project-selector">
        <label>Select Project</label>

        <select
          value={project?.id || ""}
          onChange={(event) => setProjectId(event.target.value)}
        >
          {!projects.length && (
            <option value="">No projects available</option>
          )}

          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      {project ? (
        <ExportWorkspace key={project.id} project={project} />
      ) : (
        <div className="es-empty">
          Create a project first.
        </div>
      )}
    </div>
  );
}
