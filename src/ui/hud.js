/* ---------- HUD: Herzen, Kristalle ---------- */
import { G } from '../state.js';
import { heartFull, heartEmpty } from './icons.js';

export function renderHearts() {
  const h = document.getElementById('hearts');
  h.innerHTML = '';
  let html = '';
  for (let i = 0; i < 5; i++) html += i < G.hearts ? heartFull : heartEmpty;
  h.innerHTML = html;
}
export function renderHUD() {
  document.getElementById('gems').textContent = G.gems;
}
