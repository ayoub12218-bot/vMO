import assert from "node:assert/strict";
import test from "node:test";
import type { AudioClip } from "../types/studio.ts";
import {
  buildKaraokeWordTimings,
  computeEffectiveAudioGain,
  createSeededProject,
  getActiveTransitionState,
  getAspectDimensions,
  reorderVideoClip,
  splitVideoClipAtTime,
  updateAudioClipTrim,
} from "./timelineEngine.ts";

test("getAspectDimensions returns expected resolutions", () => {
  assert.deepEqual(getAspectDimensions("9:16"), { width: 720, height: 1280 });
  assert.deepEqual(getAspectDimensions("16:9"), { width: 1280, height: 720 });
  assert.deepEqual(getAspectDimensions("1:1"), { width: 900, height: 900 });
});

test("splitVideoClipAtTime splits clip cleanly and preserves total duration", () => {
  const project = createSeededProject("9:16", "darja_dz");
  const originalCount = project.videoClips.length;
  const firstClip = project.videoClips[0];
  const splitClips = splitVideoClipAtTime(project.videoClips, firstClip.id, 1.5);

  assert.equal(splitClips.length, originalCount + 1);
  assert.equal(splitClips[0].startSec, 0);
  assert.equal(splitClips[0].durationSec, 1.5);
  assert.equal(splitClips[1].startSec, 1.5);
  assert.equal(splitClips[1].durationSec, Number((firstClip.durationSec - 1.5).toFixed(2)));
});

test("reorderVideoClip swaps adjacent clips and recomputes start times", () => {
  const project = createSeededProject("16:9", "ar_msa");
  const firstId = project.videoClips[0].id;
  const secondId = project.videoClips[1].id;

  const reordered = reorderVideoClip(project.videoClips, firstId, "right");
  assert.equal(reordered[0].id, secondId);
  assert.equal(reordered[1].id, firstId);
  assert.equal(reordered[0].startSec, 0);
});

test("updateAudioClipTrim enforces minimum 0.5s window inside bounds", () => {
  const clip: AudioClip = {
    id: "a1",
    title: "Test",
    role: "music",
    sourceType: "synth",
    startSec: 0,
    durationSec: 10,
    trimStartSec: 0,
    trimEndSec: 10,
    volume: 0.8,
    fadeInSec: 1,
    fadeOutSec: 1,
    filter: "clean",
    waveformPeaks: [],
  };
  const trimmed = updateAudioClipTrim(clip, 3, 2);
  assert.equal(trimmed.trimStartSec, 3);
  assert.equal(trimmed.trimEndSec, 3.5);
});

test("computeEffectiveAudioGain applies fades and auto-ducking during voiceover", () => {
  const music: AudioClip = {
    id: "m1",
    title: "BGM",
    role: "music",
    sourceType: "synth",
    startSec: 0,
    durationSec: 10,
    trimStartSec: 0,
    trimEndSec: 10,
    volume: 1.0,
    fadeInSec: 1.0,
    fadeOutSec: 1.0,
    filter: "clean",
    waveformPeaks: [],
  };
  const voice: AudioClip = {
    id: "v1",
    title: "Voice",
    role: "voiceover",
    sourceType: "tts",
    startSec: 2,
    durationSec: 4,
    trimStartSec: 0,
    trimEndSec: 4,
    volume: 1.0,
    fadeInSec: 0,
    fadeOutSec: 0,
    filter: "podcast",
    waveformPeaks: [],
  };

  // At 0.5s (halfway through fade-in, no voiceover)
  assert.equal(
    computeEffectiveAudioGain(music, 0.5, [voice], { enabled: true, duckLevel: 0.25 }),
    0.5
  );
  // At 3.0s (voiceover active -> auto-ducked to 25%)
  assert.equal(
    computeEffectiveAudioGain(music, 3.0, [voice], { enabled: true, duckLevel: 0.25 }),
    0.25
  );
  // At 3.0s with auto-ducking disabled -> full 1.0
  assert.equal(
    computeEffectiveAudioGain(music, 3.0, [voice], { enabled: false, duckLevel: 0.25 }),
    1.0
  );
});

test("buildKaraokeWordTimings distributes words across caption span", () => {
  const words = buildKaraokeWordTimings("صحا خويا مرحبا", 1.0, 4.0);
  assert.equal(words.length, 3);
  assert.equal(words[0].startSec, 1.0);
  assert.equal(words[2].endSec, 4.0);
});

test("getActiveTransitionState detects transition window between clip 1 and clip 2", () => {
  const project = createSeededProject("9:16", "darja_dz");
  const clip2Start = project.videoClips[1].startSec;
  const state = getActiveTransitionState(project.videoClips, clip2Start + 0.2);
  assert.equal(state.inTransition, true);
  assert.equal(state.currentClip?.id, project.videoClips[1].id);
  assert.equal(state.outgoingClip?.id, project.videoClips[0].id);
});
