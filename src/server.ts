import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { addSseClient, getSseClientCount } from "./events.js";
import { listIssues, resetIssues } from "./issues.js";
import { isTelegramEnabled } from "./alerts/telegram.js";
import { isFastTextEnabled } from "./detectors/fastTextDetector.js";
import {
  getMonitoredVideoId,
  setMonitoredVideoId,
  startYouTubeChatMonitor
} from "./youtube/monitor.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(
  cors({
    origin: config.corsOrigin === "*" ? true : config.corsOrigin
  })
);

app.use(express.json());

app.use("/public", express.static(path.join(__dirname, "../public")));

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: "YouTube Livestream Complaint Monitor",
    dashboard: "/dashboard",
    endpoints: [
      "/health",
      "/issues",
      "/issues/reset",
      "/events",
      "/monitor/video"
    ]
  });
});

app.get("/dashboard", (_req, res) => {
  res.sendFile(path.join(__dirname, "../public/dashboard.html"));
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    connectedDashboardClients: getSseClientCount(),
    issues: listIssues().length,
    telegramEnabled: isTelegramEnabled(),
    fastTextEnabled: isFastTextEnabled(),
    youtubeVideoId: getMonitoredVideoId()
  });
});

app.get("/monitor/video", (_req, res) => {
  res.json({ videoId: getMonitoredVideoId() });
});

app.post("/monitor/video", (req, res) => {
  const body = req.body as { videoId?: string };
  const raw = body?.videoId;

  if (typeof raw !== "string") {
    res.status(400).json({ ok: false, error: "Expected JSON body { videoId: string }" });
    return;
  }

  try {
    const videoId = setMonitoredVideoId(raw);
    res.json({ ok: true, videoId });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    });
  }
});

app.get("/issues", (_req, res) => {
  res.json(listIssues());
});

app.post("/issues/reset", (_req, res) => {
  resetIssues();
  res.json({ ok: true });
});

app.get("/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const removeClient = addSseClient(res);

  req.on("close", () => {
    removeClient();
  });
});

app.listen(config.port, () => {
  console.log(`🚀 Server running on http://localhost:${config.port}`);
  console.log(`📺 Dashboard: http://localhost:${config.port}/dashboard`);
});

startYouTubeChatMonitor().catch((err) => {
  console.error("Fatal monitor error:", err);
  process.exit(1);
});
