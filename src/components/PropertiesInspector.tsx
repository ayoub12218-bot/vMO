import React from "react";
import {
  Captions,
  Film,
  Layers,
  Mic,
  Sliders,
} from "lucide-react";
import {
  COLOR_FILTER_OPTIONS,
  KEN_BURNS_OPTIONS,
  MOTION_GRAPHIC_TYPES,
  SCENE_ASSETS,
  TRANSITION_OPTIONS,
} from "../data/presets.ts";
import type {
  CaptionClip,
  ColorFilterType,
  KenBurnsType,
  MotionGraphicClip,
  MotionGraphicType,
  ProjectState,
  TransitionType,
  VideoClip,
} from "../types/studio.ts";
import {
  buildKaraokeWordTimings,
  normalizeVideoTrackStartTimes,
} from "../utils/timelineEngine.ts";
import type { SelectedItemRef } from "./TimelineEditor.tsx";

interface PropertiesInspectorProps {
  project: ProjectState;
  selected: SelectedItemRef;
  onUpdateProject: (updater: (prev: ProjectState) => ProjectState) => void;
  onOpenAudioStudio: () => void;
}

export const PropertiesInspector: React.FC<PropertiesInspectorProps> = ({
  project,
  selected,
  onUpdateProject,
  onOpenAudioStudio,
}) => {
  if (!selected) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#131A26] p-5 flex flex-col justify-between h-full">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>خصائص المشروع والعنصر</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            اختر أي مقطع من الخط الزمني (فيديو، موشن جرافيك، كابتشن، أو صوت) لتعديل الانتقالات وحركة الكاميرا والفلاتر والنصوص مباشرة.
          </p>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <label
              htmlFor="project-title-input"
              className="block text-xs font-semibold text-slate-300"
            >
              عنوان المشروع
            </label>
            <input
              id="project-title-input"
              type="text"
              value={project.title}
              onChange={(e) =>
                onUpdateProject((p) => ({ ...p, title: e.target.value }))
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              نسبة الأبعاد
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["9:16", "16:9", "1:1"] as const).map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() =>
                    onUpdateProject((p) => ({ ...p, aspectRatio: ar }))
                  }
                  className={`rounded-lg py-2 text-xs font-bold border transition-colors cursor-pointer ${
                    project.aspectRatio === ar
                      ? "border-amber-500 bg-amber-500/15 text-amber-300"
                      : "border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25"
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (selected.track === "video") {
    const clip = project.videoClips.find((c) => c.id === selected.id);
    if (!clip) return null;

    const patchClip = (patch: Partial<VideoClip>) => {
      onUpdateProject((prev) => ({
        ...prev,
        videoClips: normalizeVideoTrackStartTimes(
          prev.videoClips.map((c) => (c.id === clip.id ? { ...c, ...patch } : c))
        ),
      }));
    };

    return (
      <div className="rounded-2xl border border-white/10 bg-[#131A26] p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-3">
          <Film className="w-4 h-4 text-amber-400" />
          <span>تعديل مشهد الفيديو</span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="video-clip-title"
            className="block text-xs font-semibold text-slate-300"
          >
            اسم المشهد
          </label>
          <input
            id="video-clip-title"
            type="text"
            value={clip.title}
            onChange={(e) => patchClip({ title: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="video-clip-duration" className="font-semibold text-slate-300">
              المدة (بالثواني)
            </label>
            <span className="font-mono-code text-amber-400">{clip.durationSec}s</span>
          </div>
          <input
            id="video-clip-duration"
            type="range"
            min={1.5}
            max={12}
            step={0.5}
            value={clip.durationSec}
            onChange={(e) =>
              patchClip({ durationSec: Number(e.target.value) })
            }
            className="w-full accent-amber-500"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="video-transition-select"
            className="block text-xs font-semibold text-slate-300"
          >
            الانتقال الاحترافي (Transition)
          </label>
          <select
            id="video-transition-select"
            value={clip.transition}
            onChange={(e) =>
              patchClip({ transition: e.target.value as TransitionType })
            }
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          >
            {TRANSITION_OPTIONS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="video-kenburns-select"
            className="block text-xs font-semibold text-slate-300"
          >
            حركة الكاميرا (Ken Burns)
          </label>
          <select
            id="video-kenburns-select"
            value={clip.kenBurns}
            onChange={(e) =>
              patchClip({ kenBurns: e.target.value as KenBurnsType })
            }
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          >
            {KEN_BURNS_OPTIONS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="video-filter-select"
            className="block text-xs font-semibold text-slate-300"
          >
            فلتر الألوان السينمائي
          </label>
          <select
            id="video-filter-select"
            value={clip.colorFilter}
            onChange={(e) =>
              patchClip({ colorFilter: e.target.value as ColorFilterType })
            }
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          >
            {COLOR_FILTER_OPTIONS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="video-backdrop-select"
            className="block text-xs font-semibold text-slate-300"
          >
            تبديل خلفية المشهد من المكتبة
          </label>
          <select
            id="video-backdrop-select"
            value={
              Object.values(SCENE_ASSETS).find((a) => a.url === clip.mediaUrl)
                ?.url || ""
            }
            onChange={(e) => {
              if (e.target.value) {
                patchClip({ mediaUrl: e.target.value, mediaType: "image" });
              }
            }}
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          >
            <option value="">ملف مخصص / حالي</option>
            {Object.entries(SCENE_ASSETS).map(([key, asset]) => (
              <option key={key} value={asset.url}>
                {asset.title}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  if (selected.track === "motion") {
    const mg = project.motionGraphics.find((m) => m.id === selected.id);
    if (!mg) return null;

    const patchMg = (patch: Partial<MotionGraphicClip>) => {
      onUpdateProject((prev) => ({
        ...prev,
        motionGraphics: prev.motionGraphics.map((m) =>
          m.id === mg.id ? { ...m, ...patch } : m
        ),
      }));
    };

    return (
      <div className="rounded-2xl border border-white/10 bg-[#131A26] p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-3">
          <Layers className="w-4 h-4 text-emerald-400" />
          <span>تعديل طبقة الموشن جرافيك</span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="mg-type-select"
            className="block text-xs font-semibold text-slate-300"
          >
            نمط الموشن جرافيك
          </label>
          <select
            id="mg-type-select"
            value={mg.type}
            onChange={(e) =>
              patchMg({ type: e.target.value as MotionGraphicType })
            }
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          >
            {MOTION_GRAPHIC_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="mg-title-input"
            className="block text-xs font-semibold text-slate-300"
          >
            النص الرئيسي
          </label>
          <input
            id="mg-title-input"
            type="text"
            value={mg.title}
            onChange={(e) => patchMg({ title: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="mg-subtitle-input"
            className="block text-xs font-semibold text-slate-300"
          >
            النص الفرعي
          </label>
          <input
            id="mg-subtitle-input"
            type="text"
            value={mg.subtitle}
            onChange={(e) => patchMg({ subtitle: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        {mg.type === "stat_card" && (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor="mg-stat-val" className="block text-xs text-slate-300">
                الرقم الإحصائي
              </label>
              <input
                id="mg-stat-val"
                type="text"
                value={mg.statValue || ""}
                onChange={(e) => patchMg({ statValue: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="mg-stat-lbl" className="block text-xs text-slate-300">
                وصف الرقم
              </label>
              <input
                id="mg-stat-lbl"
                type="text"
                value={mg.statLabel || ""}
                onChange={(e) => patchMg({ statLabel: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
              />
            </div>
          </div>
        )}

        {mg.type === "badge" && (
          <div className="space-y-1">
            <label htmlFor="mg-badge-txt" className="block text-xs text-slate-300">
              نص الشارة
            </label>
            <input
              id="mg-badge-txt"
              type="text"
              value={mg.badgeText || ""}
              onChange={(e) => patchMg({ badgeText: e.target.value })}
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="mg-start" className="block text-xs text-slate-300">
              وقت الظهور (ث)
            </label>
            <input
              id="mg-start"
              type="number"
              min={0}
              step={0.2}
              value={mg.startSec}
              onChange={(e) =>
                patchMg({ startSec: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-mono-code text-white"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="mg-dur" className="block text-xs text-slate-300">
              المدة (ث)
            </label>
            <input
              id="mg-dur"
              type="number"
              min={0.5}
              step={0.2}
              value={mg.durationSec}
              onChange={(e) =>
                patchMg({
                  durationSec: Math.max(0.5, Number(e.target.value) || 1),
                })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-mono-code text-white"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-300">
            لون التمييز
          </span>
          <div className="flex items-center gap-2">
            {["#F59E0B", "#38BDF8", "#10B981", "#F43F5E", "#FFFFFF"].map(
              (col) => (
                <button
                  key={col}
                  type="button"
                  aria-label={`اختيار اللون ${col}`}
                  onClick={() => patchMg({ accentColor: col })}
                  style={{ backgroundColor: col }}
                  className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                    mg.accentColor === col ? "border-white scale-105" : "border-transparent"
                  }`}
                />
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  if (selected.track === "caption") {
    const cap = project.captions.find((c) => c.id === selected.id);
    if (!cap) return null;

    const patchCap = (patch: Partial<CaptionClip>) => {
      onUpdateProject((prev) => ({
        ...prev,
        captions: prev.captions.map((c) => {
          if (c.id !== cap.id) return c;
          const merged = { ...c, ...patch };
          merged.words = buildKaraokeWordTimings(
            merged.text,
            merged.startSec,
            merged.endSec
          );
          return merged;
        }),
      }));
    };

    return (
      <div className="rounded-2xl border border-white/10 bg-[#131A26] p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-3">
          <Captions className="w-4 h-4 text-sky-400" />
          <span>تعديل كابتشن الكاريوكي</span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="caption-text-edit"
            className="block text-xs font-semibold text-slate-300"
          >
            نص الكابتشن
          </label>
          <textarea
            id="caption-text-edit"
            rows={3}
            value={cap.text}
            onChange={(e) => patchCap({ text: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="cap-start" className="block text-xs text-slate-300">
              البداية (ث)
            </label>
            <input
              id="cap-start"
              type="number"
              min={0}
              step={0.1}
              value={cap.startSec}
              onChange={(e) =>
                patchCap({ startSec: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-mono-code text-white"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cap-end" className="block text-xs text-slate-300">
              النهاية (ث)
            </label>
            <input
              id="cap-end"
              type="number"
              min={0.5}
              step={0.1}
              value={cap.endSec}
              onChange={(e) =>
                patchCap({
                  endSec: Math.max(cap.startSec + 0.5, Number(e.target.value) || 1),
                })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-mono-code text-white"
            />
          </div>
        </div>
      </div>
    );
  }

  // Audio clip selected
  const aud = project.audioClips.find((a) => a.id === selected.id);
  if (!aud) return null;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#131A26] p-5 space-y-4">
      <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-white/10 pb-3">
        <Mic className="w-4 h-4 text-amber-400" />
        <span>مسار صوتي: {aud.title}</span>
      </div>
      <div className="text-xs text-slate-400 space-y-1">
        <div>الفلتر النشط: {aud.filter}</div>
        <div>مستوى الصوت: {Math.round(aud.volume * 100)}%</div>
        <div>
          الخفض التلقائي للموسيقى:{" "}
          {project.autoDucking.enabled ? "مفعّل" : "متوقف"}
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenAudioStudio}
        className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
      >
        فتح محرر الصوت والموجة الصوتية الكامل
      </button>
    </div>
  );
};
