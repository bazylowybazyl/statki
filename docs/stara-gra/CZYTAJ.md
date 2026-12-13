# Stara gra 2D — co wycięto z repo i gdzie to jest (krok 0, 2026-12-13)

Decyzje użytkownika: „po co trzymać stary kod? Nie uważasz, że nam »syfi«?” (2026-12-10) i zgoda na wycięcie według
listy w osobnej gałęzi: „tak” (2026-12-13). Plan prowadzący: `docs/PLAN-nowa-gra-3d.md` (§ 3 — spis, § 5 — krok 0).
Spis importów, na którym oparto wycięcie: `docs/nowa-gra/SPIS-importow-2026-12-13.md`.

## Gdzie jest stara gra

- **Tag gita** `checkpoint-stara-gra-2026-12-13` (commit `7d76facd`; lokalny, nie wypchnięty) — pełne drzewo z ostatnią
  wersją starej gry, dem i testów.
- **Paczka archiwum** `Dokumenty\HULLFALL-archiwum\HULLFALL-checkpoint-stara-gra-2026-12-13.rar` (exe z osobnymi zapisami,
  źródła, historia gita).
- **Podgląd starego kodu bez przełączania gałęzi:**
  - `git show checkpoint-stara-gra-2026-12-13:index.html > .tmp/stary-index.html` (cały stary `index.html`, 42 861 linii),
  - `git show checkpoint-stara-gra-2026-12-13:src/game/story/storyGame.js` (dowolny usunięty plik),
  - `git ls-tree -r --name-only checkpoint-stara-gra-2026-12-13 -- src/game/story` (lista plików katalogu),
  - `git grep -n "function physicsStep" checkpoint-stara-gra-2026-12-13 -- index.html` (szukanie w starym drzewie).
- Haki przekrojowe pętli 2D (dawna część „Rozgrywka” `AGENTS.md`): `docs/stara-gra/HAKI-rozgrywki-2d.md`.
- Reguły obszarów, których kod poszedł do archiwum: `docs/stara-gra/reguly/` (`fabula`, `holownik`).

## Co usunięto (gałąź `claude/nowa-gra-wyciecie-d94c1f`)

| Grupa | Pliki | Linie | Co |
|---|---|---|---|
| `index.html` (pętla starej gry) | 1 | −42 846 (zostało 21) | strona z odnośnikami do `/gra.html` i `/dema/` |
| `src/` — grupa DO ARCHIWUM (pewne) | 37 | 9 356 | fabuła i misja piracka (`src/game/story/*`, dialogi), holownik, zdarzenia efektów kadłubów 2D (`hullDamageEvents`, `explosionEvents`, `sparkEvents`, `reactorFxEvents`, `repairFxEvents`), zbiornik paliwa i dym zgniotu, kolizje NPC 2D, pozy renderu NPC, widok zimnych wraków, pola wraków, sprite'y 2D myśliwców i bomb, iskry kanwy, most luster `mirrorBridge` |
| `src/` — martwy kod (klasa NIKT) | 3 | 1 216 | `haloRingGLSL.js`, `sunShadowMaskGLSL.js` (stary GLSL), `gas/gasSmokeGame.js` (dym wraków starej gry) |
| `tests/` — testy usuniętych modułów i kleju starej gry | 34 usunięte, 136 przycięte | −7 201 i −6 384 | przypadki czytające tekst starego `index.html` (`readIndexHtml`, `loadIndexFunction`) albo usunięte moduły |
| `scripts/` — harnessy i narzędzia starej gry | 198 | 55 864 | `scripts/webgpu/*-gra.mjs`, profile bitwy, `zrzuty` / `koszt-klatki` / `silniki` / `pamiec`…, symulatory na usuniętych modułach, moduły stron tych harnessów |
| reguły `.claude/rules/` | 2 przeniesione, 51 globów | — | `fabula`, `holownik` → `docs/stara-gra/reguly/`; martwe globy `paths:` zdjęte; 58 reguł z linią „STAN 2026-12-13” |


Zostało, choć spis dawał „do archiwum” (importują to pliki, które zostają — bez zmiany zachowania nie da się zdjąć):
`src/3d/hullDamageCommands.js` (← `reactorBlast/reactorCommands.js`, worker renderu), `src/3d/pirateBaseVents3D.js`,
`src/render/blocks/pirateBaseBlock.js`, `src/render/blocks/pirateVentsBlock.js`, `src/game/story/introCamera.js`,
`src/game/story/pirateBaseBodies.js` (← worker renderu), `src/data/story/cast.js` (← `src/ui/storyOverlay.js`),
`src/game/megafreighterTrain.js` (← `src/data/playerHullCatalog.js`), `src/game/outOfAction.js` (← `src/ai/*`),
`src/game/scrapProcess.js` + `scrapPlan.js` (← `src/game/trafficSalvage.js`), `src/game/story/shipyardLayout.js`
(← `src/game/superweapon.js`), `src/render/mirrorBody.js` (← `renderMirror.js`, `snapshotPack.js`).
Wątpliwe, zostawione do decyzji: `src/game/scoutBay.js`, `spotterDrone.js`, `swarm/berthTransfer.js`, `warScene.js`,
`k7HallSound.js`, `k7GateLintels.js`, `src/game/story/k7Dock.js` (geometria doku K-7 — biorą ją testy modułów, które
zostają). Silnik kadłubów 2D na belkach (`hullBodies.js` i to, co żyje z nim) zostaje, bo ładuje go 27 dem; Core3D już go
nie ciągnie (`hullMounts.js` bez importu `hullBodies.js` — `hullBodies.js` zgłasza się sam).

## Kawałki starego `index.html` do wyjęcia jako moduły przy krokach planu

Numery linii — w `index.html` z tagu (`git show checkpoint-stara-gra-2026-12-13:index.html`). Bierzemy je jako moduły
`src/`, nie z powrotem do HTML; część piszemy od nowa, wzorując się (audyty w `docs/nowa-gra/`).

| Kawałek | Linie w starym `index.html` | Krok planu | Uwagi |
|---|---|---|---|
| Klej AI: separacja `applySeparationForces` | 3415–3759 | 5 | ~345 linii, czyta globale `npcs`, `ship` |
| Klej AI: typ jednostki `getUnitKind`, wybór celu `aiPickTarget`, punktacja piratów | 13190–13347 | 5 | wybór celu zostaje, wejście z „świata AI” zamiast globali |
| Klej AI: uzbrojenie NPC `equipNpcWeapons` | 13038–13188 | 3, 5 | zestawy broni frakcji; dziś też źródło tabel proxy ruchu |
| Klej AI: linia ognia `isLineOfFireBlocked` | 2986– | 5 | |
| Klej AI: takt AI `npcAiMaintenance` / `npcStep` | 32500–32700 | 5 | AI poza krokiem fizyki (`aiOffStepEligible`, 36074) |
| Klej AI: mózgi wsparcia `runSupportAI`, `runCallInCombatAI` | 3964, 8844 | po kroku 5 | wezwania wsparcia |
| Logika skanera X (cele, namierzanie, nakładka skanu) | 26434–26900 | 4 | `docs/nowa-gra/AUDYT-interfejs-skaner-2026-12-13.md` |
| Automat warpa gracza: ciała, cel, prędkość skoku | 24454–24844 | 2 | `planPlayerWarp` 24515, studnie 24740 |
| Automat warpa gracza: warp zawsze do celu, ręczny skok, klawisz | 25306–25770 | 2 | `startManualWarpCharge` 25472 |
| Automat warpa gracza: wyjście z pędem, ślizg | 32944–33218 | 2 | `exitWarp` 33008 |
| Hipercruise (klej) | 24845–25305 | 2 | liczby w `src/data/driveModes.js` |
| Rejestr akcji `GameActions` | 25771–26209 | 1–4 | ~65 wpisów `{gate, run}` na globalach — nowy rejestr tego samego kształtu |
| Odczyt wejścia `pumpInput` (jedyny odczyt padów) | 28905– | 1 | |
| Obsługa myszy | 28520–28871 | 4 | |
| Kolejność startu `startGame` | 41204– | 1 | |

Pełny podział starego `index.html` na bloki (od–do, grupa) — `docs/nowa-gra/SPIS-importow-2026-12-13.md` § 3b.
