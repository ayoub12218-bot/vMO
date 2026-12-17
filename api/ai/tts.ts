import {
  generateVoiceoverTts,
  type DialectId,
  type SpeakerMode,
} from "../../lib/geminiService.ts";

const VALID_DIALECTS = new Set(["darja_dz", "ar_dz", "ar_msa", "fr", "en"]);

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const body = req.body ?? {};
    const script = typeof body.script === "string" ? body.script.trim() : "";
    const dialogueLines = Array.isArray(body.dialogueLines)
      ? body.dialogueLines.filter(
          (l: any) =>
            l &&
            typeof l.speaker === "string" &&
            typeof l.text === "string" &&
            l.text.trim().length > 0
        )
      : undefined;

    if (!script && (!dialogueLines || dialogueLines.length === 0)) {
      return res
        .status(400)
        .json({ error: "يرجى إدخال نص التعليق الصوتي أولاً." });
    }
    if (script.length > 3000) {
      return res.status(400).json({ error: "النص طويل جداً (الحد 3000 حرف)." });
    }

    const dialect = VALID_DIALECTS.has(body.dialect)
      ? (body.dialect as DialectId)
      : "darja_dz";
    const speakerMode: SpeakerMode =
      body.speakerMode === "dialogue" ? "dialogue" : "single";

    const result = await generateVoiceoverTts({
      script,
      dialect,
      speakerMode,
      voice1: typeof body.voice1 === "string" ? body.voice1 : undefined,
      voice2: typeof body.voice2 === "string" ? body.voice2 : undefined,
      style: typeof body.style === "string" ? body.style : undefined,
      dialogueLines,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res
      .status(500)
      .json({ error: err?.message || "تعذر توليد الصوت البشري." });
  }
}
