# YouTube Livestream Complaint Monitor

A small always-on Node/TypeScript server that listens to a YouTube livestream chat, detects viewer complaints, groups issues, sends live updates to a browser dashboard, and can optionally send Telegram alerts.

It is designed for cases like church/media livestreams where one person currently watches chat manually for complaints like:

- "We can't hear"
- "No sound"
- "The video is frozen"
- "Black screen"
- "Bible verse is not showing"
- "Translation audio is missing"

Because apparently making a human stare at live chat for two hours is still considered an operational process.

## What it does

```txt
YouTube live chat stream
        ↓
Node.js worker server
        ↓
Rule detector + optional fastText classifier
        ↓
Issue grouping / severity threshold
        ↓
SSE dashboard + optional Telegram alert
```

## Requirements

- Node.js 20+
- A Google Cloud API key with YouTube Data API v3 enabled
- A currently live YouTube video ID with live chat enabled

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env`:

```env
YOUTUBE_API_KEY=your_key_here
YOUTUBE_VIDEO_ID=the_video_id_from_youtube_url
PORT=4000
```

For a YouTube URL like:

```txt
https://www.youtube.com/watch?v=abc123XYZ
```

The video ID is:

```txt
abc123XYZ
```

## Run locally

```bash
npm run dev
```

Open:

```txt
http://localhost:4000
```

Useful endpoints:

```txt
GET  /health
GET  /issues
POST /issues/reset
GET  /events
GET  /dashboard
```

## Dashboard

Open:

```txt
http://localhost:4000/dashboard
```

The dashboard connects to `/events` using Server-Sent Events.

## Telegram alerts

Optional.

1. Create a Telegram bot with BotFather.
2. Add the bot to a group.
3. Get the group chat ID.
4. Add these to `.env`:

```env
TELEGRAM_BOT_TOKEN=123456:ABC...
TELEGRAM_CHAT_ID=-1001234567890
```

## Optional fastText support

The server works without fastText. It uses rules first because rules catch obvious urgent problems immediately.

fastText is useful after you collect and label real livestream messages.

### Training data format

See:

```txt
training/complaints.train.txt
```

Example:

```txt
__label__audio_issue We can't hear the pastor
__label__normal Amen
```

### Train

Install the fastText CLI, then run something like:

```bash
fasttext supervised -input training/complaints.train.txt -output models/complaints -epoch 25 -lr 1.0 -wordNgrams 2
fasttext quantize -input training/complaints.train.txt -output models/complaints -qnorm -cutoff 100000
```

This creates:

```txt
models/complaints.ftz
```

Then update `.env`:

```env
FASTTEXT_BIN=fasttext
FASTTEXT_MODEL_PATH=./models/complaints.ftz
FASTTEXT_MIN_CONFIDENCE=0.75
```

Rules still run first. fastText only helps catch softer or indirect complaints.

## Deployment

Use an always-on server, not a serverless function.

Good options:

- Railway worker/service
- Hetzner VPS
- DigitalOcean droplet
- AWS Lightsail
- Oracle Always Free VM

Start command:

```bash
npm install
npm run start
```

Make sure your host keeps the process running.

## Important notes

- The livestream must be active before `activeLiveChatId` is available.
- If the livestream ends, the monitor reconnects and keeps trying.
- This MVP stores issues in memory. If the process restarts, issue history resets.
- For production, add SQLite/Postgres later.
- Keep your API key restricted to YouTube Data API v3.
