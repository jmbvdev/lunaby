export const impacts = ["critical", "serious", "moderate", "minor", "unknown"] as const;
export type Finding = {
  rule: string;
  impact: (typeof impacts)[number];
  title: string;
  help: string;
  tags: string[];
  elements: { selector: string; html: string; reason: string }[];
  count: number;
};
export type Report = {
  version: string;
  findings: Finding[];
  passed: number;
  review: number;
};
export type Audit = { id: string; url: string; created: string; report: Report };
export type Ticket = { id: string; cached: boolean };
export type Job = { state: "running" } | { state: "failed" } | { state: "done"; audit: Audit };
export type History = { audits: Audit[]; tracked: { url: string; rule: string }[] };
export type Submission = { url: string; authorized: true; fresh: boolean };
export const compare = (before: Report, after: Report) => {
  const previous = new Set(before.findings.map((f) => f.rule));
  const current = new Set(after.findings.map((f) => f.rule));
  return {
    cleared: [...previous].filter((id) => !current.has(id)),
    added: [...current].filter((id) => !previous.has(id)),
    recurring: [...current].filter((id) => previous.has(id)),
  };
};
