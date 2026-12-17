import {
  generateOrAdaptScript,
  type DialectId,
  type SpeakerMode,
} from "../../lib/geminiService.ts";

const VALID_DIALECTS = new Set(["darja_dz", "ar_dz", "ar_msa", "fr", "en"]);
const VALID_MODES = new Set(["write", "translate", "adapt"]);

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const body = req.body ?? {};
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 2000) {
      return res
        .status(400)
        .json({ error: "يرجى إدخال نص أو فكرة (1 إلى 2000 حرف)." });
    }
    const dialect = VALID_DIALECTS.has(body.dialect)
      ? (body.dialect as DialectId)
      : "darja_dz";
    const mode = VALID_MODES.has(body.mode)
      ? (body.mode as "write" | "translate" | "adapt")
      : "adapt";
    const speakerMode: SpeakerMode =
      body.speakerMode === "dialogue" ? "dialogue" : "single";

    const result = await generateOrAdaptScript({
      text,
      dialect,
      mode,
      speakerMode,
      speaker1Name:
        typeof body.speaker1Name === "string" ? body.speaker1Name : undefined,
      speaker2Name:
        typeof body.speaker2Name === "string" ? body.speaker2Name : undefined,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res
      .status(500)
      .json({ error: err?.message || "تعذر صياغة النص بالذكاء الاصطناعي." });
  }
}
