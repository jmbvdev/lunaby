import type { Audit, Job, Report, Submission, Ticket } from "../../domain/audit.ts";
import type { Budget } from "./budget.ts";
import { target } from "../scanner/fetch.ts";

type Entry = {
  controller?: AbortController;
  owner: string;
  url: string;
  expires: number;
  job: Job;
};
export class Jobs {
  private entries = new Map<string, Entry>();
  private budget: Budget;
  private run: (url: string, signal: AbortSignal) => Promise<Report>;
  private save: (user: string, audit: Audit) => Promise<void>;
  constructor(budget: Budget, run: Jobs["run"], save: Jobs["save"]) {
    this.budget = budget;
    this.run = run;
    this.save = save;
  }
  read(owner: string, id: string) {
    const entry = this.entries.get(id);
    if (entry?.owner === owner && entry.expires > Date.now()) return entry.job;
  }
  submit(owner: string, input: Submission, actor = owner): Ticket | string {
    let url: string;
    try {
      if (input.authorized !== true || typeof input.fresh !== "boolean") return "invalid";
      url = target(input.url).href;
    } catch {
      return "invalid";
    }
    for (const [id, entry] of [...this.entries].reverse()) {
      if (entry.expires < Date.now()) {
        this.entries.delete(id);
        continue;
      }
      if (
        entry.owner === owner &&
        url === entry.url &&
        (entry.job.state === "running" || (!input.fresh && entry.job.state === "done"))
      )
        return { id, cached: true };
    }
    const slot = this.budget.reserve(actor);
    if (typeof slot === "string") return slot;
    const { id } = slot;
    const entry: Entry = { owner, url, expires: Date.now() + 300000, job: { state: "running" } };
    this.entries.set(id, entry);
    void this.execute(entry, id);
    return { id, cached: false };
  }
  cancel(owner: string, id: string) {
    const entry = this.entries.get(id);
    if (!entry || entry.owner !== owner || !entry.controller) return false;
    entry.controller.abort();
    entry.job = { state: "cancelled" };
    return true;
  }
  private async execute(entry: Entry, id: string) {
    const controller = new AbortController();
    entry.controller = controller;
    try {
      const report = await this.run(entry.url, controller.signal);
      controller.signal.throwIfAborted();
      // Once persistence starts, the job is committed and cancellation is too late.
      entry.controller = undefined;
      if (Buffer.byteLength(JSON.stringify(report)) > 96000) throw Error("Report too large");
      const audit = { id, url: entry.url, created: new Date().toISOString(), report };
      if (!entry.owner.startsWith("guest:")) await this.save(entry.owner, audit);
      entry.job = { state: "done", audit };
    } catch {
      entry.job = controller.signal.aborted ? { state: "cancelled" } : { state: "failed" };
    } finally {
      entry.controller = undefined;
      try {
        this.budget.release(id);
      } catch {
        /* The persisted lease expires automatically. */
      }
    }
  }
}
