// Visueller Check (Dev-Server muss laufen: npm run dev -- --port 5191)
// node scripts/visual-check.mjs [floors=1,3,4,6] [boss]   TIER=0..4 (Standard 4)
// Bilder landen in scripts/shots/ (gitignored).
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'fs';
const OUT = new URL('./shots/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const floors = (process.argv[2] || '1,3,4,6').split(',').map(Number);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true, protocolTimeout: 240000, args: ['--use-angle=metal'] });
const p = await b.newPage();
await p.setViewport({ width: 1180, height: 820, deviceScaleFactor: 1 });
p.on('pageerror', e => console.log('PAGEERR', e.message));
const w = ms => new Promise(r => setTimeout(r, ms));
const shot = async n => { const f = `${OUT}/${n}.jpg`; await p.screenshot({ path: f, quality: 82 }); console.log('shot', n); };
const ev = (f, ...a) => p.evaluate(f, ...a);
await p.evaluateOnNewDocument(() => { localStorage.clear(); });
await p.goto('http://localhost:5191/', { waitUntil: 'networkidle0', timeout: 90000 }); await w(2500);
await ev(() => document.getElementById('startBtn').dispatchEvent(new Event('pointerdown'))); await w(200);
await ev(() => { document.getElementById('newName').value = 'T'; document.getElementById('startBtn').dispatchEvent(new Event('pointerdown')); });
await w(1500);
for (let i = 0; i < 10; i++) { await ev(() => { const s = document.getElementById('sceneSkipBtn'); if (s && !s.classList.contains('hidden')) s.click(); else document.getElementById('sceneNextBtn')?.click(); }); await w(400); }
await ev(q => document.querySelector(`.chip[data-q="${q}"]`)?.click(), process.env.TIER || '4');
for (const f of floors) { await ev(n => window.__dbg.jumpFloor(n), f); await w(2600); await shot(`f${f}-travel`); await w(6500); await shot(`f${f}-enc`); }
if (process.argv[3]) { await ev(() => window.__dbg.boss(2)); await w(3500); await shot('boss'); }
await b.close();
