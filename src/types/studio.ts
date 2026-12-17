export type AspectRatioId = "9:16" | "16:9" | "1:1";
export type DialectId = "darja_dz" | "ar_dz" | "ar_msa" | "fr" | "en";
export type SpeakerMode = "single" | "dialogue";

export type TransitionType =
  | "whip_pan"
  | "zoom_blur"
  | "glitch"
  | "liquid_wipe"
  | "diagonal_slice"
  | "slide"
  | "flash"
  | "dissolve";

export type KenBurnsType =
  | "zoom_in"
  | "zoom_out"
  | "pan_left"
  | "pan_right"
  | "none";

export type ColorFilterType =
  | "none"
  | "warm_cinema"
  | "noir_contrast"
  | "vivid_pop"
  | "golden_hour";

export type MotionGraphicType =
  | "kinetic_title"
  | "lower_third"
  | "stat_card"
  | "badge";

export type AudioFilterType = "clean" | "podcast" | "cinema_echo" | "radio";

export interface VideoClip {
  id: string;
  title: string;
  mediaUrl: string;
  mediaType: "image" | "video";
  startSec: number;
  durationSec: number;
  transition: TransitionType;
  transitionDurationSec: number;
  kenBurns: KenBurnsType;
  colorFilter: ColorFilterType;
}

export interface MotionGraphicClip {
  id: string;
  type: MotionGraphicType;
  title: string;
  subtitle: string;
  statValue?: string;
  statLabel?: string;
  badgeText?: string;
  accentColor: string;
  startSec: number;
  durationSec: number;
}

export interface KaraokeWord {
  word: string;
  startSec: number;
  endSec: number;
}

export interface CaptionClip {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  words: KaraokeWord[];
  style: "karaoke_amber" | "karaoke_minimal" | "bold_box";
}

export interface AudioClip {
  id: string;
  title: string;
  role: "voiceover" | "music";
  sourceType: "tts" | "mic" | "upload" | "synth";
  audioUrl?: string;
  audioBase64?: string;
  mimeType?: string;
  startSec: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  volume: number; // 0..1.5
  fadeInSec: number;
  fadeOutSec: number;
  filter: AudioFilterType;
  waveformPeaks: number[];
}

export interface AutoDuckingConfig {
  enabled: boolean;
  duckLevel: number; // e.g., 0.22 means music drops to 22% during speech
}

export interface DialogueLine {
  id: string;
  speaker: string;
  text: string;
}

export interface ProjectState {
  id: string;
  title: string;
  aspectRatio: AspectRatioId;
  dialect: DialectId;
  speakerMode: SpeakerMode;
  voice1: string;
  voice2: string;
  voiceStyle: string;
  voiceoverScript: string;
  dialogueLines: DialogueLine[];
  videoClips: VideoClip[];
  motionGraphics: MotionGraphicClip[];
  captions: CaptionClip[];
  audioClips: AudioClip[];
  autoDucking: AutoDuckingConfig;
}
