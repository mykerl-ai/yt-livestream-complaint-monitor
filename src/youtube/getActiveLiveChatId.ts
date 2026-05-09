import { config } from "../config.js";

export async function getActiveLiveChatId(videoId: string) {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");

  url.searchParams.set("part", "liveStreamingDetails");
  url.searchParams.set("id", videoId);
  url.searchParams.set("key", config.youtubeApiKey);

  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Failed to fetch video details: ${res.status} ${await res.text()}`);
  }

  const data = (await res.json()) as any;

  const liveChatId = data.items?.[0]?.liveStreamingDetails?.activeLiveChatId;

  if (!liveChatId) {
    throw new Error(
      "No activeLiveChatId found. The livestream may not be live yet, or live chat may be disabled."
    );
  }

  return liveChatId as string;
}
