// ── USER / CONTENT REPORTS ────────────────────────────────────
// Shared by the report dialog (client), POST /api/reports and the admin
// Reports tab. No server imports here — this file is bundled into the browser.

export const REPORT_REASONS = [
  "spam",
  "scam_or_fraud",
  "harassment",
  "hate_speech",
  "inappropriate_content",
  "impersonation",
  "off_platform_payment",
  "other",
] as const;

export const REPORT_TARGET_TYPES = ["user", "message", "skillz"] as const;

export const REPORT_STATUSES = ["open", "reviewing", "actioned", "dismissed"] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: "Spam or misleading",
  scam_or_fraud: "Scam or fraud",
  harassment: "Harassment or bullying",
  hate_speech: "Hate speech or discrimination",
  inappropriate_content: "Sexual, violent or inappropriate content",
  impersonation: "Fake profile or impersonation",
  off_platform_payment: "Asking to pay outside VertoWork",
  other: "Something else",
};
