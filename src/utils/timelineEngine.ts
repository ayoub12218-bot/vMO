import { SCENE_ASSETS } from "../data/presets.ts";
import type {
  AspectRatioId,
  AudioClip,
  AutoDuckingConfig,
  CaptionClip,
  ColorFilterType,
  DialectId,
  KaraokeWord,
  KenBurnsType,
  MotionGraphicClip,
  MotionGraphicType,
  ProjectState,
  TransitionType,
  VideoClip,
} from "../types/studio.ts";

export function getAspectDimensions(aspectRatio: AspectRatioId): {
  width: number;
  height: number;
} {
  if (aspectRatio === "16:9") return { width: 1280, height: 720 };
  if (aspectRatio === "1:1") return { width: 900, height: 900 };
  return { width: 720, height: 1280 };
}

export function normalizeVideoTrackStartTimes(clips: VideoClip[]): VideoClip[] {
  let cursor = 0;
  return clips.map((clip) => {
    const safeDur = Math.max(0.5, Number(clip.durationSec.toFixed(2)));
    const next: VideoClip = {
      ...clip,
      startSec: Number(cursor.toFixed(2)),
      durationSec: safeDur,
    };
    cursor += safeDur;
    return next;
  });
}

export function computeTotalDuration(project: ProjectState): number {
  const videoEnd = project.videoClips.reduce(
    (max, c) => Math.max(max, c.startSec + c.durationSec),
    0
  );
  const mgEnd = project.motionGraphics.reduce(
    (max, m) => Math.max(max, m.startSec + m.durationSec),
    0
  );
  const capEnd = project.captions.reduce(
    (max, c) => Math.max(max, c.endSec),
    0
  );
  const audEnd = project.audioClips.reduce(
    (max, a) => Math.max(max, a.startSec + Math.max(0.5, a.trimEndSec - a.trimStartSec)),
    0
  );
  return Math.max(4, Number(Math.max(videoEnd, mgEnd, capEnd, audEnd).toFixed(2)));
}

export function splitVideoClipAtTime(
  clips: VideoClip[],
  clipId: string,
  playheadSec: number
): VideoClip[] {
  const normalized = normalizeVideoTrackStartTimes(clips);
  const idx = normalized.findIndex((c) => c.id === clipId);
  if (idx === -1) return normalized;

  const target = normalized[idx];
  const localOffset = playheadSec - target.startSec;
  if (localOffset <= 0.4 || localOffset >= target.durationSec - 0.4) {
    // If playhead is outside or too close to edge, split cleanly at the midpoint
    const mid = Number((target.durationSec / 2).toFixed(2));
    if (mid < 0.5) return normalized;
    const first: VideoClip = {
      ...target,
      durationSec: mid,
    };
    const second: VideoClip = {
      ...target,
      id: `${target.id}_part2_${Date.now().toString(36)}`,
      title: `${target.title} (2)`,
      durationSec: Number((target.durationSec - mid).toFixed(2)),
    };
    const next = [...normalized];
    next.splice(idx, 1, first, second);
    return normalizeVideoTrackStartTimes(next);
  }

  const firstDur = Number(localOffset.toFixed(2));
  const secondDur = Number((target.durationSec - firstDur).toFixed(2));
  const first: VideoClip = {
    ...target,
    durationSec: firstDur,
  };
  const second: VideoClip = {
    ...target,
    id: `${target.id}_part2_${Date.now().toString(36)}`,
    title: `${target.title} (2)`,
    durationSec: secondDur,
  };
  const next = [...normalized];
  next.splice(idx, 1, first, second);
  return normalizeVideoTrackStartTimes(next);
}

export function reorderVideoClip(
  clips: VideoClip[],
  clipId: string,
  direction: "left" | "right"
): VideoClip[] {
  const normalized = normalizeVideoTrackStartTimes(clips);
  const idx = normalized.findIndex((c) => c.id === clipId);
  if (idx === -1) return normalized;
  const swapWith = direction === "left" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= normalized.length) return normalized;

  const copy = [...normalized];
  const temp = copy[idx];
  copy[idx] = copy[swapWith];
  copy[swapWith] = temp;
  return normalizeVideoTrackStartTimes(copy);
}

export function updateAudioClipTrim(
  clip: AudioClip,
  trimStartSec: number,
  trimEndSec: number
): AudioClip {
  const clampedStart = Math.max(0, Math.min(trimStartSec, clip.durationSec - 0.5));
  const clampedEnd = Math.max(
    clampedStart + 0.5,
    Math.min(trimEndSec, clip.durationSec)
  );
  return {
    ...clip,
    trimStartSec: Number(clampedStart.toFixed(2)),
    trimEndSec: Number(clampedEnd.toFixed(2)),
  };
}

export function isVoiceoverActiveAtTime(
  voiceoverClips: AudioClip[],
  timeSec: number
): boolean {
  return voiceoverClips.some((vc) => {
    const activeDur = Math.max(0.1, vc.trimEndSec - vc.trimStartSec);
    return timeSec >= vc.startSec && timeSec <= vc.startSec + activeDur;
  });
}

export function computeEffectiveAudioGain(
  clip: AudioClip,
  timeSec: number,
  voiceoverClips: AudioClip[],
  autoDucking: AutoDuckingConfig
): number {
  const activeDur = Math.max(0.1, clip.trimEndSec - clip.trimStartSec);
  const localT = timeSec - clip.startSec;
  if (localT < 0 || localT > activeDur) return 0;

  let gain = clip.volume;
  if (clip.fadeInSec > 0 && localT < clip.fadeInSec) {
    gain *= Math.max(0, localT / clip.fadeInSec);
  }
  if (clip.fadeOutSec > 0 && activeDur - localT < clip.fadeOutSec) {
    gain *= Math.max(0, (activeDur - localT) / clip.fadeOutSec);
  }

  if (
    clip.role === "music" &&
    autoDucking.enabled &&
    isVoiceoverActiveAtTime(voiceoverClips, timeSec)
  ) {
    gain *= Math.max(0.05, Math.min(1, autoDucking.duckLevel));
  }

  return Number(Math.max(0, Math.min(1.5, gain)).toFixed(3));
}

export function buildKaraokeWordTimings(
  text: string,
  startSec: number,
  endSec: number
): KaraokeWord[] {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const totalDur = Math.max(0.4, endSec - startSec);
  const totalChars = words.reduce((sum, w) => sum + Math.max(2, w.length), 0);
  let cursor = startSec;

  return words.map((word, index) => {
    const weight = Math.max(2, word.length) / totalChars;
    const dur =
      index === words.length - 1
        ? endSec - cursor
        : Number((totalDur * weight).toFixed(3));
    const entry: KaraokeWord = {
      word,
      startSec: Number(cursor.toFixed(3)),
      endSec: Number((cursor + dur).toFixed(3)),
    };
    cursor += dur;
    return entry;
  });
}

export function getActiveTransitionState(
  clips: VideoClip[],
  playheadSec: number
): {
  currentClip: VideoClip | null;
  outgoingClip: VideoClip | null;
  localProgress: number;
  transitionProgress: number; // 0..1 when transitioning into currentClip
  inTransition: boolean;
} {
  const normalized = normalizeVideoTrackStartTimes(clips);
  if (normalized.length === 0) {
    return {
      currentClip: null,
      outgoingClip: null,
      localProgress: 0,
      transitionProgress: 1,
      inTransition: false,
    };
  }

  let idx = normalized.findIndex(
    (c) => playheadSec >= c.startSec && playheadSec < c.startSec + c.durationSec
  );
  if (idx === -1) {
    idx = playheadSec < normalized[0].startSec ? 0 : normalized.length - 1;
  }

  const currentClip = normalized[idx];
  const elapsed = Math.max(0, playheadSec - currentClip.startSec);
  const localProgress = Math.min(1, elapsed / Math.max(0.1, currentClip.durationSec));
  const outgoingClip = idx > 0 ? normalized[idx - 1] : null;
  const transDur = Math.min(
    currentClip.transitionDurationSec || 0.65,
    currentClip.durationSec * 0.45
  );

  const inTransition = Boolean(outgoingClip && elapsed < transDur);
  const transitionProgress = inTransition
    ? Math.max(0, Math.min(1, elapsed / Math.max(0.05, transDur)))
    : 1;

  return {
    currentClip,
    outgoingClip,
    localProgress,
    transitionProgress,
    inTransition,
  };
}

export function generateSynthWaveform(length: number, seed = 1): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < length; i++) {
    const wave =
      0.35 +
      0.3 * Math.abs(Math.sin((i + seed) * 0.42)) +
      0.25 * Math.abs(Math.cos((i + seed) * 0.19));
    peaks.push(Number(Math.min(0.98, wave).toFixed(2)));
  }
  return peaks;
}

export function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const frames = Math.floor((clamped - Math.floor(clamped)) * 30);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(frames).padStart(2, "0")}`;
}

const VALID_TRANSITIONS: TransitionType[] = [
  "whip_pan",
  "zoom_blur",
  "glitch",
  "liquid_wipe",
  "diagonal_slice",
  "slide",
  "flash",
  "dissolve",
];
const VALID_KB: KenBurnsType[] = [
  "zoom_in",
  "zoom_out",
  "pan_left",
  "pan_right",
  "none",
];
const VALID_FILTERS: ColorFilterType[] = [
  "none",
  "warm_cinema",
  "noir_contrast",
  "vivid_pop",
  "golden_hour",
];
const VALID_MG: MotionGraphicType[] = [
  "kinetic_title",
  "lower_third",
  "stat_card",
  "badge",
];

export function buildProjectFromMontagePlan(
  plan: any,
  aspectRatio: AspectRatioId,
  dialect: DialectId,
  speakerMode: "single" | "dialogue"
): ProjectState {
  const rawScenes = Array.isArray(plan?.scenes) && plan.scenes.length > 0
    ? plan.scenes
    : [];

  let cursor = 0;
  const videoClips: VideoClip[] = [];
  const motionGraphics: MotionGraphicClip[] = [];

  rawScenes.forEach((sc: any, i: number) => {
    const dur = Math.max(2.5, Math.min(8, Number(sc.durationSec) || 4));
    const assetKey =
      sc.visualKey && SCENE_ASSETS[sc.visualKey]
        ? sc.visualKey
        : Object.keys(SCENE_ASSETS)[i % Object.keys(SCENE_ASSETS).length];
    const asset = SCENE_ASSETS[assetKey];
    const transition = VALID_TRANSITIONS.includes(sc.transition)
      ? sc.transition
      : VALID_TRANSITIONS[i % VALID_TRANSITIONS.length];
    const kenBurns = VALID_KB.includes(sc.kenBurns)
      ? sc.kenBurns
      : VALID_KB[i % VALID_KB.length];
    const colorFilter = VALID_FILTERS.includes(sc.colorFilter)
      ? sc.colorFilter
      : "warm_cinema";

    videoClips.push({
      id: `vc_${i + 1}_${Date.now().toString(36)}`,
      title: sc.title || asset.title,
      mediaUrl: asset.url,
      mediaType: "image",
      startSec: Number(cursor.toFixed(2)),
      durationSec: dur,
      transition,
      transitionDurationSec: 0.65,
      kenBurns,
      colorFilter,
    });

    const mg = sc.motionGraphic || {};
    const mgType = VALID_MG.includes(mg.type)
      ? mg.type
      : VALID_MG[i % VALID_MG.length];
    motionGraphics.push({
      id: `mg_${i + 1}_${Date.now().toString(36)}`,
      type: mgType,
      title: mg.title || sc.title || "عنوان المشهد",
      subtitle: mg.subtitle || "",
      statValue: mg.statValue || "+140%",
      statLabel: mg.statLabel || "تفاعل الجمهور",
      badgeText: mg.badgeText || "جديد",
      accentColor: i % 2 === 0 ? "#F59E0B" : "#38BDF8",
      startSec: Number((i === 0 ? 0 : cursor + 0.35).toFixed(2)),
      durationSec: Number(Math.max(1.8, dur - (i === 0 ? 0.2 : 0.6)).toFixed(2)),
    });

    cursor += dur;
  });

  const totalSec = Math.max(8, cursor);
  const rawCaptions = Array.isArray(plan?.captions) ? plan.captions : [];
  const captions: CaptionClip[] = rawCaptions.map((c: any, idx: number) => {
    const startSec = idx === 0 ? 0 : Math.max(0, Number(c.startSec) || idx * 3);
    const endSec = Math.max(startSec + 1.2, Number(c.endSec) || startSec + 2.8);
    const text = String(c.text || "");
    return {
      id: `cap_${idx + 1}_${Date.now().toString(36)}`,
      text,
      startSec,
      endSec,
      words: buildKaraokeWordTimings(text, startSec, endSec),
      style: "karaoke_amber",
    };
  });

  const dialogueLines = Array.isArray(plan?.dialogueLines)
    ? plan.dialogueLines.map((d: any, idx: number) => ({
        id: `dl_${idx + 1}`,
        speaker: String(d.speaker || (idx % 2 === 0 ? "أمير" : "سارة")),
        text: String(d.text || ""),
      }))
    : [];

  const audioClips: AudioClip[] = [
    {
      id: `aud_music_${Date.now().toString(36)}`,
      title: "خلفية موسيقية سينمائية",
      role: "music",
      sourceType: "synth",
      startSec: 0,
      durationSec: totalSec,
      trimStartSec: 0,
      trimEndSec: totalSec,
      volume: 0.55,
      fadeInSec: 0.8,
      fadeOutSec: 1.2,
      filter: "clean",
      waveformPeaks: generateSynthWaveform(64, 3),
    },
  ];

  return {
    id: `proj_${Date.now().toString(36)}`,
    title: plan?.projectTitle || "مشروع مونتاج ذكي",
    aspectRatio,
    dialect,
    speakerMode,
    voice1: "Kore",
    voice2: "Puck",
    voiceStyle: "نبرة دافئة وواضحة ومؤثرة",
    voiceoverScript:
      plan?.voiceoverScript ||
      "مرحباً بكم في هذا الفيديو السريع الذي يجمع بين الصورة السينمائية والموشن جرافيك.",
    dialogueLines,
    videoClips: normalizeVideoTrackStartTimes(videoClips),
    motionGraphics,
    captions,
    audioClips,
    autoDucking: {
      enabled: true,
      duckLevel: 0.25,
    },
  };
}

export function createSeededProject(
  aspectRatio: AspectRatioId = "9:16",
  dialect: DialectId = "darja_dz"
): ProjectState {
  const scenes = [
    {
      title: "إطلالة الصحراء الجزائرية",
      visualKey: aspectRatio === "9:16" ? "desert_dunes" : "algiers_sunset",
      durationSec: 4,
      transition: "whip_pan",
      kenBurns: "zoom_in",
      colorFilter: "golden_hour",
      motionGraphic: {
        type: "kinetic_title",
        title: "الجزائر بعدسة سينمائية",
        subtitle: "مونتاج ذكي بضغطة زر",
      },
    },
    {
      title: "مقهى الصباح والإلهام",
      visualKey: "urban_cafe",
      durationSec: 4,
      transition: "liquid_wipe",
      kenBurns: "pan_right",
      colorFilter: "warm_cinema",
      motionGraphic: {
        type: "lower_third",
        title: "تصوير وإخراج رقمي",
        subtitle: "جودة عالية · 60 إطار",
      },
    },
    {
      title: "استوديو الصوت والموشن",
      visualKey: "tech_studio",
      durationSec: 4,
      transition: "zoom_blur",
      kenBurns: "zoom_out",
      colorFilter: "vivid_pop",
      motionGraphic: {
        type: "stat_card",
        title: "سرعة الإنتاج",
        subtitle: "نشر أسرع على الريلز",
        statValue: "+320%",
        statLabel: "تفاعل المشاهدين",
      },
    },
    {
      title: "ختام المنتج والهوية",
      visualKey: "product_minimal",
      durationSec: 4,
      transition: "diagonal_slice",
      kenBurns: "zoom_in",
      colorFilter: "noir_contrast",
      motionGraphic: {
        type: "badge",
        title: "جاهز للنشر المباشر",
        subtitle: "تصدير 1080p",
        badgeText: "4K / HD",
      },
    },
  ];

  const captions = [
    { text: "صحا خويا! اليوم نحكيو على المونتاج الاحترافي", startSec: 0.4, endSec: 3.8 },
    { text: "بضغطة زر وحدة تصنع ريلز بجودة سينمائية", startSec: 4.1, endSec: 7.8 },
    { text: "موشن جرافيك وكابتشن كاريوكي متزامن بالذكاء", startSec: 8.1, endSec: 11.8 },
    { text: "سجّل صوتك بالدارجة وصدّر الفيديو مباشرة!", startSec: 12.1, endSec: 15.6 },
  ];

  return buildProjectFromMontagePlan(
    {
      projectTitle: "ريلز الجزائر الإبداعي",
      scenes,
      voiceoverScript:
        "صحا خويا! اليوم نحكيو على المونتاج الاحترافي. بضغطة زر وحدة تصنع ريلز بجودة سينمائية مع موشن جرافيك وكابتشن كاريوكي متزامن!",
      dialogueLines: [
        { speaker: "أمير", text: "واش راك خويا! شفت هاد المونتاج الجديد؟" },
        { speaker: "سارة", text: "هايل بزاف! الموشن جرافيك والصوت بالدارجة طلعو روعة." },
      ],
      captions,
    },
    aspectRatio,
    dialect,
    "single"
  );
}
