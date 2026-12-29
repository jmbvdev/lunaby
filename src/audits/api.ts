import type { Job, Submission, Ticket } from "../../domain/audit.ts";
export async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(String(result));
  return result as T;
}
export async function scan(input: Submission) {
  const ticket = await api<Ticket>("audits", input);
  for (let i = 0; i < 80; i++) {
    await new Promise((resolve) => setTimeout(resolve, 550));
    const job = await api<Job>(`audits/${ticket.id}`);
    if (job.state === "failed") throw Error("failed");
    if (job.state === "done") return { audit: job.audit, cached: ticket.cached };
  }
  throw Error("unavailable");
}
