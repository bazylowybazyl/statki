---
paths:
  - "src/okrety-szkielet/oporPowietrza.js"
  - "src/okrety-szkielet/aerodynamika.js"
  - "src/okrety-szkielet/lotPlanetarny.js"
  - "src/gra/planeta21/oporF2.js"
  - "scripts/opor-powietrza.mjs"
  - "tests/oporPowietrza.test.mjs"
---

# Opór powietrza: prędkość i manewry dużego okrętu w atmosferze

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Stery, lądowanie i obrót z dysz: `naped-gry`; gęstość powietrza ciał:
> `wenus` i `olbrzymy`. Liczby przed i po: `docs/nowa-gra/OPOR-powietrza-2026-12-23.md`.

## Stan

- Prośba użytkownika (2026-12-23): „dodaj opór powietrza - statki kosmiczne wolniej latają w atmosferze, ciężej manewrują”.
  Całość jest w `src/okrety-szkielet/oporPowietrza.js` (czysty), strojenie w `OPOR_POWIETRZA`. Działa z gęstości, więc na każdym ciele
  z powietrzem bez wpisu na planetę. W próżni (nad 135 km, Merkury, Luna, gryz Ziemi, kosmos) lot jest co do bitu bez oporu.
- PRĘDKOŚĆ: `oporBryly` dokłada w `oplyw` hamowanie ~ √gęstości · v², większe koło prędkości dźwięku. Ciąg ustala się tam, gdzie opór go
  zrównoważy: przy gruncie Ziemi W ok. 540 m/s, W + Shift ok. 980 m/s, na 10 km 810 / 1470, od ok. 40 km limity gazu 1550 / 5100.
  Limity w `lot.js` i `sterPionowy` dalej są dwiema liczbami i wiążą tylko w rzadkim powietrzu. Nie obniżaj ich z wysokością
  ani nie przycinaj prędkości: za szybki okręt ma zwalniać oporem. Pierwiastek, a nie sama gęstość, daje łagodne hamowanie z orbity
  od ok. 40 km (w pionowym nurkowaniu do ok. 510 m/s²).
- KLAPY I CIĄG WSTECZNY: `a.klapy` i `a.rewers` (0…1, brak pola = 0) z migawki strefy zwiększają opór bryły o kilkanaście procent. Główną siłę
  mają u siebie: klapy w `cd` wzoru `oplyw`, ciąg wsteczny w swoim module. Nie podnoś obu naraz, bo liczyłyby się podwójnie.
- MANEWRY: `manewryWPowietrzu` po `postawaLotu` (ona co krok ustawia mnożniki od nowa) osłabia moment dysz i Q / E (przy gruncie Ziemi
  × 0,5) i obniża sufit tempa obrotu (× 0,6). Bardzo gęste powietrze schodzi najniżej do × 0,3. Działają przez `s.obrotPostawa`,
  `s.obrotMaksPostawa` i `s.bokPowietrza`, więc droga hamowania obrotu i autopilot liczą się z nich same. Bez stabilizacji obrót
  w powietrzu gaśnie (`s.tlumObrotu`), w próżni trwa.
- „HAMUJ” (`a.hamuj`) pyta `zdazyStanac`, które wlicza opór rosnący ku ziemi. Bez tego ostrzeżenie świeciłoby od 70 km.
- PRZEŁĄCZNIK F2 „Opór powietrza” nowy / dawny (`oporPowietrza`, na żywo, `src/gra/planeta21/oporF2.js`, rozkaz workera `opor`,
  `ScenaSzkieletu.ustawOpor`, przeżywa reset). TYMCZASOWY, czeka na ocenę użytkownika (jak wolno i jak ciężko). Potem wpis,
  `F.opor`, `p.oporDawny` i wariant dawny znikają.

## Sprawdzenie

- Strojenie sprawdzaj na `supercapital-tn` i `supercapital-mars`: `node scripts/opor-powietrza.mjs [--okret …] [--ciala venus]` (tabela
  prędkości, zejście, nurkowanie, start, obroty; kilka sekund, bez przeglądarki) i `node --test tests/oporPowietrza.test.mjs`.
