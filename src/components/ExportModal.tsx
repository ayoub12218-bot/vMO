import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, Film, Loader2, X } from "lucide-react";
import type { ProjectState } from "../types/studio.ts";
import { StudioAudioScheduler } from "../utils/audioEngine.ts";
import { renderProjectFrame } from "../utils/canvasRenderer.ts";
import {
  computeTotalDuration,
  getAspectDimensions,
} from "../utils/timelineEngine.ts";

interface ExportModalProps {
  project: ProjectState;
  mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>;
  audioScheduler: StudioAudioScheduler;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  mediaMap,
  audioScheduler,
  onClose,
}) => {
  const [status, setStatus] = useState<"idle" | "rendering" | "done" | "error">(
    "idle"
  );
  const [progressPct, setProgressPct] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      audioScheduler.stop();
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [audioScheduler, downloadUrl]);

  const totalSec = computeTotalDuration(project);
  const dims = getAspectDimensions(project.aspectRatio);

  const handleStartExport = async () => {
    setStatus("rendering");
    setProgressPct(0);
    setErrorText(null);
    cancelledRef.current = false;

    try {
      const offCanvas = document.createElement("canvas");
      offCanvas.width = dims.width;
      offCanvas.height = dims.height;
      const ctx = offCanvas.getContext("2d");
      if (!ctx) throw new Error("تعذر تهيئة محرك التصدير.");

      const videoStream = offCanvas.captureStream(30);
      const audioDest = audioScheduler.createExportStreamNode();
      const tracks = [...videoStream.getVideoTracks()];
      if (audioDest) {
        tracks.push(...audioDest.stream.getAudioTracks());
      }
      const combinedStream = new MediaStream(tracks);

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : "video/webm";
      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4_500_000,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      recorder.start(200);
      const startMs = performance.now();

      if (audioDest) {
        await audioScheduler.startPlayback(
          project.audioClips,
          0,
          project.autoDucking,
          () => (performance.now() - startMs) / 1000,
          audioDest
        );
      }

      await new Promise<void>((resolve) => {
        const tick = () => {
          if (cancelledRef.current) {
            resolve();
            return;
          }
          const elapsedSec = (performance.now() - startMs) / 1000;
          if (elapsedSec >= totalSec) {
            renderProjectFrame(ctx, project, mediaMap, totalSec);
            setProgressPct(100);
            resolve();
            return;
          }
          renderProjectFrame(ctx, project, mediaMap, elapsedSec);
          setProgressPct(Math.min(99, Math.round((elapsedSec / totalSec) * 100)));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      audioScheduler.stop();
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      const blob = await donePromise;
      if (cancelledRef.current) return;

      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setStatus("done");
    } catch (err: any) {
      audioScheduler.stop();
      setErrorText(err?.message || "حدث خطأ أثناء تصدير الفيديو.");
      setStatus("error");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#131A26] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-amber-400" />
            <h3 id="export-modal-title" className="text-base font-bold text-white">
              تصدير الفيديو المباشر
            </h3>
          </div>
          <button
            type="button"
            aria-label="إغلاق نافذة التصدير"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4 grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-[11px] text-slate-400">الدقة</div>
            <div className="text-xs font-mono-code font-bold text-white mt-0.5">
              {dims.width}×{dims.height}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">المدة</div>
            <div className="text-xs font-mono-code font-bold text-amber-400 mt-0.5">
              {totalSec.toFixed(1)}s
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">الصيغة</div>
            <div className="text-xs font-mono-code font-bold text-white mt-0.5">
              WebM HD
            </div>
          </div>
        </div>

        {status === "rendering" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                جاري تصيير المشاهد والموشن والصوت...
              </span>
              <span className="font-mono-code text-amber-400">{progressPct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#0B0F17] overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {status === "done" && downloadUrl && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>اكتمل تصدير الفيديو بنجاح!</span>
            </div>
            <a
              href={downloadUrl}
              download={`${project.title.replace(/\s+/g, "_") || "montage"}.webm`}
              className="flex items-center justify-center gap-2 w-full rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>تنزيل ملف الفيديو</span>
            </a>
          </div>
        )}

        {status === "error" && errorText && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
            {errorText}
          </div>
        )}

        {status === "idle" && (
          <button
            type="button"
            onClick={() => void handleStartExport()}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>بدء التصدير بجودة عالية</span>
          </button>
        )}
      </div>
    </div>
  );
};
