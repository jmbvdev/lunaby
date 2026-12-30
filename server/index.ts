import { mkdirSync } from "node:fs";
import { accounts } from "./accounts/auth.ts";
import { Budget } from "./audits/budget.ts";
import { Jobs } from "./audits/jobs.ts";
import { app } from "./http.ts";
import { analyze } from "./scanner/analyze.ts";
import { fetchPage } from "./scanner/fetch.ts";

const origin = "http://127.0.0.1:4173";
mkdirSync(".data", { recursive: true, mode: 0o700 });
const budget = new Budget(".data/budget.sqlite");
const auth = accounts(origin);
const jobs = new Jobs(
  budget,
  async (url, signal) => analyze(await fetchPage(url, signal), false, signal),
  async (user, audit) => {
    if (!auth) throw Error("Accounts unavailable");
    await auth.save(user, audit);
  },
);
app(origin, budget, jobs, auth).listen(4173, "127.0.0.1", () => console.log(origin));
