import {
  generateKaraokeCaptions,
  type DialectId,
} from "../../lib/geminiService.ts";

const VALID_DIALECTS = new Set(["darja_dz", "ar_dz", "ar_msa", "fr", "en"]);

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const body = req.body ?? {};
    const script = typeof body.script === "string" ? body.script.trim() : "";
    if (!script || script.length > 2500) {
      return res.status(400).json({ error: "يرجى إدخال النص لتوليد الكابتشن." });
    }
    const totalDurationSec =
      typeof body.totalDurationSec === "number" &&
      body.totalDurationSec >= 2 &&
      body.totalDurationSec <= 300
        ? body.totalDurationSec
        : 16;
    const dialect = VALID_DIALECTS.has(body.dialect)
      ? (body.dialect as DialectId)
      : "darja_dz";

    const result = await generateKaraokeCaptions({
      script,
      totalDurationSec,
      dialect,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res
      .status(500)
      .json({ error: err?.message || "تعذر توليد الكابتشن المتزامن." });
  }
}
