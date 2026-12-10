# Waldläufer: AAA gap review (2026-12-09)

Captured on the dev build (commit a0b060d), iPad landscape 1180×820 and portrait 820×1180,
headless Chrome (Metal). Shots: title, intro, travel, encounter, biomes 1–6, bosses, camp,
minigames. Benchmarks: Zelda BotW/TotK (painterly), Ghibli-style stylised forests, Oceanhorn 2 (iPad).
Same method as SpinForge: screenshot audit → waves → re-audit against screenshots.

P0 = breaks the illusion at first glance. Effort S/M/L. Every fix must keep the therapy
invariants (CLAUDE.md) and ≥40 fps on older iPads (AUTO governor may step down).

## Verdict

The learning engine, audio and story are solid. The gap is almost entirely **visual**:
the frame is milky and flat (r128 compatibility pipeline, no colour management, heavy white
fog), the ground is an untextured beige plane, and the enemy, the thing the child stares at
for 80 % of play, is a plain green ball with googly eyes. Fix the pipeline, the ground and
the shadow spirit first; that changes every frame of the game.

## 1. Rendering pipeline

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | Washed-out, low-contrast image; whites clip, no depth | `renderer.js`: `ColorManagement.enabled=false`, linear output, lights ×π to fake r128 | Switch to sRGB output + proper tone mapping (AgX or ACES via `renderer.toneMapping`), re-balance lights once; per-biome exposure | M |
| 2 | P0 | No image-based lighting: every material lit by one hemi + sun | grep: no PMREM/envMap | PMREM from a small CC0 HDRI (Poly Haven, 1k) per time of day; `scene.environment` + intensity per biome | S |
| 3 | P0 | Heavy white fog hides the mid-ground instead of creating depth | `Fog(0xcfe9fb, 36, 100)`, every shot hazy | Height fog + exponential distance fog tinted by sky colour; aerial perspective (blue-shift) instead of white-out | S-M |
| 4 | P1 | Objects float; no contact shadows or AO | grass/trees/stations sit lightly | GTAO/N8AO on HOCH/ULTRA (`pass.enabled` toggle only, never add/remove passes — SpinForge freeze bug), baked AO blobs on all tiers | S-M |
| 5 | P1 | Hand-rolled bloom + no AA after post | `renderFrame()` renders to RT without MSAA | `EffectComposer` with MSAA RT (`samples:4` on HOCH+), SMAA fallback; keep bloom threshold, add per-biome colour grade (LUT) | M |
| 6 | P2 | No god rays despite roadmap | sky sprite only | Screen-space light shafts on morning/evening biomes, cheap radial blur | S-M |

## 2. World and environment

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | Ground is a flat beige plane, path barely visible | every shot; `terrain.js` single colour | Tiled CC0 ground textures (grass/forest floor/moss/sand, Poly Haven 1k, KTX2), splat by height+path mask, worn path with edge stones and roots | M |
| 2 | P0 | Grass is big single-colour triangles, reads like spikes | `grass.js` | Shorter, denser, tapered blades with base→tip gradient, per-blade hue jitter, wind wave + player push, flower/clover patches | M |
| 3 | P1 | Trees are Quaternius low-poly with flat toon ramp; forest has no layers | biomes 1/3/6 | Keep stylised, but add: wind sway (vertex shader), rim/translucency on leaves, near/mid/far layers (far = impostor billboards), undergrowth, fallen logs, ferns, mushrooms | M |
| 4 | P1 | Sky is a 2-colour gradient + icosahedron clouds | `sky.js` | Painted sky dome per biome/time (gradient + noise clouds shader, sun disc, stars at dusk) | S-M |
| 5 | P1 | Biomes differ only in palette | biomes 1–6 | One signature landmark per biome (ruined arch, giant hollow tree, misty bog lanterns, crystal spire, King's castle on the horizon) | M-L |
| 6 | P2 | Static world | no birds, no water motion seen | Butterflies, birds crossing, falling leaves (autumn), drifting mist, water shader on streams | M |

## 3. Shadow spirits and bosses (the main subject)

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | Enemy is a plain green/white ball with googly eyes; reads cute, not "enchanted shadow" | encounter shots, every biome | Volumetric-looking smoke spirit: layered noise shells + fresnel rim, wisps trailing off (particles), glowing eye slits with animal hint (ears/beak/antlers per animal), the trapped animal faintly visible inside | M |
| 2 | P0 | Bosses are a round mass with a 2D crown; silhouette does not read | `boss(2)` shot: bear = blob + two disc ears | Stronger silhouettes per CLAUDE.md rule (features in image plane), emissive cracks, ground corruption decal spreading under the boss, arena darkens | M |
| 3 | P1 | Liberation moment is small | reveal shot | Camera push-in, shadow shatters into light particles, animal lands, looks at camera, bows, runs off; sting + gem shower | M |
| 4 | P1 | Missing animal models: bear, eagle, swan, King | camp uses emoji for these | Source CC0 models (Quaternius Ultimate Animals, Poly Pizza) or commission; same toon material | M |

## 4. Player presence and spell feel

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | No player in frame; tapping syllables has no physical action | first-person, empty foreground | First-person hand + wand (lower right), glows per correct syllable, casts on word complete | M |
| 2 | P1 | Syllable cards are flat white plates, blurred | encounter shots | Carved wood/rune tablets with clear front face (keep Verdana, spacing, two-colour syllables, high contrast — invariant 1), card flies into wand on tap, slot fill with light burst | M |
| 3 | P1 | Spell hit lacks weight | | Projectile with trail, hit-stop 60 ms, camera kick, spirit recoil, "RICHTIG!" stamp (keep exact wording, invariant 5) | S-M |

## 5. Camp (hub) and meta

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | Freed animals and guardians are **emoji sprites** | `camp.js:27 emojiSprite`, camp shot | Real models placed around the fire with idle anims; empty plinths for guardians not yet freed (long-term goal visible) | M |
| 2 | P1 | Camp is a void (purple fog) | camp shot | Proper clearing: tents, logs, lanterns, cooking pot, night sky, warm fire light + flicker, smoke | M |
| 3 | P2 | Cosmetics invisible in camp | | Show outfit/wand skin on a stand | S |

## 6. Front end and HUD

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | Title screen: blurred grass behind a generic dark card | title shot | Cinematic camera flight through the forest at dawn, King's castle silhouette, logo lockup (carved wood + gold), card docked low; narrator greets | M |
| 2 | P1 | HUD built from emoji (❤️ 💎 ⚙) and system pills | all shots | Drawn icon set (leaf-hearts, crystal, horn), wooden/parchment frames, consistent type | M |
| 3 | P1 | Portrait mode: cards cover half the spirit | portrait shot | Portrait camera rule as in SpinForge: derive framing from FOV, spirit upper third, cards lower third | S |
| 4 | P2 | No loading splash | | Splash with progress while GLBs/audio load | S |

## 7. Engagement and motivation (LRS-specific)

Children with LRS usually arrive with years of reading failure behind them: reading anxiety,
low self-efficacy, avoidance. The game only works if it is the one place where reading feels
like winning. Lens: self-determination theory (competence, autonomy, relatedness) plus
success-rate research (practice should succeed ~80–90 % of the time to build fluency and
confidence). The Leitner engine already keeps difficulty right; the gaps are in how the game
*frames* success and failure.

| # | Sev | Gap | Evidence | Fix | Eff |
|---|-----|-----|----------|-----|-----|
| 1 | P0 | A missed Abwehrwort costs a heart; at 0 the child gets a "knocked out" screen. That is a failure state caused by reading speed, the exact skill LRS children struggle with | `blitz.js:201` → `deadOv`, `UI_LINES.dead` "umgehauen" | Decision for Tobias: no knockout. Option: the shield cracks and the companion steps in; hearts become a "light" meter that only refills, never empties to a lose screen. Keeps tension, removes humiliation | S |
| 2 | P0 | Progress the child *made* is invisible in the moment: mastered words, rank, freed animals are hidden in menus/panel | rank only on start screen | "Word grows into the forest": each mastered word becomes a glowing rune/flower along the path and in the camp; rank-up ceremony with narrator ("Du bist jetzt Fährtenleser!") | M |
| 3 | P1 | Success feedback is the same every time; no sense of personal growth | | Compare with self, never others: "Heute 3 Wörter mehr fehlerfrei als letztes Mal", fastest read of a word, streak of flawless words → bigger spell VFX (competence made visible) | M |
| 4 | P1 | Little autonomy: the path is linear, the child never chooses | | Choices that do not touch the learning engine: fork in the path (two routes, same word queue), pick which animal to free next, which minigame, companion name, outfit | M |
| 5 | P1 | Companion is mostly silent; relatedness is weak | `companion.js` 74 lines | Companion reacts to the child by name, cheers after hard words, comforts after mistakes ("Das Wort war knifflig, wir schaffen das zusammen"), remembers last session | M |
| 6 | P1 | Sessions have no natural end and no hook to return | | Session arc of ~15 min: area → boss → camp → "Bis morgen!" moment with what is waiting next time (egg hatching, a guardian plinth glowing). No guilt streaks, no punishments for missed days | M |
| 7 | P2 | Child cannot show off | | Camp as trophy room the child can show parents/therapist; photo mode with freed animals | S-M |
| 8 | — | Keep | | Already right and must stay: errors cost nothing, scaffolding on 1st/2nd error, "RICHTIG!", audio-first, difficulty via fading not harder words, local-only data | — |

Measure it: the parent panel already logs words and flawless rate. Add session length, voluntary
replays (child chose to keep playing) and minigame picks; these are the engagement signals.

## 8. Test harness note

Debug calls leak state (archery reticle and bow stay visible after `__dbg.fish()`/`jumpFloor`;
`__dbg.camp()` keeps the boss mob). `_sandbox()` should stop any running minigame before
switching. Matters for the screenshot audit loop.

## Status

**Wave 1 done (2026-12-09)**, before/after: `docs/screenshots/aaa-wave1-vorher-nachher.jpg`
- 1.1 Grade: linearise → exposure → ACES → sRGB in the existing comp pass (gamma 2.0 via square/sqrt),
  saturation + shadow lift per time of day (`setGrade` from `atmosphere.js`). `LIGHT_GAIN` 0.62 by day → 1.0
  at dusk stops lit ground clipping to cream; unlit things (sky, grass, **syllable cards**) keep full white.
- HDR scene buffer (half-float) on HOCH/ULTRA only; 8-bit below.
- 2.1 Ground: CC0 Poly Haven `forrest_ground_01` luminance as detail, tinted by biome palette; macro patches
  from low mips (2 texture reads instead of noise math). Path and clearing discs share the grain.
- 2.2 Grass: 0.62 m curved blades, world-space patches, darker roots, backlit tips, gust wind; denser tiers.
- Fix: King silhouette no longer survives `clearAnims()` (crown stayed in the scene).
- Perf (Mac, uncapped, same session): MITTEL 122 → 115 fps (+0.5 ms/frame). Grass cost is negligible.
- `scripts/visual-check.mjs` for the audit loop.

**Waves 2–4 done (2026-12-10)**, stills: `docs/screenshots/aaa-wellen-2-4.jpg`
- 3.1–3.4 (before): cursed animals instead of blobs; all six guardians are real models, King is a procedural figure.
- 4.1 Wand hand (`src/engine/wand.js`), hangs on the camera; syllable card flies into the tip, flick on cast,
  spell starts at the tip. Cards always draw over the wand (reading face never covered).
- 4.2 Cards as carved wood tablets with back slab; reading face stays cream, Verdana, hair spaces (invariant 1).
- 4.3 Hit-stop ~70 ms (`G.timeScale`), FOV punch (`camPunch`), spirit recoil; 3.3 liberation dolly (`camDolly`).
- 1.5 4× MSAA on the scene RT from MITTEL (WebGL2); 1.6 screen-space god rays in the comp pass from HOCH.
- 2.3 Leaf wind in the vertex shader (shared `windTime`), contact blobs under trees/bushes (1.4 light).
- 2.4 Sky shader: narrow horizon band, fbm clouds, sun disc and halo, stars at dusk; fog shifted towards sky blue.
- 2.5 One landmark per area on the horizon in the direction of the guardian (`src/world/scenery.js`); castle on the title.
- 2.6 Bird flocks, butterflies in day biomes.
- 5.1/5.2 Camp: real species models (birds on perches), six guardian plinths (empty ones glow), the Good King,
  tents, logs, pot with smoke, lanterns; layout relative to the camera.
- 6.1 Title flight towards the castle, card docked low, gold logo. 6.2 SVG icon set + wood/gold frames (`src/ui/icons.js`).
  6.3 Portrait rule: camera looks lower in adventure, cards lower third. 6.4 Splash with progress.
- Perf (Mac, DPR 2, uncapped): MITTEL 79 → 73 fps, HOCH 53 → 48 fps (MSAA is most of it). AUTO governor unchanged.

**Still open:** 1.2 IBL/PMREM and a real AO pass (skipped: cost on old iPads), 2.1 KTX2 ground set, 5.3 cosmetics
stand, section 7 (engagement) apart from 7.1, narrator greeting on the title (needs a new voice line).

**Not in Wave 1:** 3.1 shadow spirit. A smoke/silhouette version was built and reverted on request in
June (`8e3e119`, "neuer Ansatz später"); needs Tobias's direction first. 1.3 fog/sky horizon band still pale.

## Plan (waves)

**Wave 1 – "Every frame" (biggest effect, ~1–2 days):** pipeline (1.1–1.3), ground + path (2.1),
grass (2.2), shadow spirit shader (3.1, see status). Re-capture all shots, compare before/after, fps check
on SPARSAM/MITTEL.

**Wave 2 – "Presence":** wand hand + spell feel (4.1–4.3), card redesign (4.2, with therapy check),
boss silhouettes + liberation sequence (3.2–3.3), AO + composer (1.4–1.5).

**Wave 3 – "World":** tree wind + layers, sky domes, landmarks, ambient life (2.3–2.6), camp with
real models (5.1–5.2, needs 4 new animals).

**Wave 4 – "Polish":** title flight, HUD icon set, portrait framing, splash, god rays.

Re-audit after each wave with the capture script (`scripts/visual-check.mjs`) and
screenshot-reading review agents, as in SpinForge.
