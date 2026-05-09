import type { Detection, IssueCategory, Severity } from "../types.js";

type Rule = {
  category: IssueCategory;
  severity: Severity;
  confidence: number;
  patterns: RegExp[];
};

const rules: Rule[] = [
  {
    category: "audio_issue",
    severity: "high",
    confidence: 0.95,
    patterns: [
      /no sound/,
      /no audio/,
      /can't hear/,
      /cant hear/,
      /cannot hear/,
      /we can't hear/,
      /we cant hear/,
      /i can't hear/,
      /i cant hear/,
      /sound is off/,
      /sound.*low/,
      /low.*sound/,
      /volume.*low/,
      /low.*volume/,
      /volume please/,
      /volume pls/,
      /sound please/,
      /sound pls/,
      /increase.*volume/,
      /put.*more.*volume/,
      /more.*sound/,
      /raise.*volume/,
      /turn.*volume.*up/,
      /turn.*up.*volume/,
      /volume.*up/,
      /sound.*up/,
      /louder/,
      /make.*it.*loud/,
      /make.*sound.*loud/,
      /make.*volume.*loud/,
      /more.*volume/,
      /audio.*low/,
      /low.*audio/,
      /audio.*up/,
      /mic.*off/,
      /microphone/,
      /audio.*breaking/,
      /sound.*cracking/,
      /sound.*crack/,
      /sound.*bad/,
      /audio.*bad/,
      /muted/,
      /no voice/,
      /voice.*low/,
      /we no dey hear/,
      /i no dey hear/,
      /sound no dey/,
      /audio no dey/
    ]
  },
  {
    category: "video_issue",
    severity: "high",
    confidence: 0.9,
    patterns: [
      /black screen/,
      /blank screen/,
      /no video/,
      /can't see/,
      /cant see/,
      /cannot see/,
      /we can't see/,
      /we cant see/,
      /video.*off/,
      /screen.*black/,
      /screen.*blank/,
      /nothing.*showing/,
      /image.*not showing/,
      /camera.*off/
    ]
  },
  {
    category: "lag_buffering",
    severity: "medium",
    confidence: 0.86,
    patterns: [
      /lag/,
      /lagging/,
      /buffering/,
      /freezing/,
      /frozen/,
      /hanging/,
      /stream.*stuck/,
      /video.*stuck/,
      /network.*bad/,
      /network issue/,
      /^network$/,
      /:\s*network$/,
      /network please/,
      /network problem/,
      /poor network/,
      /bad network/,
      /breaking/,
      /it is hanging/,
      /it's hanging/,
      /picture.*breaking/,
      /video.*breaking/,
      /stream.*breaking/,
      /loading/,
      /keeps stopping/
    ]
  },
  {
    category: "projection_issue",
    severity: "medium",
    confidence: 0.84,
    patterns: [
      /slides.*not/,
      /screen.*not showing/,
      /lyrics.*not/,
      /bible.*not showing/,
      /verse.*not showing/,
      /scripture.*not showing/,
      /projector/,
      /presentation.*not/,
      /lower third/,
      /caption.*not showing/
    ]
  },
  {
    category: "translation_issue",
    severity: "medium",
    confidence: 0.82,
    patterns: [
      /interpreter/,
      /translation/,
      /translate/,
      /can't hear.*translation/,
      /cant hear.*translation/,
      /translation.*audio/,
      /interpreter.*sound/
    ]
  },
  {
    category: "spam_or_abuse",
    severity: "low",
    confidence: 0.8,
    patterns: [
      /scam/,
      /giveaway.*whatsapp/,
      /crypto.*investment/,
      /click.*link/,
      /send.*money/
    ]
  }
];

export function detectWithRules(message: string): Detection | null {
  const text = message.toLowerCase().trim();

  for (const rule of rules) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      return {
        category: rule.category,
        severity: rule.severity,
        confidence: rule.confidence,
        source: "rules"
      };
    }
  }

  return null;
}
