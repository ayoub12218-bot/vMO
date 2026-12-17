import type {
  CaptionClip,
  ColorFilterType,
  KenBurnsType,
  MotionGraphicClip,
  ProjectState,
  TransitionType,
  VideoClip,
} from "../types/studio.ts";
import {
  getActiveTransitionState,
  getAspectDimensions,
} from "./timelineEngine.ts";

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function getCanvasFilterString(filter: ColorFilterType): string {
  switch (filter) {
    case "warm_cinema":
      return "contrast(1.08) saturate(1.16) sepia(0.18) brightness(0.98)";
    case "noir_contrast":
      return "grayscale(0.92) contrast(1.28) brightness(0.94)";
    case "vivid_pop":
      return "saturate(1.38) contrast(1.1) brightness(1.03)";
    case "golden_hour":
      return "sepia(0.28) saturate(1.25) brightness(1.04) contrast(1.05)";
    default:
      return "none";
  }
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: CanvasImageSource,
  mediaW: number,
  mediaH: number,
  canvasW: number,
  canvasH: number,
  kenBurns: KenBurnsType,
  localProgress: number
) {
  const safeMediaW = Math.max(1, mediaW);
  const safeMediaH = Math.max(1, mediaH);
  const baseScale = Math.max(canvasW / safeMediaW, canvasH / safeMediaH);

  let scaleBoost = 1.06;
  let offsetX = 0;
  let offsetY = 0;
  const p = easeOutCubic(localProgress);

  if (kenBurns === "zoom_in") {
    scaleBoost = 1.0 + p * 0.14;
  } else if (kenBurns === "zoom_out") {
    scaleBoost = 1.14 - p * 0.14;
  } else if (kenBurns === "pan_left") {
    scaleBoost = 1.12;
    offsetX = (0.5 - p) * canvasW * 0.08;
  } else if (kenBurns === "pan_right") {
    scaleBoost = 1.12;
    offsetX = (p - 0.5) * canvasW * 0.08;
  } else {
    scaleBoost = 1.0;
  }

  const drawW = safeMediaW * baseScale * scaleBoost;
  const drawH = safeMediaH * baseScale * scaleBoost;
  const dx = (canvasW - drawW) / 2 + offsetX;
  const dy = (canvasH - drawH) / 2 + offsetY;

  ctx.drawImage(media, dx, dy, drawW, drawH);
}

function renderClipLayer(
  ctx: CanvasRenderingContext2D,
  clip: VideoClip,
  mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>,
  canvasW: number,
  canvasH: number,
  localProgress: number
) {
  const media = mediaMap.get(clip.id);
  ctx.save();
  ctx.filter = getCanvasFilterString(clip.colorFilter);

  if (media) {
    const mediaW =
      media instanceof HTMLVideoElement
        ? media.videoWidth || canvasW
        : media.naturalWidth || canvasW;
    const mediaH =
      media instanceof HTMLVideoElement
        ? media.videoHeight || canvasH
        : media.naturalHeight || canvasH;
    drawCoverMedia(
      ctx,
      media,
      mediaW,
      mediaH,
      canvasW,
      canvasH,
      clip.kenBurns,
      localProgress
    );
  } else {
    // Rich studio gradient fallback
    const grad = ctx.createLinearGradient(0, 0, canvasW, canvasH);
    grad.addColorStop(0, "#111827");
    grad.addColorStop(0.5, "#1E293B");
    grad.addColorStop(1, "#0F172A");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }
  ctx.restore();
}

function renderTransitionComposite(
  ctx: CanvasRenderingContext2D,
  outgoing: VideoClip,
  incoming: VideoClip,
  mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>,
  w: number,
  h: number,
  progress: number,
  transitionType: TransitionType
) {
  const p = easeOutCubic(progress);

  if (transitionType === "dissolve") {
    renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
    ctx.save();
    ctx.globalAlpha = p;
    renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
    ctx.restore();
    return;
  }

  if (transitionType === "flash") {
    if (p < 0.5) {
      renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
    } else {
      renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
    }
    const flashAlpha = 1 - Math.abs(p - 0.5) * 2;
    ctx.save();
    ctx.fillStyle = `rgba(255, 250, 235, ${Math.max(0, flashAlpha * 0.92)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }

  if (transitionType === "slide") {
    ctx.save();
    ctx.translate(-w * p, 0);
    renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
    ctx.restore();

    ctx.save();
    ctx.translate(w * (1 - p), 0);
    renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
    ctx.restore();
    return;
  }

  if (transitionType === "whip_pan") {
    const blurAmt = Math.sin(p * Math.PI) * 10;
    ctx.save();
    ctx.filter = `blur(${blurAmt.toFixed(1)}px)`;
    ctx.translate(-w * p * 1.05, 0);
    renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
    ctx.restore();

    ctx.save();
    ctx.filter = `blur(${blurAmt.toFixed(1)}px)`;
    ctx.translate(w * (1 - p) * 1.05, 0);
    renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
    ctx.restore();
    return;
  }

  if (transitionType === "zoom_blur") {
    const blurAmt = Math.sin(p * Math.PI) * 8;
    ctx.save();
    const outScale = 1 + p * 0.35;
    ctx.translate(w / 2, h / 2);
    ctx.scale(outScale, outScale);
    ctx.translate(-w / 2, -h / 2);
    ctx.globalAlpha = 1 - p;
    ctx.filter = `blur(${blurAmt.toFixed(1)}px)`;
    renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
    ctx.restore();

    ctx.save();
    const inScale = 1.25 - p * 0.25;
    ctx.translate(w / 2, h / 2);
    ctx.scale(inScale, inScale);
    ctx.translate(-w / 2, -h / 2);
    ctx.globalAlpha = p;
    ctx.filter = `blur(${(blurAmt * 0.7).toFixed(1)}px)`;
    renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
    ctx.restore();
    return;
  }

  if (transitionType === "glitch") {
    renderClipLayer(ctx, p > 0.5 ? incoming : outgoing, mediaMap, w, h, 0.5);
    const sliceCount = 8;
    const sliceH = h / sliceCount;
    for (let s = 0; s < sliceCount; s++) {
      const jitter = Math.sin((s + 1) * 17 + p * 40) * (1 - p) * 34;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, s * sliceH, w, sliceH);
      ctx.clip();
      ctx.translate(jitter, 0);
      renderClipLayer(
        ctx,
        s % 2 === 0 ? incoming : outgoing,
        mediaMap,
        w,
        h,
        0.3
      );
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = `rgba(56, 189, 248, ${(1 - p) * 0.16})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }

  if (transitionType === "liquid_wipe") {
    renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
    ctx.save();
    ctx.beginPath();
    const baseEdge = w * p;
    ctx.moveTo(0, 0);
    for (let y = 0; y <= h; y += 24) {
      const wave = Math.sin((y / h) * Math.PI * 3 + p * 8) * 38 * Math.sin(p * Math.PI);
      ctx.lineTo(baseEdge + wave, y);
    }
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.clip();
    renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
    ctx.restore();
    return;
  }

  // diagonal_slice
  renderClipLayer(ctx, outgoing, mediaMap, w, h, 0.95);
  ctx.save();
  ctx.beginPath();
  const offset = (w + h) * p;
  ctx.moveTo(0, 0);
  ctx.lineTo(offset, 0);
  ctx.lineTo(offset - h * 0.55, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.clip();
  renderClipLayer(ctx, incoming, mediaMap, w, h, 0.05);
  ctx.restore();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function renderMotionGraphicOverlay(
  ctx: CanvasRenderingContext2D,
  mg: MotionGraphicClip,
  playheadSec: number,
  w: number,
  h: number
) {
  const elapsed = playheadSec - mg.startSec;
  if (elapsed < 0 || elapsed > mg.durationSec) return;

  const enterP = easeOutCubic(Math.min(1, elapsed / 0.45));
  const exitP =
    mg.durationSec - elapsed < 0.35
      ? easeOutCubic(Math.max(0, (mg.durationSec - elapsed) / 0.35))
      : 1;
  const alpha = Math.min(enterP, exitP);
  const slideY = (1 - enterP) * 26;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.direction = "rtl";

  if (mg.type === "kinetic_title") {
    const titleSize = Math.round(w * 0.056);
    const subSize = Math.round(w * 0.03);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const boxW = Math.min(w * 0.88, 640);
    const boxH = titleSize * 3.05;
    const centerY = h * 0.22 + slideY;
    ctx.fillStyle = "rgba(11, 15, 23, 0.72)";
    drawRoundedRectPath(ctx, (w - boxW) / 2, centerY - boxH / 2, boxW, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = mg.accentColor || "#F59E0B";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 ${titleSize}px Cairo, sans-serif`;
    ctx.fillText(mg.title, w / 2, centerY - subSize * 0.75, boxW - 40);

    if (mg.subtitle) {
      ctx.fillStyle = mg.accentColor || "#F59E0B";
      ctx.font = `600 ${subSize}px Cairo, sans-serif`;
      ctx.fillText(mg.subtitle, w / 2, centerY + titleSize * 0.75, boxW - 40);
    }
  } else if (mg.type === "lower_third") {
    const boxW = Math.min(w * 0.78, 520);
    const boxH = Math.round(h * 0.11);
    const bx = w - boxW - w * 0.06;
    const by = h * 0.68 + slideY;

    ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
    drawRoundedRectPath(ctx, bx, by, boxW, boxH, 12);
    ctx.fill();

    // Accent strip on RTL right edge
    ctx.fillStyle = mg.accentColor || "#F59E0B";
    drawRoundedRectPath(ctx, bx + boxW - 8, by + 10, 5, boxH - 20, 3);
    ctx.fill();

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 ${Math.round(w * 0.036)}px Cairo, sans-serif`;
    ctx.fillText(mg.title, bx + boxW - 24, by + boxH * 0.36, boxW - 44);

    if (mg.subtitle) {
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `500 ${Math.round(w * 0.024)}px "IBM Plex Sans Arabic", sans-serif`;
      ctx.fillText(mg.subtitle, bx + boxW - 24, by + boxH * 0.7, boxW - 44);
    }
  } else if (mg.type === "stat_card") {
    const cardW = Math.min(w * 0.56, 360);
    const cardH = Math.round(h * 0.16);
    const cx = w * 0.06;
    const cy = h * 0.12 + slideY;

    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    drawRoundedRectPath(ctx, cx, cy, cardW, cardH, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = mg.accentColor || "#F59E0B";
    ctx.font = `800 ${Math.round(w * 0.068)}px "JetBrains Mono", Cairo, monospace`;
    ctx.fillText(mg.statValue || "+240%", cx + cardW / 2, cy + cardH * 0.38, cardW - 24);

    ctx.fillStyle = "#E2E8F0";
    ctx.font = `600 ${Math.round(w * 0.027)}px Cairo, sans-serif`;
    ctx.fillText(mg.statLabel || mg.title, cx + cardW / 2, cy + cardH * 0.74, cardW - 24);
  } else {
    // badge
    const badgeW = Math.min(w * 0.44, 270);
    const badgeH = Math.round(w * 0.085);
    const bx = (w - badgeW) / 2;
    const by = h * 0.08 + slideY;

    ctx.fillStyle = mg.accentColor || "#F59E0B";
    drawRoundedRectPath(ctx, bx, by, badgeW, badgeH, 10);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0B0F17";
    ctx.font = `800 ${Math.round(w * 0.032)}px Cairo, sans-serif`;
    ctx.fillText(mg.badgeText || mg.title, bx + badgeW / 2, by + badgeH / 2, badgeW - 20);
  }

  ctx.restore();
}

function renderKaraokeCaptions(
  ctx: CanvasRenderingContext2D,
  captions: CaptionClip[],
  playheadSec: number,
  w: number,
  h: number
) {
  const active = captions.find(
    (c) => playheadSec >= c.startSec && playheadSec <= c.endSec
  );
  if (!active || active.words.length === 0) return;

  ctx.save();
  const fontSize = Math.round(w * 0.042);
  ctx.font = `800 ${fontSize}px Cairo, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";

  // Measure words for centered RTL multi-word karaoke bar
  const spaceW = fontSize * 0.35;
  const wordWidths = active.words.map((wd) => ctx.measureText(wd.word).width);
  const totalTextW =
    wordWidths.reduce((s, val) => s + val, 0) +
    spaceW * Math.max(0, active.words.length - 1);

  const maxLineW = w * 0.86;
  const scaleFactor = totalTextW > maxLineW ? maxLineW / totalTextW : 1;
  const effectiveFont = Math.max(18, Math.round(fontSize * scaleFactor));
  ctx.font = `800 ${effectiveFont}px Cairo, sans-serif`;

  const scaledWidths = active.words.map((wd) => ctx.measureText(wd.word).width);
  const scaledSpace = effectiveFont * 0.34;
  const boxTextW =
    scaledWidths.reduce((s, val) => s + val, 0) +
    scaledSpace * Math.max(0, active.words.length - 1);

  const padX = 24;
  const padY = 14;
  const boxW = Math.min(w * 0.92, boxTextW + padX * 2);
  const boxH = effectiveFont + padY * 2;
  const boxX = (w - boxW) / 2;
  const boxY = h * 0.84 - boxH / 2;

  ctx.fillStyle = "rgba(9, 13, 22, 0.82)";
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Draw words from right to left centered
  let cursorRight = (w + boxTextW) / 2;
  ctx.textAlign = "right";
  const centerY = boxY + boxH / 2 + 1;

  for (let i = 0; i < active.words.length; i++) {
    const wd = active.words[i];
    const isActive = playheadSec >= wd.startSec && playheadSec <= wd.endSec;
    const isSpoken = playheadSec > wd.endSec;

    if (isActive) {
      // Subtle amber highlight pill under active karaoke word
      ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
      drawRoundedRectPath(
        ctx,
        cursorRight - scaledWidths[i] - 5,
        centerY - effectiveFont * 0.58,
        scaledWidths[i] + 10,
        effectiveFont * 1.15,
        6
      );
      ctx.fill();
      ctx.fillStyle = "#FBBF24";
    } else if (isSpoken) {
      ctx.fillStyle = "#F8FAFC";
    } else {
      ctx.fillStyle = "#94A3B8";
    }

    ctx.fillText(wd.word, cursorRight, centerY);
    cursorRight -= scaledWidths[i] + scaledSpace;
  }

  ctx.restore();
}

export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: ProjectState,
  mediaMap: Map<string, HTMLImageElement | HTMLVideoElement>,
  playheadSec: number
) {
  const { width: w, height: h } = getAspectDimensions(project.aspectRatio);
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
    ctx.canvas.width = w;
    ctx.canvas.height = h;
  }

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#090D16";
  ctx.fillRect(0, 0, w, h);

  const state = getActiveTransitionState(project.videoClips, playheadSec);
  if (state.currentClip) {
    if (state.inTransition && state.outgoingClip) {
      renderTransitionComposite(
        ctx,
        state.outgoingClip,
        state.currentClip,
        mediaMap,
        w,
        h,
        state.transitionProgress,
        state.currentClip.transition
      );
    } else {
      renderClipLayer(
        ctx,
        state.currentClip,
        mediaMap,
        w,
        h,
        state.localProgress
      );
    }
  }

  // Subtle bottom contrast gradient for legible captions & lower thirds
  const scrim = ctx.createLinearGradient(0, h * 0.58, 0, h);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  for (const mg of project.motionGraphics) {
    renderMotionGraphicOverlay(ctx, mg, playheadSec, w, h);
  }

  renderKaraokeCaptions(ctx, project.captions, playheadSec, w, h);
}
