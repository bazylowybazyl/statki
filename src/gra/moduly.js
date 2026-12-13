// ============================================================
// NOWA GRA — REJESTR MODUŁÓW (miejsce wpięcia kroków planu `docs/PLAN-nowa-gra-3d.md` § 5).
//
// Każdy krok planu (napęd i warp, walka, interfejs…) wpina się w powłokę JEDNYM modułem z własnego katalogu
// (`src/gra/<obszar>/modul.js`) i własną listą akcji (`src/gra/<obszar>/akcje.js` — czysta, bez three i DOM).
// Powłoka (`start.js`) woła haki modułów w stałych miejscach klatki; moduł NIE edytuje `start.js`, `akcje.js` ani `hud.js`
// — brakuje haka albo pola w `ctx`: dopisz je tutaj i w `start.js` jedną małą zmianą (opis w regule `gra-3d`).
//
// KONTRAKT MODUŁU (wszystkie pola poza `nazwa` opcjonalne):
//   nazwa                       — krótki identyfikator (hak narzędzi: `window.__gra.<nazwa>`)
//   async start(ctx)            — raz, po zbudowaniu świata, okrętów, wejścia i HUD, PRZED rozgrzewką pipeline'ów
//                                 (tu: budowa obrazu, wpisy `Core3D.warmup`, elementy DOM, rozkazy startowe do rdzenia)
//   akcja(id, ctx) → bool       — zbocze / stuknięcie akcji z listy modułu; true = obsłużone
//   wskaznik(typ, e, ctx) → bool — mysz na kanwie: typ 'down' | 'move' | 'up'; true = zdarzenie zużyte (powłoka nie
//                                 wykona swojej domyślnej obsługi: strzału testowego, obrotu wolnej kamery)
//   przedKrokiem(ctx, t)        — co klatkę przed krokami fizyki: `t.wej` (stery lotu gracza) można zmienić
//   poKrokuFizyki(ctx, stery)   — po każdym kroku fizyki przyjętym z workera (lustro ma stan po kroku)
//   poKamerze(ctx, t)           — po policzeniu kamery klatki (`t.cam`), przed `Core3D.syncCamera` i światem
//   przedRenderem(ctx, t)       — po kamerze i świecie klatki (`SimClock.beginRender`, planety, ring, pas), tuż przed
//                                 `Core3D.render()` (np. `WeaponFx.sync` — zapis początku pul efektów)
//   poRenderze(ctx, t)          — po `Core3D.render()` (HUD w DOM, nakładki 2D)
//   liniaHud(ctx) → string      — krótki dopisek do linii stanu HUD ('' = nic)
//   hak(ctx) → obiekt           — funkcje dla narzędzi (`scripts/webgpu/gra-zrzuty.mjs`), pod `window.__gra.<nazwa>`
//
// `ctx` (jeden obiekt na grę, pola dochodzą w trakcie startu): S (stan powłoki: pauza, mysz, bledy…), stan (stan renderu
// dla `RenderWorld`), uklad (mapa układu), u (przeliczenie fizyka ↔ gra ↔ scena, `uklad.js`), kam (kamera gry), kanwa,
// Core3D, zglos(tekst), F (kanał rozkazów do rdzenia fizyki), fiz (LUSTRO rdzenia — tylko odczyt), okr3d (obraz okrętów),
// sw (świat: planety, ring, pas), kule (ciała niebieskie), input (warstwa wejścia), hud, okno { W, H }.
// `t` (jeden obiekt, nadpisywany co klatkę — nie trzymaj referencji do wartości): teraz, dtK (czas klatki), dtGry
// (0 w pauzie), wej, alpha, cam.
//
// ZASADA CZYSTEGO RDZENIA (plan § 4): moduł strony rozmawia z symulacją wyłącznie rozkazami (`ctx.F`) i czyta migawkę /
// lustro (`ctx.fiz`); logika rozgrywki (pociski, napęd, czujniki, AI) mieszka w czystych modułach rdzenia, nie tutaj.
// ============================================================
import { startModulow, hakModulow, akcjaModulow, wskaznikModulow, linieHudModulow, hakiNarzedziModulow } from './hakiModulow.js';
import { modulNapedu } from './naped/modul.js';
import { modulWalki } from './walka/modul.js';
import { modulInterfejsu } from './interfejs/modul.js';

/** Kolejność = kolejność wywołań haków (napęd ustawia stery i kamerę skoku, walka strzela, interfejs rysuje na końcu). */
export const MODULY_GRY = Object.freeze([modulNapedu, modulWalki, modulInterfejsu]);

export const modulyStart = (ctx) => startModulow(MODULY_GRY, ctx);
export const modulyHak = (nazwa, ctx, arg) => hakModulow(MODULY_GRY, nazwa, ctx, arg);
export const modulyAkcja = (id, ctx) => akcjaModulow(MODULY_GRY, id, ctx);
export const modulyWskaznik = (typ, e, ctx) => wskaznikModulow(MODULY_GRY, typ, e, ctx);
export const modulyLinieHud = (ctx) => linieHudModulow(MODULY_GRY, ctx);
export const modulyHakiNarzedzi = (hak, ctx) => hakiNarzedziModulow(MODULY_GRY, hak, ctx);
