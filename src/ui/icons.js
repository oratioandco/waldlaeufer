/* =====================================================================
   HUD-ICONS (AAA Welle 4, 6.2): gezeichnete SVGs statt Emoji
   Ein Stil: kräftige dunkle Kontur, warmer Verlauf, kleines Glanzlicht.
   Emoji sehen je Gerät anders aus und wirken wie Platzhalter.
   ===================================================================== */
const S = (vb, body) => `<svg viewBox="${vb}" aria-hidden="true" class="ico">${body}</svg>`;

/* Blatt-Herz: Herzform mit Blattader; leer = dunkles Herz mit Kontur */
export const heartFull = S('0 0 24 22', `<defs><linearGradient id="ghf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a8f"/><stop offset=".6" stop-color="#e8323f"/><stop offset="1" stop-color="#a3141f"/></linearGradient></defs>
  <path d="M12 21 C5 15.5 1.2 12 1.2 7 A5.4 5.4 0 0 1 12 4.6 A5.4 5.4 0 0 1 22.8 7 C22.8 12 19 15.5 12 21Z" fill="url(#ghf)" stroke="#3b0a10" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M12 19 L12 7.5 M12 12 L8.6 9.4 M12 15 L15.6 12" stroke="#ffd0d3" stroke-opacity=".55" stroke-width="1.1" fill="none" stroke-linecap="round"/>
  <ellipse cx="6.8" cy="7" rx="2.2" ry="1.4" fill="#fff" fill-opacity=".55" transform="rotate(-30 6.8 7)"/>`);
export const heartEmpty = S('0 0 24 22', `<path d="M12 21 C5 15.5 1.2 12 1.2 7 A5.4 5.4 0 0 1 12 4.6 A5.4 5.4 0 0 1 22.8 7 C22.8 12 19 15.5 12 21Z" fill="#2a1a20" fill-opacity=".7" stroke="#d9b8a8" stroke-opacity=".6" stroke-width="1.4" stroke-linejoin="round"/>`);

/* Kristall: geschliffener Edelstein mit Facetten */
export const crystal = S('0 0 24 24', `<defs><linearGradient id="gcr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c8f4ff"/><stop offset=".5" stop-color="#4cc3f0"/><stop offset="1" stop-color="#1a6aa8"/></linearGradient></defs>
  <path d="M6 3 H18 L22.5 9 L12 22 L1.5 9 Z" fill="url(#gcr)" stroke="#0c2f4c" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M1.5 9 H22.5 M6 3 L9 9 L12 22 L15 9 L18 3 M9 9 L12 3 L15 9" stroke="#e8fbff" stroke-opacity=".65" stroke-width=".9" fill="none" stroke-linejoin="round"/>`);

/* Zahnrad (Einstellungen) und Pause */
export const gear = S('0 0 24 24', `<path d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L2 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8Z" fill="#f3e2b8" stroke="#3a2410" stroke-width="1.3" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="#5a3a1e" stroke="#3a2410" stroke-width="1.2"/>`);
export const pause = S('0 0 24 24', `<rect x="5.5" y="4" width="4.6" height="16" rx="1.6" fill="#f3e2b8" stroke="#3a2410" stroke-width="1.3"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.6" fill="#f3e2b8" stroke="#3a2410" stroke-width="1.3"/>`);

/* Horn (Vorlesen) */
export const horn = S('0 0 28 24', `<defs><linearGradient id="ghn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe9a3"/><stop offset="1" stop-color="#d08a1e"/></linearGradient></defs>
  <path d="M2 13 C8 13 14 9 19 3 L22 3 L22 21 L19 21 C14 16 8 15 2 15 Z" fill="url(#ghn)" stroke="#4a2a06" stroke-width="1.4" stroke-linejoin="round"/>
  <rect x="22" y="2" width="3.6" height="20" rx="1.6" fill="#b8741a" stroke="#4a2a06" stroke-width="1.3"/>
  <path d="M5 13.6 C10 13.3 14.5 10.5 18.5 5.8" stroke="#fff6d0" stroke-opacity=".7" stroke-width="1" fill="none" stroke-linecap="round"/>`);

/* Emoji im statischen HUD-Markup ersetzen (einmal beim Start) */
export function installHudIcons() {
  const gemRow = document.getElementById('gemRow');
  if (gemRow && gemRow.firstChild && gemRow.firstChild.nodeType === 3) gemRow.firstChild.replaceWith(document.createRange().createContextualFragment(crystal));
  const sb = document.getElementById('settingsBtn'); if (sb) sb.innerHTML = gear;
  const pb = document.getElementById('pauseBtn'); if (pb) pb.innerHTML = pause;
  const hb = document.getElementById('hornBtn'); if (hb) hb.innerHTML = horn + '<span>Vorlesen</span>';
  ['fishHorn', 'archHorn', 'treaHorn'].forEach(id => { const b = document.getElementById(id); if (b) b.innerHTML = horn; });
}
