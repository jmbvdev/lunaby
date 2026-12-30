export const impacts = ["critical", "serious", "moderate", "minor", "unknown"] as const;
export type Finding = {
  rule: string;
  impact: (typeof impacts)[number];
  title: string;
  help: string;
  tags: string[];
  elements: { selector: string; html: string; reason: string }[];
  count: number;
  positions?: string[];
};
export type Report = {
  version: string;
  findings: Finding[];
  passed: number;
  review: number;
  manual?: Finding[];
};
export type Audit = { id: string; url: string; created: string; report: Report };
export type Ticket = { id: string; cached: boolean };
export type Job =
  | { state: "running" }
  | { state: "cancelled" }
  | { state: "failed" }
  | { state: "done"; audit: Audit };
export type Session = { enabled: boolean; signedIn: boolean; marker: string };
export type History = { next?: string; audits: Audit[]; tracked: { url: string; rule: string }[] };
export type Submission = { url: string; authorized: true; fresh: boolean };
export const compare = (before: Report, after: Report) => {
  const previous = new Set(before.findings.map((f) => f.rule));
  const current = new Set(after.findings.map((f) => f.rule));
  const changes = after.findings.flatMap((now) => {
    const prior = before.findings.find((f) => f.rule === now.rule);
    if (!prior) return [];
    const oldKeys = new Set(prior.positions ?? prior.elements.map((e) => e.selector));
    const newKeys = new Set(now.positions ?? now.elements.map((e) => e.selector));
    const complete =
      !!prior.positions &&
      !!now.positions &&
      oldKeys.size === prior.count &&
      newKeys.size === now.count;
    const removed = complete ? [...oldKeys].filter((k) => !newKeys.has(k)).length : null;
    const added = complete ? [...newKeys].filter((k) => !oldKeys.has(k)).length : null;
    if (now.count === prior.count && !removed && !added) return [];
    return [{ rule: now.rule, before: prior.count, after: now.count, removed, added }];
  });
  return {
    changes,
    cleared: [...previous].filter((id) => !current.has(id)),
    added: [...current].filter((id) => !previous.has(id)),
    recurring: [...current].filter((id) => previous.has(id)),
  };
};
