import { useState, useEffect, useRef } from "react";

import {
  Film,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Save,
  RefreshCw,
  Image as ImageIcon,
  Music2,
  Captions,
  Settings2,
  LoaderCircle,
  Plus,
  Trash2,
  AlertCircle,
} from "lucide-react";

import "./VideoEditorPage.css";

const BASE_URL = window.location.origin;
const API_URL = `${BASE_URL}/api`;

function formatTime(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(value / 60);
  const remaining = Math.floor(value % 60);

  return `${String(minutes).padStart(2, "0")}:${String(
    remaining
  ).padStart(2, "0")}`;
}

async function readResponse(response) {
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

function EditorWorkspace({ project, setProjects }) {
  const audioRef = useRef(null);
  const videoRef = useRef(null);
  const [aiVideos, setAiVideos] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;

    async function loadVideos() {
      try {
        const response = await fetch(
          `${API_URL}/ai-video/library`
        );
        const data = await readResponse(response);

        if (!ignore) {
          setAiVideos(
            (data.videos || []).filter(
              (video) =>
                !video.project_id ||
                video.project_id === project.id
            )
          );
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      }
    }

    loadVideos();

    return () => {
      ignore = true;
    };
  }, [project.id]);

  const [editor, setEditor] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedScene, setSelectedScene] = useState(null);
  const [activeTab, setActiveTab] = useState("Scene");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const endpoint = `${API_URL}/projects/${project.id}/editor`;

  useEffect(() => {
    let ignore = false;

    async function loadEditor() {
      try {
        const response = await fetch(endpoint);
        const data = await readResponse(response);

        if (!ignore) {
          setEditor(data.editor);
          setSelectedScene(
            data.editor.scenes?.[0]?.id || null
          );
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadEditor();

    return () => {
      ignore = true;
    };
  }, [endpoint]);

  const scenes = editor?.scenes || [];
  const subtitles = editor?.subtitles || [];
  const settings = editor?.settings || {};

  const duration = editor?.duration || 0;
  const playbackDuration = audioDuration || duration;

  const activeScene =
    scenes.find(
      (scene) =>
        currentTime >= scene.start &&
        currentTime < scene.end
    ) ||
    (currentTime >= duration
      ? scenes[scenes.length - 1]
      : null);

  const activeVideoUrl = activeScene?.video_url || null;
  const activeSceneStart = activeScene?.start || 0;

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !activeVideoUrl) return;

    function syncVideo() {
      if (!Number.isFinite(video.duration) || !video.duration) {
        return;
      }

      const target =
        Math.max(0, currentTime - activeSceneStart)
        % video.duration;

      if (!playing || Math.abs(video.currentTime - target) > 0.3) {
        video.currentTime = target;
      }

      if (playing && video.paused) {
        video.play().catch(() => {});
      } else if (!playing) {
        video.pause();
      }
    }

    syncVideo();

    video.addEventListener("loadedmetadata", syncVideo);

    return () => {
      video.removeEventListener("loadedmetadata", syncVideo);
    };
  }, [activeVideoUrl, activeSceneStart, currentTime, playing]);

  const activeSubtitle = subtitles.find(
    (subtitle) =>
      currentTime >= subtitle.start &&
      currentTime < subtitle.end
  );

  const editingScene = scenes.find(
    (scene) => scene.id === selectedScene
  );

  const missingScenes = scenes.filter(
    (scene) => !scene.visual_id && !scene.video_id
  ).length;

  function seek(time) {
    const nextTime = Math.max(
      0,
      Math.min(Number(time) || 0, playbackDuration)
    );

    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }

    setCurrentTime(nextTime);
  }

  async function togglePlayback() {
    const audio = audioRef.current;

    if (!audio) return;

    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setError("Unable to play audio.");
      }
    } else {
      audio.pause();
    }
  }

  function updateSetting(key, value) {
    setEditor((previous) => ({
      ...previous,
      settings: {
        ...previous.settings,
        [key]: value,
      },
    }));
  }

  function updateScene(id, changes) {
    setEditor((previous) => {
      let position = 0;

      const updatedScenes = previous.scenes.map((scene) => {
        const updated =
          scene.id === id
            ? { ...scene, ...changes }
            : { ...scene };

        updated.duration = Math.max(
          0.1,
          Number(updated.duration) || 0.1
        );

        updated.start = Number(position.toFixed(3));

        position += updated.duration;

        updated.end = Number(position.toFixed(3));

        return updated;
      });

      return {
        ...previous,
        scenes: updatedScenes,
        duration: Number(position.toFixed(3)),
      };
    });
  }

  function fitToAudio() {
    if (!audioDuration || !duration || !scenes.length) {
      return;
    }

    const factor = audioDuration / duration;

    setEditor((previous) => {
      let position = 0;

      const updatedScenes = previous.scenes.map((scene) => {
        const start = position;
        position += scene.duration * factor;

        return {
          ...scene,
          start,
          end: position,
          duration: position - start,
        };
      });

      return {
        ...previous,
        scenes: updatedScenes,
        duration: audioDuration,
      };
    });

    setMessage("Scene durations fitted to audio.");
  }

  function updateSubtitle(id, changes) {
    setEditor((previous) => ({
      ...previous,
      subtitles: previous.subtitles.map((subtitle) =>
        subtitle.id === id
          ? { ...subtitle, ...changes }
          : subtitle
      ),
    }));
  }

  function addSubtitle() {
    if (currentTime >= playbackDuration) return;

    setEditor((previous) => ({
      ...previous,
      subtitles: [
        ...previous.subtitles,
        {
          id: crypto.randomUUID(),
          start: currentTime,
          end: Math.min(
            currentTime + 3,
            playbackDuration
          ),
          text: "New subtitle",
        },
      ],
    }));
  }

  function deleteSubtitle(id) {
    setEditor((previous) => ({
      ...previous,
      subtitles: previous.subtitles.filter(
        (subtitle) => subtitle.id !== id
      ),
    }));
  }

  function storeEditor(updatedEditor) {
    setEditor(updatedEditor);

    setProjects((previous) =>
      previous.map((item) =>
        item.id === project.id
          ? {
              ...item,
              video_editor: updatedEditor,
            }
          : item
      )
    );
  }

  async function saveTimeline() {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(editor),
      });

      const data = await readResponse(response);

      storeEditor(data.editor);
      setMessage("Timeline saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function importTimeline() {
    const confirmed = window.confirm(
      "Re-import storyboard? Existing timeline edits will be replaced."
    );

    if (!confirmed) return;

    audioRef.current?.pause();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${endpoint}/import`,
        { method: "POST" }
      );

      const data = await readResponse(response);

      storeEditor(data.editor);

      setSelectedScene(
        data.editor.scenes?.[0]?.id || null
      );

      seek(0);
      setMessage("Storyboard imported successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="ve-empty">
        <LoaderCircle className="ve-spin" size={32} />
        Loading video editor...
      </div>
    );
  }

  if (!editor) {
    return (
      <div className="ve-empty">
        <AlertCircle size={30} />
        {error || "Unable to load timeline."}
      </div>
    );
  }

  const ratio =
    settings.aspect_ratio === "9:16"
      ? "9 / 16"
      : settings.aspect_ratio === "1:1"
      ? "1 / 1"
      : "16 / 9";

  const imageUrl = activeScene?.image_url
    ? new URL(activeScene.image_url, BASE_URL).href
    : null;

  return (
    <div className="ve-workspace">
      <audio
        ref={audioRef}
        src={`${endpoint}/audio`}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setAudioDuration(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setError("Audio could not be loaded.")}
      />

      <div className="ve-toolbar">
        <div className="ve-project-info">
          <strong>{project.name}</strong>
          <span>
            {scenes.length} scenes Â· {formatTime(duration)}
          </span>
        </div>

        <div className="ve-actions">
          <button
            disabled={saving}
            onClick={importTimeline}
          >
            <RefreshCw size={16} />
            Import Storyboard
          </button>

          <button
            className="ve-primary"
            disabled={saving}
            onClick={saveTimeline}
          >
            {saving ? (
              <LoaderCircle
                size={16}
                className="ve-spin"
              />
            ) : (
              <Save size={16} />
            )}
            Save Timeline
          </button>
        </div>
      </div>

      {error && (
        <div className="ve-alert ve-error">{error}</div>
      )}

      {message && (
        <div className="ve-alert ve-success">{message}</div>
      )}

      {missingScenes > 0 && (
        <div className="ve-alert ve-warning">
          <AlertCircle size={17} />
          {missingScenes} scenes have no image or video.
          Generate them in Visual Studio.
        </div>
      )}

      {audioDuration > 0 &&
        Math.abs(audioDuration - duration) > 0.15 && (
          <div className="ve-alert ve-warning">
            Timeline and audio durations differ.
            <button onClick={fitToAudio}>
              Fit to Audio
            </button>
          </div>
        )}

      <div className="ve-main-grid">
        <section className="ve-panel">
          <div className="ve-panel-heading">
            <Film size={18} />
            Video Preview
            <span>{settings.aspect_ratio}</span>
          </div>

          <div className="ve-preview-area">
            <div
              className="ve-preview"
              style={{
                aspectRatio: ratio,
                background: settings.background_color,
              }}
            >
              {activeVideoUrl ? (
                <video
                  key={activeVideoUrl}
                  ref={videoRef}
                  src={new URL(activeVideoUrl, BASE_URL).href}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  className="ve-ai-video-preview"
                />
              ) : imageUrl ? (
                <img
                  src={imageUrl}
                  alt={activeScene?.title || "Scene"}
                />
              ) : (
                <div className="ve-placeholder">
                  <ImageIcon size={42} />
                  <span>No scene image</span>
                </div>
              )}

              {settings.subtitles_enabled &&
                activeSubtitle && (
                  <div
                    className={`ve-preview-subtitle ve-subtitle-${settings.subtitle_position}`}
                    dir="auto"
                    style={{
                      color: settings.subtitle_color,
                      fontFamily: settings.subtitle_font,
                      fontSize: `clamp(12px, ${
                        settings.subtitle_size / 12
                      }cqw, 60px)`,
                      textShadow: settings.subtitle_outline
                        ? "2px 2px 3px black, -1px -1px 2px black"
                        : "none",
                    }}
                  >
                    {activeSubtitle.text}
                  </div>
                )}
            </div>
          </div>

          <div className="ve-playback">
            <button
              title="Back 5 seconds"
              onClick={() => seek(currentTime - 5)}
            >
              <SkipBack size={19} />
            </button>

            <button
              className="ve-play"
              onClick={togglePlayback}
              title={playing ? "Pause" : "Play"}
            >
              {playing ? (
                <Pause size={22} />
              ) : (
                <Play size={22} />
              )}
            </button>

            <button
              title="Forward 5 seconds"
              onClick={() => seek(currentTime + 5)}
            >
              <SkipForward size={19} />
            </button>

            <span>
              {formatTime(currentTime)} /{" "}
              {formatTime(playbackDuration)}
            </span>
          </div>

          <input
            className="ve-seek"
            type="range"
            min="0"
            max={playbackDuration || 0.1}
            step="0.01"
            value={Math.min(currentTime, playbackDuration)}
            onChange={(e) => seek(e.target.value)}
          />

          <div className="ve-current-scene">
            {activeScene?.title || "No active scene"}
          </div>
        </section>

        <section className="ve-panel">
          <div className="ve-panel-heading">
            <Settings2 size={18} />
            Inspector
          </div>

          <div className="ve-tabs">
            {["Scene", "Subtitles", "Settings"].map((tab) => (
              <button
                key={tab}
                className={activeTab === tab ? "active" : ""}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="ve-inspector">
            {activeTab === "Scene" && editingScene && (
              <>
                <label>Scene title</label>
                <input
                  value={editingScene.title}
                  onChange={(e) =>
                    updateScene(editingScene.id, {
                      title: e.target.value,
                    })
                  }
                />

                <label>Duration (seconds)</label>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={Number(
                    editingScene.duration.toFixed(2)
                  )}
                  onChange={(e) =>
                    updateScene(editingScene.id, {
                      duration: Number(e.target.value),
                    })
                  }
                />

                <label>AI-generated video</label>

                <select
                  value={editingScene.video_id || ""}
                  onChange={(e) => {
                    const video = aiVideos.find(
                      (item) => item.id === e.target.value
                    );

                    updateScene(editingScene.id, {
                      video_id: video?.id || null,
                      video_url: video?.video_url || null,
                      ...(video ? { motion: "none" } : {}),
                    });
                  }}
                >
                  <option value="">Use scene image</option>

                  {aiVideos.map((video) => (
                    <option key={video.id} value={video.id}>
                      {video.title || "AI Video"}
                      {" - "}
                      {video.duration}s
                    </option>
                  ))}
                </select>

                {editingScene.video_id && (
                  <small>
                    AI video will loop to fill the scene duration.
                    It takes priority over the scene image.
                  </small>
                )}

                <button
                  onClick={() => {
                    setEditor((previous) => ({
                      ...previous,
                      scenes: previous.scenes.map((scene) => {
                        const video = aiVideos.find(
                          (item) =>
                            item.project_id === project.id &&
                            item.scene_number === scene.scene_number &&
                            item.mode === "storyboard-to-video"
                        );

                        return video
                          ? {
                              ...scene,
                              video_id: video.id,
                              video_url: video.video_url,
                              motion: "none",
                            }
                          : scene;
                      }),
                    }));

                    setMessage(
                      "Matching storyboard videos applied. Save timeline."
                    );
                  }}
                >
                  Apply Storyboard Videos
                </button>

                <label>Scene image</label>
                <select
                  value={editingScene.visual_id || ""}
                  onChange={(e) => {
                    const visual = (
                      project.visuals || []
                    ).find(
                      (item) => item.id === e.target.value
                    );

                    updateScene(editingScene.id, {
                      visual_id: visual?.id || null,
                      image_url: visual?.image_url || null,
                    });
                  }}
                >
                  <option value="">No image</option>

                  {(project.visuals || [])
                    .filter(
                      (visual) =>
                        visual.scene_number ===
                        editingScene.scene_number
                    )
                    .map((visual, index) => (
                      <option
                        key={visual.id}
                        value={visual.id}
                      >
                        Image version {index + 1}
                      </option>
                    ))}
                </select>

                <label>Camera motion</label>
                <select
                  value={editingScene.motion}
                  onChange={(e) =>
                    updateScene(editingScene.id, {
                      motion: e.target.value,
                    })
                  }
                >
                  <option value="none">Static</option>
                  <option value="zoom-in">Zoom In</option>
                  <option value="zoom-out">Zoom Out</option>
                  <option value="pan-left">Pan Left</option>
                  <option value="pan-right">Pan Right</option>
                </select>

                <label>Transition</label>
                <select
                  value={editingScene.transition}
                  onChange={(e) =>
                    updateScene(editingScene.id, {
                      transition: e.target.value,
                    })
                  }
                >
                  <option value="cut">Cut</option>
                  <option value="fade">Fade</option>
                  <option value="dissolve" disabled>Dissolve (unsupported)</option>
                </select>

                <label>Transition duration</label>
                <input
                  type="number"
                  min="0"
                  max="3"
                  step="0.1"
                  value={editingScene.transition_duration}
                  onChange={(e) =>
                    updateScene(editingScene.id, {
                      transition_duration: Math.min(
                        3,
                        Math.max(0, Number(e.target.value))
                      ),
                    })
                  }
                />

                <small>
                  Motion and transition settings are saved
                  for the rendering engine.
                </small>
              </>
            )}

            {activeTab === "Scene" && !editingScene && (
              <p>Select a scene from the timeline.</p>
            )}

            {activeTab === "Subtitles" && (
              <>
                <button onClick={addSubtitle}>
                  <Plus size={16} />
                  Add Subtitle
                </button>

                <div className="ve-subtitle-list">
                  {subtitles.map((subtitle) => (
                    <div
                      className="ve-subtitle-card"
                      key={subtitle.id}
                    >
                      <div className="ve-subtitle-header">
                        <button
                          onClick={() => seek(subtitle.start)}
                        >
                          <Play size={13} />
                          {formatTime(subtitle.start)}
                        </button>

                        <button
                          title="Delete subtitle"
                          onClick={() =>
                            deleteSubtitle(subtitle.id)
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <textarea
                        rows={3}
                        dir="auto"
                        value={subtitle.text}
                        onChange={(e) =>
                          updateSubtitle(subtitle.id, {
                            text: e.target.value,
                          })
                        }
                      />

                      <div className="ve-two-columns">
                        <div>
                          <label>Start</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={subtitle.start}
                            onChange={(e) =>
                              updateSubtitle(subtitle.id, {
                                start: Number(e.target.value),
                              })
                            }
                          />
                        </div>

                        <div>
                          <label>End</label>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={subtitle.end}
                            onChange={(e) =>
                              updateSubtitle(subtitle.id, {
                                end: Number(e.target.value),
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeTab === "Settings" && (
              <>
                <label>Aspect ratio</label>
                <select
                  value={settings.aspect_ratio}
                  onChange={(e) =>
                    updateSetting(
                      "aspect_ratio",
                      e.target.value
                    )
                  }
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Portrait</option>
                  <option value="1:1">1:1 Square</option>
                </select>

                <label>Resolution</label>
                <select
                  value={settings.resolution}
                  onChange={(e) =>
                    updateSetting(
                      "resolution",
                      e.target.value
                    )
                  }
                >
                  <option>480p</option>
                  <option>720p</option>
                  <option>1080p</option>
                </select>

                <label>Frame rate</label>
                <select
                  value={settings.fps}
                  onChange={(e) =>
                    updateSetting(
                      "fps",
                      Number(e.target.value)
                    )
                  }
                >
                  {[24, 25, 30, 60].map((fps) => (
                    <option key={fps} value={fps}>
                      {fps} FPS
                    </option>
                  ))}
                </select>

                <label>
                  Audio volume: {settings.audio_volume}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={settings.audio_volume}
                  onChange={(e) => {
                    const volume = Number(e.target.value);

                    updateSetting("audio_volume", volume);

                    if (audioRef.current) {
                      audioRef.current.volume = volume / 100;
                    }
                  }}
                />

                <label>Background color</label>
                <input
                  type="color"
                  value={settings.background_color}
                  onChange={(e) =>
                    updateSetting(
                      "background_color",
                      e.target.value
                    )
                  }
                />

                <label className="ve-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.subtitles_enabled}
                    onChange={(e) =>
                      updateSetting(
                        "subtitles_enabled",
                        e.target.checked
                      )
                    }
                  />
                  Enable subtitles
                </label>

                <label>Subtitle font</label>
                <select
                  value={settings.subtitle_font}
                  onChange={(e) =>
                    updateSetting(
                      "subtitle_font",
                      e.target.value
                    )
                  }
                >
                  <option>Arial</option>
                  <option>Segoe UI</option>
                  <option>Georgia</option>
                  <option>Tahoma</option>
                  <option>Nirmala UI</option>
                  <option>Urdu Typesetting</option>
                  <option>Noto Nastaliq Urdu</option>
                </select>

                <label>
                  Subtitle size: {settings.subtitle_size}
                </label>
                <input
                  type="range"
                  min="12"
                  max="120"
                  value={settings.subtitle_size}
                  onChange={(e) =>
                    updateSetting(
                      "subtitle_size",
                      Number(e.target.value)
                    )
                  }
                />

                <label>Subtitle color</label>
                <input
                  type="color"
                  value={settings.subtitle_color}
                  onChange={(e) =>
                    updateSetting(
                      "subtitle_color",
                      e.target.value
                    )
                  }
                />

                <label>Subtitle position</label>
                <select
                  value={settings.subtitle_position}
                  onChange={(e) =>
                    updateSetting(
                      "subtitle_position",
                      e.target.value
                    )
                  }
                >
                  <option value="top">Top</option>
                  <option value="center">Center</option>
                  <option value="bottom">Bottom</option>
                </select>

                <label className="ve-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.subtitle_outline}
                    onChange={(e) =>
                      updateSetting(
                        "subtitle_outline",
                        e.target.checked
                      )
                    }
                  />
                  Subtitle outline
                </label>
              </>
            )}
          </div>
        </section>
      </div>

      <section className="ve-panel ve-timeline-panel">
        <div className="ve-panel-heading">
          <Film size={18} />
          Multi-track Timeline
          <span>{duration.toFixed(2)} seconds</span>
        </div>

        <div className="ve-timeline-scroll">
          <div className="ve-timeline">
            <div className="ve-track-labels">
              <div>Time</div>

              <div>
                <ImageIcon size={15} />
                Visuals
              </div>

              <div>
                <Music2 size={15} />
                Audio
              </div>

              <div>
                <Captions size={15} />
                Subtitles
              </div>
            </div>

            <div className="ve-tracks">
              <div
                className="ve-ruler"
                onClick={(e) => {
                  const rect =
                    e.currentTarget.getBoundingClientRect();

                  seek(
                    ((e.clientX - rect.left) / rect.width) *
                      duration
                  );
                }}
              >
                {Array.from({ length: 7 }, (_, index) => (
                  <span
                    key={index}
                    style={{
                      left: `${(index / 6) * 100}%`,
                    }}
                  >
                    {formatTime((duration / 6) * index)}
                  </span>
                ))}
              </div>

              <div className="ve-visual-track">
                {scenes.map((scene) => (
                  <button
                    key={scene.id}
                    className={`ve-clip ${
                      selectedScene === scene.id
                        ? "selected"
                        : ""
                    }`}
                    style={{
                      flexGrow: scene.duration,
                      flexBasis: 0,
                    }}
                    onClick={() => {
                      setSelectedScene(scene.id);
                      setActiveTab("Scene");
                      seek(scene.start);
                    }}
                  >
                    {scene.video_id ? (
                      <Film size={22} />
                    ) : scene.image_url ? (
                      <img
                        src={
                          new URL(
                            scene.image_url,
                            BASE_URL
                          ).href
                        }
                        alt=""
                      />
                    ) : (
                      <ImageIcon size={20} />
                    )}

                    <span>Scene {scene.scene_number}</span>
                  </button>
                ))}
              </div>

              <div
                className="ve-audio-track"
                onClick={(e) => {
                  const rect =
                    e.currentTarget.getBoundingClientRect();

                  seek(
                    ((e.clientX - rect.left) / rect.width) *
                      duration
                  );
                }}
              >
                <Music2 size={16} />
                <span>
                  {project.audio_file?.original_name ||
                    "Project Audio"}
                </span>
              </div>

              <div className="ve-subtitle-track">
                {subtitles.map((subtitle) => (
                  <button
                    key={subtitle.id}
                    className="ve-subtitle-clip"
                    title={subtitle.text}
                    style={{
                      left: `${
                        (subtitle.start /
                          Math.max(duration, 0.1)) *
                        100
                      }%`,
                      width: `${
                        ((subtitle.end - subtitle.start) /
                          Math.max(duration, 0.1)) *
                        100
                      }%`,
                    }}
                    onClick={() => {
                      setActiveTab("Subtitles");
                      seek(subtitle.start);
                    }}
                  >
                    {subtitle.text}
                  </button>
                ))}
              </div>

              <div
                className="ve-playhead"
                style={{
                  left: `${Math.min(
                    100,
                    (currentTime /
                      Math.max(duration, 0.1)) *
                      100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function VideoEditorPage({
  projects,
  setProjects,
}) {
  const [projectId, setProjectId] = useState("");

  const project =
    projects.find((item) => item.id === projectId) ||
    projects[0];

  return (
    <div className="ve-page">
      <div className="ve-page-header">
        <div className="ve-page-icon">
          <Film size={28} />
        </div>

        <div>
          <h2>Video Editor</h2>
          <p>
            Combine visuals, audio and synchronized lyrics
            into your video.
          </p>
        </div>
      </div>

      <div className="ve-project-selector">
        <label>Select Project</label>

        <select
          value={project?.id || ""}
          onChange={(e) => setProjectId(e.target.value)}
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
        <EditorWorkspace
          key={project.id}
          project={project}
          setProjects={setProjects}
        />
      ) : (
        <div className="ve-empty">
          <Film size={36} />
          Create a project to start editing.
        </div>
      )}
    </div>
  );
}
