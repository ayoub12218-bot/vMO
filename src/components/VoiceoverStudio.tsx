import React, { useEffect, useRef, useState } from "react";
import {
  AudioWaveform,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Music,
  Play,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  AUDIO_FILTER_OPTIONS,
  DIALECT_OPTIONS,
  VOICE_CAST,
} from "../data/presets.ts";
import type {
  AudioClip,
  AudioFilterType,
  DialectId,
  DialogueLine,
  ProjectState,
  SpeakerMode,
} from "../types/studio.ts";
import {
  blobToBase64,
  decodeAudioClipBuffer,
  extractWaveformPeaks,
  StudioAudioScheduler,
} from "../utils/audioEngine.ts";
import {
  buildKaraokeWordTimings,
  generateSynthWaveform,
  updateAudioClipTrim,
} from "../utils/timelineEngine.ts";

interface VoiceoverStudioProps {
  project: ProjectState;
  onUpdateProject: (updater: (prev: ProjectState) => ProjectState) => void;
  audioScheduler: StudioAudioScheduler;
}

export const VoiceoverStudio: React.FC<VoiceoverStudioProps> = ({
  project,
  onUpdateProject,
  audioScheduler,
}) => {
  const [selectedAudioId, setSelectedAudioId] = useState<string>(
    project.audioClips[0]?.id || ""
  );
  const [isAiScripting, setIsAiScripting] = useState(false);
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isPreviewingAudio, setIsPreviewingAudio] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeClip =
    project.audioClips.find((c) => c.id === selectedAudioId) ||
    project.audioClips[0] ||
    null;

  useEffect(() => {
    if (!activeClip && project.audioClips[0]) {
      setSelectedAudioId(project.audioClips[0].id);
    }
  }, [activeClip, project.audioClips]);

  // Draw waveform canvas for active clip
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !activeClip) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0B0F17";
    ctx.fillRect(0, 0, w, h);

    const peaks =
      activeClip.waveformPeaks.length > 0
        ? activeClip.waveformPeaks
        : generateSynthWaveform(64, 5);
    const barW = w / peaks.length;
    const startRatio = activeClip.trimStartSec / Math.max(0.5, activeClip.durationSec);
    const endRatio = activeClip.trimEndSec / Math.max(0.5, activeClip.durationSec);

    // Highlight active trimmed region
    ctx.fillStyle = "rgba(245, 158, 11, 0.08)";
    ctx.fillRect(
      startRatio * w,
      0,
      Math.max(4, (endRatio - startRatio) * w),
      h
    );

    peaks.forEach((peak, idx) => {
      const ratio = idx / peaks.length;
      const inRange = ratio >= startRatio && ratio <= endRatio;
      const barH = Math.max(6, peak * (h * 0.78));
      const x = idx * barW + 1;
      const y = (h - barH) / 2;

      ctx.fillStyle = inRange ? "#F59E0B" : "#334155";
      ctx.fillRect(x, y, Math.max(2, barW - 2), barH);
    });

    // Trim boundary lines
    ctx.fillStyle = "#FBBF24";
    ctx.fillRect(startRatio * w, 0, 2, h);
    ctx.fillRect(Math.min(w - 2, endRatio * w), 0, 2, h);
  }, [activeClip]);

  const handleScriptAction = async (mode: "write" | "translate" | "adapt") => {
    const sourceText =
      project.speakerMode === "dialogue"
        ? project.dialogueLines.map((l) => `${l.speaker}: ${l.text}`).join("\n") ||
          project.voiceoverScript
        : project.voiceoverScript;

    if (!sourceText.trim()) {
      setErrorMsg("يرجى كتابة نص أو فكرة في صندوق النص أولاً.");
      return;
    }
    setErrorMsg(null);
    setStatusMessage(null);
    setIsAiScripting(true);

    try {
      const resp = await fetch("/api/ai/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceText,
          dialect: project.dialect,
          mode,
          speakerMode: project.speakerMode,
          speaker1Name: project.dialogueLines[0]?.speaker || "أمير",
          speaker2Name: project.dialogueLines[1]?.speaker || "سارة",
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || "تعذر معالجة النص.");

      onUpdateProject((prev) => ({
        ...prev,
        voiceoverScript: data.script || prev.voiceoverScript,
        dialogueLines:
          Array.isArray(data.dialogueLines) && data.dialogueLines.length > 0
            ? data.dialogueLines.map((d: any, i: number) => ({
                id: `dl_${i + 1}`,
                speaker: String(d.speaker || (i % 2 === 0 ? "أمير" : "سارة")),
                text: String(d.text || ""),
              }))
            : prev.dialogueLines,
        captions:
          Array.isArray(data.captions) && data.captions.length > 0
            ? data.captions.map((c: any, idx: number) => {
                const startSec = Number(c.startSec) || idx * 3;
                const endSec = Math.max(startSec + 1, Number(c.endSec) || startSec + 2.8);
                const text = String(c.text || "");
                return {
                  id: `cap_ai_${idx}_${Date.now().toString(36)}`,
                  text,
                  startSec,
                  endSec,
                  words: buildKaraokeWordTimings(text, startSec, endSec),
                  style: "karaoke_amber" as const,
                };
              })
            : prev.captions,
      }));
      setStatusMessage("تمت صياغة النص والكابتشن المتزامن باللهجة المختارة.");
    } catch (err: any) {
      setErrorMsg(err?.message || "تعذر الاتصال بخدمة الصياغة الذكية.");
    } finally {
      setIsAiScripting(false);
    }
  };

  const handleGenerateTts = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    setIsGeneratingTts(true);

    try {
      const resp = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          script: project.voiceoverScript,
          dialect: project.dialect,
          speakerMode: project.speakerMode,
          voice1: project.voice1,
          voice2: project.voice2,
          style: project.voiceStyle,
          dialogueLines: project.dialogueLines,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || "تعذر توليد الصوت البشري.");

      const audioBase64: string = data.audioBase64;
      const mimeType: string = data.mimeType || "audio/wav";
      const tempClip: AudioClip = {
        id: `aud_vo_${Date.now().toString(36)}`,
        title:
          project.speakerMode === "dialogue"
            ? "حوار ثنائي بالذكاء"
            : `تعليق (${DIALECT_OPTIONS.find((d) => d.value === project.dialect)?.label || ""})`,
        role: "voiceover",
        sourceType: "tts",
        audioBase64,
        mimeType,
        startSec: 0.2,
        durationSec: 8,
        trimStartSec: 0,
        trimEndSec: 8,
        volume: 1.0,
        fadeInSec: 0.15,
        fadeOutSec: 0.25,
        filter: "podcast",
        waveformPeaks: generateSynthWaveform(64, 9),
      };

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        const decoded = await decodeAudioClipBuffer(ctx, tempClip);
        tempClip.durationSec = Number(decoded.duration.toFixed(2));
        tempClip.trimEndSec = tempClip.durationSec;
        tempClip.waveformPeaks = extractWaveformPeaks(decoded, 64);
        await ctx.close();
      } catch {
        // Keep estimated waveform if audio decode context is unavailable
      }

      onUpdateProject((prev) => ({
        ...prev,
        audioClips: [
          ...prev.audioClips.filter((c) => c.role !== "voiceover"),
          tempClip,
        ],
      }));
      setSelectedAudioId(tempClip.id);
      setStatusMessage("تم توليد التعليق الصوتي البشري وإضافته للمحرر بنجاح.");
    } catch (err: any) {
      setErrorMsg(err?.message || "تعذر توليد التعليق الصوتي.");
    } finally {
      setIsGeneratingTts(false);
    }
  };

  const handleToggleMicRecord = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      setRecordingSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const base64 = await blobToBase64(blob);
        const newClip: AudioClip = {
          id: `aud_mic_${Date.now().toString(36)}`,
          title: "تسجيل ميكروفون مباشر",
          role: "voiceover",
          sourceType: "mic",
          audioBase64: base64,
          mimeType: blob.type,
          startSec: 0.2,
          durationSec: Math.max(1.5, recordingSec || 3),
          trimStartSec: 0,
          trimEndSec: Math.max(1.5, recordingSec || 3),
          volume: 1.0,
          fadeInSec: 0.1,
          fadeOutSec: 0.2,
          filter: "clean",
          waveformPeaks: generateSynthWaveform(64, 12),
        };

        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          const ctx = new AudioCtx();
          const decoded = await decodeAudioClipBuffer(ctx, newClip);
          newClip.durationSec = Number(decoded.duration.toFixed(2));
          newClip.trimEndSec = newClip.durationSec;
          newClip.waveformPeaks = extractWaveformPeaks(decoded, 64);
          await ctx.close();
        } catch {
          // Fallback duration preserved
        }

        onUpdateProject((prev) => ({
          ...prev,
          audioClips: [...prev.audioClips, newClip],
        }));
        setSelectedAudioId(newClip.id);
        setStatusMessage("تم حفظ التسجيل الصوتي وإضافته إلى المسار الصوتي.");
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        "تعذر الوصول إلى الميكروفون. يرجى منح إذن الميكروفون في المتصفح."
      );
    }
  };

  const handleTogglePreviewClip = async () => {
    if (isPreviewingAudio) {
      audioScheduler.stop();
      setIsPreviewingAudio(false);
      return;
    }
    if (!activeClip) return;
    setIsPreviewingAudio(true);
    const startAt = activeClip.startSec;
    const startedMs = performance.now();
    await audioScheduler.startPlayback(
      project.audioClips,
      startAt,
      project.autoDucking,
      () => startAt + (performance.now() - startedMs) / 1000
    );
    const activeDur = Math.max(0.5, activeClip.trimEndSec - activeClip.trimStartSec);
    window.setTimeout(() => {
      audioScheduler.stop();
      setIsPreviewingAudio(false);
    }, activeDur * 1000 + 150);
  };

  const patchActiveAudio = (updater: (c: AudioClip) => AudioClip) => {
    if (!activeClip) return;
    onUpdateProject((prev) => ({
      ...prev,
      audioClips: prev.audioClips.map((c) =>
        c.id === activeClip.id ? updater(c) : c
      ),
    }));
  };

  const updateDialogueLine = (idx: number, patch: Partial<DialogueLine>) => {
    onUpdateProject((prev) => ({
      ...prev,
      dialogueLines: prev.dialogueLines.map((line, i) =>
        i === idx ? { ...line, ...patch } : line
      ),
    }));
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left/Right Column 1: AI Dialect Voiceover & Script Generator */}
      <section className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#131A26] p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              التعليق الصوتي البشري والترجمة باللهجات
            </h2>
            <p className="text-xs text-slate-400">
              صياغة أو ترجمة النص وتوليد صوت بشري طبيعي (متحدث واحد أو حوار ثنائي)
            </p>
          </div>
          <Languages className="w-5 h-5 text-amber-400 shrink-0" />
        </div>

        {/* Dialect & Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="vo-dialect-select"
              className="block text-xs font-semibold text-slate-300"
            >
              اللغة / اللهجة
            </label>
            <select
              id="vo-dialect-select"
              value={project.dialect}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  dialect: e.target.value as DialectId,
                }))
              }
              className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
            >
              {DIALECT_OPTIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-300">
              نظام المتحدثين
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0F17] border border-white/10">
              {(["single", "dialogue"] as SpeakerMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() =>
                    onUpdateProject((p) => ({ ...p, speakerMode: mode }))
                  }
                  className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                    project.speakerMode === mode
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {mode === "single" ? "متحدث واحد" : "حوار ثنائي"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Voice Cast Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="vo-voice1"
              className="block text-xs font-semibold text-slate-300"
            >
              {project.speakerMode === "dialogue"
                ? "صوت المتحدث الأول"
                : "اختيار الصوت البشري"}
            </label>
            <select
              id="vo-voice1"
              value={project.voice1}
              onChange={(e) =>
                onUpdateProject((p) => ({ ...p, voice1: e.target.value }))
              }
              className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
            >
              {VOICE_CAST.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          {project.speakerMode === "dialogue" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="vo-voice2"
                className="block text-xs font-semibold text-slate-300"
              >
                صوت المتحدث الثاني
              </label>
              <select
                id="vo-voice2"
                value={project.voice2}
                onChange={(e) =>
                  onUpdateProject((p) => ({ ...p, voice2: e.target.value }))
                }
                className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
              >
                {VOICE_CAST.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="vo-style-input"
                className="block text-xs font-semibold text-slate-300"
              >
                أسلوب الأداء الصوتي
              </label>
              <input
                id="vo-style-input"
                type="text"
                value={project.voiceStyle}
                onChange={(e) =>
                  onUpdateProject((p) => ({ ...p, voiceStyle: e.target.value }))
                }
                className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
              />
            </div>
          )}
        </div>

        {/* Script Input (Single or Dialogue) */}
        {project.speakerMode === "single" ? (
          <div className="space-y-1.5">
            <label
              htmlFor="vo-script-textarea"
              className="block text-xs font-semibold text-slate-300"
            >
              نص التعليق الصوتي
            </label>
            <textarea
              id="vo-script-textarea"
              rows={4}
              value={project.voiceoverScript}
              onChange={(e) =>
                onUpdateProject((p) => ({
                  ...p,
                  voiceoverScript: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-white leading-relaxed focus:border-amber-500 focus:outline-none"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                أسطر الحوار الثنائي
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateProject((p) => ({
                    ...p,
                    dialogueLines: [
                      ...p.dialogueLines,
                      {
                        id: `dl_${Date.now()}`,
                        speaker: p.dialogueLines.length % 2 === 0 ? "أمير" : "سارة",
                        text: "",
                      },
                    ],
                  }))
                }
                className="flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة سطر</span>
              </button>
            </div>
            <div className="space-y-2 max-h-52 overflow-y-auto pl-1">
              {project.dialogueLines.map((line, idx) => (
                <div key={line.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label={`اسم المتحدث ${idx + 1}`}
                    value={line.speaker}
                    onChange={(e) =>
                      updateDialogueLine(idx, { speaker: e.target.value })
                    }
                    className="w-24 rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs font-bold text-amber-300"
                  />
                  <input
                    type="text"
                    aria-label={`نص المتحدث ${idx + 1}`}
                    value={line.text}
                    onChange={(e) =>
                      updateDialogueLine(idx, { text: e.target.value })
                    }
                    className="flex-1 rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Script Writing / Translation Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isAiScripting}
            onClick={() => void handleScriptAction("write")}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>صياغة باللهجة</span>
          </button>
          <button
            type="button"
            disabled={isAiScripting}
            onClick={() => void handleScriptAction("translate")}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>ترجمة للهجة</span>
          </button>
          <button
            type="button"
            disabled={isAiScripting}
            onClick={() => void handleScriptAction("adapt")}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>تحسين الأسلوب</span>
          </button>
        </div>

        {/* Generate TTS & Mic Record */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={isGeneratingTts}
            onClick={() => void handleGenerateTts()}
            className="flex-1 min-w-[200px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 px-4 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isGeneratingTts ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري توليد الصوت البشري...</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>توليد التعليق الصوتي بالذكاء</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleMicRecord()}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold border transition-colors cursor-pointer ${
              isRecording
                ? "border-red-500 bg-red-500/20 text-red-200"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            {isRecording ? (
              <>
                <MicOff className="w-4 h-4 text-red-400" />
                <span>إيقاف التسجيل ({recordingSec}s)</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 text-amber-400" />
                <span>تسجيل من الميكروفون</span>
              </>
            )}
          </button>
        </div>

        {statusMessage && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200"
          >
            {errorMsg}
          </div>
        )}
      </section>

      {/* Column 2: Integrated Audio Waveform, Trim, Filters & Auto-Ducking Editor */}
      <section className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#131A26] p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              محرر الصوت والموجة الصوتية
            </h2>
            <p className="text-xs text-slate-400">
              القص وضبط البداية والنهاية، التلاشي، فلاتر تحسين الصوت، والخفض التلقائي
            </p>
          </div>
          <AudioWaveform className="w-5 h-5 text-amber-400 shrink-0" />
        </div>

        {/* Audio Clips Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-300">
            المقاطع الصوتية في المشروع ({project.audioClips.length})
          </span>
          <div className="flex flex-wrap gap-2">
            {project.audioClips.map((clip) => {
              const isSel = activeClip?.id === clip.id;
              return (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => setSelectedAudioId(clip.id)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isSel
                      ? "border-amber-500 bg-amber-500/15 text-white"
                      : "border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25"
                  }`}
                >
                  {clip.role === "voiceover" ? (
                    <Mic className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Music className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  <span>{clip.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {activeClip ? (
          <div className="space-y-5">
            {/* Waveform Display */}
            <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>الموجة الصوتية التفاعلية</span>
                <span className="font-mono-code text-amber-400">
                  {activeClip.trimStartSec}s — {activeClip.trimEndSec}s (المدة{" "}
                  {(activeClip.trimEndSec - activeClip.trimStartSec).toFixed(1)}s)
                </span>
              </div>
              <canvas
                ref={waveformCanvasRef}
                width={560}
                height={96}
                data-testid="audio-waveform-canvas"
                className="w-full h-24 rounded-lg"
              />
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => void handleTogglePreviewClip()}
                  className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  {isPreviewingAudio ? (
                    <>
                      <Square className="w-3 h-3" />
                      <span>إيقاف المعاينة</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span>استماع بالفلتر والميكس</span>
                    </>
                  )}
                </button>

                {project.audioClips.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateProject((p) => ({
                        ...p,
                        audioClips: p.audioClips.filter(
                          (c) => c.id !== activeClip.id
                        ),
                      }));
                    }}
                    className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف المقطع</span>
                  </button>
                )}
              </div>
            </div>

            {/* Trim Start & End Sliders */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="audio-trim-start" className="text-slate-300">
                    قص البداية
                  </label>
                  <span className="font-mono-code text-amber-400">
                    {activeClip.trimStartSec}s
                  </span>
                </div>
                <input
                  id="audio-trim-start"
                  type="range"
                  min={0}
                  max={Math.max(0.5, activeClip.durationSec - 0.5)}
                  step={0.1}
                  value={activeClip.trimStartSec}
                  onChange={(e) =>
                    patchActiveAudio((c) =>
                      updateAudioClipTrim(
                        c,
                        Number(e.target.value),
                        c.trimEndSec
                      )
                    )
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="audio-trim-end" className="text-slate-300">
                    قص النهاية
                  </label>
                  <span className="font-mono-code text-amber-400">
                    {activeClip.trimEndSec}s
                  </span>
                </div>
                <input
                  id="audio-trim-end"
                  type="range"
                  min={0.5}
                  max={activeClip.durationSec}
                  step={0.1}
                  value={activeClip.trimEndSec}
                  onChange={(e) =>
                    patchActiveAudio((c) =>
                      updateAudioClipTrim(
                        c,
                        c.trimStartSec,
                        Number(e.target.value)
                      )
                    )
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            {/* Volume & Fade In / Out */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="audio-volume" className="text-slate-300">
                    الصوت
                  </label>
                  <span className="font-mono-code text-amber-400">
                    {Math.round(activeClip.volume * 100)}%
                  </span>
                </div>
                <input
                  id="audio-volume"
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={activeClip.volume}
                  onChange={(e) =>
                    patchActiveAudio((c) => ({
                      ...c,
                      volume: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="audio-fadein" className="text-slate-300">
                    Fade In
                  </label>
                  <span className="font-mono-code text-amber-400">
                    {activeClip.fadeInSec}s
                  </span>
                </div>
                <input
                  id="audio-fadein"
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={activeClip.fadeInSec}
                  onChange={(e) =>
                    patchActiveAudio((c) => ({
                      ...c,
                      fadeInSec: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="audio-fadeout" className="text-slate-300">
                    Fade Out
                  </label>
                  <span className="font-mono-code text-amber-400">
                    {activeClip.fadeOutSec}s
                  </span>
                </div>
                <input
                  id="audio-fadeout"
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={activeClip.fadeOutSec}
                  onChange={(e) =>
                    patchActiveAudio((c) => ({
                      ...c,
                      fadeOutSec: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>

            {/* Audio Enhancement Filters */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-300">
                فلاتر تحسين الصوت
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AUDIO_FILTER_OPTIONS.map((f) => {
                  const active = activeClip.filter === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() =>
                        patchActiveAudio((c) => ({
                          ...c,
                          filter: f.value as AudioFilterType,
                        }))
                      }
                      className={`rounded-xl border p-2.5 text-right transition-colors cursor-pointer ${
                        active
                          ? "border-amber-500 bg-amber-500/15 text-white"
                          : "border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="text-xs font-bold">{f.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                        {f.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-Ducking Control */}
            <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-white">
                    خفض موسيقى الخلفية تلقائياً أثناء الكلام (Auto-Ducking)
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    يخفض صوت الموسيقى تلقائياً عند وجود تعليق صوتي لتعزيز الوضوح
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={project.autoDucking.enabled}
                  onClick={() =>
                    onUpdateProject((p) => ({
                      ...p,
                      autoDucking: {
                        ...p.autoDucking,
                        enabled: !p.autoDucking.enabled,
                      },
                    }))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    project.autoDucking.enabled
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white/10 text-slate-300"
                  }`}
                >
                  {project.autoDucking.enabled ? "مفعّل" : "متوقف"}
                </button>
              </div>

              {project.autoDucking.enabled && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="ducking-level" className="text-slate-300">
                      مستوى الموسيقى أثناء الكلام
                    </label>
                    <span className="font-mono-code text-amber-400">
                      {Math.round(project.autoDucking.duckLevel * 100)}%
                    </span>
                  </div>
                  <input
                    id="ducking-level"
                    type="range"
                    min={0.1}
                    max={0.8}
                    step={0.05}
                    value={project.autoDucking.duckLevel}
                    onChange={(e) =>
                      onUpdateProject((p) => ({
                        ...p,
                        autoDucking: {
                          ...p.autoDucking,
                          duckLevel: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-amber-500"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center py-12 text-xs text-slate-400">
            لا توجد مقاطع صوتية حالياً. قم بتوليد تعليق صوتي أو تسجيل الميكروفون.
          </div>
        )}
      </section>
    </div>
  );
};
