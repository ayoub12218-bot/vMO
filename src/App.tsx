import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { CreationHub } from "./components/CreationHub.tsx";
import { ExportModal } from "./components/ExportModal.tsx";
import {
  OfflineBanner,
  OnlineStatusIndicator,
  PWAInstallButton,
} from "./components/PWAControls.tsx";
import { PropertiesInspector } from "./components/PropertiesInspector.tsx";
import {
  type SelectedItemRef,
  TimelineEditor,
} from "./components/TimelineEditor.tsx";
import { VoiceoverStudio } from "./components/VoiceoverStudio.tsx";
import { SCENE_ASSETS } from "./data/presets.ts";
import type { ProjectState } from "./types/studio.ts";
import { StudioAudioScheduler } from "./utils/audioEngine.ts";
import { renderProjectFrame } from "./utils/canvasRenderer.ts";
import {
  buildKaraokeWordTimings,
  computeTotalDuration,
  createSeededProject,
  normalizeVideoTrackStartTimes,
  reorderVideoClip,
  splitVideoClipAtTime,
} from "./utils/timelineEngine.ts";

type StudioTab = "hub" | "editor" | "voice";

export default function App() {
  const [activeTab, setActiveTab] = useState<StudioTab>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("autostart") === "1") return "editor";
    }
    return "hub";
  });

  const [project, setProject] = useState<ProjectState>(() =>
    createSeededProject("9:16", "darja_dz")
  );
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selected, setSelected] = useState<SelectedItemRef>(null);
  const [showExport, setShowExport] = useState(false);
  const [isGeneratingCaptions, setIsGeneratingCaptions] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaMapRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(
    new Map()
  );
  const audioSchedulerRef = useRef<StudioAudioScheduler>(
    new StudioAudioScheduler()
  );
  const playheadRef = useRef(0);
  playheadRef.current = playheadSec;

  const totalDurationSec = useMemo(
    () => computeTotalDuration(project),
    [project]
  );

  // Preload image/video assets for all videoClips whenever clips change
  useEffect(() => {
    let alive = true;
    const map = mediaMapRef.current;

    for (const clip of project.videoClips) {
      if (!clip.mediaUrl) continue;
      const existing = map.get(clip.id);
      if (existing) {
        const existingSrc =
          existing instanceof HTMLImageElement
            ? existing.getAttribute("src")
            : existing.getAttribute("src");
        if (existingSrc === clip.mediaUrl) continue;
      }

      if (clip.mediaType === "video") {
        const video = document.createElement("video");
        video.src = clip.mediaUrl;
        video.muted = true;
        video.playsInline = true;
        video.preload = "auto";
        video.onloadeddata = () => {
          if (!alive) return;
          map.set(clip.id, video);
          const ctx = canvasRef.current?.getContext("2d");
          if (ctx) renderProjectFrame(ctx, project, map, playheadRef.current);
        };
      } else {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.referrerPolicy = "no-referrer";
        img.onload = () => {
          if (!alive) return;
          map.set(clip.id, img);
          const ctx = canvasRef.current?.getContext("2d");
          if (ctx) renderProjectFrame(ctx, project, map, playheadRef.current);
        };
        img.src = clip.mediaUrl;
      }
    }

    return () => {
      alive = false;
    };
  }, [project]);

  // Render current canvas frame whenever playhead or project updates
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    renderProjectFrame(ctx, project, mediaMapRef.current, playheadSec);
  }, [project, playheadSec, activeTab]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      audioSchedulerRef.current.stop();
      return;
    }

    const startTimeSec =
      playheadRef.current >= totalDurationSec - 0.05 ? 0 : playheadRef.current;
    if (startTimeSec === 0) setPlayheadSec(0);
    const startMs = performance.now();

    void audioSchedulerRef.current.startPlayback(
      project.audioClips,
      startTimeSec,
      project.autoDucking,
      () => playheadRef.current
    );

    let rafId = 0;
    const step = () => {
      const nextSec = startTimeSec + (performance.now() - startMs) / 1000;
      if (nextSec >= totalDurationSec) {
        setPlayheadSec(0);
        setIsPlaying(false);
        return;
      }
      setPlayheadSec(Number(nextSec.toFixed(2)));
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      audioSchedulerRef.current.stop();
    };
  }, [isPlaying, totalDurationSec, project.audioClips, project.autoDucking]);

  const handleSeek = useCallback((sec: number) => {
    setIsPlaying(false);
    setPlayheadSec(sec);
  }, []);

  const handleSplitSelectedVideo = () => {
    if (selected?.track !== "video") return;
    setProject((prev) => ({
      ...prev,
      videoClips: splitVideoClipAtTime(
        prev.videoClips,
        selected.id,
        playheadSec
      ),
    }));
  };

  const handleReorderVideo = (id: string, dir: "left" | "right") => {
    setProject((prev) => ({
      ...prev,
      videoClips: reorderVideoClip(prev.videoClips, id, dir),
    }));
  };

  const handleDeleteSelected = () => {
    if (!selected) return;
    setProject((prev) => {
      if (selected.track === "video" && prev.videoClips.length > 1) {
        return {
          ...prev,
          videoClips: normalizeVideoTrackStartTimes(
            prev.videoClips.filter((c) => c.id !== selected.id)
          ),
        };
      }
      if (selected.track === "motion") {
        return {
          ...prev,
          motionGraphics: prev.motionGraphics.filter(
            (m) => m.id !== selected.id
          ),
        };
      }
      if (selected.track === "caption") {
        return {
          ...prev,
          captions: prev.captions.filter((c) => c.id !== selected.id),
        };
      }
      if (selected.track === "audio" && prev.audioClips.length > 1) {
        return {
          ...prev,
          audioClips: prev.audioClips.filter((a) => a.id !== selected.id),
        };
      }
      return prev;
    });
    setSelected(null);
  };

  const handleAddScenePreset = () => {
    const keys = Object.keys(SCENE_ASSETS);
    const nextAsset = SCENE_ASSETS[keys[project.videoClips.length % keys.length]];
    const newId = `vc_new_${Date.now().toString(36)}`;
    setProject((prev) => ({
      ...prev,
      videoClips: normalizeVideoTrackStartTimes([
        ...prev.videoClips,
        {
          id: newId,
          title: nextAsset.title,
          mediaUrl: nextAsset.url,
          mediaType: "image",
          startSec: 0,
          durationSec: 4,
          transition: "whip_pan",
          transitionDurationSec: 0.65,
          kenBurns: "zoom_in",
          colorFilter: "warm_cinema",
        },
      ]),
    }));
    setSelected({ track: "video", id: newId });
  };

  const handleUploadMedia = (file: File) => {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/");
    const newId = `vc_up_${Date.now().toString(36)}`;
    setProject((prev) => ({
      ...prev,
      videoClips: normalizeVideoTrackStartTimes([
        ...prev.videoClips,
        {
          id: newId,
          title: file.name.slice(0, 28),
          mediaUrl: url,
          mediaType: isVideo ? "video" : "image",
          startSec: 0,
          durationSec: 4,
          transition: "liquid_wipe",
          transitionDurationSec: 0.65,
          kenBurns: isVideo ? "none" : "zoom_in",
          colorFilter: "none",
        },
      ]),
    }));
    setSelected({ track: "video", id: newId });
  };

  const handleAddMotionGraphic = () => {
    const newId = `mg_new_${Date.now().toString(36)}`;
    setProject((prev) => ({
      ...prev,
      motionGraphics: [
        ...prev.motionGraphics,
        {
          id: newId,
          type: "lower_third",
          title: "عنوان موشن جديد",
          subtitle: "محتوى إبداعي احترافي",
          accentColor: "#F59E0B",
          startSec: Number(Math.min(playheadSec, totalDurationSec - 1).toFixed(1)),
          durationSec: 3,
        },
      ],
    }));
    setSelected({ track: "motion", id: newId });
  };

  const handleGenerateAiCaptions = async () => {
    if (!project.voiceoverScript.trim()) return;
    setIsGeneratingCaptions(true);
    try {
      const resp = await fetch("/api/ai/captions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          script: project.voiceoverScript,
          totalDurationSec,
          dialect: project.dialect,
        }),
      });
      const data = await resp.json();
      if (resp.ok && Array.isArray(data.captions) && data.captions.length > 0) {
        setProject((prev) => ({
          ...prev,
          captions: data.captions.map((c: any, idx: number) => {
            const startSec = Number(c.startSec) || idx * 3;
            const endSec = Math.max(startSec + 1, Number(c.endSec) || startSec + 2.8);
            const text = String(c.text || "");
            return {
              id: `cap_gen_${idx}_${Date.now().toString(36)}`,
              text,
              startSec,
              endSec,
              words: buildKaraokeWordTimings(text, startSec, endSec),
              style: "karaoke_amber",
            };
          }),
        }));
      }
    } catch {
      // Fallback local split if offline
      const words = project.voiceoverScript.trim().split(/\s+/);
      const chunkLen = Math.max(4, Math.ceil(words.length / 4));
      const chunks: string[] = [];
      for (let i = 0; i < words.length; i += chunkLen) {
        chunks.push(words.slice(i, i + chunkLen).join(" "));
      }
      const perDur = totalDurationSec / Math.max(1, chunks.length);
      setProject((prev) => ({
        ...prev,
        captions: chunks.map((text, idx) => {
          const startSec = Number((idx * perDur).toFixed(2));
          const endSec = Number(((idx + 1) * perDur - 0.1).toFixed(2));
          return {
            id: `cap_loc_${idx}_${Date.now().toString(36)}`,
            text,
            startSec,
            endSec,
            words: buildKaraokeWordTimings(text, startSec, endSec),
            style: "karaoke_amber",
          };
        }),
      }));
    } finally {
      setIsGeneratingCaptions(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F17] text-slate-100">
      <OfflineBanner />

      {/* Strict 3-Zone Top Bar */}
      <header className="border-b border-white/10 bg-[#0F1520]/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#hub"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("hub");
            }}
            className="text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            KinoDzair Studio
          </a>

          {/* Zone 2: Clean single-line navigation links (Desktop) */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-7"
          >
            {(
              [
                { id: "hub", label: "إنشاء بضغطة زر" },
                { id: "editor", label: "المحرر المتقدم" },
                { id: "voice", label: "استوديو الصوت" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? "border-amber-400 text-amber-400"
                      : "border-transparent text-slate-300 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Connectivity + PWA Install + Primary Export CTA */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden lg:block">
              <OnlineStatusIndicator />
            </div>
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setShowExport(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>تصدير الفيديو</span>
            </button>
          </div>
        </div>

        {/* Mobile single-row tab switcher (<= 44px height) */}
        <nav
          aria-label="تنقل الجوال"
          className="md:hidden border-t border-white/10 grid grid-cols-3 bg-[#0B0F17]"
        >
          {(
            [
              { id: "hub", label: "إنشاء سريع" },
              { id: "editor", label: "المحرر" },
              { id: "voice", label: "الصوت" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border-b-2 ${
                  active
                    ? "border-amber-400 text-amber-400 bg-amber-500/5"
                    : "border-transparent text-slate-300"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === "hub" && (
          <CreationHub
            currentAspectRatio={project.aspectRatio}
            currentDialect={project.dialect}
            onProjectCreated={(nextProj) => {
              setProject(nextProj);
              setPlayheadSec(0);
              setSelected(
                nextProj.videoClips[0]
                  ? { track: "video", id: nextProj.videoClips[0].id }
                  : null
              );
            }}
            onOpenEditor={() => setActiveTab("editor")}
          />
        )}

        {activeTab === "editor" && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Video Preview Canvas Viewport */}
              <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#070A10] p-4 flex flex-col items-center justify-center min-h-[380px]">
                <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-3">
                  <span className="font-bold text-slate-200 truncate">
                    {project.title}
                  </span>
                  <span className="font-mono-code">
                    {project.aspectRatio} · 30 FPS
                  </span>
                </div>
                <div className="flex-1 w-full flex items-center justify-center">
                  <canvas
                    ref={canvasRef}
                    data-testid="studio-preview-canvas"
                    className="max-h-[430px] max-w-full w-auto h-auto rounded-xl border border-white/10 shadow-2xl bg-black"
                  />
                </div>
              </div>

              {/* Properties Inspector */}
              <div className="lg:col-span-4">
                <PropertiesInspector
                  project={project}
                  selected={selected}
                  onUpdateProject={setProject}
                  onOpenAudioStudio={() => setActiveTab("voice")}
                />
              </div>
            </div>

            {/* Multi-Track Timeline */}
            <TimelineEditor
              project={project}
              totalDurationSec={totalDurationSec}
              playheadSec={playheadSec}
              isPlaying={isPlaying}
              selected={selected}
              isGeneratingCaptions={isGeneratingCaptions}
              onSeek={handleSeek}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onSelect={setSelected}
              onSplitSelectedVideo={handleSplitSelectedVideo}
              onReorderVideo={handleReorderVideo}
              onDeleteSelected={handleDeleteSelected}
              onAddScenePreset={handleAddScenePreset}
              onUploadMedia={handleUploadMedia}
              onAddMotionGraphic={handleAddMotionGraphic}
              onGenerateAiCaptions={() => void handleGenerateAiCaptions()}
            />
          </div>
        )}

        {activeTab === "voice" && (
          <VoiceoverStudio
            project={project}
            onUpdateProject={setProject}
            audioScheduler={audioSchedulerRef.current}
          />
        )}
      </main>

      {showExport && (
        <ExportModal
          project={project}
          mediaMap={mediaMapRef.current}
          audioScheduler={audioSchedulerRef.current}
          onClose={() => setShowExport(false)}
        />
      )}
    </div>
  );
}
