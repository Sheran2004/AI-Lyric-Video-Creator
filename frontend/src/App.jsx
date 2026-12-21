import { useEffect, useState, useRef } from "react";
import WaveSurfer from "wavesurfer.js";
import VisualStudioPage from "./components/VisualStudioPage";
import VideoEditorPage from "./components/VideoEditorPage";
import AIVideoStudioPage from "./components/AIVideoStudioPage";
import ExportStudioPage from "./components/ExportStudioPage";

import {
  LayoutDashboard,
  FolderOpen,
  Plus,
  Music2,
  AudioLines,
  Captions,
  Sparkles,
  Clapperboard,
  Film,
  Download,
  Settings,
  Bell,
  Search,
  ChevronRight,
  Clock3,
  Trash2,
  X,
  LoaderCircle,
} from "lucide-react";

import "./App.css";

const API_URL = "http://127.0.0.1:8765/api";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "My Projects", icon: FolderOpen },
  { name: "Audio Analysis", icon: AudioLines },
  { name: "Lyrics Studio", icon: Captions },
  { name: "AI Storyboard", icon: Sparkles },
  { name: "Visual Studio", icon: Clapperboard },
  { name: "AI Video Studio", icon: Sparkles },
  { name: "Video Editor", icon: Film },
  { name: "Export Studio", icon: Download },
];

const pageContent = {
  "Audio Analysis": {
    title: "Audio Analysis Studio",
    description: "Analyze your uploaded music, beats, rhythm and mood.",
    icon: AudioLines,
    features: ["Audio Waveform", "BPM Detection", "Music Mood Analysis", "Beat Detection"],
  },
  "Lyrics Studio": {
    title: "Lyrics Studio",
    description: "Transcribe, edit and synchronize your song lyrics.",
    icon: Captions,
    features: ["Automatic Transcription", "Lyrics Editor", "Word Synchronization", "SRT Export"],
  },
  "AI Storyboard": {
    title: "AI Storyboard",
    description: "Transform your music into a cinematic visual story.",
    icon: Sparkles,
    features: ["Story Generation", "Scene Planning", "Character Design", "Scene Prompts"],
  },
  "Visual Studio": {
    title: "Visual Studio",
    description: "Create cinematic images for every scene.",
    icon: Clapperboard,
    features: ["AI Image Generation", "Visual Styles", "Character Consistency", "Image Gallery"],
  },
  "Video Editor": {
    title: "Video Editor",
    description: "Arrange scenes, lyrics, transitions and music.",
    icon: Film,
    features: ["Video Timeline", "Scene Arrangement", "Transitions", "Lyric Animation"],
  },
  "Export Studio": {
    title: "Export Studio",
    description: "Configure and render your final music video.",
    icon: Download,
    features: ["1080p Export", "Resolution Settings", "Render Progress", "Export History"],
  },
  Settings: {
    title: "Studio Settings",
    description: "Manage your application preferences.",
    icon: Settings,
    features: ["General Settings", "Storage", "AI Providers", "Appearance"],
  },
};

function AudioAnalysisPage({ projects }) {
  const waveformRef = useRef(null);
  const wavesurferRef = useRef(null);

  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioError, setAudioError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");

  const selectedProject =
  projects.find((project) => project.id === selectedProjectId) ||
  projects[0] ||
  null;

  const [analysisOverride, setAnalysisOverride] = useState(null);

  const displayedAnalysis =
    analysisOverride?.projectId === selectedProject?.id
      ? analysisOverride.data
      : selectedProject?.analysis || null;

  const audioUrl = selectedProject?.audio_file
    ? `${API_URL}/projects/${selectedProject.id}/audio`
    : null;

  useEffect(() => {
    if (!audioUrl || !waveformRef.current) return;

    setAudioError("");
    setIsPlaying(false);
    setDuration(0);
    setCurrentTime(0);

    const wavesurfer = WaveSurfer.create({
      container: waveformRef.current,
      height: 110,
      waveColor: "#65558f",
      progressColor: "#a78bfa",
      cursorColor: "#ffffff",
      cursorWidth: 2,
      barWidth: 3,
      barGap: 2,
      barRadius: 3,
      normalize: true,
      interact: true,
    });

    wavesurferRef.current = wavesurfer;

    wavesurfer.on("ready", (audioDuration) => {
      setDuration(audioDuration);
    });

    wavesurfer.on("timeupdate", (time) => {
      setCurrentTime(time);
    });

    wavesurfer.on("play", () => setIsPlaying(true));
    wavesurfer.on("pause", () => setIsPlaying(false));

    wavesurfer.on("finish", () => {
      setIsPlaying(false);
    });

    wavesurfer.on("error", () => {
      setAudioError("Unable to load audio. Please try again.");
    });

    wavesurfer.load(audioUrl);

    return () => {
      wavesurfer.destroy();
      wavesurferRef.current = null;
    };
  }, [audioUrl]);

  const analyzeSong = async () => {
  if (!selectedProject?.audio_file) return;

  try {
    setAnalyzing(true);
    setAnalysisError("");

    const response = await fetch(
      `${API_URL}/projects/${selectedProject.id}/analyze`,
      {
        method: "POST",
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Analysis failed.");
    }

    setAnalysisOverride({
      projectId: selectedProject.id,
      data: data.analysis,
    });
  } catch (error) {
    setAnalysisError(error.message);
  } finally {
    setAnalyzing(false);
  }
};

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds)) return "00:00";

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  };

  const togglePlayback = () => {
    wavesurferRef.current?.playPause();
  };

  return (
    <div className="audio-analysis-page">
      <div className="audio-analysis-header">
        <div>
          <div className="welcome-label">MUSIC INTELLIGENCE</div>
          <h2>Audio Analysis Studio</h2>
          <p>
            Explore your music through waveform visualization and playback.
          </p>
        </div>

        <AudioLines size={38} />
      </div>

      <div className="audio-project-selector">
        <label htmlFor="audio-project-select">
          Select your project
        </label>

        <select
          id="audio-project-select"
          value={selectedProject?.id || ""}
          onChange={(event) =>
            setSelectedProjectId(event.target.value)
          }
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>

      {!selectedProject ? (
        <div className="audio-empty-state">
          <Music2 size={40} />
          <h3>No projects available</h3>
          <p>Create a project and upload an audio file first.</p>
        </div>
      ) : !selectedProject.audio_file ? (
        <div className="audio-empty-state">
          <AudioLines size={40} />
          <h3>No audio uploaded</h3>
          <p>
            Upload an MP3 or WAV file to this project from My Projects.
          </p>
        </div>
      ) : (
        <div className="audio-player-card">
          <div className="audio-track-details">
            <button
              className="analyze-button"
              onClick={analyzeSong}
              disabled={analyzing}
            >
              {analyzing ? (
                <>
                  <LoaderCircle className="loading-icon" />
                  Analyzing Song...
                </>
              ) : (
                <>
                  <Sparkles size={17} />
                  Analyze Song
                </>
              )}
            </button>

            {analysisError && (
              <div className="error-message">
                {analysisError}
              </div>
            )}
            <div className="audio-track-icon">
              <Music2 size={30} />
            </div>

            <div className="audio-track-text">
              <h3>{selectedProject.audio_file.original_name}</h3>
              <p>
                {selectedProject.name}
                {" Â· "}
                {selectedProject.audio_file.format}
                {" Â· "}
                {(
                  selectedProject.audio_file.size /
                  (1024 * 1024)
                ).toFixed(2)} MB
              </p>
            </div>
          </div>

          <div className="waveform-container">
            <div ref={waveformRef} />
          </div>

          {audioError && (
            <div className="error-message">{audioError}</div>
          )}

          <div className="audio-timeline">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>

          <div className="audio-player-controls">
            <button
              className="audio-play-button"
              onClick={togglePlayback}
              disabled={!duration}
              title={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? "â…¡" : "â–¶"}
            </button>

            <div className="audio-playback-label">
              {isPlaying ? "Now Playing" : "Ready to Play"}
            </div>
          </div>
        </div>
      )}

      {displayedAnalysis && (
  <div className="analysis-results">
    <div className="analysis-results-heading">
      <div>
        <span className="welcome-label">ANALYSIS COMPLETE</span>
        <h2>Song Analysis Results</h2>
      </div>
      <AudioLines size={28} />
    </div>

    <div className="analysis-metrics-grid">
      <div className="analysis-metric">
        <span>Detected BPM</span>
        <h2>{displayedAnalysis.bpm}</h2>
        <small>{displayedAnalysis.tempo_category} Tempo</small>
      </div>

      <div className="analysis-metric">
        <span>Total Duration</span>
        <h2>{formatTime(displayedAnalysis.duration_seconds)}</h2>
        <small>Song Length</small>
      </div>

      <div className="analysis-metric">
        <span>Beats Detected</span>
        <h2>{displayedAnalysis.total_beats_detected}</h2>
        <small>Detected Beat Points</small>
      </div>

      <div className="analysis-metric">
        <span>Average Energy</span>
        <h2>{displayedAnalysis.average_energy}</h2>
        <small>Audio Intensity</small>
      </div>

      <div className="analysis-metric">
        <span>Peak Energy</span>
        <h2>{displayedAnalysis.peak_energy}</h2>
        <small>Maximum Intensity</small>
      </div>
    </div>

    <div className="beat-timeline">
      <h3>Detected Beat Timestamps</h3>

      <div className="beat-timestamp-list">
        {displayedAnalysis.beat_timestamps.slice(0, 30).map((beat, index) => (
          <span key={index}>
            {formatTime(beat)}
          </span>
        ))}
      </div>

      <p>
        Showing first {Math.min(30, displayedAnalysis.beat_timestamps.length)}
        {" "}of {displayedAnalysis.total_beats_detected} detected beats.
      </p>
    </div>
  </div>
)}

      <div className="audio-info-grid">
        <div className="audio-info-card">
          <span>Duration</span>
          <h3>{formatTime(duration)}</h3>
        </div>

        <div className="audio-info-card">
          <span>File Format</span>
          <h3>{selectedProject?.audio_file?.format || "N/A"}</h3>
        </div>

        <div className="audio-info-card">
          <span>Playback</span>
          <h3>{isPlaying ? "Playing" : "Stopped"}</h3>
        </div>
      </div>
    </div>
  );
}


function LyricsStudioPage({ projects, setProjects }) {
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [language, setLanguage] = useState("hi");
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState("");
  const [editOverride, setEditOverride] = useState(null);
  const [cleaning, setCleaning] = useState(false);
  const [targetScript, setTargetScript] = useState("hi");
  const [cleanedText, setCleanedText] = useState("");
  const [showCleaned, setShowCleaned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [showSubtitlePreview, setShowSubtitlePreview] = useState(false);
  const [subtitleLines, setSubtitleLines] = useState([]);
  const [activeSubtitleIndex, setActiveSubtitleIndex] = useState(0);

  const selectedProject =
  projects.find((project) => project.id === selectedProjectId) ||
  projects[0] ||
  null;

  const transcription = selectedProject?.transcription || null;

  const displayedText =
  editOverride?.projectId === selectedProject?.id
    ? editOverride.text
    : transcription?.text || "";

  const formatTime = (seconds) => {
    if (seconds == null) return "00:00";
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  };

  const transcribeAudio = async () => {
    if (!selectedProject?.audio_file) {
      setError("Upload an audio file to this project first.");
      return;
    }

    try {
      setTranscribing(true);
      setError("");

      const response = await fetch(
        `${API_URL}/projects/${selectedProject.id}/transcribe`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ language }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Transcription failed.");
      }

      setProjects((previous) =>
        previous.map((project) =>
          project.id === selectedProject.id
            ? {
                ...project,
                transcription: data.transcription,
                edited_lyrics: null,
                cleaned_lyrics: null,
              }
            : project
        )
      );

      setEditOverride(null);
      setSavedMessage("");
      setCleanedText("");
      setShowCleaned(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setTranscribing(false);
    }
  };

  const cleanupLyrics = async () => {
  const sourceText =
    editOverride?.projectId === selectedProject?.id
      ? editOverride.text
      : transcription?.text || "";

  if (!sourceText.trim()) {
    setError("Generate or enter lyrics first.");
    return;
  }

  try {
    setCleaning(true);
    setError("");

    const response = await fetch(
      `${API_URL}/projects/${selectedProject.id}/clean-lyrics`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: sourceText,
          target_script: targetScript,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Lyrics cleanup failed.");
    }

    setCleanedText(data.cleaned_text);
    setShowCleaned(true);
  } catch (err) {
    setError(err.message);
  } finally {
    setCleaning(false);
  }
};

const saveLyrics = async () => {
  if (!selectedProject || !displayedText.trim()) {
    setError("There are no lyrics to save.");
    return;
  }

  try {
    setSaving(true);
    setError("");
    setSavedMessage("");

    const response = await fetch(
      `${API_URL}/projects/${selectedProject.id}/save-lyrics`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: displayedText,
          target_script: targetScript,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Failed to save lyrics.");
    }

    setProjects((previousProjects) =>
      previousProjects.map((project) =>
        project.id === selectedProject.id
          ? {
              ...project,
              edited_lyrics: data.edited_lyrics,
            }
          : project
      )
    );

    setSavedMessage("Lyrics saved successfully.");
  } catch (err) {
    setError(err.message);
  } finally {
    setSaving(false);
  }
};

const buildSubtitleLines = (sourceText = displayedText) => {
  const originalWords = transcription?.words || [];
  const editedWords = sourceText.trim().split(/\s+/).filter(Boolean);

  if (!originalWords.length || !editedWords.length) return [];

  const normalizeWord = (word) =>
    word.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  const timedWords = originalWords
    .map((word) => ({
      normalized: normalizeWord(word.word || ""),
      start: Number(word.start),
      end: Number(word.end),
    }))
    .filter(
      (word) =>
        word.normalized &&
        Number.isFinite(word.start) &&
        Number.isFinite(word.end)
    );

  if (!timedWords.length) return [];

  let originalIndex = 0;

  const aligned = editedWords.map((word) => {
    const normalized = normalizeWord(word);

    const matchIndex = timedWords.findIndex(
      (original, index) =>
        index >= originalIndex &&
        original.normalized === normalized
    );

    if (matchIndex !== -1) {
      originalIndex = matchIndex + 1;
      return {
        word,
        start: timedWords[matchIndex].start,
        end: timedWords[matchIndex].end,
      };
    }

    return { word, start: null, end: null };
  });

  const totalDuration =
    Number(transcription.duration) ||
    timedWords[timedWords.length - 1].end;

  const averageDuration = Math.max(
    0.15,
    totalDuration / aligned.length
  );

  let index = 0;

  while (index < aligned.length) {
    if (aligned[index].start !== null) {
      index++;
      continue;
    }

    const runStart = index;

    while (
      index < aligned.length &&
      aligned[index].start === null
    ) {
      index++;
    }

    const count = index - runStart;
    const previous = runStart > 0 ? aligned[runStart - 1] : null;
    const next = index < aligned.length ? aligned[index] : null;

    const startTime = previous
      ? previous.end
      : next
        ? Math.max(0, next.start - count * averageDuration)
        : 0;

    const endTime = next
      ? next.start
      : Math.min(totalDuration, startTime + count * averageDuration);

    const durationPerWord =
      Math.max(count * 0.08, endTime - startTime) / count;

    for (let i = 0; i < count; i++) {
      aligned[runStart + i].start =
        startTime + i * durationPerWord;

      aligned[runStart + i].end =
        startTime + (i + 1) * durationPerWord;
    }
  }

  const lines = [];

  for (let i = 0; i < aligned.length; i += 6) {
    const group = aligned.slice(i, i + 6);

    lines.push({
      text: group.map((item) => item.word).join(" "),
      start: group[0].start,
      end: Math.max(
        group[group.length - 1].end,
        group[0].start + 0.1
      ),
    });
  }

  return lines;
};

const formatSrtTime = (seconds) => {
  const milliseconds = Math.max(0, Math.floor(seconds * 1000));
  const hours = Math.floor(milliseconds / 3600000);
  const minutes = Math.floor((milliseconds % 3600000) / 60000);
  const secs = Math.floor((milliseconds % 60000) / 1000);
  const ms = milliseconds % 1000;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
};

const exportLyrics = (format) => {
  const text = displayedText.trim();

  if (!text) {
    setError("There are no lyrics to export.");
    return;
  }

  let content = text;
  let extension = "txt";

  if (format === "srt") {
    const lines =
      showSubtitlePreview && subtitleLines.length
        ? subtitleLines
        : buildSubtitleLines(text);

    if (!lines.length) {
      setError("Word-level timestamps are not available.");
      return;
    }

    content = lines
      .map(
        (line, index) =>
          `${index + 1}\n${formatSrtTime(line.start)} --> ${formatSrtTime(line.end)}\n${line.text}`
      )
      .join("\n\n");

    extension = "srt";
  }

  const blob = new Blob([content], {
    type: "text/plain;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `lyrics.${extension}`;
  link.click();

  URL.revokeObjectURL(url);
};


  return (
    <div className="lyrics-page">
      <div className="lyrics-header">
        <div>
          <Captions size={36} />
          <h2>Lyrics Studio</h2>
          <p>Transcribe, edit and prepare synchronized song lyrics.</p>
        </div>
      </div>

      <div className="audio-project-selector">
        <label htmlFor="lyrics-project-select">Select your project</label>
        <select
          id="lyrics-project-select"
          value={selectedProject?.id || ""}
          onChange={(event) => {
            setSelectedProjectId(event.target.value);
            setEditOverride(null);
            setError("");
          }}
        >
          {projects.length === 0 && (
            <option value="">No projects available</option>
          )}

          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>

      {!selectedProject ? (
        <div className="lyrics-card">
          <h3>No project found</h3>
          <p>Create a project and upload an audio file first.</p>
        </div>
      ) : (
        <>
          <div className="lyrics-card">
            <div className="lyrics-controls">
              <div>
                <h3>{selectedProject.name}</h3>
                <p>
                  {selectedProject.audio_file
                    ? selectedProject.audio_file.filename
                    : "No audio uploaded"}
                </p>
              </div>

              <div className="lyrics-language">
                <label htmlFor="lyrics-language">Language</label>
                <select
                  id="lyrics-language"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                >
                  <option value="hi">Hindi</option>
                  <option value="ur">Urdu</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <button
              className="analyze-button"
              onClick={transcribeAudio}
              disabled={transcribing || !selectedProject.audio_file}
            >
              {transcribing ? (
                <>
                  <LoaderCircle size={18} className="spin" />
                  Transcribing...
                </>
              ) : (
                <>
                  <Captions size={18} />
                  {transcription ? "Transcribe Again" : "Generate Lyrics"}
                </>
              )}
            </button>

            {error && <div className="error-message">{error}</div>}
          </div>

          <div className="lyrics-card">
            <div className="lyrics-editor-heading">
              <div>
                <h3>Lyrics Editor</h3>
                <p>Edit the generated lyrics below.</p>
              </div>

              {transcription && (
                <span className="lyrics-status">Transcription ready</span>
              )}
            </div>

              <div className="lyrics-ai-controls">
                <div className="lyrics-language">
                  <label htmlFor="lyrics-target-script">
                    Output Script
                  </label>

                  <select
                    id="lyrics-target-script"
                    value={targetScript}
                    onChange={(event) => setTargetScript(event.target.value)}
                  >
                    <option value="hi">Hindi (Devanagari)</option>
                    <option value="ur">Urdu</option>
                    <option value="roman">Roman Urdu / Hindi</option>
                  </select>
                </div>

                <button
                  className="analyze-button lyrics-clean-button"
                  onClick={cleanupLyrics}
                  disabled={cleaning || !displayedText.trim()}
                >
                  {cleaning ? (
                    <>
                      <LoaderCircle size={18} className="spin" />
                      Cleaning Lyrics...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      AI Cleanup
                    </>
                  )}
                </button>
              </div>

              {cleanedText && (
                <button
                  className="analyze-button"
                  onClick={() => setShowCleaned(!showCleaned)}
                  style={{ marginTop: "15px" }}
                >
                  {showCleaned ? "Hide Cleaned Lyrics" : "Show Cleaned Lyrics"}
                </button>
              )}

              {cleanedText && showCleaned && (
                <div className="lyrics-cleaned-panel">
                  <div className="lyrics-editor-heading">
                    <div>
                      <h3>Cleaned Lyrics</h3>
                      <p>AI-corrected narration</p>
                    </div>

                    <span className="lyrics-status">AI Cleaned</span>
                  </div>

                  <textarea
                    className="lyrics-textarea"
                    value={cleanedText}
                    onChange={(event) => setCleanedText(event.target.value)}
                    rows={12}
                  />

                  <div className="lyrics-cleaned-actions">

                    <button
                      className="analyze-button"
                      onClick={() => {
                        setEditOverride({
                          projectId: selectedProject.id,
                          text: cleanedText,
                        });
                        setShowCleaned(false);
                      }}
                    >
                      Use Cleaned Lyrics
                    </button>

                    <button
                      className="analyze-button"
                      onClick={() => navigator.clipboard.writeText(cleanedText)}
                    >
                      Copy Cleaned Lyrics
                    </button>
                  </div>
                </div>
              )}

            <textarea
              className="lyrics-textarea"
              value={displayedText}
              onChange={(event) => {
                setEditOverride({
                  projectId: selectedProject.id,
                  text: event.target.value,
                });
                setSubtitleLines([]);
                setShowSubtitlePreview(false);
              }}
              placeholder="Your generated lyrics will appear here..."
              rows={12}
              disabled={!transcription}
            />

            {transcription && (
              <>
                <p className="lyrics-note">
                  Your edited lyrics can be saved permanently to this project.
                </p>

                <div className="lyrics-cleaned-actions">
                  <button
                    className="analyze-button"
                    onClick={saveLyrics}
                    disabled={saving || !displayedText.trim()}
                  >
                    {saving ? "Saving..." : "Save Lyrics"}
                  </button>
                  <button
                    className="analyze-button"
                    onClick={() => exportLyrics("txt")}
                    disabled={!displayedText.trim()}
                  >
                    Export TXT
                  </button>

                  <button
                    className="analyze-button"
                    onClick={() => exportLyrics("srt")}
                    disabled={!transcription?.words?.length}
                  >
                    Export SRT
                  </button>
                  <button
                    className="analyze-button"
                    onClick={() => {
                      const confirmed = window.confirm(
                        "Are you sure you want to clear the lyrics editor? Saved lyrics and original transcription will remain safe."
                      );

                      if (confirmed) {
                        setEditOverride({
                          projectId: selectedProject.id,
                          text: ""
                        });
                        setSavedMessage("");
                        setError("");
                      }
                    }}
                    disabled={!displayedText.trim()}
                  >
                    Clear Lyrics
                  </button>
                  {savedMessage && (
                    <span className="lyrics-status">{savedMessage}</span>
                  )}
                </div>
              </>
            )}

            {transcription && (
              <div className="subtitle-preview-section">
                <div className="lyrics-editor-heading">
                  <div>
                    <h3>Subtitle Preview & Editor</h3>
                    <p>Generate, preview and edit synchronized subtitles.</p>
                  </div>
                  <span className="lyrics-status">
                    {subtitleLines.length
                      ? `${subtitleLines.length} subtitles`
                      : "Not generated"}
                  </span>
                </div>

                <button
                  className="analyze-button"
                  onClick={() => {
                    const lines = buildSubtitleLines(displayedText);
                    setSubtitleLines(lines);
                    setActiveSubtitleIndex(0);
                    setShowSubtitlePreview(true);
                    setError(
                      lines.length
                        ? ""
                        : "Unable to generate subtitles. Check word timestamps."
                    );
                  }}
                  disabled={!displayedText.trim() || !transcription?.words?.length}
                >
                  Generate Subtitle Preview
                </button>

                {showSubtitlePreview && subtitleLines.length > 0 && (
                  <div className="subtitle-workspace">
                    <div className="subtitle-video-preview">
                      <span>SUBTITLE PREVIEW</span>
                      <div className="subtitle-screen">
                        {subtitleLines[activeSubtitleIndex]?.text || ""}
                      </div>
                      <div className="subtitle-preview-counter">
                        Subtitle {activeSubtitleIndex + 1} of {subtitleLines.length}
                      </div>
                    </div>

                    <div className="subtitle-navigation">
                      <button
                        className="analyze-button"
                        onClick={() =>
                          setActiveSubtitleIndex((index) =>
                            Math.max(0, index - 1)
                          )
                        }
                        disabled={activeSubtitleIndex === 0}
                      >
                        Previous
                      </button>

                      <button
                        className="analyze-button"
                        onClick={() =>
                          setActiveSubtitleIndex((index) =>
                            Math.min(subtitleLines.length - 1, index + 1)
                          )
                        }
                        disabled={activeSubtitleIndex === subtitleLines.length - 1}
                      >
                        Next
                      </button>
                    </div>

                    <div className="subtitle-edit-panel">
                      <h4>Edit Subtitle {activeSubtitleIndex + 1}</h4>

                      <label>Subtitle Text</label>
                      <textarea
                        className="lyrics-textarea"
                        rows={3}
                        value={subtitleLines[activeSubtitleIndex]?.text || ""}
                        onChange={(event) => {
                          const updated = [...subtitleLines];
                          updated[activeSubtitleIndex] = {
                            ...updated[activeSubtitleIndex],
                            text: event.target.value,
                          };
                          setSubtitleLines(updated);
                        }}
                      />

                      <div className="subtitle-time-fields">
                        <div>
                          <label>Start Time (seconds)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={subtitleLines[activeSubtitleIndex]?.start ?? 0}
                            onChange={(event) => {
                              const updated = [...subtitleLines];
                              updated[activeSubtitleIndex] = {
                                ...updated[activeSubtitleIndex],
                                start: Math.max(0, Number(event.target.value)),
                              };
                              setSubtitleLines(updated);
                            }}
                          />
                        </div>

                        <div>
                          <label>End Time (seconds)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={subtitleLines[activeSubtitleIndex]?.end ?? 0}
                            onChange={(event) => {
                              const updated = [...subtitleLines];
                              updated[activeSubtitleIndex] = {
                                ...updated[activeSubtitleIndex],
                                end: Math.max(0, Number(event.target.value)),
                              };
                              setSubtitleLines(updated);
                            }}
                          />
                        </div>
                      </div>

                      <button
                        className="analyze-button"
                        onClick={() => exportLyrics("srt")}
                        disabled={!subtitleLines.length}
                      >
                        Export Edited SRT
                      </button>
                    </div>

                    <div className="subtitle-list">
                      <h4>All Subtitles</h4>
                      {subtitleLines.map((line, index) => (
                        <button
                          key={index}
                          className={`subtitle-list-item ${
                            index === activeSubtitleIndex ? "active" : ""
                          }`}
                          onClick={() => setActiveSubtitleIndex(index)}
                        >
                          <span>#{index + 1}</span>
                          <span>{line.text}</span>
                          <span>
                            {Number(line.start).toFixed(2)}s
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>

          {transcription && (
            <div className="lyrics-card">
              <h3>Transcription Details</h3>

              <div className="lyrics-stats">
                <div>
                  <span>Language</span>
                  <strong>{transcription.language || language}</strong>
                </div>
                <div>
                  <span>Duration</span>
                  <strong>{formatTime(transcription.duration)}</strong>
                </div>
                <div>
                  <span>Word timestamps</span>
                  <strong>{transcription.words?.length || 0}</strong>
                </div>
              </div>

              <h3 className="lyrics-timestamps-title">Timestamped segments</h3>

              {transcription.segments?.length ? (
                <div className="lyrics-segments">
                  {transcription.segments.map((segment, index) => (
                    <div className="lyrics-segment" key={index}>
                      <span>
                        {formatTime(segment.start)} - {formatTime(segment.end)}
                      </span>
                      <p>{segment.text}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p>No segment timestamps were returned.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}


function AIStoryboardPage({ projects, setProjects }) {
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [style, setStyle] = useState("Cinematic");
  const [sceneCount, setSceneCount] = useState(8);
  const [storyboard, setStoryboard] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedProject =
  projects.find((project) => project.id === selectedProjectId) ||
  projects[0] ||
  null;

  const lyrics =
    selectedProject?.edited_lyrics?.text ||
    selectedProject?.transcription?.text ||
    "";

  function updateScene(index, field, value) {
    setStoryboard((previous) => ({
      ...previous,
      scenes: previous.scenes.map((scene, sceneIndex) =>
        sceneIndex === index
          ? { ...scene, [field]: value }
          : scene
      ),
    }));
    setSuccess("");
  }

  function addScene() {
    if (!storyboard) return;

    const newScene = {
      scene_number: storyboard.scenes.length + 1,
      title: "New Scene",
      duration: 10,
      visual_description: "",
      camera_direction: "",
      mood: "Cinematic",
      image_prompt: "",
      transition: "Fade",
    };

    setStoryboard((previous) => ({
      ...previous,
      scenes: [...previous.scenes, newScene],
    }));
    setSuccess("");
  }

  function deleteScene(index) {
    setStoryboard((previous) => ({
      ...previous,
      scenes: previous.scenes
        .filter((_, i) => i !== index)
        .map((scene, i) => ({
          ...scene,
          scene_number: i + 1,
        })),
    }));
    setSuccess("");
  }

  function moveScene(index, direction) {
    setStoryboard((previous) => {
      const scenes = [...previous.scenes];
      const target = index + direction;

      if (target < 0 || target >= scenes.length) {
        return previous;
      }

      [scenes[index], scenes[target]] = [
        scenes[target],
        scenes[index],
      ];

      return {
        ...previous,
        scenes: scenes.map((scene, i) => ({
          ...scene,
          scene_number: i + 1,
        })),
      };
    });

    setSuccess("");
  }

  async function generateStoryboard() {
    if (!selectedProject) {
      setError("Please select a project first.");
      return;
    }

    if (!lyrics.trim()) {
      setError("Please transcribe or save your lyrics in Lyrics Studio first.");
      return;
    }

    setGenerating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_URL}/projects/${selectedProject.id}/storyboard/generate`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            style,
            scene_count: Number(sceneCount),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Storyboard generation failed.");
      }

      setStoryboard(data.storyboard);

      setProjects((previous) =>
        previous.map((project) =>
          project.id === selectedProject.id
            ? { ...project, storyboard: data.storyboard }
            : project
        )
      );

      setSuccess("Storyboard generated and saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function saveStoryboard() {
    if (!selectedProject || !storyboard) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_URL}/projects/${selectedProject.id}/storyboard`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ storyboard }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to save storyboard.");
      }

      setStoryboard(data.storyboard);

      setProjects((previous) =>
        previous.map((project) =>
          project.id === selectedProject.id
            ? { ...project, storyboard: data.storyboard }
            : project
        )
      );

      setSuccess("Your storyboard changes have been saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="storyboard-page">
      <div className="storyboard-header">
        <div>
          <div className="storyboard-eyebrow">AI CREATIVE STUDIO</div>
          <h2>AI Storyboard</h2>
          <p>
            Turn your lyrics into a cinematic, scene-by-scene music video plan.
          </p>
        </div>
        <div className="storyboard-header-icon">
          <Sparkles size={28} />
        </div>
      </div>

      <div className="storyboard-setup">
        <div className="storyboard-section-heading">
          <div>
            <h3>Storyboard Generator</h3>
            <p>Configure your music video before generating scenes.</p>
          </div>
        </div>

        <div className="storyboard-controls">
          <label>
            <span>Select Project</span>
            <select
              value={selectedProject?.id || ""}
              onChange={(e) => {
                const projectId = e.target.value;
                setSelectedProjectId(projectId);

                const project = projects.find(
                  (item) => item.id === projectId
                );

                setStoryboard(project?.storyboard || null);
                setError("");
                setSuccess("");
              }}
            >
              <option value="">Choose a project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Visual Style</span>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
            >
              <option>Cinematic</option>
              <option>Realistic</option>
              <option>Dark Fantasy</option>
              <option>Anime</option>
              <option>3D Animation</option>
              <option>Documentary</option>
              <option>Vintage Film</option>
              <option>Music Video</option>
            </select>
          </label>

          <label>
            <span>Number of Scenes</span>
            <select
              value={sceneCount}
              onChange={(e) => setSceneCount(Number(e.target.value))}
            >
              {[4, 6, 8, 10, 12, 15, 20].map((count) => (
                <option key={count} value={count}>
                  {count} Scenes
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="storyboard-lyrics-status">
          <div>
            <strong>Lyrics source</strong>
            <span>
              {selectedProject?.edited_lyrics?.text
                ? "Saved edited lyrics"
                : selectedProject?.transcription?.text
                  ? "Original transcription"
                  : "No lyrics available"}
            </span>
          </div>
          <span className={lyrics ? "storyboard-status-ready" : "storyboard-status-missing"}>
            {lyrics ? "Ready" : "Required"}
          </span>
        </div>

        <button
          className="storyboard-generate-button"
          onClick={generateStoryboard}
          disabled={generating || !selectedProject || !lyrics}
        >
          {generating ? (
            <>
              <LoaderCircle size={18} className="storyboard-spinner" />
              Generating Storyboard...
            </>
          ) : (
            <>
              <Sparkles size={18} />
              Generate AI Storyboard
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="storyboard-message storyboard-error">
          {error}
        </div>
      )}

      {success && (
        <div className="storyboard-message storyboard-success">
          {success}
        </div>
      )}

      {!storyboard && (
        <div className="storyboard-empty">
          <div className="storyboard-empty-icon">
            <Clapperboard size={36} />
          </div>
          <h3>Your visual story starts here</h3>
          <p>
            Select a project with lyrics and generate your first cinematic
            storyboard.
          </p>
        </div>
      )}

      {storyboard && (
        <div className="storyboard-results">
          <div className="storyboard-result-heading">
            <div>
              <span className="storyboard-eyebrow">GENERATED STORY</span>
              <h3>{storyboard.title || "Untitled Storyboard"}</h3>
              <p>{storyboard.concept}</p>
            </div>
            <button
              className="storyboard-save-button"
              onClick={saveStoryboard}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>

          <div className="storyboard-summary">
            <div>
              <span>Scenes</span>
              <strong>{storyboard.scenes?.length || 0}</strong>
            </div>
            <div>
              <span>Visual Style</span>
              <strong>{storyboard.visual_style || style}</strong>
            </div>
            <div>
              <span>Total Duration</span>
              <strong>
                {Math.round(
                  (storyboard.scenes || []).reduce(
                    (total, scene) => total + (Number(scene.duration) || 0),
                    0
                  )
                )}s
              </strong>
            </div>
          </div>

          <div className="storyboard-scenes-heading">
            <div>
              <h3>Scene Breakdown</h3>
              <p>Edit descriptions and prompts for each scene.</p>
            </div>
            <button onClick={addScene}>+ Add Scene</button>
          </div>

          <div className="storyboard-scenes">
            {(storyboard.scenes || []).map((scene, index) => (
              <div className="storyboard-scene-card" key={index}>
                <div className="storyboard-scene-top">
                  <div className="storyboard-scene-number">
                    SCENE {String(index + 1).padStart(2, "0")}
                  </div>
                  <div className="storyboard-scene-actions">
                    <button
                      onClick={() => moveScene(index, -1)}
                      disabled={index === 0}
                      title="Move up"
                    >
                      â†‘
                    </button>
                    <button
                      onClick={() => moveScene(index, 1)}
                      disabled={index === storyboard.scenes.length - 1}
                      title="Move down"
                    >
                      â†“
                    </button>
                    <button
                      className="storyboard-delete-button"
                      onClick={() => deleteScene(index)}
                      title="Delete scene"
                    >
                      Ã—
                    </button>
                  </div>
                </div>

                <label>
                  Scene Title
                  <input
                    value={scene.title || ""}
                    onChange={(e) => updateScene(index, "title", e.target.value)}
                  />
                </label>

                <label>
                  Duration (seconds)
                  <input
                    type="number"
                    min="1"
                    value={scene.duration ?? 10}
                    onChange={(e) =>
                      updateScene(index, "duration", Number(e.target.value))
                    }
                  />
                </label>

                <label>
                  Visual Description
                  <textarea
                    rows={3}
                    value={scene.visual_description || ""}
                    onChange={(e) =>
                      updateScene(index, "visual_description", e.target.value)
                    }
                  />
                </label>

                <label>
                  Camera Direction
                  <textarea
                    rows={2}
                    value={scene.camera_direction || ""}
                    onChange={(e) =>
                      updateScene(index, "camera_direction", e.target.value)
                    }
                  />
                </label>

                <label>
                  Mood
                  <input
                    value={scene.mood || ""}
                    onChange={(e) => updateScene(index, "mood", e.target.value)}
                  />
                </label>

                <label>
                  AI Image Prompt
                  <textarea
                    rows={4}
                    value={scene.image_prompt || ""}
                    onChange={(e) =>
                      updateScene(index, "image_prompt", e.target.value)
                    }
                  />
                </label>

                <label>
                  Transition
                  <input
                    value={scene.transition || ""}
                    onChange={(e) =>
                      updateScene(index, "transition", e.target.value)
                    }
                  />
                </label>
              </div>
            ))}
          </div>

          <button
            className="storyboard-save-button storyboard-bottom-save"
            onClick={saveStoryboard}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save All Storyboard Changes"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState("Dashboard");

  const [projects, setProjects] = useState([]);

  const [showModal, setShowModal] = useState(false);

  const [projectName, setProjectName] = useState("");

  const [loading, setLoading] = useState(true);

  const [creating, setCreating] = useState(false);

  const [error, setError] = useState("");

  const [uploadingProject, setUploadingProject] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  // LOAD PROJECTS FROM BACKEND

  useEffect(() => {
  let ignore = false;

  async function fetchProjects() {
    try {
      const response = await fetch(`${API_URL}/projects`);

      if (!response.ok) {
        throw new Error("Unable to load projects");
      }

      const data = await response.json();

      if (!ignore) {
        setProjects(data.projects || []);
        setError("");
      }

    } catch (err) {
      console.error(err);

      if (!ignore) {
        setError("Backend connection failed. Check your server.");
      }

    } finally {
      if (!ignore) {
        setLoading(false);
      }
    }
  }

  fetchProjects();

  return () => {
    ignore = true;
  };

}, []);

  // CREATE PROJECT
  const createProject = async () => {
    if (!projectName.trim()) return;

    try {
      setCreating(true);
      setError("");

      const response = await fetch(`${API_URL}/projects`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          name: projectName.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Project creation failed");
      }

      setProjects((previous) => [
        ...previous,
        data.project,
      ]);

      setProjectName("");

      setShowModal(false);

      setActivePage("My Projects");

    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  // UPLOAD AUDIO
const uploadAudio = async (projectId, file, inputElement) => {
  if (!file) return;

  setUploadError("");
  setUploadSuccess("");

  const extension = file.name.split(".").pop().toLowerCase();

  if (!["mp3", "wav"].includes(extension)) {
    setUploadError("Only MP3 and WAV files are supported.");
    inputElement.value = "";
    return;
  }

  if (file.size > 100 * 1024 * 1024) {
    setUploadError("Audio file must be smaller than 100 MB.");
    inputElement.value = "";
    return;
  }

  const formData = new FormData();
  formData.append("file", file);

  try {
    setUploadingProject(projectId);

    const response = await fetch(
      `${API_URL}/projects/${projectId}/audio`,
      {
        method: "POST",
        body: formData,
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Audio upload failed.");
    }

    setProjects((previous) =>
      previous.map((project) =>
        project.id === projectId
          ? { ...project, audio_file: data.audio }
          : project
      )
    );

    setUploadSuccess(`${file.name} uploaded successfully.`);
  } catch (err) {
    setUploadError(err.message);
  } finally {
    setUploadingProject(null);
    inputElement.value = "";
  }
};

  // DELETE PROJECT
  const deleteProject = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this project?"
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `${API_URL}/projects/${id}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error("Could not delete project");
      }

      setProjects((previous) =>
        previous.filter((project) => project.id !== id)
      );

    } catch (err) {
      setError(err.message);
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const visibleProjects =
    activePage === "My Projects"
      ? projects
      : projects.slice(-3).reverse();

  return (
    <div className="dashboard">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <div className="brand">

          <div className="brand-icon">
            <Music2 size={23} />
          </div>

          <span>
            LYRIC<span className="brand-accent">STUDIO</span>
          </span>

        </div>

        <div className="workspace-label">
          WORKSPACE
        </div>

        <nav>
          {navigation.map((item) => {

            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`nav-item ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => setActivePage(item.name)}
              >

                <Icon size={19} />

                <span>{item.name}</span>

              </button>
            );

          })}
        </nav>

        <div className="sidebar-bottom">

          <button className="nav-item">
            <Settings size={19} />
            <span>Settings</span>
          </button>

          <div className="user-profile">

            <div className="avatar">S</div>

            <div>
              <strong>My Workspace</strong>
              <small>Free Plan</small>
            </div>

          </div>

        </div>

      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">

        <header className="topbar">

          <div className="breadcrumb">

            Workspace

            <ChevronRight size={15} />

            {activePage}

          </div>

          <div className="top-actions">

            <button className="icon-button">
              <Search size={19} />
            </button>

            <button className="icon-button">
              <Bell size={19} />
            </button>

            <div className="top-avatar">S</div>

          </div>

        </header>

        <section className="page-content">

          {/* WELCOME */}

          <div className="welcome-section">

            <div>

              <div className="welcome-label">
                YOUR CREATIVE WORKSPACE
              </div>

              <h1>
                {activePage === "Dashboard"
                  ? "Welcome to your studio."
                  : activePage}
              </h1>

              <p>
                Turn your music into something extraordinary.
                Your next cinematic creation starts here.
              </p>

            </div>

            <button
              className="primary-button"
              onClick={() => setShowModal(true)}
            >

              <Plus size={19} />

              New Project

            </button>

          </div>
          
          {activePage === "Dashboard" || activePage === "My Projects" ? (
  <>
          {/* ERROR */}

          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          {uploadError && (
            <div className="error-message">
              {uploadError}
            </div>
          )}

          {uploadSuccess && (
            <div className="success-message">
              {uploadSuccess}
            </div>
          )}

          {/* STATISTICS */}

          <div className="stats-grid">

            <div className="stat-card">

              <div className="stat-icon purple">
                <FolderOpen size={21} />
              </div>

              <span>Total Projects</span>

              <h2>{projects.length}</h2>

              <small>Your creative library</small>

            </div>

            <div className="stat-card">

              <div className="stat-icon blue">
                <AudioLines size={21} />
              </div>

              <span>Audio Files</span>

              <h2>
                {projects.filter((project) => project.audio_file).length}
              </h2>

              <small>Tracks uploaded</small>

            </div>

            <div className="stat-card">

              <div className="stat-icon pink">
                <Film size={21} />
              </div>

              <span>Videos Created</span>

              <h2>0</h2>

              <small>Completed exports</small>

            </div>

          </div>

          {/* PROJECTS */}

          <div className="section-heading">

            <div>

              <h2>
                {activePage === "My Projects"
                  ? "All Projects"
                  : "Recent Projects"}
              </h2>

              <p>Your creative work</p>

            </div>

            <button
              className="text-button"
              onClick={() => setActivePage("My Projects")}
            >

              View all

              <ChevronRight size={16} />

            </button>

          </div>

          {loading ? (

            <div className="empty-state">

              <LoaderCircle className="loading-icon" />

              <p>Loading your projects...</p>

            </div>

          ) : visibleProjects.length > 0 ? (

            <div className="projects-grid">

              {visibleProjects.map((project) => (

                <div className="project-card" key={project.id}>

                  <div className="project-cover">

                    <Music2 size={35} />

                  </div>

                  <div className="project-info">

                    <div className="project-title-row">

                      <h3>{project.name}</h3>

                      <button
                        className="delete-button"
                        title="Delete project"
                        onClick={() => deleteProject(project.id)}
                      >
                        <Trash2 size={17} />
                      </button>

                    </div>

                    <div className="project-meta">

                      <span>
                        <Clock3 size={13} />

                        {formatDate(project.created_at)}
                      </span>

                      <span className="project-status">
                        {project.status}
                      </span>

                    </div>

                    <div className="audio-upload-area">
                      <label className="audio-upload-button">
                        <AudioLines size={16} />

                        {uploadingProject === project.id
                          ? "Uploading..."
                          : project.audio_file
                          ? "Replace Audio"
                          : "Upload Audio"}

                        <input
                          type="file"
                          accept=".mp3,.wav,audio/mpeg,audio/wav"
                          hidden
                          disabled={uploadingProject !== null}
                          onChange={(event) =>
                            uploadAudio(
                              project.id,
                              event.target.files[0],
                              event.target
                            )
                          }
                        />
                      </label>

                      {project.audio_file && (
                        <div className="uploaded-audio-info">
                          <AudioLines size={15} />

                          <span>
                            {project.audio_file.original_name}
                            {" Â· "}
                            {(project.audio_file.size / (1024 * 1024)).toFixed(2)} MB
                          </span>
                        </div>
                      )}
                    </div>

                  </div>

                </div>

              ))}

            </div>

          ) : (

            <div className="empty-state">

              <div className="empty-icon">
                <Music2 size={32} />
              </div>

              <h3>Your studio is waiting.</h3>

              <p>
                You haven't created any projects yet.
                Create your first project to get started.
              </p>

              <button
                className="primary-button"
                onClick={() => setShowModal(true)}
              >

                <Plus size={18} />

                Create First Project

              </button>

            </div>

          )}

          {/* CREATIVE TOOLS */}

          <div className="section-heading tools-heading">

            <div>

              <h2>Creative Tools</h2>

              <p>
                Everything you need to create music videos
              </p>

            </div>

          </div>

          <div className="tools-grid">

            <div className="tool-card">
              <AudioLines />
              <h3>Audio Analysis</h3>
              <p>Analyze music, beats and mood.</p>
            </div>

            <div className="tool-card">
              <Captions />
              <h3>Lyrics Studio</h3>
              <p>Generate and synchronize lyrics.</p>
            </div>

            <div className="tool-card">
              <Sparkles />
              <h3>AI Storyboard</h3>
              <p>Turn songs into visual stories.</p>
            </div>

            <div className="tool-card">
              <Clapperboard />
              <h3>Visual Studio</h3>
              <p>Create cinematic scene visuals.</p>
            </div>

          </div>
            </>
          ) : activePage === "Audio Analysis" ? (
            <AudioAnalysisPage projects={projects} />
          ) : activePage === "Lyrics Studio" ? (
            <LyricsStudioPage
              projects={projects}
              setProjects={setProjects}
            />
          ) : activePage === "AI Storyboard" ? (
            <AIStoryboardPage
              projects={projects}
              setProjects={setProjects}
            />
          ) : activePage === "Visual Studio" ? (
            <VisualStudioPage
              projects={projects}
              setProjects={setProjects}
            />
          ) : activePage === "AI Video Studio" ? (
            <AIVideoStudioPage />
          ) : activePage === "Export Studio" ? (
            <ExportStudioPage projects={projects} />
          ) : activePage === "Video Editor" ? (
            <VideoEditorPage projects={projects} setProjects={setProjects} />
          ) : (
            <div className="workspace-page">
              {(() => {
                const page = pageContent[activePage];
                const PageIcon = page.icon;

                return (
                  <>
                    <div className="workspace-page-header">
                      <div className="workspace-page-icon">
                        <PageIcon size={30} />
                      </div>

                      <h2>{page.title}</h2>
                      <p>{page.description}</p>
                    </div>

                    <div className="workspace-feature-grid">
                      {page.features.map((feature, index) => (
                        <div className="workspace-feature-card" key={feature}>
                          <div className="feature-number">
                            0{index + 1}
                          </div>

                          <h3>{feature}</h3>
                          <p>
                            Tools and controls for {feature.toLowerCase()}.
                          </p>

                          <span className="feature-status">
                            Coming Next
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </section>

      </main>

      {/* CREATE PROJECT MODAL */}

      {showModal && (

        <div
          className="modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setShowModal(false);
            }
          }}
        >

          <div className="modal">

            <button
              className="modal-close"
              onClick={() => setShowModal(false)}
            >
              <X size={20} />
            </button>

            <div className="modal-icon">
              <Music2 size={25} />
            </div>

            <h2>Create New Project</h2>

            <p>
              Give your music video project a name.
            </p>

            <input
              type="text"
              placeholder="Enter project name..."
              value={projectName}
              onChange={(event) =>
                setProjectName(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  createProject();
                }
              }}
              autoFocus
            />

            <button
              className="primary-button modal-submit"
              disabled={!projectName.trim() || creating}
              onClick={createProject}
            >

              {creating ? (
                <>
                  <LoaderCircle className="loading-icon" />
                  Creating...
                </>
              ) : (
                <>
                  Create Project
                  <ChevronRight size={18} />
                </>
              )}

            </button>

          </div>

        </div>

      )}

    </div>
  );
}

