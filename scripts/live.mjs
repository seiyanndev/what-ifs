#!/usr/bin/env node
// Live render dashboard: npm run live [-- --port 4747]
// Open http://localhost:4747 while `npm run episode` renders. Shows the overall percentage, frames, current
// scene, time left, stage, and a strip of stills from every scene as it finishes. Reads out/.progress/*.json
// (written by scripts/episode.mjs) and out/.chunks/. No dependencies: Node's http + ffmpeg for the stills.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const ROOT = process.cwd();
const PROG = path.join(ROOT, "out", ".progress");
const STILLS = path.join(PROG, "stills");
const args = process.argv.slice(2);
const port = Number(args[args.indexOf("--port") + 1]) || 4747;
mkdirSync(STILLS, { recursive: true });

const readJson = (f) => {
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return null;
  }
};
const qualityOf = (p) => (p.mode === "final" ? "final" : "preview");
const runs = () =>
  (existsSync(PROG) ? readdirSync(PROG) : [])
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson(path.join(PROG, f)))
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));

/** Finished scene clips of a run (only those written during this run, or all cached ones it reused). */
const scenesOf = (p) => {
  const dir = path.join(ROOT, "out", ".chunks", p.episode, qualityOf(p));
  if (!existsSync(dir)) return [];
  const timeline = readJson(path.join(ROOT, "episodes", p.episode, "timeline.json"));
  const total = timeline?.scenes?.length ?? 0;
  const files = readdirSync(dir).filter((f) => /^\d\d-[0-9a-f]+\.mp4$/.test(f));
  const out = [];
  for (let i = 1; i <= total; i++) {
    const f = files.filter((x) => Number(x.slice(0, 2)) === i).sort((a, b) => statSync(path.join(dir, b)).mtimeMs - statSync(path.join(dir, a)).mtimeMs)[0];
    const s = timeline.scenes[i - 1];
    out.push({ index: i, id: s.id ?? s.set, file: f ?? null, fresh: f ? statSync(path.join(dir, f)).mtimeMs >= p.startedAt - 1000 : false });
  }
  return out;
};

const still = (episode, quality, file) => {
  const src = path.join(ROOT, "out", ".chunks", episode, quality, file);
  const jpg = path.join(STILLS, `${episode}-${quality}-${file.replace(/\.mp4$/, "")}.jpg`);
  if (!existsSync(jpg) && existsSync(src)) {
    const d = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]).toString()) || 1;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(d * 0.6), "-i", src, "-frames:v", "1", "-vf", "scale=270:-1", "-q:v", "4", jpg]);
  }
  return existsSync(jpg) ? readFileSync(jpg) : null;
};

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Render Live</title>
<style>
:root{--bg:#171226;--card:#221a36;--ink:#f3eefc;--dim:#a99cc6;--gold:#ffd23f;--purple:#8b5cf6;--cyan:#5ce1e6;--ok:#4ade80;--bad:#f87171}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#2a1f45,var(--bg) 60%);color:var(--ink);font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;min-height:100vh}
main{max-width:980px;margin:0 auto;padding:28px 16px 60px}
h1{font-size:15px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim);margin:0 0 18px;font-weight:600}
.card{background:var(--card);border:1px solid #3a2d5c;border-radius:18px;padding:22px;margin-bottom:16px;box-shadow:0 10px 30px #0006}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}
.name{font-size:22px;font-weight:700}.mode{color:var(--dim);font-size:13px;margin-left:8px;text-transform:uppercase;letter-spacing:.08em}
.pct{font-size:64px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1;color:var(--gold);text-shadow:0 0 24px #ffd23f55}
.bar{height:16px;border-radius:99px;background:#120d1f;overflow:hidden;margin:16px 0 12px;border:1px solid #3a2d5c}
.fill{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,var(--purple),var(--gold));transition:width .9s ease;position:relative}
.fill.run::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,#fff5,transparent);animation:shine 1.6s linear infinite}
@keyframes shine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
.meta{display:flex;gap:18px;flex-wrap:wrap;color:var(--dim);font-variant-numeric:tabular-nums}.meta b{color:var(--ink);font-weight:600}
.stages{display:flex;gap:6px;margin:14px 0 4px;flex-wrap:wrap}.stage{padding:4px 10px;border-radius:99px;font-size:12px;background:#120d1f;color:var(--dim);border:1px solid #3a2d5c}
.stage.on{background:var(--purple);color:#fff;border-color:var(--purple)}.stage.done{color:var(--ok);border-color:#2f6b45}
.strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:18px}
.sc{aspect-ratio:9/16;border-radius:10px;background:#120d1f;border:1px dashed #3a2d5c;overflow:hidden;position:relative;display:flex;align-items:flex-end}
.sc img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:pop .5s ease}
@keyframes pop{from{transform:scale(.85);opacity:0}to{transform:none;opacity:1}}
.sc span{position:relative;font-size:11px;padding:4px 6px;background:#000a;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sc.cached img{opacity:.45;filter:saturate(.6)}.sc.cached span::before{content:"↺ ";color:var(--dim)}
.sc.now{border:2px solid var(--gold);box-shadow:0 0 16px #ffd23f55}.sc.now span{color:var(--gold)}
.state{font-weight:700}.state.ok{color:var(--ok)}.state.bad{color:var(--bad)}
.older{color:var(--dim);font-size:13px}.older div{padding:6px 0;border-top:1px solid #3a2d5c;display:flex;justify-content:space-between;gap:10px}
.empty{color:var(--dim);text-align:center;padding:60px 0}
@media (max-width:520px){.pct{font-size:48px}}
</style></head><body><main><h1>● Render live</h1><div id="app"><div class="empty">Waiting for a render… start one with <code>npm run episode -- &lt;name&gt;</code></div></div></main>
<script>
const fmt=s=>s==null?"–":s>=3600?Math.floor(s/3600)+"h "+String(Math.floor(s%3600/60)).padStart(2,"0")+"m":s>=60?Math.floor(s/60)+"m "+String(Math.round(s%60)).padStart(2,"0")+"s":Math.round(s)+"s";
const STAGES=[["video","Video"],["soundtrack","Soundtrack"],["mastering","Mastering"],["done","Done"]];
let last=null,lastAt=0;
function stateOf(p){if(p.stage==="done")return["Done ✔","ok"];if(p.stage==="failed")return["Failed ✖","bad"];if(p.stage==="stopped")return["Stopped","bad"];if(Date.now()-p.updatedAt>120000)return["No update for "+fmt((Date.now()-p.updatedAt)/1000)+" — stopped?","bad"];return["Rendering…",""]}
function render(d){
  const app=document.getElementById("app");
  if(!d.runs.length){return}
  const p=d.runs[0],[st,cls]=stateOf(p),running=cls==="";
  const si=STAGES.findIndex(s=>s[0]===p.stage);
  const eta=p.etaSec!=null&&running?Math.max(0,p.etaSec-(Date.now()-p.updatedAt)/1000):null;
  const elapsed=((p.stage==="done"?p.updatedAt:Date.now())-p.startedAt)/1000;
  const cur=p.scene?Number((p.scene.match(/scene (\\d+)/)||[])[1]):null;
  document.title=(running?p.percent.toFixed(0)+"% · ":"")+p.episode+" · Render Live";
  app.innerHTML=\`<div class="card"><div class="top"><div><span class="name">\${p.episode}</span><span class="mode">\${p.mode}</span></div><span class="state \${cls}">\${st}</span></div>
  <div class="pct" style="margin-top:14px">\${p.percent.toFixed(1)}%</div>
  <div class="bar"><div class="fill \${running?"run":""}" style="width:\${p.percent}%"></div></div>
  <div class="meta"><span>Frames <b>\${p.framesDone}/\${p.framesTotal}</b></span><span>Now <b>\${p.scene??"–"}</b></span><span>Elapsed <b>\${fmt(elapsed)}</b></span><span>Left <b>\${eta!=null?"~"+fmt(eta):"–"}</b></span></div>
  <div class="stages">\${STAGES.map((s,i)=>\`<span class="stage \${i<si||p.stage==="done"?"done":i===si?"on":""}">\${s[1]}</span>\`).join("")}</div>
  <div class="strip">\${d.scenes.map(s=>\`<div class="sc \${running&&s.index===cur&&!s.fresh?"now":""} \${s.file&&!s.fresh&&!(running&&s.index===cur)?"cached":""}">\${s.file&&!(running&&s.index===cur&&!s.fresh)?\`<img src="/api/still/\${p.episode}/\${d.quality}/\${s.file}" loading="lazy">\`:""}<span>\${s.index}. \${s.id}</span></div>\`).join("")}</div></div>
  \${d.runs.length>1?\`<div class="card older"><b style="color:var(--ink)">Earlier runs</b>\${d.runs.slice(1,8).map(r=>\`<div><span>\${r.episode} · \${r.mode}</span><span>\${r.stage==="done"?"done ✔":r.stage} · \${r.percent.toFixed(0)}% · \${new Date(r.updatedAt).toLocaleString()}</span></div>\`).join("")}</div>\`:""}\`;
}
async function poll(){try{const r=await fetch("/api/state");const d=await r.json();last=d;lastAt=Date.now();render(d)}catch(e){}setTimeout(poll,1000)}
setInterval(()=>last&&render(last),1000);poll();
</script></body></html>`;

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(PAGE);
      }
      if (url.pathname === "/api/state") {
        const list = runs();
        const top = list[0];
        const body = { runs: list, scenes: top ? scenesOf(top) : [], quality: top ? qualityOf(top) : "preview" };
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
        return res.end(JSON.stringify(body));
      }
      const m = url.pathname.match(/^\/api\/still\/([\w.-]+)\/(final|preview)\/(\d\d-[0-9a-f]+\.mp4)$/);
      if (m) {
        const img = still(m[1], m[2], m[3]);
        if (img) {
          res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "max-age=86400" });
          return res.end(img);
        }
      }
      res.writeHead(404);
      res.end("not found");
    } catch (e) {
      res.writeHead(500);
      res.end(String(e));
    }
  })
  .listen(port, () => console.log(`Render live view → http://localhost:${port}  (Ctrl+C to stop)`));
