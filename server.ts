import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import healthHandler from "./api/health.ts";
import montageHandler from "./api/ai/montage.ts";
import scriptHandler from "./api/ai/script.ts";
import ttsHandler from "./api/ai/tts.ts";
import captionsHandler from "./api/ai/captions.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  app.get("/api/health", (req, res) => healthHandler(req, res));
  app.post("/api/ai/montage", (req, res) => montageHandler(req, res));
  app.post("/api/ai/script", (req, res) => scriptHandler(req, res));
  app.post("/api/ai/tts", (req, res) => ttsHandler(req, res));
  app.post("/api/ai/captions", (req, res) => captionsHandler(req, res));

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`KinoDzair Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
