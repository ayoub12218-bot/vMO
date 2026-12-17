import {
  generateMontagePlan,
  type AspectRatioId,
  type DialectId,
  type SpeakerMode,
} from "../../lib/geminiService.ts";

const VALID_ASPECTS = new Set(["9:16", "16:9", "1:1"]);
const VALID_DIALECTS = new Set(["darja_dz", "ar_dz", "ar_msa", "fr", "en"]);

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const body = req.body ?? {};
    const idea = typeof body.idea === "string" ? body.idea.trim() : "";
    if (!idea || idea.length > 500) {
      return res
        .status(400)
        .json({ error: "يرجى إدخال فكرة واضحة (1 إلى 500 حرف)." });
    }
    const aspectRatio = VALID_ASPECTS.has(body.aspectRatio)
      ? (body.aspectRatio as AspectRatioId)
      : "9:16";
    const dialect = VALID_DIALECTS.has(body.dialect)
      ? (body.dialect as DialectId)
      : "darja_dz";
    const speakerMode: SpeakerMode =
      body.speakerMode === "dialogue" ? "dialogue" : "single";
    const templateStyle =
      typeof body.templateStyle === "string"
        ? body.templateStyle.slice(0, 80)
        : "عصري ديناميكي";

    const plan = await generateMontagePlan({
      idea,
      aspectRatio,
      templateStyle,
      dialect,
      speakerMode,
    });
    return res.status(200).json(plan);
  } catch (err: any) {
    const message =
      err?.message || "تعذر توليد خطة المونتاج عبر Gemini API.";
    return res.status(500).json({ error: message });
  }
}
