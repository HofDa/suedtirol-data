// Layout check: walks every story step in headless Chromium and reports graphics that leave
// the stage or text labels that overlap. Build first and serve dist/, then:
//   npm run check:layout -- http://localhost:4321/ 375 667 tourismus/,speck/ [screenshot dir]
import { spawn } from 'node:child_process'; import { mkdtemp, writeFile } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [base, w, h, pagesArg, shotdir] = process.argv.slice(2);
const profile = await mkdtemp(join(tmpdir(), 'au-'));
const b = spawn('chromium', ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const port = await new Promise((r) => b.stderr.on('data', (d) => { const m = d.toString().match(/:(\d+)\/devtools/); if (m) r(m[1]); }));
const [tab] = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const p = new Map(); ws.onmessage = (e) => { const d = JSON.parse(e.data); p.get(d.id)?.(d.result); };
const call = (method, params = {}) => new Promise((r) => { p.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (fn) => (await call('Runtime.evaluate', { expression: `(${fn})()`, returnByValue: true, awaitPromise: true })).result.value;
await call('Runtime.enable');
await call('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 2, mobile: +w < 600 });
await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const check = () => {
  const stage = document.querySelector('.stage');
  const layer = stage.querySelector('.layer.active');
  const cap = document.querySelector('.caption-track .step.active') ?? document.querySelector('.step.active');
  const S = stage.getBoundingClientRect();
  const visible = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  const label = (el) => (el.getAttribute?.('class') || el.tagName.toLowerCase()).toString().split(' ')[0] + (el.textContent ? `"${el.textContent.trim().slice(0, 24)}"` : '');
  const out = [];
  if (!layer) return { step: cap?.dataset.step, out: ['no active layer'], overlaps: [] };
  // 1. Leaves of the active layer that stick out of the stage.
  const L = layer.getBoundingClientRect();
  for (const el of layer.querySelectorAll('*')) {
    if (el.children.length && !(el instanceof SVGTextElement)) continue;
    if (el.closest('defs,clipPath,mask,symbol')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || !visible(el)) continue;
    const over = Math.max(S.top - r.top, r.bottom - S.bottom, S.left - r.left, r.right - S.right);
    if (over > 3) out.push(`${label(el)} out by ${Math.round(over)}px`);
  }
  // 2. Text boxes (inside stage) that overlap other text boxes.
  const boxes = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  for (let t; (t = walker.nextNode());) {
    if (!t.textContent.trim() || !visible(t.parentElement)) continue;
    const range = document.createRange(); range.selectNodeContents(t);
    const r = range.getBoundingClientRect();
    if (r.width && r.height) boxes.push({ r, el: t.parentElement, s: t.textContent.trim().slice(0, 20) });
  }
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i].r, c = boxes[j].r;
    const ix = Math.min(a.right, c.right) - Math.max(a.left, c.left), iy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
    if (ix > 3 && iy > 3 && !boxes[i].el.contains(boxes[j].el) && !boxes[j].el.contains(boxes[i].el)) overlaps.push(`"${boxes[i].s}" × "${boxes[j].s}"`);
  }
  // 3. Content overflow vs layer box, and whether caption must scroll.
  const track = document.querySelector('.caption-track');
  const fill = Math.round(((L.height ? layer.scrollHeight / L.height : 0)) * 100);
  return { step: stage.dataset.step, out: [...new Set(out)].slice(0, 8), overlaps: [...new Set(overlaps)].slice(0, 8), captionScroll: track && cap ? cap.scrollHeight - track.clientHeight > 2 : false, fill };
};

for (const page of pagesArg.split(',')) {
  await call('Page.navigate', { url: base + page }); await sleep(2500);
  let steps = [];
  for (let k = 0; k < 5 && !steps.length; k++) { await sleep(800); steps = await evaluate(() => [...document.querySelectorAll('.step[data-step]')].map((s) => s.dataset.step)) ?? []; }
  for (const step of steps) {
    await call('Page.navigate', { url: `${base}${page}?x=${step}#${step}` }); await sleep(1700);
    const r = await evaluate(check);
    const bad = r.out.length || r.overlaps.length || r.captionScroll;
    console.log(`${bad ? '✗' : '✓'} ${page} ${step}${r.captionScroll ? ' [caption scrolls]' : ''}${r.out.length ? '\n    OUT: ' + r.out.join(' | ') : ''}${r.overlaps.length ? '\n    OVERLAP: ' + r.overlaps.join(' | ') : ''}`);
    if (bad && shotdir) { const s = await call('Page.captureScreenshot', { format: 'png' }); await writeFile(`${shotdir}/${page.replace(/\W/g, '_')}-${step}-${w}x${h}.png`, Buffer.from(s.data, 'base64')); }
  }
}
ws.close(); b.kill();
