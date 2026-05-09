import { config } from "./config.js";
import type { Complaint, IssueCategory, IssueState, Severity } from "./types.js";

const issues = new Map<IssueCategory, IssueState>();

export function getSuggestedAction(category: IssueCategory) {
  switch (category) {
    case "audio_issue":
      return "Check mixer output, vMix audio source, microphone routing, and YouTube audio meter.";
    case "video_issue":
      return "Check camera input, vMix output, encoder preview, and YouTube preview.";
    case "lag_buffering":
      return "Check upload speed, encoder bitrate, router load, and YouTube stream health.";
    case "projection_issue":
      return "Check lyrics/slides/Bible source, screen capture, browser input, or projector feed.";
    case "translation_issue":
      return "Check interpreter mic/source and whether translation audio is routed to stream.";
    case "spam_or_abuse":
      return "Review chat moderation settings and remove/ban repeat spam accounts if needed.";
  }
}

function rankSeverity(recentCount: number, base: Severity): Severity {
  if (recentCount >= config.alertMinRecentCount) return "critical";
  if (recentCount >= Math.max(3, Math.floor(config.alertMinRecentCount * 0.6))) return "high";
  return base;
}

export function updateIssue(complaint: Complaint): { issue: IssueState; becameCritical: boolean } {
  const now = Date.now();
  const windowMs = config.alertWindowSeconds * 1000;

  const existing = issues.get(complaint.category);

  const issue: IssueState =
    existing ??
    ({
      category: complaint.category,
      count: 0,
      recentCount: 0,
      severity: complaint.severity,
      firstSeenAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      samples: [],
      timestamps: [],
      alertSent: false,
      suggestedAction: getSuggestedAction(complaint.category)
    } satisfies IssueState);

  issue.count += 1;
  issue.lastSeenAt = new Date().toISOString();
  issue.timestamps.push(now);
  issue.timestamps = issue.timestamps.filter((timestamp) => now - timestamp <= windowMs);
  issue.recentCount = issue.timestamps.length;
  issue.severity = rankSeverity(issue.recentCount, complaint.severity);

  const sample = `${complaint.author}: ${complaint.message}`;
  if (!issue.samples.includes(sample)) {
    issue.samples.unshift(sample);
    issue.samples = issue.samples.slice(0, 5);
  }

  const becameCritical = issue.severity === "critical" && !issue.alertSent;

  if (becameCritical) {
    issue.alertSent = true;
  }

  issues.set(complaint.category, issue);

  return { issue, becameCritical };
}

export function listIssues() {
  return Array.from(issues.values()).sort((a, b) => {
    const severityRank: Record<Severity, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1
    };

    return severityRank[b.severity] - severityRank[a.severity];
  });
}

export function resetIssues() {
  issues.clear();
}
