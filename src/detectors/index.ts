import type { Detection } from "../types.js";
import { detectWithRules } from "./ruleDetector.js";
import { detectWithFastText, isFastTextEnabled } from "./fastTextDetector.js";

export async function detectComplaint(message: string): Promise<Detection | null> {
  const ruleDetection = detectWithRules(message);

  // Rules go first because urgent phrases should be caught instantly and predictably.
  if (ruleDetection) return ruleDetection;

  if (!isFastTextEnabled()) return null;

  return detectWithFastText(message);
}
