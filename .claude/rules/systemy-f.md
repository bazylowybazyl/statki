---
paths:
  - "src/data/shipSystems.js"
  - "src/game/shipSystem.js"
  - "src/ai/npcShipSystem.js"
  - "src/game/shipModifiers.js"
---

# Systemy F (szarża, manewr, zryw, szybki ogień) i modyfikatory okrętu

> STAN 2026-12-13: opis wpięcia w starą grę jest historyczny (tag `checkpoint-stara-gra-2026-12-13`); nowa gra — `docs/PLAN-nowa-gra-3d.md`.

> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Systemy F — „specjale F” (2026-10-08; `src/data/shipSystems.js`, `src/game/shipSystem.js`, `src/ai/npcShipSystem.js`)

- Zasięg naturalny kadłuba (`src/data/shipRanges.js`) jest mnożnikiem w `weaponRangeFor` / `weaponRangeMul`, przed źródłami `system` / `fit`. To cecha klasy, niezależna od gniazd S/M/L/Capital. Sufit modułu ogranicza dopiero jego dodatkową premię klasy broni i nie skraca zasięgu naturalnego kadłuba. Ogień NPC, sprawdzenie „cel w zasięgu” szybkiego ognia i dystans bojowy używają tego samego helpera.

- Decyzje użytkownika: Atlas — SZARŻA (domyślnie) albo SILNIKI MANEWROWE, Terra Nova (Custos, Hasta, Bellator, Citadella, Colossus) — ZRYW SILNIKÓW, piraci (Marauder, Reaver, Iron Skull, supercapital herszta) — SZYBKI OGIEŃ; Iron Skull i Colossus mają szarżę jako drugą opcję. Kadłub bez wpisu (Corvus, megafrachtowiec) — F to rakieta jak dawniej.

- Dane: `HULL_SHIP_SYSTEMS` (kadłub → systemy do wyboru, pierwszy = domyślny; klucz = id kadłuba gracza albo profil renderu NPC przez aliasy `terran_*`), `SHIP_SYSTEMS[kadłub]` = domyślny (zgodność wstecz). API pod fitowanie: `shipSystemFor`, `shipSystemOptionsFor`, `shipSystemDefFor(kadłub, id)` (walidacja wyboru); gracz: `setPlayerShipSystem(id[, kadłub])` → `PLAYER.hullSystems[kadłub]` (zapis w `loadout` i UI wyboru — fitowanie), konsola `cyclePlayerShipSystem()`, próby `?fsys=maneuver`.

- Stan (czysty, jeden obiekt o stałym kształcie): zryw / szybki ogień / szarża = semantyka szarży (`ramBurn.js`: start z pełnego ładunku, `duration`, ładowanie `recharge` od zera, przerwanie nie zwraca ładunku); manewr = ładunki (`charges`, odnowa po kolei) i jedna akcja: SKOK (profil prędkości bocznej, całka = `jumpHullFrac` × długość kadłuba w `jumpTime`; zmiana prędkości bocznej spoza skoku — zderzenie — go zrywa) albo OBRÓT (kąt bez zawijania — „w tę stronę” może mieć ~360°, wyprzedzenie ruchomego celu, `turnTimeout`). Testy `tests/shipSystems.test.mjs`.

- Gracz (`index.html`, blok „SYSTEM OKRĘTU (F)”; stan w `ramBurn` / `GameState.ramBurn` — nazwa sprzed 2026-10-08): F = `tryStartPlayerShipSystem`; manewr czyta trzymane Q / E (skok) i A / D (obrót w tę stronę; samo F — najkrótszą drogą) na cel priorytetowy (T) albo kursor, dziobem albo burtą z najliczniejszymi działami w łuku (`maneuverFacingOffset`, jak `resolveWeaponFacingBias` AI). Skok i obrót nakłada `applyPlayerManeuver` tuż przed całkowaniem kursu w `physicsStep` (po regulatorze i limicie obrotu), stabilizator czeka; dysze SIDE pełnym ciągiem przez polecenie dysz (ręczne Q / E / A / D stłumione na czas akcji). Zryw: `driveState.burnLimit` = limit × `speedMul`, ciąg główny × `thrustMul` (tylko poniżej limitu zrywu — inaczej przebija regulator); szybki ogień: § „Modyfikatory okrętu” niżej (`syncPlayerSystemModifiers`). Struga MAIN jak dopalacz: `entity.__fSysBoost` (`engineVfxSystem.js`, gracz i NPC). HUD: pole F na szynie (`getHudShipSystemState` → `cockpitUI.js`) i status w lewym dolnym rogu.

- NPC (`stepNpcShipSystem` w `processAutonomousWeapons` — każdy mózg i rozkaz misji): zryw, gdy punkt lotu (intencja pilota: dolot, szyk, ucieczka `__fleeing`) jest dalej niż prędkość × czas zrywu × 0,8 i dziób patrzy w jego stronę, a cel nie jest w zasięgu dział (przeszkoda na kursie — nie); efekt przez intencję lotu (`boostSpeedMul` / `boostAccelMul` w `shipFlightModel.js`, `commitCapitalFlight`). Szybki ogień, gdy ≥ 60% dział ma cel w zasięgu i łuku (efekt — § „Modyfikatory okrętu”). Zryw nie rusza bez żadnej żywej dyszy MAIN (`__engineDamage`). Warunek trwa 0,3–0,4 s; maskowany gracz nie jest powodem; uśpione, wylot z doku, tunel warpa, platformy misji — bez systemu. Dawny dopalacz flanki niszczyciela zostaje tylko kadłubom bez zrywu (piracki niszczyciel). Szarży i manewru AI nie używa.

- **Modyfikatory okrętu** (`src/game/shipModifiers.js`, kontrakt z fitowaniem): `entity.modifiers` (range, damage, projectileSpeed, fireRate) = iloczyn ŹRÓDEŁ — `setModifierSource(encja, 'system' | 'fit' | …, pola)` / `clearModifierSource`; nigdy nie przypisuj `entity.modifiers` wprost. `fireRate` mnoży PRZEŁADOWANIE (`fireWeaponCore`: cooldown × fireRate; < 1 = szybciej) — szybkostrzelność ×k = `fireRateModifier(k)` = 1 / k. Czytają go `fireWeaponCore` (gracz: wieże main i auto przez `hp.fcCd`, bateria, rakiety, torpedy, wiązka ciągła) i `processAutonomousWeapons` (NPC: `weapon.cd` = cooldown × fireRate). Szybki ogień zakłada źródło 'system' na całą broń okrętu i przy zmianie przelicza przeładowania w toku (gracz `syncPlayerSystemModifiers`, NPC `syncRapidFire`), więc działa od razu. Mnożniki per KLASA broni (moduł okrętu, źródło 'fit': `setModifierSourceWithClasses` — `classRange`, `classProjectileSpeed`, `rangeCap`) składają się do `entity.__modClasses`, nie do `modifiers`; zasięg i prędkość pocisku broni czytaj przez `weaponRangeFor(encja, broń, baseRange)` / `weaponSpeedMul(encja, broń)` (fireWeaponCore, zasięg gracza, kierowanie ogniem, torpedy, okręgi zasięgu). Testy `tests/shipModifiers.test.mjs`.

- Nowy system: rodzaj w `SHIP_SYSTEM_IDS` + definicja w `HULL_SHIP_SYSTEMS`, stan w `shipSystem.js`, gałąź w `tryStartPlayerShipSystem` / `stepPlayerShipSystem` (gracz) i, gdy ma go używać AI, w `NPC_SHIP_SYSTEM_IDS` + reguła w `npcShipSystem.js`. W grze: `node scripts/webgpu/specjale-f-gra.mjs [--etapy szarza,manewr,zryw,ogien,npc]` (pomiary i zrzuty każdego systemu, pipeline'y synchroniczne).
