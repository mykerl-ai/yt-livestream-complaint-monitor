import { spawn } from "node:child_process";
import fs from "node:fs";
import type { Detection, IssueCategory, Severity } from "../types.js";
import { config } from "../config.js";

type FastTextPrediction = {
  label: string;
  confidence: number;
};

const categorySeverity: Record<IssueCategory, Severity> = {
  audio_issue: "high",
  video_issue: "high",
  lag_buffering: "medium",
  projection_issue: "medium",
  translation_issue: "medium",
  spam_or_abuse: "low"
};

export function isFastTextEnabled() {
  return Boolean(config.fastTextBin && config.fastTextModelPath);
}

function cleanLabel(label: string) {
  return label.replace(/^__label__/, "").trim();
}

function parsePredictionLine(line: string): FastTextPrediction[] {
  const parts = line.trim().split(/\s+/);
  const predictions: FastTextPrediction[] = [];

  for (let i = 0; i < parts.length; i += 2) {
    const label = parts[i];
    const confidenceRaw = parts[i + 1];

    if (!label || confidenceRaw === undefined) continue;

    const confidence = Number(confidenceRaw);
    if (!Number.isFinite(confidence)) continue;

    predictions.push({
      label: cleanLabel(label),
      confidence
    });
  }

  return predictions;
}

export async function detectWithFastText(message: string): Promise<Detection | null> {
  if (!isFastTextEnabled()) return null;

  if (!fs.existsSync(config.fastTextModelPath)) {
    console.warn(`fastText model path does not exist: ${config.fastTextModelPath}`);
    return null;
  }

  const prediction = await new Promise<FastTextPrediction | null>((resolve) => {
    const child = spawn(config.fastTextBin, [
      "predict-prob",
      config.fastTextModelPath,
      "-",
      "3"
    ]);

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      console.warn("fastText failed to start:", err.message);
      resolve(null);
    });

    child.on("close", (code) => {
      if (code !== 0) {
        console.warn("fastText exited with error:", stderr || `exit code ${code}`);
        resolve(null);
        return;
      }

      const predictions = parsePredictionLine(stdout);
      resolve(predictions[0] ?? null);
    });

    child.stdin.write(message.replace(/\n/g, " ") + "\n");
    child.stdin.end();
  });

  if (!prediction) return null;
  if (prediction.confidence < config.fastTextMinConfidence) return null;
  if (prediction.label === "normal") return null;

  const category = prediction.label as IssueCategory;

  if (!categorySeverity[category]) return null;

  return {
    category,
    severity: categorySeverity[category],
    confidence: prediction.confidence,
    source: "fasttext"
  };
}
