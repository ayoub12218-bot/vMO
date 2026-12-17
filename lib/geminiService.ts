import { GoogleGenAI } from "@google/genai";

export type DialectId = "darja_dz" | "ar_dz" | "ar_msa" | "fr" | "en";
export type SpeakerMode = "single" | "dialogue";
export type AspectRatioId = "9:16" | "16:9" | "1:1";

export const DIALECT_META: Record<
  DialectId,
  { label: string; langCode: string; promptDirective: string }
> = {
  darja_dz: {
    label: "الدارجة الجزائرية",
    langCode: "ar-DZ",
    promptDirective:
      "Write naturally in authentic Algerian Darja (الدارجة الجزائرية) using everyday Algerian expressions like (خويا، واش راكم، بزاف، هايل، صحا، ديرو، على خاطر) written clearly in Arabic script.",
  },
  ar_dz: {
    label: "العربية الجزائرية",
    langCode: "ar-DZ",
    promptDirective:
      "Write in refined Algerian Arabic media style (العربية الجزائرية الفصيحة القريبة للجمهور الجزائري) blending clarity with Algerian cultural tone.",
  },
  ar_msa: {
    label: "العربية الفصحى",
    langCode: "ar-SA",
    promptDirective:
      "Write in eloquent, crisp Modern Standard Arabic (العربية الفصحى) suitable for documentary and commercial narration.",
  },
  fr: {
    label: "الفرنسية",
    langCode: "fr-FR",
    promptDirective:
      "Write in natural, engaging contemporary French suitable for modern video narration.",
  },
  en: {
    label: "الإنجليزية",
    langCode: "en-US",
    promptDirective:
      "Write in crisp, engaging contemporary English suitable for modern video narration.",
  },
};

const VALID_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

function getSharedAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function getAudioAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

export async function generateMontagePlan(params: {
  idea: string;
  aspectRatio: AspectRatioId;
  templateStyle: string;
  dialect: DialectId;
  speakerMode: SpeakerMode;
}) {
  const ai = getSharedAi();
  const dialectInfo = DIALECT_META[params.dialect] ?? DIALECT_META.ar_msa;

  const prompt = `Create a complete 4-scene video montage plan for this idea: "${params.idea}".
Target aspect ratio: ${params.aspectRatio}.
Template style: ${params.templateStyle}.
Speaker mode: ${params.speakerMode}.
Language/Dialect instruction: ${dialectInfo.promptDirective}

Return strictly JSON matching the schema. Each scene duration should be between 3 and 6 seconds.
Transitions must be chosen from: whip_pan, zoom_blur, glitch, liquid_wipe, diagonal_slice, slide, flash, dissolve.
Ken Burns must be chosen from: zoom_in, zoom_out, pan_left, pan_right, none.
Color filter must be chosen from: warm_cinema, noir_contrast, vivid_pop, golden_hour, none.
Motion graphic type must be chosen from: kinetic_title, lower_third, stat_card, badge.
Visual scene key must be chosen from: algiers_sunset, tech_studio, desert_dunes, urban_cafe, product_minimal, motion_abstract.
Include synced karaoke caption phrases covering the full montage duration.`;

  const interaction = await ai.interactions.create({
    model: "gemini-4-hydrogen",
    input: prompt,
    system_instruction:
      "You are an expert Arabic & international video director and motion designer. Produce tight, punchy, production-ready montage blueprints.",
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          projectTitle: { type: "string" },
          scenes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                durationSec: { type: "number" },
                visualKey: { type: "string" },
                transition: { type: "string" },
                kenBurns: { type: "string" },
                colorFilter: { type: "string" },
                motionGraphic: {
                  type: "object",
                  properties: {
                    type: { type: "string" },
                    title: { type: "string" },
                    subtitle: { type: "string" },
                    statValue: { type: "string" },
                    statLabel: { type: "string" },
                    badgeText: { type: "string" },
                  },
                  required: ["type", "title", "subtitle"],
                },
              },
              required: [
                "title",
                "durationSec",
                "visualKey",
                "transition",
                "kenBurns",
                "colorFilter",
                "motionGraphic",
              ],
            },
          },
          voiceoverScript: { type: "string" },
          dialogueLines: {
            type: "array",
            items: {
              type: "object",
              properties: {
                speaker: { type: "string" },
                text: { type: "string" },
              },
              required: ["speaker", "text"],
            },
          },
          captions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                startSec: { type: "number" },
                endSec: { type: "number" },
              },
              required: ["text", "startSec", "endSec"],
            },
          },
        },
        required: [
          "projectTitle",
          "scenes",
          "voiceoverScript",
          "dialogueLines",
          "captions",
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim() || "{}";
  return JSON.parse(raw);
}

export async function generateOrAdaptScript(params: {
  text: string;
  dialect: DialectId;
  mode: "write" | "translate" | "adapt";
  speakerMode: SpeakerMode;
  speaker1Name?: string;
  speaker2Name?: string;
}) {
  const ai = getSharedAi();
  const dialectInfo = DIALECT_META[params.dialect] ?? DIALECT_META.ar_msa;
  const s1 = params.speaker1Name?.trim() || "أمير";
  const s2 = params.speaker2Name?.trim() || "سارة";

  const taskDesc =
    params.mode === "translate"
      ? `Translate and localize the following text faithfully into the target dialect.`
      : params.mode === "adapt"
        ? `Rewrite and polish the following text for engaging video narration in the target dialect.`
        : `Write a fresh, engaging 15-second video voiceover script based on this topic/idea in the target dialect.`;

  const prompt = `${taskDesc}
Input text: "${params.text}"
Speaker mode: ${params.speakerMode === "dialogue" ? `Dual-speaker conversation between "${s1}" and "${s2}"` : "Single narrator"}.
Language/Dialect directive: ${dialectInfo.promptDirective}
Also produce 4 to 6 short synced karaoke caption segments with estimated startSec and endSec.`;

  const interaction = await ai.interactions.create({
    model: "gemini-4-hydrogen",
    input: prompt,
    system_instruction:
      "You are an expert voiceover scriptwriter specializing in Algerian Darja, Arabic, French, and English short-form video scripts.",
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          script: { type: "string" },
          dialogueLines: {
            type: "array",
            items: {
              type: "object",
              properties: {
                speaker: { type: "string" },
                text: { type: "string" },
              },
              required: ["speaker", "text"],
            },
          },
          captions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                startSec: { type: "number" },
                endSec: { type: "number" },
              },
              required: ["text", "startSec", "endSec"],
            },
          },
        },
        required: ["script", "dialogueLines", "captions"],
      },
    },
  });

  const raw = interaction.output_text?.trim() || "{}";
  return JSON.parse(raw);
}

export async function generateVoiceoverTts(params: {
  script: string;
  dialect: DialectId;
  speakerMode: SpeakerMode;
  voice1?: string;
  voice2?: string;
  style?: string;
  dialogueLines?: Array<{ speaker: string; text: string }>;
}) {
  const audioAi = getAudioAi();
  const dialectInfo = DIALECT_META[params.dialect] ?? DIALECT_META.ar_msa;
  const v1 = VALID_VOICES.has(params.voice1 || "") ? params.voice1! : "Kore";
  const v2 = VALID_VOICES.has(params.voice2 || "") ? params.voice2! : "Puck";
  const styleDesc =
    params.style?.trim() || "Warm, natural, expressive human storyteller";

  if (
    params.speakerMode === "dialogue" &&
    Array.isArray(params.dialogueLines) &&
    params.dialogueLines.length >= 2
  ) {
    const speakerNames = Array.from(
      new Set(params.dialogueLines.map((l) => l.speaker.trim()).filter(Boolean))
    );
    const sp1 = speakerNames[0] || "Speaker1";
    const sp2 = speakerNames[1] || "Speaker2";

    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-tts",
      input: params.dialogueLines.slice(0, 12).map((line) => ({
        type: "text" as const,
        text: `${line.speaker}: ${line.text}`,
        annotations: [
          {
            type: "speech_metadata" as const,
            speaker: line.speaker,
            style: `${styleDesc} (${dialectInfo.label})`,
          },
        ],
      })),
      response_format: { type: "audio" },
      generation_config: {
        speech_config: {
          speakers: [
            { speaker: sp1, voice: v1 },
            { speaker: sp2, voice: v2 },
          ],
        },
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error("TTS model returned no audio data.");
    }
    return {
      audioBase64: audio.data,
      mimeType: audio.mime_type || "audio/wav",
    };
  }

  const interaction = await audioAi.interactions.create({
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "text",
        text: params.script,
        annotations: [
          {
            type: "speech_metadata",
            style: `${styleDesc} in ${dialectInfo.label}`,
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language: dialectInfo.langCode,
          voice: v1,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error("TTS model returned no audio data.");
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || "audio/wav",
  };
}

export async function generateKaraokeCaptions(params: {
  script: string;
  totalDurationSec: number;
  dialect: DialectId;
}) {
  const ai = getSharedAi();
  const dialectInfo = DIALECT_META[params.dialect] ?? DIALECT_META.ar_msa;

  const prompt = `Split this narration script into 4 to 8 short, rhythmic karaoke caption phrases that span 0 to ${params.totalDurationSec} seconds evenly.
Script: "${params.script}"
Language/Dialect: ${dialectInfo.label}.
Each phrase should have startSec and endSec.`;

  const interaction = await ai.interactions.create({
    model: "gemini-4-hydrogen",
    input: prompt,
    system_instruction:
      "You are a video subtitle timing specialist. Produce concise, readable 3-6 word caption chunks.",
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          captions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string" },
                startSec: { type: "number" },
                endSec: { type: "number" },
              },
              required: ["text", "startSec", "endSec"],
            },
          },
        },
        required: ["captions"],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{"captions":[]}';
  return JSON.parse(raw);
}
