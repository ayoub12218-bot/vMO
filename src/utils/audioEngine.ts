import type {
  AudioClip,
  AudioFilterType,
  AutoDuckingConfig,
} from "../types/studio.ts";
import { computeEffectiveAudioGain } from "./timelineEngine.ts";

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function extractWaveformPeaks(
  buffer: AudioBuffer,
  barCount = 64
): number[] {
  const channel = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(channel.length / barCount));
  const peaks: number[] = [];
  for (let i = 0; i < barCount; i++) {
    let maxVal = 0;
    const start = i * step;
    const end = Math.min(channel.length, start + step);
    for (let j = start; j < end; j++) {
      const v = Math.abs(channel[j]);
      if (v > maxVal) maxVal = v;
    }
    peaks.push(Number(Math.min(1, Math.max(0.06, maxVal)).toFixed(2)));
  }
  return peaks;
}

export function createAmbientSynthBuffer(
  ctx: BaseAudioContext,
  durationSec = 20
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Warm D-minor / F-major ambient chord progression + gentle pulse
  const chords = [
    [146.83, 220.0, 261.63, 329.63],
    [174.61, 220.0, 261.63, 349.23],
    [130.81, 196.0, 246.94, 329.63],
    [110.0, 164.81, 220.0, 261.63],
  ];

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor((t / 4) % chords.length);
    const chord = chords[chordIdx];
    let sample = 0;
    for (let c = 0; c < chord.length; c++) {
      sample += Math.sin(2 * Math.PI * chord[c] * t) * (0.14 / (c + 1));
    }
    // Subtle rhythmic lo-fi pulse at 90 BPM
    const beat = (t * 1.5) % 1;
    const kickEnv = Math.exp(-beat * 14);
    const subKick = Math.sin(2 * Math.PI * 58 * t) * kickEnv * 0.12;
    data[i] = Math.tanh((sample + subKick) * 0.85);
  }
  return buffer;
}

export async function decodeAudioClipBuffer(
  ctx: BaseAudioContext,
  clip: AudioClip
): Promise<AudioBuffer> {
  if (clip.sourceType === "synth" && !clip.audioBase64 && !clip.audioUrl) {
    return createAmbientSynthBuffer(ctx, Math.max(20, clip.durationSec));
  }
  if (clip.audioBase64) {
    const bytes = base64ToUint8Array(clip.audioBase64);
    const arrayBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(arrayBuffer).set(bytes);
    return await ctx.decodeAudioData(arrayBuffer);
  }
  if (clip.audioUrl) {
    const resp = await fetch(clip.audioUrl);
    const arr = await resp.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  }
  return createAmbientSynthBuffer(ctx, Math.max(8, clip.durationSec));
}

function buildFilterChain(
  ctx: BaseAudioContext,
  filter: AudioFilterType,
  destination: AudioNode
): AudioNode {
  if (filter === "podcast") {
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 90;

    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2800;
    presence.gain.value = 4.5;
    presence.Q.value = 1.2;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.ratio.value = 4;

    highpass.connect(presence);
    presence.connect(comp);
    comp.connect(destination);
    return highpass;
  }

  if (filter === "radio") {
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 1400;
    bandpass.Q.value = 0.9;

    const highshelf = ctx.createBiquadFilter();
    highshelf.type = "highshelf";
    highshelf.frequency.value = 3400;
    highshelf.gain.value = -10;

    bandpass.connect(highshelf);
    highshelf.connect(destination);
    return bandpass;
  }

  if (filter === "cinema_echo") {
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.9;

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.24;

    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;

    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 1900;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.35;

    const input = ctx.createGain();
    input.connect(dryGain);
    dryGain.connect(destination);

    input.connect(delay);
    delay.connect(tone);
    tone.connect(feedback);
    feedback.connect(delay);
    tone.connect(wetGain);
    wetGain.connect(destination);

    return input;
  }

  // "clean": gentle rumble filter
  const cleanHighpass = ctx.createBiquadFilter();
  cleanHighpass.type = "highpass";
  cleanHighpass.frequency.value = 65;
  cleanHighpass.connect(destination);
  return cleanHighpass;
}

export class StudioAudioScheduler {
  private ctx: AudioContext | null = null;
  private activeNodes: AudioBufferSourceNode[] = [];
  private bufferCache = new Map<string, AudioBuffer>();
  private rafTick: number | null = null;
  private gainBindings: Array<{
    clip: AudioClip;
    gainNode: GainNode;
  }> = [];

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  async getBuffer(clip: AudioClip): Promise<AudioBuffer> {
    const cacheKey = `${clip.id}_${clip.sourceType}_${clip.audioBase64?.slice(0, 24) || clip.audioUrl || "synth"}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) return cached;
    const ctx = this.ensureContext();
    const decoded = await decodeAudioClipBuffer(ctx, clip);
    this.bufferCache.set(cacheKey, decoded);
    return decoded;
  }

  async startPlayback(
    clips: AudioClip[],
    startPlayheadSec: number,
    autoDucking: AutoDuckingConfig,
    getCurrentPlayhead: () => number,
    destinationStreamNode?: MediaStreamAudioDestinationNode
  ) {
    this.stop();
    const ctx = this.ensureContext();
    const masterDest = destinationStreamNode || ctx.destination;
    const voiceoverClips = clips.filter((c) => c.role === "voiceover");

    for (const clip of clips) {
      const activeDur = Math.max(0.1, clip.trimEndSec - clip.trimStartSec);
      const clipEnd = clip.startSec + activeDur;
      if (clipEnd <= startPlayheadSec) continue;

      try {
        const buffer = await this.getBuffer(clip);
        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const gainNode = ctx.createGain();
        const initialGain = computeEffectiveAudioGain(
          clip,
          startPlayheadSec,
          voiceoverClips,
          autoDucking
        );
        gainNode.gain.setValueAtTime(initialGain, ctx.currentTime);

        const filterIn = buildFilterChain(ctx, clip.filter, gainNode);
        source.connect(filterIn);
        gainNode.connect(masterDest);
        if (destinationStreamNode) {
          // Also route to speakers during live preview/export monitoring
          gainNode.connect(ctx.destination);
        }

        const delaySec = Math.max(0, clip.startSec - startPlayheadSec);
        const offsetInClip = Math.max(0, startPlayheadSec - clip.startSec);
        const bufferOffset = Math.min(
          buffer.duration - 0.05,
          clip.trimStartSec + offsetInClip
        );
        const remaining = Math.max(0.05, activeDur - offsetInClip);

        source.start(ctx.currentTime + delaySec, Math.max(0, bufferOffset), remaining);
        this.activeNodes.push(source);
        this.gainBindings.push({ clip, gainNode });
      } catch {
        // Ignore undecodable optional clip gracefully
      }
    }

    const updateGains = () => {
      if (!this.ctx) return;
      const t = getCurrentPlayhead();
      for (const item of this.gainBindings) {
        const targetGain = computeEffectiveAudioGain(
          item.clip,
          t,
          voiceoverClips,
          autoDucking
        );
        item.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.06);
      }
      this.rafTick = requestAnimationFrame(updateGains);
    };
    this.rafTick = requestAnimationFrame(updateGains);
  }

  stop() {
    if (this.rafTick !== null) {
      cancelAnimationFrame(this.rafTick);
      this.rafTick = null;
    }
    for (const node of this.activeNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeNodes = [];
    this.gainBindings = [];
  }

  createExportStreamNode(): MediaStreamAudioDestinationNode | null {
    try {
      const ctx = this.ensureContext();
      return ctx.createMediaStreamDestination();
    } catch {
      return null;
    }
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Failed to read audio blob"));
    reader.readAsDataURL(blob);
  });
}
