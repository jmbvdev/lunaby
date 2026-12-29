import { parentPort, workerData } from "node:worker_threads";
import { snapshot } from "./snapshot.ts";
parentPort?.postMessage(snapshot(workerData));
