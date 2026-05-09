export type Category =
  | "audio_issue"
  | "video_issue"
  | "lag_buffering"
  | "projection_issue"
  | "translation_issue"
  | "spam_or_abuse"
  | "normal";

export type IssueCategory = Exclude<Category, "normal">;

export type Severity = "low" | "medium" | "high" | "critical";

export type ChatMessage = {
  id: string;
  author: string;
  message: string;
  publishedAt: string;
  authorChannelId?: string;
  authorProfileImageUrl?: string;
  isModerator?: boolean;
  isSponsor?: boolean;
  isOwner?: boolean;
};

export type Detection = {
  category: IssueCategory;
  severity: Severity;
  confidence: number;
  source: "rules" | "fasttext";
};

export type Complaint = ChatMessage & Detection;

export type IssueState = {
  category: IssueCategory;
  count: number;
  recentCount: number;
  severity: Severity;
  firstSeenAt: string;
  lastSeenAt: string;
  samples: string[];
  timestamps: number[];
  alertSent: boolean;
  suggestedAction: string;
};

export type ServerEvent =
  | { type: "chat_message"; payload: ChatMessage }
  | { type: "complaint"; payload: Complaint }
  | { type: "issue_update"; payload: IssueState }
  | { type: "alert"; payload: IssueState }
  | { type: "system"; payload: Record<string, unknown> };
