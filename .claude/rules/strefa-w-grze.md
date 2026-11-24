---
paths:
  - "docs/PLAN-mapa-gwiezdna.md"
  - "src/3d/zoneFx/**"
  - "dema/przejscia-strefy*"
  - "scripts/webgpu/przejscia-demo.mjs"
  - "tests/zoneFx.test.mjs"
---

# Strefa międzygwiezdna w grze: tryby strony, przejścia, zapis, bitwa, obraz w Core3D

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/PLAN-mapa-gwiezdna.md`.

## Stan

- W BUDOWIE (od 2026-11-24) na gałęzi `strefa/integracja`. Ustalenia, scenariusze przejść, format zapisu, model walki, API haków i granice plików: `docs/PLAN-mapa-gwiezdna.md` § „SPEC wdrożenia w grze” — to źródło prawdy; zmiana ustaleń = poprawka SPEC. Moduł danych sektora i demo: reguła `mapa-gwiezdna`; układy w grze: reguła `uklady-gwiezdne`.
- Każdy etap dopisuje tu swoją sekcję (stan, zasady, pułapki, jak sprawdzić), gdy jego kod wchodzi na gałąź integracyjną.
- GLOBY `paths` tej reguły dochodzą razem z plikami (strażnik `tests/agentsMd.test.mjs`: każdy glob musi trafiać w śledzony plik). Docelowe: `src/game/zone/**`, `src/ui/zone/**`, `src/3d/sector/**`, `src/3d/zoneFx/**`, `src/data/fleetHulls.js`, `dema/przejscia-strefy*`, `scripts/webgpu/podroz-gra.mjs`, `tests/zone*.test.mjs` — sesja, która tworzy pierwszy plik katalogu, dopisuje jego glob (w cudzysłowie).

## Zasady (ze SPEC — skrót dla piszących kod)

- STRONA kontra TRYB: strona (układ `?uklad=<id>` albo pustka `?strefa=1`) jest stała do przeładowania; tryb (`system` / `zone` / `battle`) zmienia się w biegu. Tryb `zone` działa na każdej stronie — świat strony jest wtedy zamrożony, Core3D rysuje scenę strefy.
- Przeładowanie tylko przy przylocie do INNEGO układu i przy bitwie zaczętej na stronie układu; zawsze w fazie `hold` przejścia.
- Przejście = automat faz `charge → out → hold → in → settle`; gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje tylko w `hold` przy pełnym zakryciu. Każde przejście ma efekt domyślny `fade`.
- Floty sektora liczą się na żywo w każdym trybie (`stepFleets` w pętli gry); gracz poza strefą nie jest celem.
- Zapis: opcjonalny blok `zone` zapisu gracza (wersja zapisu bez zmian); blok z innym ziarnem albo wersją sektora jest odrzucany, reszta zapisu zostaje.
- Obraz strefy idzie przez `Core3D` (jeden renderer, TSL, rozgrzewka, oba tryby renderu); styk gra ↔ obraz to `src/3d/sector/zoneView.js` i blok migawki strefy. Moduły obrazu nie czytają `window` ani DOM.
- Dane sektora tylko z ziarna (reguła `mapa-gwiezdna`); losowość obrazu przejść — `fxRandom`.
