import React, { useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  Film,
  Layers,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { SCENE_ASSETS } from "../data/presets.ts";
import type { ProjectState } from "../types/studio.ts";
import { formatTimecode } from "../utils/timelineEngine.ts";

export type SelectedItemRef =
  | { track: "video"; id: string }
  | { track: "motion"; id: string }
  | { track: "caption"; id: string }
  | { track: "audio"; id: string }
  | null;

interface TimelineEditorProps {
  project: ProjectState;
  totalDurationSec: number;
  playheadSec: number;
  isPlaying: boolean;
  selected: SelectedItemRef;
  isGeneratingCaptions: boolean;
  onSeek: (sec: number) => void;
  onTogglePlay: () => void;
  onSelect: (sel: SelectedItemRef) => void;
  onSplitSelectedVideo: () => void;
  onReorderVideo: (id: string, dir: "left" | "right") => void;
  onDeleteSelected: () => void;
  onAddScenePreset: () => void;
  onUploadMedia: (file: File) => void;
  onAddMotionGraphic: () => void;
  onGenerateAiCaptions: () => void;
}

const PX_PER_SEC = 48;

export const TimelineEditor: React.FC<TimelineEditorProps> = ({
  project,
  totalDurationSec,
  playheadSec,
  isPlaying,
  selected,
  isGeneratingCaptions,
  onSeek,
  onTogglePlay,
  onSelect,
  onSplitSelectedVideo,
  onReorderVideo,
  onDeleteSelected,
  onAddScenePreset,
  onUploadMedia,
  onAddMotionGraphic,
  onGenerateAiCaptions,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timelineWidthPx = Math.max(720, Math.ceil(totalDurationSec * PX_PER_SEC));

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    // RTL friendly or LTR timeline: keep timeline left-to-right mathematically for standard NLE time progression
    const relX = Math.max(0, e.clientX - rect.left);
    const sec = Math.min(totalDurationSec, relX / PX_PER_SEC);
    onSeek(Number(sec.toFixed(2)));
  };

  const selectedVideoId = selected?.track === "video" ? selected.id : null;

  return (
    <section
      aria-label="الخط الزمني متعدد المسارات"
      className="rounded-2xl border border-white/10 bg-[#131A26] overflow-hidden flex flex-col"
    >
      {/* Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#0F1520]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "إيقاف التشغيل" : "تشغيل المعاينة"}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>إيقاف</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>تشغيل</span>
              </>
            )}
          </button>

          <div
            data-testid="playhead-timecode"
            className="font-mono-code text-xs px-3 py-2 rounded-lg bg-[#0B0F17] border border-white/10 text-amber-400 whitespace-nowrap shrink-0"
          >
            {formatTimecode(playheadSec)} / {formatTimecode(totalDurationSec)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSplitSelectedVideo}
            disabled={!selectedVideoId}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5 text-amber-400" />
            <span>تقسيم</span>
          </button>

          {selectedVideoId && (
            <>
              <button
                type="button"
                onClick={() => onReorderVideo(selectedVideoId, "left")}
                aria-label="تقديم المشهد"
                className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>تقديم</span>
              </button>
              <button
                type="button"
                onClick={() => onReorderVideo(selectedVideoId, "right")}
                aria-label="تأخير المشهد"
                className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span>تأخير</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onAddScenePreset}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>مشهد جديد</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-sky-400" />
            <span>رفع فيديو/صورة</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadMedia(f);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={onAddMotionGraphic}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>طبقة موشن</span>
          </button>

          <button
            type="button"
            onClick={onGenerateAiCaptions}
            disabled={isGeneratingCaptions}
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isGeneratingCaptions ? "جاري التوليد..." : "كابتشن بالذكاء"}
            </span>
          </button>

          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selected}
            aria-label="حذف العنصر المحدد"
            className="flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف</span>
          </button>
        </div>
      </div>

      {/* Multi-Track Scrollable Area */}
      <div className="flex overflow-x-auto" dir="ltr">
        {/* Track Labels Column (Sticky Left in LTR track grid) */}
        <div className="w-32 shrink-0 bg-[#0F1520] border-r border-white/10 z-20 sticky left-0">
          <div className="h-8 border-b border-white/10 px-3 flex items-center justify-end text-[11px] font-semibold text-slate-400">
            الزمن
          </div>
          <div className="h-16 border-b border-white/10 px-3 flex items-center justify-end gap-2 text-xs font-bold text-slate-200">
            <span>فيديو</span>
            <Film className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="h-12 border-b border-white/10 px-3 flex items-center justify-end gap-2 text-xs font-bold text-slate-200">
            <span>موشن جرافيك</span>
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="h-12 border-b border-white/10 px-3 flex items-center justify-end gap-2 text-xs font-bold text-slate-200">
            <span>كابتشن</span>
            <Captions className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="h-14 px-3 flex items-center justify-end gap-2 text-xs font-bold text-slate-200">
            <span>صوت</span>
            <Music className="w-3.5 h-3.5 text-amber-300" />
          </div>
        </div>

        {/* Tracks Canvas */}
        <div
          className="relative flex-1 bg-[#0B0F17]"
          style={{ minWidth: `${timelineWidthPx}px` }}
        >
          {/* Timecode Ruler */}
          <div
            onClick={handleRulerClick}
            className="h-8 border-b border-white/10 relative cursor-pointer select-none bg-[#101622]"
          >
            {Array.from({ length: Math.ceil(totalDurationSec) + 1 }).map(
              (_, sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-white/10 pl-1 pt-1 text-[10px] font-mono-code text-slate-400"
                  style={{ left: `${sec * PX_PER_SEC}px` }}
                >
                  {sec}s
                </div>
              )
            )}
          </div>

          {/* Track 1: Video Clips */}
          <div className="h-16 border-b border-white/10 relative">
            {project.videoClips.map((clip) => {
              const isSel =
                selected?.track === "video" && selected.id === clip.id;
              return (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => onSelect({ track: "video", id: clip.id })}
                  style={{
                    left: `${clip.startSec * PX_PER_SEC}px`,
                    width: `${Math.max(44, clip.durationSec * PX_PER_SEC - 2)}px`,
                  }}
                  className={`absolute top-1.5 bottom-1.5 rounded-lg overflow-hidden border text-right transition-colors cursor-pointer flex items-center gap-2 px-2 ${
                    isSel
                      ? "border-amber-400 bg-amber-500/20 ring-1 ring-amber-400"
                      : "border-white/15 bg-[#1B2436] hover:border-white/30"
                  }`}
                >
                  <img
                    src={clip.mediaUrl || SCENE_ASSETS.motion_abstract.url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded object-cover shrink-0 bg-slate-800"
                  />
                  <div className="min-w-0 flex-1" dir="rtl">
                    <div className="text-[11px] font-bold text-white truncate">
                      {clip.title}
                    </div>
                    <div className="text-[10px] font-mono-code text-slate-400 truncate">
                      {clip.durationSec}s · {clip.transition}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Track 2: Motion Graphics */}
          <div className="h-12 border-b border-white/10 relative">
            {project.motionGraphics.map((mg) => {
              const isSel =
                selected?.track === "motion" && selected.id === mg.id;
              return (
                <button
                  key={mg.id}
                  type="button"
                  onClick={() => onSelect({ track: "motion", id: mg.id })}
                  style={{
                    left: `${mg.startSec * PX_PER_SEC}px`,
                    width: `${Math.max(44, mg.durationSec * PX_PER_SEC - 2)}px`,
                  }}
                  className={`absolute top-1.5 bottom-1.5 rounded-lg border px-2.5 flex items-center justify-between text-right transition-colors cursor-pointer ${
                    isSel
                      ? "border-emerald-400 bg-emerald-500/25"
                      : "border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20"
                  }`}
                  dir="rtl"
                >
                  <span className="text-[11px] font-bold text-emerald-100 truncate">
                    {mg.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Track 3: Karaoke Captions */}
          <div className="h-12 border-b border-white/10 relative">
            {project.captions.map((cap) => {
              const isSel =
                selected?.track === "caption" && selected.id === cap.id;
              const dur = Math.max(0.8, cap.endSec - cap.startSec);
              return (
                <button
                  key={cap.id}
                  type="button"
                  onClick={() => onSelect({ track: "caption", id: cap.id })}
                  style={{
                    left: `${cap.startSec * PX_PER_SEC}px`,
                    width: `${Math.max(44, dur * PX_PER_SEC - 2)}px`,
                  }}
                  className={`absolute top-1.5 bottom-1.5 rounded-lg border px-2.5 flex items-center text-right transition-colors cursor-pointer ${
                    isSel
                      ? "border-sky-400 bg-sky-500/25"
                      : "border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20"
                  }`}
                  dir="rtl"
                >
                  <span className="text-[11px] font-semibold text-sky-100 truncate">
                    {cap.text}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Track 4: Audio (Voiceover + Music) */}
          <div className="h-14 relative">
            {project.audioClips.map((aud) => {
              const isSel =
                selected?.track === "audio" && selected.id === aud.id;
              const dur = Math.max(0.6, aud.trimEndSec - aud.trimStartSec);
              const isVoice = aud.role === "voiceover";
              return (
                <button
                  key={aud.id}
                  type="button"
                  onClick={() => onSelect({ track: "audio", id: aud.id })}
                  style={{
                    left: `${aud.startSec * PX_PER_SEC}px`,
                    width: `${Math.max(52, dur * PX_PER_SEC - 2)}px`,
                    top: isVoice ? "4px" : "28px",
                    height: "22px",
                  }}
                  className={`absolute rounded border px-2 flex items-center gap-1.5 text-right transition-colors cursor-pointer ${
                    isSel
                      ? "border-amber-400 bg-amber-500/30"
                      : isVoice
                        ? "border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25"
                        : "border-slate-500/40 bg-slate-700/35 hover:bg-slate-700/55"
                  }`}
                  dir="rtl"
                >
                  {isVoice ? (
                    <Mic className="w-3 h-3 text-amber-300 shrink-0" />
                  ) : (
                    <Music className="w-3 h-3 text-slate-300 shrink-0" />
                  )}
                  <span className="text-[10px] font-semibold text-slate-100 truncate">
                    {aud.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Playhead Vertical Line */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none z-30"
            style={{ left: `${playheadSec * PX_PER_SEC}px` }}
          >
            <div className="w-3 h-3 -ml-[5px] bg-amber-400 rotate-45 -mt-1" />
          </div>
        </div>
      </div>
    </section>
  );
};
