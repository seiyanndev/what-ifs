#!/usr/bin/env node
// Show the live progress of an episode render: npm run progress -- <name> [--watch]
// (reads out/.progress/<name>.json, written by scripts/episode.mjs while it renders)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "out", ".progress");
const args = process.argv.slice(2);
const watch = args.includes("--watch");
let name = args.find((a) => !a.startsWith("--"));
if (!name) {
  // newest run
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
  const newest = files.map((f) => ({ f, t: JSON.parse(readFileSync(path.join(dir, f), "utf8")).updatedAt ?? 0 })).sort((a, b) => b.t - a.t)[0];
  if (!newest) {
    console.log("No renders yet.");
    process.exit(0);
  }
  name = newest.f.replace(/\.json$/, "");
}
const fmt = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)}m ${String(Math.round(sec % 60)).padStart(2, "0")}s` : `${Math.round(sec)}s`);
const show = () => {
  const file = path.join(dir, `${name}.json`);
  if (!existsSync(file)) return `No progress for "${name}" yet.`;
  const p = JSON.parse(readFileSync(file, "utf8"));
  const age = (Date.now() - p.updatedAt) / 1000;
  const elapsed = ((p.stage === "done" ? p.updatedAt : Date.now()) - p.startedAt) / 1000;
  const bar = "█".repeat(Math.round(p.percent / 5)).padEnd(20, "░");
  const state =
    p.stage === "done" ? "done ✔" : p.stage === "failed" ? "failed ✖" : p.stage === "stopped" ? "stopped" : age > 120 ? `no update for ${fmt(age)} (stopped?)` : p.stage === "video" ? `${p.framesDone}/${p.framesTotal} frames · ${p.scene ?? ""}` : p.stage;
  return `${name} (${p.mode})  ${bar} ${p.percent.toFixed(1)}%  ${state}  · ${fmt(elapsed)} elapsed${p.etaSec != null && p.stage === "video" ? ` · ~${fmt(p.etaSec)} left` : ""}`;
};
if (!watch) console.log(show());
else {
  const tick = () => {
    const line = show();
    process.stdout.write(`\r${line.padEnd(110)}`);
    if (/done ✔|failed|stopped/.test(line)) {
      process.stdout.write("\n");
      process.exit(0);
    }
  };
  tick();
  setInterval(tick, 1000);
}
