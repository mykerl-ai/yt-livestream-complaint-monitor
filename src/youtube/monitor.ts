import grpc from "@grpc/grpc-js";
import { config } from "../config.js";
import { sendEvent } from "../events.js";
import { detectComplaint } from "../detectors/index.js";
import { updateIssue } from "../issues.js";
import { sendTelegramIssueAlert } from "../alerts/telegram.js";
import type { ChatMessage, Complaint } from "../types.js";
import { createYouTubeGrpcClient } from "./client.js";
import { getActiveLiveChatId } from "./getActiveLiveChatId.js";

const seenMessageIds = new Set<string>();
const DEFAULT_END_RECONNECT_MS = 10000;
const MIN_RECONNECT_MS = 5000;
const MAX_RECONNECT_MS = 120000;
const RATE_LIMIT_RECONNECT_MS = 120000;
const TERMINAL_STREAM_ERROR_CODES = new Set<number>([
  grpc.status.PERMISSION_DENIED,
  grpc.status.NOT_FOUND,
  grpc.status.FAILED_PRECONDITION
]);

let monitoredVideoId = config.youtubeVideoId;
let sessionAbort = new AbortController();

export function getMonitoredVideoId() {
  return monitoredVideoId;
}

export function setMonitoredVideoId(videoId: string): string {
  const trimmed = videoId.trim();
  if (!trimmed) {
    throw new Error("Video ID cannot be empty");
  }

  monitoredVideoId = trimmed;
  sessionAbort.abort();
  sessionAbort = new AbortController();
  seenMessageIds.clear();

  sendEvent("system", {
    message: "Switched monitored video ID",
    videoId: trimmed
  });

  return trimmed;
}

function rememberMessageId(id: string) {
  seenMessageIds.add(id);

  // Prevent unbounded memory growth. We only need recent dedupe.
  if (seenMessageIds.size > 5000) {
    const recent = Array.from(seenMessageIds).slice(-2500);
    seenMessageIds.clear();
    for (const messageId of recent) seenMessageIds.add(messageId);
  }
}

function extractMessage(item: any): ChatMessage | null {
  const id = item.id;
  if (!id || seenMessageIds.has(id)) return null;

  const message =
    item.snippet?.displayMessage ||
    item.snippet?.textMessageDetails?.messageText ||
    "";

  if (!message.trim()) return null;

  rememberMessageId(id);

  return {
    id,
    author: item.authorDetails?.displayName || "Unknown viewer",
    message,
    publishedAt: item.snippet?.publishedAt || new Date().toISOString(),
    authorChannelId: item.authorDetails?.channelId,
    authorProfileImageUrl: item.authorDetails?.profileImageUrl,
    isModerator: Boolean(item.authorDetails?.isChatModerator),
    isSponsor: Boolean(item.authorDetails?.isChatSponsor),
    isOwner: Boolean(item.authorDetails?.isChatOwner)
  };
}

async function waitForAbort(signal: AbortSignal) {
  await new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

async function waitForDuration(ms: number, signal: AbortSignal) {
  await new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function addJitter(value: number, ratio = 0.2) {
  const factor = 1 + (Math.random() * 2 - 1) * ratio;
  return Math.round(value * factor);
}

function getGrpcStatusCode(err: Error): number | undefined {
  const maybeStatus = err as Error & { code?: unknown };
  return typeof maybeStatus.code === "number" ? maybeStatus.code : undefined;
}

function describeGrpcStatus(code: number | undefined) {
  switch (code) {
    case grpc.status.PERMISSION_DENIED:
      return "permission denied";
    case grpc.status.NOT_FOUND:
      return "live chat not found";
    case grpc.status.RESOURCE_EXHAUSTED:
      return "rate limited";
    case grpc.status.FAILED_PRECONDITION:
      return "live chat ended or disabled";
    default:
      return code == null ? "unknown stream error" : `gRPC status ${code}`;
  }
}

function describeDisconnect(disconnect: {
  reason: "abort" | "error" | "end" | "terminal";
  errorCode?: number;
}) {
  if (disconnect.reason === "end") return "normal stream end";
  return describeGrpcStatus(disconnect.errorCode);
}

export async function startYouTubeChatMonitor() {
  const client = createYouTubeGrpcClient();

  while (true) {
    const signal = sessionAbort.signal;
    let nextPageToken: string | undefined;

    if (signal.aborted) {
      continue;
    }

    let liveChatId: string;
    try {
      liveChatId = await getActiveLiveChatId(monitoredVideoId);
      console.log("✅ Active liveChatId:", liveChatId, "video:", monitoredVideoId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn("Unable to start monitor for current video:", message);
      sendEvent("system", {
        message: "No active live chat for current video. Waiting for video ID change.",
        videoId: monitoredVideoId,
        error: message
      });

      await waitForAbort(signal);
      continue;
    }

    let reconnectFailures = 0;

    while (!signal.aborted) {
      const disconnect = await new Promise<{
        reason: "abort" | "error" | "end" | "terminal";
        errorCode?: number;
        errorMessage?: string;
        responseCount: number;
        sawData: boolean;
        suggestedReconnectMs?: number;
        streamDurationMs: number;
      }>((resolve) => {
        const metadata = new grpc.Metadata();
        metadata.set("x-goog-api-key", config.youtubeApiKey);

        const request = {
          liveChatId,
          part: ["snippet", "authorDetails"],
          maxResults: 200,
          pageToken: nextPageToken || undefined
        };

        console.log("🔌 Opening YouTube chat stream...", monitoredVideoId);

        const stream = client.StreamList(request, metadata);
        const streamStartedAt = Date.now();
        let settled = false;
        let responseCount = 0;
        let sawData = false;
        let suggestedReconnectMs: number | undefined;

        const finish = (
          reason: "abort" | "error" | "end" | "terminal",
          error?: Error
        ) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          resolve({
            reason,
            errorCode: error ? getGrpcStatusCode(error) : undefined,
            errorMessage: error?.message,
            responseCount,
            sawData,
            suggestedReconnectMs,
            streamDurationMs: Date.now() - streamStartedAt
          });
        };

        const onAbort = () => {
          try {
            stream.cancel();
          } catch {
            /* noop */
          }
          finish("abort");
        };

        signal.addEventListener("abort", onAbort);

        stream.on("data", async (response: any) => {
          if (signal.aborted) return;
          responseCount += 1;
          sawData = true;

          if (response.nextPageToken) {
            nextPageToken = response.nextPageToken;
          }

          // The streamList reference documents this field, but the official
          // streaming proto may omit it. Use it when present; keep safe fallbacks.
          if (Number.isFinite(response.pollingIntervalMillis)) {
            suggestedReconnectMs = clamp(
              Number(response.pollingIntervalMillis),
              MIN_RECONNECT_MS,
              MAX_RECONNECT_MS
            );
          }

          if (response.offlineAt) {
            console.log("📴 Stream offline at:", response.offlineAt);
            sendEvent("system", {
              message: "Livestream appears to be offline",
              offlineAt: response.offlineAt
            });
            finish("terminal");
            return;
          }

          const items = response.items || [];

          for (const item of items) {
            const chatMessage = extractMessage(item);
            if (!chatMessage) continue;

            sendEvent("chat_message", chatMessage);

            const detection = await detectComplaint(chatMessage.message);
            if (!detection) continue;

            const complaint: Complaint = {
              ...chatMessage,
              ...detection
            };

            console.log("⚠️ Complaint detected:", complaint);
            sendEvent("complaint", complaint);

            const { issue, becameCritical } = updateIssue(complaint);

            sendEvent("issue_update", issue);

            if (becameCritical) {
              sendEvent("alert", issue);
              await sendTelegramIssueAlert(issue);
            }
          }
        });

        stream.on("error", (err: Error) => {
          const code = getGrpcStatusCode(err);
          console.error("YouTube stream error:", describeGrpcStatus(code), err.message);
          try {
            stream.cancel();
          } catch {
            /* noop */
          }
          finish(
            code != null && TERMINAL_STREAM_ERROR_CODES.has(code)
              ? "terminal"
              : "error",
            err
          );
        });

        stream.on("end", () => {
          console.log("YouTube stream ended normally.");
          finish("end");
        });
      });

      if (disconnect.reason === "abort") {
        break;
      }

      if (disconnect.reason === "terminal") {
        sendEvent("system", {
          message: "YouTube live chat is no longer monitorable. Waiting for video ID change.",
          reason: describeDisconnect(disconnect),
          error: disconnect.errorMessage,
          videoId: monitoredVideoId
        });

        await waitForAbort(signal);
        continue;
      }

      reconnectFailures = disconnect.sawData ? 0 : reconnectFailures + 1;

      const errorBackoffMs = clamp(
        10000 * 2 ** Math.max(0, reconnectFailures - 1),
        MIN_RECONNECT_MS,
        MAX_RECONNECT_MS
      );
      const endDelayMs = disconnect.suggestedReconnectMs ?? DEFAULT_END_RECONNECT_MS;
      const reconnectDelayMs =
        disconnect.errorCode === grpc.status.RESOURCE_EXHAUSTED
          ? RATE_LIMIT_RECONNECT_MS
          : disconnect.reason === "error"
            ? errorBackoffMs
            : clamp(endDelayMs, MIN_RECONNECT_MS, MAX_RECONNECT_MS);
      const jitteredDelayMs = addJitter(reconnectDelayMs);

      sendEvent("system", {
        message: "YouTube stream disconnected. Reconnecting from stream event.",
        reason: disconnect.reason,
        status: describeDisconnect(disconnect),
        error: disconnect.errorMessage,
        responseCount: disconnect.responseCount,
        streamDurationMs: disconnect.streamDurationMs,
        reconnectInMs: jitteredDelayMs
      });

      await waitForDuration(jitteredDelayMs, signal);
    }
  }
}
