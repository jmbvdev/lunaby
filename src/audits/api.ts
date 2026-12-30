import type { Job, Submission, Ticket } from "../../domain/audit.ts";
export async function api<T>(
  path: string,
  body?: object,
  marker = "",
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(marker ? { "X-Lunaby-Session": marker } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
      : AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(String(result));
  return result as T;
}
export async function scan(
  input: Submission,
  marker: string,
  signal: AbortSignal,
  onTicket: (id: string) => void,
) {
  const ticket = await api<Ticket>("audits", input, marker, signal);
  onTicket(ticket.id);
  for (let i = 0; i < 80; i++) {
    await new Promise((resolve) => setTimeout(resolve, 550));
    const job = await api<Job>(`audits/${ticket.id}`, undefined, marker, signal);
    if (job.state === "cancelled") throw Error("cancelled");
    if (job.state === "failed") throw Error("failed");
    if (job.state === "done") return { audit: job.audit, cached: ticket.cached };
  }
  throw Error("unavailable");
}
