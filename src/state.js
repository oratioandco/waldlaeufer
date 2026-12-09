/* ---------- Zentraler Spielzustand ---------- */
export const G = {
  floor: 1, hearts: 5, gems: 0, combo: 0, buff: 0, trophies: [], kills: 0,
  word: null, idx: 0, errors: 0, busy: true, mode: null,
  mob: null, recentErr: [],
  stations: [], stIdx: -1, state: 'idle',
  befehlSeq: [], befehlPos: 0, befehlSentence: '',
  companion: null, seenIntro: false, seenFirstFoe: false,
  freedSpecies: {}, /* Tierart → Anzahl befreit (fürs Lager) */
  rankSeen: 0, /* zuletzt gefeierter Lese-Rang (für Aufstiegs-Feier) */
  campReturn: null, /* Lager-Verlassen-Aktion (Hub vom Startbildschirm) */
  timeScale: 1, /* Zeitlupe für den Manga-Einschlag (Umgebungs-dt) */
  /* Dev-Sandbox: legt die Encounter-Statemaschine still, damit Lager &
     Minispiele isoliert getestet werden können (nie in Produktion gesetzt) */
  sandbox: false
};
