# Waldläufer 🌲 — a reading game that feels like an adventure

Waldläufer is a touch-first 3D learning game for children with dyslexia. Reading
practice is embedded in the play itself: children build spells from syllables,
recognize high-frequency words under time pressure, and turn written instructions
into actions inside the world. Mistakes never cost points or progress; they trigger
graduated, audio-supported scaffolding instead.

I designed and built the product, game world, learning mechanics, adaptive practice
engine, parent/therapist reporting, audio experience, and deployment. It is a
working prototype designed for iPad Safari, with learning data stored locally on
the device rather than in an account or remote backend.

**[Play the live prototype](https://waldlaeufer.oratio.co)**

<p align="center">
  <img src="docs/screenshots/start-screen.jpg" width="32%" alt="Waldläufer start screen" />
  <img src="docs/screenshots/story-boss.jpg" width="32%" alt="Encounter with a forest guardian" />
  <img src="docs/screenshots/syllable-challenge.jpg" width="32%" alt="Syllable synthesis challenge" />
</p>

## Product principles

- **Practice without the feel of drills.** Decoding, automatic word recognition,
  and reading comprehension become distinct game mechanics.
- **Difficulty through reduced support, not harder words.** A Leitner-style engine
  gradually removes syllable and audio prompts as mastery increases.
- **Supportive failure.** An incorrect answer first adds spoken guidance, then a
  visual cue. It never removes rewards or blocks progress.
- **Audio first.** Child-facing instructions are spoken so that reading is required
  only where it is the learning objective.
- **Private by default.** Profiles, practice history, and progress remain on the
  device; parents can export and import a save file when needed.

The prototype applies evidence-informed learning principles, but it is not presented
as a clinically validated therapy or medical product.

---

## Deutsch: spielerisches Lesetraining bei LRS

Ein Lernspiel für Kinder mit LRS (Lese-Rechtschreib-Störung) — es sieht aus
wie ein Abenteuerspiel, aber jede Mechanik ist eine verkleidete Leseübung.
Kein Frontalunterricht, kein Drill: der Wald ist von einem Schwarzen König
verzaubert worden, sechs Wächter des Waldes warten auf Erlösung, und der
Weg dorthin führt durch Silben, Wörter und Sätze.

**Live spielen:** https://waldlaeufer.oratio.co

## Worum es geht

Waldläufer ist kein Vokabeltrainer im Spielkostüm — die Leseförderung ist
unsichtbar in die Spielmechanik eingebaut:

- **Zaubern/Brücken bauen** — Wörter aus Silbenkarten in der richtigen
  Reihenfolge zusammensetzen (Dekodieren, nach Reuter-Liehr).
- **Abwehrwort-Blitzlesen** — häufige Funktionswörter unter Zeitdruck
  erkennen, inklusive visuell ähnlicher Distraktoren (Automatisierung).
- **Flüsterblumen** — ganze Sätze lesen und in Spielhandlung übersetzen,
  ohne Vorsprechen vor dem ersten Fehler (Sinnentnahme).

Im Hintergrund läuft eine Leitner-Lern-Engine: jedes Wort hat eine Box
(0–4), Fehler kosten nie Punkte, sondern lösen gestuftes Scaffolding aus
(Wort vorsprechen, dann die richtige Silbenkarte pulsieren lassen).
Schwieriger wird es ausschließlich durch **Entzug des Scaffoldings**
(Fading-Prompt), nie durch schwerere Wörter. Vier Stufen lautgetreuer
Progression führen von offenen Zweisilbern bis zu Komposita und Morphemen.

Ein Eltern-/Therapeuten-Panel zeigt Live-Reports (geübte Wörter,
Fehlerfrei-Quote, Mastery-Fortschritt je Stufe) und erlaubt
Wortschatz-Pakete sowie eigene Förderwörter pro Profil — Spielstände
bleiben lokal auf dem Gerät (kein Account, Export/Import als Datei für
den Gerätewechsel).

## Tech-Stack

- **Three.js** (r128) für die 3D-Welt, WebGL-Shader für die
  Schattengeister-Gegner
- **Vite** als Dev-Server/Build (touch-first, getestet auf iPad/Safari)
- **Web Speech API** für deutsches TTS, gekoppelt an jede Silbe/jedes Wort
- Reine Frontend-App, kein Backend — Lernstand liegt in `localStorage`

## Entwicklung

```bash
npm install
npm run dev     # startet mit --host → Test auf dem iPad im selben WLAN
npm run build   # Produktions-Build nach dist/
```

Deployment: automatischer Push auf `main` → statischer Build via Coolify.

## Mehr

Die vollständigen Design- und Lerntherapie-Prinzipien (Silbensynthese,
Leitner-Engine, Mastery-Gating, bekannte technische Fallstricke, Roadmap)
stehen in [CLAUDE.md](CLAUDE.md). Die Wortlisten der Lern-Engine liegen in
`src/learning/words.json` und sind austauschbar.

## Asset-Nachweise

Modelle und Texturen stammen überwiegend aus CC0-Quellen (Quaternius, Poly Haven). Bär und Adler: „Running Black Bear“ und „Flying Eagle“ vom Google Data Arts Team, CC BY 3.0, für das Spiel umgefärbt. Vollständige Liste: [`public/assets/CREDITS.md`](public/assets/CREDITS.md).
