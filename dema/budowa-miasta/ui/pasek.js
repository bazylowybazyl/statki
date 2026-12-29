// PASEK BUDOWY — interfejs z makiety `.tmp/ui-budowy/ui-v2.html` (zaakceptowany wygląd i zachowanie) na prawdziwej stronie
// budowy miasta. To „skóra” na dawnym panelu: narzędzia i przełączniki wołają `.click()` ISTNIEJĄCYCH przycisków `#panel`
// (`[data-klasa]`, `[data-ksztalt]`, `[data-rondo]`, `[data-strefa]`, `#n-…`, `#p-…`, `#w-…`), a ich stan (klasa `.wl`,
// tekst, `disabled`, `display`) czyta z DOM przez MutationObserver — `budowa-miasta.js` działa bit w bit jak przed paskiem.
// Podpowiedź i komunikat — lustro `#podpowiedz` / `#stan`; etykieta długości przy kursorze to dawny `#dlugosc`.
// Panel „Wygląd” buduje się GENERYCZNIE z grup „Wzrost zabudowy” i „Widok” dawnego panelu oraz `#w-start` — przycisk
// dopisany tam jutro pojawi się sam. Przełącznik „Interfejs: nowy / dawny (panel)” zapamiętany w localStorage.
// Kompas i skala — z `__budowa.kompas()` (kurs widoku i px/m). Błąd tego modułu nie zatrzymuje strony (try / catch).
import { utworzPanelBanku } from './bank.js';
import { utworzPanelImprez } from './imprezy.js';
import { utworzPanelPozarow } from './pozary.js';
import { utworzPanelPodatkow } from './podatki.js';
import { BUDOWLE, RODZAJE_BUDOWLI } from '../../../src/game/cityBuilder/budowleBudowy.js';
import { menuBudowli, miejsceBudowli, kartyGrupy } from './menuBudowli.js';
import { POLACZENIA } from '../../../src/game/cityBuilder/polaczeniaBudowy.js';
import { MINIATURY } from './miniatury.js';
import { liczbyMiasta } from '../../../src/game/cityBuilder/miastoBudowy.js';

const KLUCZ_UI = 'budowa-miasta.interfejs';
const $ = (id) => document.getElementById(id);
const stary = (sel) => document.querySelector(sel);
const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#ub-i-${name}"/></svg>`;
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
const p = (x, y) => ({ x, y });
const tau = Math.PI * 2;
const noise = (a, b = 0, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Rodzaje dróg paska: nazwa (decyzja użytkownika) → klasa logiki; autostrada — do dorobienia (wkrótce). */
const roadTypes = [
  { name: 'Jednopasmowa', klasa: 'dojazd', tip: '1 + 1 pas, 14 m — zabudowa do poziomu 1', lanes: 1, width: 0.7, walk: 0.105, median: 0 },
  { name: 'Dwupasmowa', klasa: 'ulica', tip: '2 + 2 pasy, 26 m — zabudowa do poziomu 2', lanes: 2, width: 1.3, walk: 0.14, median: 0 },
  { name: 'Trzypasmowa', klasa: 'aleja', tip: '3 + 3 pasy z pasem zieleni, 60 m — zabudowa do poziomu 3', lanes: 3, width: 3, walk: 0.2, median: 0.36 },
  { name: 'Czteropasmowa', klasa: 'arteria', tip: '4 + 4 pasy z pasem zieleni, 70 m — zabudowa do poziomu 4 (MEGA)', lanes: 4, width: 3.5, walk: 0.22, median: 0.36 },
  { name: 'Autostrada', klasa: null, tip: 'Autostrada: 4 + 4 pasy, bez zabudowy przy drodze — wkrótce', lanes: 4, width: 2.32, walk: 0, median: 0.105, motorway: true }
];
const ZONES = [
  ['mieszkaniowa', 'Mieszkaniowa', '#3fae4a', 'house'], ['handlowa', 'Handlowa', '#4a78e8', 'shop'],
  ['przemyslowa', 'Przemysłowa', '#e8b03a', 'factory'], ['biurowa', 'Biurowa', '#9a52d8', 'office'], ['wyczysc', 'Wyczyść', '#8e998d', 'erase']
];
/** Kategorie paska (klawisze 1–5): drogi, strefy i menu budowli z `menuBudowli.js`. Buldożer (`TOOL_DOZER`) i Cofnij stoją po prawej. */
const MENU = menuBudowli();
const categories = ['Drogi', 'Strefy', ...MENU.map((k) => k.nazwa)], categoryIcons = ['roads', 'zones', ...MENU.map((k) => k.ikona)];
const TOOL_DOZER = 9;
/** Kategoria menu budowli otwartego narzędzia `i` albo null (drogi, strefy, buldożer, nic). */
const menuTool = (i) => MENU[i - 2] || null;
const SHAPES = [['prosta', 'Prosta', 'line'], ['luk', 'Łuk', 'arc'], ['krzywa', 'Krzywa', 'curve']];
const RINGS = [['kolo', 'Koło', 'circle'], ['elipsa', 'Elipsa', 'ellipse']];

const SVG_DEFS = `<svg class="svg-defs" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
<symbol id="ub-i-roads" viewBox="0 0 24 24"><path d="M4 21 8.5 3m7 0L20 21M12 3v3m0 4v4m0 4v3"/></symbol>
<symbol id="ub-i-zones" viewBox="0 0 24 24"><path d="m2 8 10-5 10 5-10 5Zm0 4.5 10 5 10-5M2 17l10 5 10-5M7 5.5l10 5"/></symbol>
<symbol id="ub-i-build" viewBox="0 0 24 24"><path d="M2 21h20M4 21V10l5-2v13m0-16 7-3v19m0-12 5 2v10M12 7v2m0 3v2m6 0v2"/></symbol>
<symbol id="ub-i-dozer" viewBox="0 0 24 24"><path d="M3 15V9h5l2-5h5l2 9m-8-4h6m2 5 4 3m0-7v9h2"/><rect x="2" y="15" width="15" height="5" rx="2.5"/><path d="M5 17.5h8"/></symbol>
<symbol id="ub-i-undo" viewBox="0 0 24 24"><path d="m9 4-6 6 6 5M3 10h10c5 0 8 2.5 8 6.5 0 2-.8 3.5-2.5 4.5"/></symbol>
<symbol id="ub-i-people" viewBox="0 0 24 24"><circle cx="10" cy="8" r="3"/><path d="M3 20v-2a7 7 0 0 1 14 0v2m-1-15a3 3 0 0 1 0 6m3 3c2 1 3 3 3 6"/></symbol>
<symbol id="ub-i-credit" viewBox="0 0 24 24"><path d="m12 2 9 5v10l-9 5-9-5V7Z"/><path d="m15 8-3-1.6-4 2.3v6.6l4 2.3 3-1.6"/></symbol>
<symbol id="ub-i-sliders" viewBox="0 0 24 24"><path d="M3 6h5m5 0h8M3 12h10m5 0h3M3 18h3m5 0h10"/><circle cx="10.5" cy="6" r="2"/><circle cx="15.5" cy="12" r="2"/><circle cx="8.5" cy="18" r="2"/></symbol>
<symbol id="ub-i-chevron" viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></symbol>
<symbol id="ub-i-lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>
<symbol id="ub-i-demand" viewBox="0 0 24 24"><path d="M5 20V11m7 9V4m7 16v-6M3 20h18"/></symbol>
<symbol id="ub-i-close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>
<symbol id="ub-i-line" viewBox="0 0 24 24"><path d="m4 18 16-12M3 17h3v3H3zM18 4h3v3h-3z"/></symbol>
<symbol id="ub-i-arc" viewBox="0 0 24 24"><path d="M3 19C3 9 10 4 21 4M2 18h3v3H2zM18 3h3v3h-3z"/></symbol>
<symbol id="ub-i-curve" viewBox="0 0 24 24"><path d="M3 19C17 22 7 2 21 5M2 18h3v3H2zM19 4h3v3h-3z"/></symbol>
<symbol id="ub-i-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/></symbol>
<symbol id="ub-i-ellipse" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="5.8" transform="rotate(-20 12 12)"/></symbol>
<symbol id="ub-i-change" viewBox="0 0 24 24"><path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/></symbol>
<symbol id="ub-i-camera" viewBox="0 0 24 24"><path d="m12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10"/></symbol>
<symbol id="ub-i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></symbol>
<symbol id="ub-i-moon" viewBox="0 0 24 24"><path d="M19.5 15A8 8 0 0 1 9 4.5 8.5 8.5 0 1 0 19.5 15Z"/></symbol>
<symbol id="ub-i-left" viewBox="0 0 24 24"><path d="M12 6.5c5 0 9 2.2 9 5.2s-4 5.3-9 5.3-9-2.3-9-5.3c0-1.5 1-2.8 2.6-3.8M2.5 7.200l3.3.6-.7 3.3M12 10v3.500"/></symbol>
<symbol id="ub-i-right" viewBox="0 0 24 24"><path d="M12 6.500c-5 0-9 2.2-9 5.2s4 5.3 9 5.3 9-2.3 9-5.300c0-1.5-1-2.8-2.6-3.8M21.5 7.200l-3.3.6.7 3.3M12 10v3.500"/></symbol>
<symbol id="ub-i-home" viewBox="0 0 24 24"><path d="m2 20 10-4 10 4M6 17v-6l4-2v6m0 0V6l3-4 2 5v9m2 1v-6l3 2v5"/></symbol>
<symbol id="ub-i-house" viewBox="0 0 24 24"><path d="m2 11 10-8 10 8M5 9v12h14V9M10 21v-6h4v6"/></symbol>
<symbol id="ub-i-shop" viewBox="0 0 24 24"><path d="M3 11 5 4h14l2 7M3 11q2 4 4 0 2 4 5 0 3 4 5 0 2 4 4 0M5 14v7h14v-7M9 21v-5h5v5"/></symbol>
<symbol id="ub-i-factory" viewBox="0 0 24 24"><path d="M2 21V11l7-4v5l6-4v5h2l1-10h3l1 18ZM6 16v2m5-2v2m5-2v2"/></symbol>
<symbol id="ub-i-office" viewBox="0 0 24 24"><path d="M4 21h16M6 21V5l11-3v19M9 8h1m3-1h1m-5 5h1m3-1h1m-5 5h1m3-1h1"/></symbol>
<symbol id="ub-i-erase" viewBox="0 0 24 24"><path d="m3 14 9-10 9 8-9 9H9Zm5-5 9 8m-5 4h10"/></symbol>
<symbol id="ub-i-power" viewBox="0 0 24 24"><path d="m13 2-9 12h7l-1 8 10-13h-7Z"/></symbol>
<symbol id="ub-i-services" viewBox="0 0 24 24"><path d="M6.5 3 4 7.5h3L5.5 11M17.5 3c2 2.5 3 3.8 3 5.2a3 3 0 0 1-6 0c0-1.400 1-2.7 3-5.2ZM6.5 14v7M3 17.5h7"/><path d="m17.5 13.5 3.5 1.3v2.7c0 2-1.400 3.2-3.5 4-2.100-.8-3.5-2-3.5-4v-2.7Z"/></symbol>
<symbol id="ub-i-water" viewBox="0 0 24 24"><path d="M12 3c4 5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2-6 6-11Zm-2.8 11.5a3 3 0 0 0 2.8 2.8"/></symbol>
<symbol id="ub-i-health" viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/></symbol>
<symbol id="ub-i-police" viewBox="0 0 24 24"><path d="m12 2 8 3v6c0 5-3 8.5-8 11-5-2.5-8-6-8-11V5Z"/><path d="m12 7 1.5 3 3.3.5-2.400 2.3.6 3.2-3-1.5-3 1.5.6-3.2L7.2 10.5l3.3-.5Z"/></symbol>
<symbol id="ub-i-fire" viewBox="0 0 24 24"><path d="M12 2c.5 4 6 6.5 6 12a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5.5.3 1.8 1 2.8 2 3.3C10 8 10.5 5 12 2Zm0 18a2.5 2.5 0 0 1-2.5-2.5c0-1.5 1.2-2.3 2.5-4 1.3 1.7 2.5 2.5 2.5 4A2.5 2.5 0 0 1 12 20Z"/></symbol>
<symbol id="ub-i-school" viewBox="0 0 24 24"><path d="M2 9 12 4l10 5-10 5Zm4 2v5c3 3 9 3 12 0v-5m4-2v6"/></symbol>
<symbol id="ub-i-hall" viewBox="0 0 24 24"><path d="M3 9 12 3l9 6ZM5 9v9m4.7-9v9m4.6-9v9M19 9v9M3 18h18M2 21h20"/></symbol>
<symbol id="ub-i-transport" viewBox="0 0 24 24"><path d="M12 2c3 2.5 4 5.5 4 9v5H8v-5c0-3.5 1-6.5 4-9Zm-4 9-4 4v4l4-2m8-6 4 4v4l-4-2M12 7v3m-2 9v2m4-2v2"/></symbol>
<symbol id="ub-i-fun" viewBox="0 0 24 24"><circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="1.5"/><path d="M12 3v5.5m0 3V17M5 10h5.5m3 0H19M7 5l4 4m2 2 4 4M17 5l-4 4m-2 2-4 4m4-3.5L8 21m5-9.5L16 21M6 21h12"/></symbol>
<symbol id="ub-i-park" viewBox="0 0 24 24"><path d="M9 3a5 5 0 0 1 4.8 6.3A4 4 0 0 1 12 16H7A4.5 4.5 0 0 1 4.5 7.8 5 5 0 0 1 9 3Zm0 7v11m0-7 2.5-2.5M15 21v-5m-2 0h8m-1 0v5M3 21h19"/></symbol>
<symbol id="ub-i-coaster" viewBox="0 0 24 24"><path d="M2 8c3 0 4 10 8 10 3 0 5-2.3 5-5.5S13.5 7 11.5 7 8 9 8 12c0 4 5 6 14 4M4 12v9m6-3v3m6-4.5V21m5-5v5"/></symbol>
<symbol id="ub-i-stadium" viewBox="0 0 24 24"><ellipse cx="12" cy="9" rx="10" ry="5"/><ellipse cx="12" cy="9" rx="5" ry="2"/><path d="M2 9v6c0 2.8 4.5 5 10 5s10-2.2 10-5V9M7 13.3V19m10-5.7V19"/></symbol>
<symbol id="ub-i-casino" viewBox="0 0 24 24"><rect x="2" y="9" width="12" height="12" rx="2"/><path d="m11 6 3-3.5a2 2 0 0 1 2.8-.2l5 4.3a2 2 0 0 1 .2 2.8L17 15M6 13h.01M10 17h.01M8 15h.01M16 7h.01"/></symbol>
<symbol id="ub-i-hotel" viewBox="0 0 24 24"><path d="M2 5v15m0-4h20m0 4v-6a4 4 0 0 0-4-4h-7v6"/><circle cx="6.5" cy="12" r="2"/></symbol>
<symbol id="ub-i-store" viewBox="0 0 24 24"><path d="M3 21V8l9-5 9 5v13ZM7 21V11h10v10M7 14h10M7 17h10"/></symbol>
</defs></svg>`;

const HTML = `${SVG_DEFS}
<header id="ub-status" class="dark" aria-label="Terra Nova">
  <div class="identity">
    <svg viewBox="0 0 38 40" fill="none" aria-hidden="true"><path d="m19 2 16 9v18l-16 9-16-9V11Z" stroke="currentColor"/><path d="m9 27 10-19 10 19-10-5Z" fill="currentColor"/><path d="m19 13 1 8 5 3Z" fill="#33413b"/><path d="m12 30 7-3 7 3" stroke="currentColor"/></svg>
    <span class="wordmark">TERRA<br>NOVA</span>
  </div>
  <span id="ub-zegar" data-tip="Dzień i godzina miasta"></span>
  <button id="ub-ogien" data-pozary data-tip="Pokaż pożary i wozy straży" hidden></button>
</header>
<aside id="ub-appearance">
  <button id="ub-lookButton" class="dark" aria-expanded="false" aria-controls="ub-lookPanel">${icon('sliders')}Wygląd<svg class="ico chev" aria-hidden="true"><use href="#ub-i-chevron"/></svg></button>
  <div id="ub-lookPanel" aria-hidden="true" inert></div>
</aside>
<main id="ub-dock">
  <div id="ub-hint" aria-hidden="true"></div>
  <div id="ub-announcement" class="sr-only" role="status" aria-atomic="true"></div>
  <section id="ub-tray" aria-label="Narzędzia budowy" aria-hidden="true" inert>
    <div id="ub-roadList" class="tray-page" inert><div id="ub-classes" role="group" aria-label="Wybierz rodzaj drogi"></div></div>
    <div id="ub-roadTools" class="tray-page" inert>
      <button id="ub-roadChip" class="road-chip" data-tip="Wybierz inny rodzaj drogi" data-key="Esc"></button>
      <div class="road-controls">
        <div class="control-row">
          <div class="control-group"><span class="control-label" id="ub-shapeLabel">Kształt</span><div class="seg" id="ub-shapes" role="group" aria-labelledby="ub-shapeLabel"></div></div>
          <div class="control-group"><span class="control-label" id="ub-ringLabel">Rondo</span><div class="seg" id="ub-rings" role="group" aria-labelledby="ub-ringLabel"></div></div>
        </div>
        <div class="control-row">
          <div class="control-group">
            <span class="control-label" id="ub-levelLabel">Poziom (krok 6 m)</span>
            <div class="step" role="group" aria-labelledby="ub-levelLabel">
              <button id="ub-lower" data-tip="Obniż o 6 m (tunel)" data-key="N" aria-label="Obniż o 6 metrów">▼ <kbd>N</kbd></button>
              <span class="level-value"><span id="ub-levelName">grunt</span><span id="ub-levelMeters">0 m</span></span>
              <button id="ub-raise" data-tip="Podnieś o 6 m (most)" data-key="M" aria-label="Podnieś o 6 metrów">▲ <kbd>M</kbd></button>
            </div>
          </div>
          <div class="control-actions">
            <button id="ub-snap" class="small-btn" data-tip="Przyciąganie do siatki"><span class="toggle-track"></span>Siatka</button>
            <button id="ub-upgrade" class="small-btn" data-tip="Przebuduj istniejącą drogę na wybrany typ (klik na odcinek)">${icon('change')}Ulepsz</button>
          </div>
        </div>
      </div>
    </div>
    <div id="ub-zonePanel" class="tray-page" inert><div class="tray-head"></div><div id="ub-zones" class="zone-grid" role="group" aria-label="Strefy"></div><p class="tray-note">klik - wylanie, przeciągnięcie - prostokąt</p></div>
  </section>
  <div id="ub-bar" class="dark">
    <button class="stat" data-info="0" aria-expanded="false" aria-controls="ub-infoPeople">${icon('people')}<span class="stat-label">Ludność</span><strong id="ub-ludnosc">—</strong></button>
    <button class="stat three" data-info="1" aria-expanded="false" aria-controls="ub-infoCredits">${icon('credit')}<span class="stat-label">Kredyty</span><strong id="ub-kredyty">—</strong><em id="ub-creditDelta" class="stat-delta zero">— / mies.</em></button>
    <nav id="ub-toolbar" aria-label="Narzędzia budowy"></nav>
    <button class="demand" data-info="2" aria-expanded="false" aria-controls="ub-infoDemand" aria-label="Popyt"><span class="meters" id="ub-meters"></span></button>
    <section id="ub-infoPeople" class="info" aria-label="Ludność — szczegóły" aria-hidden="true" inert></section>
    <section id="ub-infoCredits" class="info" aria-label="Kredyty — szczegóły" aria-hidden="true" inert></section>
    <section id="ub-infoDemand" class="info right" aria-label="Popyt — szczegóły" aria-hidden="true" inert></section>
    <section id="ub-budynek" class="info right" aria-label="Wybrany budynek" aria-hidden="true" inert></section>
  </div>
</main>
<div id="ub-compass" aria-hidden="true">
  <svg id="ub-north" viewBox="-16 -21 32 42"><g id="ub-needle"><path d="M0-12 5 9 0 6Z" fill="currentColor"/><path d="M0-12-5 9 0 6Z" fill="#f3f1da" stroke="currentColor" stroke-width=".8"/><text x="0" y="-15" text-anchor="middle" fill="currentColor" font-size="7.5" font-weight="700">N</text></g></svg>
  <div id="ub-scale"><span id="ub-scaleText">100 m</span><i id="ub-scaleLine"></i></div>
</div>
<nav id="ub-view" aria-label="Sterowanie widokiem"></nav>
<button id="ub-powrot" class="dark" data-tip="Wróć do nowego interfejsu (pasek na dole)">${icon('sliders')}Nowy interfejs</button>
<div id="ub-tip" role="tooltip"></div>`;

// ---------------------------------------------------------------------------------- miniatury dróg (rysunek z makiety)
// AGENT: etap 4 — miniatura każdej klasy z PRAWDZIWEJ drogi strony (ta sama geometria i materiał) zamiast tego rysunku.
function path(c, pts, close = true) { c.beginPath(); for (let i = 0; i < pts.length; i++) { if (i) c.lineTo(...pts[i]); else c.moveTo(...pts[i]); } if (close) c.closePath(); }
function poly(c, pts, color) { path(c, pts); c.fillStyle = color; c.fill(); }
function line(c, pts, color, w) { path(c, pts, false); c.strokeStyle = color; c.lineWidth = w; c.stroke(); }
function oval(x, y, rx, ry, n = 16) { return Array.from({ length: n }, (_, i) => [x + Math.cos(i * tau / n) * rx, y + Math.sin(i * tau / n) * ry]); }
const roadGeometry = new WeakMap();
function geometry(r) {
  if (roadGeometry.has(r)) return roadGeometry.get(r);
  const pts = r.points, segments = [], normals = [];
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    segments.push({ a, u: dx / (len || 1), v: dy / (len || 1), len, start: length }); length += len;
  }
  for (let i = 0; i < pts.length; i++) {
    const before = segments[i - 1] || segments[0], after = segments[i] || segments.at(-1);
    const divisor = Math.max(0.5, 1 + before.u * after.u + before.v * after.v);
    normals.push(p(-(before.v + after.v) / divisor, (before.u + after.u) / divisor));
  }
  const result = { segments, normals, length };
  roadGeometry.set(r, result); return result;
}
function roadStroke(c, r, width, color, offset = 0, dash = []) {
  const { normals } = geometry(r);
  c.beginPath();
  r.points.forEach((q, i) => { const n = normals[i], x = q.x + n.x * offset, y = q.y + n.y * offset; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash); c.stroke(); c.setLineDash([]);
}
function alongRoad(r, first, spacing, endMargin, visit) {
  const { segments, length } = geometry(r); let i = 0;
  for (let at = first; at < length - endMargin; at += spacing) {
    while (i < segments.length - 1 && at > segments[i].start + segments[i].len) i++;
    const s = segments[i], d = at - s.start;
    visit(s.a.x + s.u * d, s.a.y + s.v * d, s.u, s.v);
  }
}
function roadDeck(c, r) {
  const t = roadTypes[r.cls], motor = t.motorway, curb = '#ece9d7', paint = '#edf0e7';
  c.save(); c.lineJoin = 'round'; c.lineCap = 'butt';
  roadStroke(c, r, t.width, motor ? '#667171' : '#c9c8b7');
  if (!motor) roadStroke(c, r, t.width - t.walk * 2 + 0.07, curb);
  roadStroke(c, r, motor ? t.width - 0.075 : t.width - 2 * t.walk, motor ? '#272d31' : '#566063');
  const half = t.width / 2, edge = motor ? half - 0.235 : half - t.walk, inner = t.median / 2;
  if (t.median) {
    roadStroke(c, r, t.median + 0.055, motor ? '#78817d' : curb);
    roadStroke(c, r, t.median, motor ? '#c4c6b9' : '#829b70');
  } else roadStroke(c, r, 0.047, paint);
  for (const sign of [-1, 1]) {
    for (let j = 1; j < t.lanes; j++) roadStroke(c, r, 0.042, paint, sign * (inner + (edge - inner) * j / t.lanes), [0.25, 0.25]);
    if (motor) {
      roadStroke(c, r, 0.05, paint, sign * edge);
      roadStroke(c, r, 0.075, '#687474', sign * (half - 0.045));
      roadStroke(c, r, 0.032, '#d1d8d5', sign * (half - 0.05));
    }
  }
  alongRoad(r, 0.15, motor ? 0.38 : 0.32, 0.05, (x, y, u, v) => {
    for (const sign of [-1, 1]) {
      const a = sign * (motor ? half - 0.095 : edge + 0.028), b = sign * (half - 0.012);
      line(c, [[x - v * a, y + u * a], [x - v * b, y + u * b]], motor ? '#aebbb8' : '#a6aa9d', motor ? 0.036 : 0.021);
    }
  });
  if (t.median) {
    alongRoad(r, 0.36, motor ? 1.26 : 0.85, 0.14, (x, y, u, v) => {
      c.save(); c.translate(x, y); c.rotate(Math.atan2(v, u));
      if (motor) {
        line(c, [[0, 0], [0.23, -0.025]], '#8b9895', 0.039);
        line(c, [[0.2, -0.17], [0.24, -0.14], [0.24, 0.14], [0.2, 0.17]], '#acb9b6', 0.035);
        for (const side of [-1, 1]) line(c, [[0.18, 0.17 * side], [0.26, 0.17 * side]], '#f0e2b9', 0.053);
      } else {
        poly(c, oval(-0.055, 0.052, 0.17, 0.13, 9), '#43523d77');
        poly(c, oval(0.025, 0, 0.16, 0.135, 9), '#567556');
        poly(c, oval(0.062, -0.026, 0.111, 0.095, 8), '#90aa76');
      }
      c.restore();
    });
  }
  c.restore();
}
function roadArt(cls) {
  const t = roadTypes[cls], canvas = document.createElement('canvas');
  const width = Math.ceil(20 * t.width * 0.83 + 19), height = 48, res = 3;
  canvas.className = 'road-art'; canvas.width = width * res; canvas.height = height * res; canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  c.setTransform(res, 0, 0, res, width * res / 2, height * res / 2);
  c.transform(4.5, -13.1, 16.6, 2.8, 0, 0);
  const sample = { points: [p(-1.25, 0), p(1.25, 0)], cls };
  c.save(); c.translate(-0.085, 0.045); roadStroke(c, sample, t.width + 0.03, '#4c605445'); c.restore();
  roadDeck(c, sample);
  return canvas;
}

// ---------------------------------------------------------------------------------- stan paska i odczyt dawnego panelu
const state = { grupa: null, tool: -1, toolsOpen: false, road: 1, zone: 0, info: -1, gotowa: false };
const wl = (sel) => !!stary(sel)?.classList.contains('wl');
/** Narzędzie strony z klas `.wl` dawnego panelu (źródło prawdy: `budowa-miasta.js`). */
function narzedzieStrony() {
  if (wl('#n-buldozer')) return 'buldozer';
  if (wl('#n-klasa')) return 'klasa';
  if (stary('#g-rondo button.wl')) return 'rondo';
  if (stary('#g-ksztalt button[data-ksztalt].wl')) return 'droga';
  if (stary('#g-strefa button.wl')) return 'strefa';
  if (stary('#g-budowle button.wl')) return 'budowla';
  if (wl('#w-przesun')) return 'widok';
  return 'droga';
}
const klik = (sel) => { const b = typeof sel === 'string' ? stary(sel) : sel; if (b && !b.disabled) b.click(); };
const ksztaltStrony = () => stary('#g-ksztalt button[data-ksztalt].wl')?.dataset.ksztalt || state.ksztalt || 'prosta';
const usingRoad = () => state.tool === 0 && state.toolsOpen;
const nocStrony = () => { const b = stary('#w-pora'); return b?.dataset.noc ? b.dataset.noc === '1' : (b?.textContent || '').trim() === 'Dzień'; };

function pressed(el, v) { el?.setAttribute('aria-pressed', String(!!v)); }
/** Ile pozycji ma grupa ze stroną: grupa z jedną budowlą od razu ją wybiera. */
const maStrone = (g) => kartyGrupy(g).length > 1;
const numer = (i) => (i < 9 ? `<kbd>${i + 1}</kbd>` : '');
function kartaBudowli(r, i, ikona) {
  const L = POLACZENIA[r];
  if (L) return `<button class="building" data-poz="${i + 1}" data-bud="${r}" data-tip="${esc(`${L.nazwa}: ${r === 'linia' ? 'niesie prąd' : 'woda i ścieki'} do osiedla bez drogi do miasta. Pod ulicami już ${r === 'linia' ? 'jest' : 'są'}. Jedna niesie ${r === 'linia' ? `${grp(L.przepustowosc / 1000)} MW` : `${grp(L.przepustowosc)} m³ na dobę`}, utrzymanie ${grp(L.utrzymanieKm)} kr / mies. za km`)}"><span class="building-thumb">${MINIATURY[r] ? `<img src="${esc(MINIATURY[r])}" alt="" draggable="false">` : icon(ikona)}</span><span class="building-txt">${esc(L.nazwa)}<small>${grp(L.zaMetr)} kr / m</small></span>${numer(i)}</button>`;
  const k = BUDOWLE[r], mini = MINIATURY[r];
  return `<button class="building" data-poz="${i + 1}" data-bud="${esc(r)}" data-tip="${esc(`${k.nazwa}: ${k.opis}. Działka ${k.dl} × ${k.gl} m, utrzymanie ${grp(k.utrzymanie)} kr / mies.`)}"><span class="building-thumb">${mini ? `<img src="${esc(mini)}" alt="" draggable="false">` : icon(ikona)}</span><span class="building-txt">${esc(k.nazwa)}<small>${grp(k.koszt)} kr</small></span>${numer(i)}</button>`;
}
/**
 * Strony menu budowli: jedna na kategorię (usługi, rodzaje rozrywki albo od razu budowle) i jedna na grupę. Każda jest osobnym kawałkiem tacy, więc
 * przejście między nimi to ta sama zmiana kształtu, co między drogami a ich narzędziami.
 */
function stronyMenu() {
  const glowa = (ikona, nazwa, powrot) => `<div class="tray-head">${powrot ? `<button class="tray-back" data-back data-tip="Wróć: ${esc(powrot)}" data-key="Esc">${icon('chevron')}${esc(powrot)}<kbd>Esc</kbd></button><span class="tray-sep"></span>` : ''}${icon(ikona)}<h1>${esc(nazwa)}</h1><span class="head-rule"></span><button class="close" data-close data-tip="Zamknij menu"${powrot ? '' : ' data-key="Esc"'} aria-label="Zamknij menu">${powrot ? '' : '<kbd>Esc</kbd>'}${icon('close')}</button></div>`;
  const budowle = (lista, ikona) => `<div class="building-row" role="group">${lista.map((r, i) => kartaBudowli(r, i, ikona)).join('')}</div>`;
  return MENU.map((k, ki) => {
    const strona = (id, tresc) => `<div id="${id}" class="tray-page" data-kat="${ki + 2}" inert>${tresc}</div>`;
    if (!k.grupy) return strona(`ub-m-${k.klucz}`, glowa(k.ikona, k.nazwa) + budowle(k.budowle, k.ikona));
    return strona(`ub-m-${k.klucz}`, `${glowa(k.ikona, k.nazwa)}<div class="group-row" role="group">${k.grupy.map((g, i) => {
      const jedna = maStrone(g) ? null : BUDOWLE[g.budowle[0]];
      return `<button class="group" data-poz="${i + 1}" data-grupa="${g.klucz}"${jedna ? ` data-bud="${esc(g.budowle[0])}" data-tip="${esc(`${jedna.nazwa}: ${jedna.opis}, ${grp(jedna.koszt)} kr`)}"` : ''}><span class="building-icon">${icon(g.ikona)}</span>${esc(g.nazwa)}${numer(i)}</button>`;
    }).join('')}</div>`) + k.grupy.filter(maStrone).map((g) => strona(`ub-g-${g.klucz}`, glowa(g.ikona, g.nazwa, k.nazwa) + budowle(kartyGrupy(g), g.ikona))).join('');
  }).join('');
}
function makeUI(root) {
  $('ub-tray').insertAdjacentHTML('beforeend', stronyMenu());
  $('ub-toolbar').innerHTML = categories.map((n, i) => (i === 2 ? '<span class="toolbar-rule"></span>' : '') +
    `<button class="tool" data-tool="${i}" data-tip="${n}" data-key="${i + 1}" aria-keyshortcuts="${i + 1}">${icon(categoryIcons[i])}<span>${n}</span><kbd>${i + 1}</kbd></button>`).join('');
  for (const [i, t] of roadTypes.entries()) {
    const b = document.createElement('button'); b.className = 'road-card'; b.dataset.road = i; b.dataset.poz = i + 1; b.dataset.tip = t.tip;
    if (!t.klasa) b.setAttribute('aria-disabled', 'true');
    b.append(roadArt(i), document.createTextNode(t.name));
    b.insertAdjacentHTML('beforeend', t.klasa ? numer(i) : '<span class="soon">wkrótce</span>');
    $('ub-classes').append(b);
  }
  $('ub-shapes').innerHTML = SHAPES.map(([k, n, ic]) => `<button data-shape="${k}">${icon(ic)}${n}</button>`).join('');
  $('ub-rings').innerHTML = RINGS.map(([k, n, ic]) => `<button data-ring="${k}" data-tip="${esc(stary(`[data-rondo="${k}"]`)?.title || n)}">${icon(ic)}${n}</button>`).join('');
  for (const [id, i] of [['ub-zonePanel', 1]]) {
    $(id).querySelector('.tray-head').innerHTML = `${icon(categoryIcons[i])}<h1>${categories[i]}</h1><span class="head-rule"></span><button class="close" data-close data-tip="Zamknij tacę" data-key="Esc" aria-label="Zamknij tacę"><kbd>Esc</kbd>${icon('close')}</button>`;
  }
  $('ub-zones').innerHTML = ZONES.map(([k, n, c, ic], i) => `<button class="zone" data-poz="${i + 1}" data-zone="${i}" style="--zone:${c}" data-tip="${esc(stary(`[data-strefa="${k}"]`)?.title || n)}"><span class="zone-icon">${icon(ic)}</span>${n}${numer(i)}</button>`).join('');
  // buldożer i cofnij: narzędzia do poprawek, bez numeru, obok sterowania kamerą
  $('ub-view').innerHTML = `<button id="ub-dozer" class="view-btn dark" data-tool="${TOOL_DOZER}" data-tip="Buldożer: usuwa odcinek drogi albo budowlę" aria-label="Buldożer (B)" data-key="B">${icon('dozer')}<kbd>B</kbd></button><button id="ub-cofnij" class="view-btn dark" data-cofnij data-tip="Cofnij ostatnie polecenie" aria-label="Cofnij (Ctrl + Z)" data-key="Ctrl + Z">${icon('undo')}<kbd>^Z</kbd></button><span class="view-rule"></span>` + [['camera', 'Kamera: swobodna 3D / gry', 'K', '#w-kamera'], ['sun', 'Dzień / Noc', 'P', '#w-pora'], ['left', 'Obrót w lewo', 'Q', '#w-obrot-l'], ['right', 'Obrót w prawo', 'E', '#w-obrot-p'], ['home', 'Cytadela', 'Home', '#w-cytadela']]
    .map(([ic, label, key, sel], i) => `<button id="ub-v${i}" class="view-btn dark" data-view="${sel}" data-tip="${label}" aria-label="${label} (${key})" data-key="${key}">${icon(ic)}<kbd>${key}</kbd></button>`).join('');
  $('ub-hint').innerHTML = Array.from({ length: 2 }, () => '<div class="hint-copy"><i class="hint-dot"></i><span class="hint-body"><span class="hint-text"></span><span class="hint-msg"></span></span><span class="readout"></span></div>').join('');
  $('ub-meters').innerHTML = [['M', '#8fcb95', 'mieszkania'], ['H', '#89ade0', 'handel'], ['P', '#dfba73', 'przemysł']]
    .map(([s, c, n]) => `<span class="meter" style="--value:0%;--color:${c}" data-tip="Popyt lokalny na ${n}"><i></i><b>${s}</b></span>`).join('');
  root.classList.toggle('noc', nocStrony());
}

// ---------------------------------------------------------------------------------- podpowiedź (lustro #podpowiedz / #stan)
let previousHint = '', hintIndex = 0;
/** Komunikat (np. „budowa: Bank za 150 000 kr”) znika z podpowiedzi po `WIDAC_MS`, inaczej wisi do następnego polecenia. */
const WIDAC_MS = 7000;
let komunikat = '', komunikatOd = 0;
function poziomStrony() {
  const t = (stary('#p-poziom')?.textContent || 'grunt').trim();
  const m = /^(.*?)\s*\((\d+)\s*m\)$/.exec(t);
  if (!m) return { nazwa: t, metry: '0 m' };
  return { nazwa: m[1], metry: `${t.startsWith('tunel') ? '−' : '+'}${m[2]} m` };
}
function statusPaska() {
  if (usingRoad()) {
    const n = narzedzieStrony(), lv = poziomStrony();
    const co = n === 'klasa' ? 'Ulepsz' : n === 'rondo' ? `Rondo ${RINGS.find((r) => wl(`[data-rondo="${r[0]}"]`))?.[1] || ''}` : SHAPES.find((s) => s[0] === ksztaltStrony())?.[1] || '';
    return `${roadTypes[state.road].name} · ${co} · ${lv.nazwa} / ${lv.metry}`;
  }
  if (state.tool === 0) return 'Drogi';
  if (state.tool === 1) return ZONES[state.zone][1];
  if (menuTool(state.tool)) return stary('#g-budowle button.wl')?.textContent.trim() || grupaMenu()?.nazwa || categories[state.tool];
  if (state.tool === TOOL_DOZER) return 'Buldożer';
  return wl('#w-kamera') ? 'Kamera swobodna 3D' : 'Kamera gry';
}
function hint() {
  let msg;
  if (state.tool === 0 && !state.toolsOpen) msg = 'Wybierz rodzaj drogi.';
  else if (menuTool(state.tool)) msg = narzedzieStrony() === 'budowla' ? (stary('#podpowiedz')?.textContent || '').trim() : grupaMenu() ? window.__budowa?.siec?.() || 'Wybierz budowlę. Stawiasz ją frontem do drogi.' : menuTool(state.tool).pytanie;
  else if (state.tool === -1) msg = (stary('#podpowiedz')?.textContent || '').trim() || 'Wybierz narzędzie budowy lub przesuń mapę.';
  else msg = (stary('#podpowiedz')?.textContent || '').trim();
  const stanEl = stary('#stan'); let kom = [...(stanEl?.childNodes || [])].filter((e) => !e.classList?.contains('techniczne')).map((e) => e.textContent).join('').trim(), blad = !!stanEl?.querySelector('.blad');
  const nr = `${stanEl?.dataset.nr}|${kom}`;
  if (nr !== komunikat) { komunikat = nr; komunikatOd = performance.now(); if (kom) setTimeout(hint, WIDAC_MS + 50); }
  if (!blad && performance.now() - komunikatOd > WIDAC_MS) kom = '';   // powód odmowy zostaje do następnego polecenia
  const status = statusPaska();
  const text = `${msg}|${kom}|${blad}|${status}`;
  if (text === previousHint) return;
  previousHint = text;
  const wrap = $('ub-hint'), copies = wrap.children;
  copies[hintIndex].classList.remove('current'); hintIndex = 1 - hintIndex;
  const next = copies[hintIndex];
  next.querySelector('.hint-text').textContent = msg;
  const m = next.querySelector('.hint-msg'); m.textContent = kom; m.classList.toggle('blad', blad);
  next.querySelector('.readout').textContent = status;
  wrap.style.width = `${next.offsetWidth}px`; wrap.style.height = `${next.offsetHeight}px`;
  next.classList.add('current'); $('ub-announcement').textContent = `${msg} · ${status}`;
}

// ---------------------------------------------------------------------------------- taca (płynne przejścia z makiety)
let currentPage = null, chipClass = null;
function measureTray() {
  if (!currentPage) return;
  $('ub-tray').style.width = `${currentPage.offsetWidth}px`; $('ub-tray').style.height = `${currentPage.offsetHeight}px`;
}
/** Otwarta grupa menu budowli (drugi stopień) albo null. */
const grupaMenu = () => (state.grupa && menuTool(state.tool)?.grupy?.find((g) => g.klucz === state.grupa)) || null;
function syncTray() {
  const tray = $('ub-tray'), open = state.tool >= 0 && state.tool < categories.length;
  const next = open ? $(state.tool === 0 ? (state.toolsOpen ? 'ub-roadTools' : 'ub-roadList') : state.tool === 1 ? 'ub-zonePanel' : grupaMenu() ? `ub-g-${state.grupa}` : `ub-m-${menuTool(state.tool).klucz}`) : null;
  if (usingRoad() && chipClass !== state.road) {
    const chip = $('ub-roadChip'); chipClass = state.road;
    chip.replaceChildren(roadArt(chipClass), document.createTextNode(roadTypes[chipClass].name));
    chip.insertAdjacentHTML('beforeend', icon('chevron'));
    chip.setAttribute('aria-label', `${roadTypes[chipClass].name} — wybierz inny rodzaj drogi`);
  }
  if (next === currentPage) { measureTray(); return; }
  const old = currentPage, moveFocus = old?.contains(document.activeElement);
  currentPage = next;
  tray.inert = !open; tray.setAttribute('aria-hidden', String(!open)); tray.classList.toggle('open', open);
  for (const panel of tray.children) {
    const active = panel === next;
    panel.classList.toggle('current', active); panel.inert = !active; panel.setAttribute('aria-hidden', String(!active));
  }
  if (next) { tray.setAttribute('aria-label', usingRoad() ? 'Narzędzia drogi' : grupaMenu()?.nazwa || categories[state.tool]); measureTray(); }
  else { tray.style.height = '0px'; if (old) tray.style.width = `${Math.round(old.offsetWidth * 0.85)}px`; }
  if (moveFocus) {
    const target = next === null ? document.querySelector(`#ui-budowy [data-tool="${old.id === 'ub-zonePanel' ? 1 : old.dataset.kat || 0}"]`)
      : next.id === 'ub-roadList' ? next.querySelector(`[data-road="${state.road}"]`) || next.querySelector('button') : next.querySelector('button:not(:disabled)');
    target?.focus({ preventScroll: true });
  }
}

/** Uzgodnienie stanu paska z narzędziem strony (klawisz Esc strony, dawny panel, polecenia z haka). */
function uzgodnij() {
  if (!state.gotowa) return;
  const n = narzedzieStrony();
  const klasa = stary('#g-klasa button.wl')?.dataset.klasa;
  if (klasa) { const i = roadTypes.findIndex((t) => t.klasa === klasa); if (i >= 0) state.road = i; }
  const sz = stary('#g-ksztalt button[data-ksztalt].wl')?.dataset.ksztalt; if (sz) state.ksztalt = sz;
  const sf = stary('#g-strefa button.wl')?.dataset.strefa; if (sf) state.zone = Math.max(0, ZONES.findIndex((z) => z[0] === sf));
  if (n === 'buldozer') state.tool = TOOL_DOZER;
  else if (n === 'droga' || n === 'klasa' || n === 'rondo') { state.tool = 0; state.toolsOpen = true; }
  else if (n === 'strefa') state.tool = 1;
  else if (n === 'budowla') {
    const m = miejsceBudowli(MENU, stary('#g-budowle button.wl')?.dataset.budowla);
    if (m) { state.tool = 2 + MENU.findIndex((k) => k.klucz === m.kategoria); state.grupa = m.grupa; }
  }
  else if (n === 'widok') {
    if (state.tool === 1 || state.tool === TOOL_DOZER || (usingRoad() && wl('#w-zachod'))) state.tool = -1;
    else if (usingRoad()) state.toolsOpen = false;
  }
}
/** Godzina płynie też wtedy, gdy nic w panelu się nie zmienia, więc zegar ma własne odświeżanie (co 0,5 s w `start`). */
function odswiezZegar() {
  const z = window.__budowa?.zegar?.(), e = $('ub-zegar'), n = z && `<b>${z.napis}</b>Dzień ${z.dzien}`;
  if (n && e && e.innerHTML !== n) e.innerHTML = n;
}
function updateUI() {
  const root = $('ui-budowy');
  uzgodnij();
  root.querySelectorAll('[data-tool]').forEach((b) => {
    const i = +b.dataset.tool; pressed(b, state.tool === i);
    if (i < categories.length) { b.setAttribute('aria-expanded', String(state.tool === i)); b.setAttribute('aria-controls', 'ub-tray'); }
  });
  root.querySelectorAll('[data-road]').forEach((b) => pressed(b, +b.dataset.road === state.road));
  const n = narzedzieStrony();
  root.querySelectorAll('[data-shape]').forEach((b) => pressed(b, n === 'droga' && b.dataset.shape === ksztaltStrony()));
  root.querySelectorAll('[data-ring]').forEach((b) => pressed(b, n === 'rondo' && wl(`[data-rondo="${b.dataset.ring}"]`)));
  root.querySelectorAll('[data-zone]').forEach((b) => pressed(b, +b.dataset.zone === state.zone));
  root.querySelectorAll('[data-bud]').forEach((b) => pressed(b, n === 'budowla' && wl(`[data-budowla="${b.dataset.bud}"]`)));
  pressed($('ub-snap'), wl('#n-siatka')); pressed($('ub-upgrade'), n === 'klasa');
  pressed($('ub-v0'), wl('#w-kamera'));
  const noc = nocStrony(); pressed($('ub-v1'), noc); root.classList.toggle('noc', noc);
  odswiezZegar();
  $('ub-v1').querySelector('use').setAttribute('href', noc ? '#ub-i-moon' : '#ub-i-sun');
  const lv = poziomStrony(); $('ub-levelName').textContent = lv.nazwa; $('ub-levelMeters').textContent = lv.metry;
  $('ub-lower').disabled = !!stary('#p-nizej')?.disabled; $('ub-raise').disabled = !!stary('#p-wyzej')?.disabled;
  const L = liczby(), cof = $('ub-cofnij'); if (cof) cof.disabled = !!L && !L.historia;
  // widok sieci miasta przy menu prądu i wody
  window.__budowa?.siec?.(menuTool(state.tool) && (state.grupa === 'prad' || state.grupa === 'woda') ? state.grupa : null);
  syncTray(); hint();
  if (!$('ub-lookPanel').inert) buildLook();
}

// ---------------------------------------------------------------------------------- polecenia paska → przyciski strony
function rozgladanie() { if (narzedzieStrony() !== 'widok') klik('#w-przesun'); }
function selectTool(i) {
  zamknijPanele();
  const was = state.tool, wGrupie = was === i && grupaMenu();
  // ta sama kategoria drugi raz: z grupy wraca do jej kategorii, z kategorii zamyka tacę
  state.tool = was === i && !wGrupie ? -1 : i; state.toolsOpen = false; state.grupa = null;
  if (state.tool === 1) klik(`[data-strefa="${ZONES[state.zone][0]}"]`);
  else if (state.tool === TOOL_DOZER) klik('#n-buldozer');
  else rozgladanie();
  updateUI();
}
function chooseRoad(i) {
  const t = roadTypes[i]; if (!t.klasa) return;
  state.road = i; state.toolsOpen = true; state.tool = 0;
  klik(`[data-klasa="${t.klasa}"]`);
  const n = narzedzieStrony();
  if (n !== 'droga') klik(`[data-ksztalt="${ksztaltStrony()}"]`);
  updateUI();
}
/** Grupa menu: otwiera swoje budowle, a grupa z jedną budowlą od razu ją wybiera (ma `data-bud`). */
function chooseGroup(klucz) { state.grupa = klucz; rozgladanie(); updateUI(); }
/** Krok wstecz. Esc przy wybranej budowli najpierw odkłada samą budowlę; `stopien` — przycisk powrotu zawsze wchodzi stopień wyżej. */
function back(stopien = false) {
  if (usingRoad()) state.toolsOpen = false;
  else if (menuTool(state.tool)) { if (stopien || narzedzieStrony() !== 'budowla') { if (grupaMenu()) state.grupa = null; else state.tool = -1; } }
  else state.tool = -1;
  rozgladanie(); updateUI();
}
/** Zamyka całe menu, z każdego stopnia. */
function zamknijMenu() { state.tool = -1; state.toolsOpen = false; state.grupa = null; rozgladanie(); updateUI(); }

// ---------------------------------------------------------------------------------- Wygląd (generycznie z dawnego panelu)
let lookProxies = [];
const czytelnyTekst = (b) => (b.textContent || '').replace(/\s+/g, ' ').trim();
/** Przyciski dawnego panelu z grup „Wzrost zabudowy” i „Widok” (wiersze `.rzad`) oraz `#w-start`. */
function sekcjeStarego() {
  const out = [], panel = $('panel'); if (!panel) return out;
  let sekcja = null;
  for (const el of panel.children) {
    if (el.tagName === 'H3') { const t = czytelnyTekst(el); sekcja = /^(Wzrost zabudowy|Widok)/i.test(t) ? { nazwa: t, rzedy: [] } : null; if (sekcja) out.push(sekcja); }
    else if (sekcja && el.classList.contains('rzad')) sekcja.rzedy.push([...el.querySelectorAll('button')]);
  }
  const start = $('w-start'); if (start) out.push({ nazwa: 'Start strony', rzedy: [[start]] });
  return out;
}
function przyciskPelnomocnika(b, tekst) {
  const i = lookProxies.push(b) - 1;
  return `<button data-proxy="${i}" aria-pressed="${b.classList.contains('wl')}"${b.disabled ? ' disabled' : ''} data-tip="${esc(b.title || tekst)}">${esc(tekst)}</button>`;
}
function buildLook() {
  lookProxies = [];
  const ui = document.body.classList.contains('ui-dawny') ? 1 : 0;
  let h = `<div class="look-row"><span class="look-label">Interfejs</span><div class="seg" role="group" aria-label="Interfejs"><button data-ui="0" aria-pressed="${ui === 0}">nowy</button><button data-ui="1" aria-pressed="${ui === 1}">dawny (panel)</button></div></div>`;
  for (const s of sekcjeStarego()) {
    h += `<span class="look-head">${esc(s.nazwa)}</span>`;
    for (const rzad of s.rzedy) {
      const widoczne = rzad.filter((b) => b.style.display !== 'none');
      if (!widoczne.length) continue;
      const zDwukropkiem = widoczne.map((b) => czytelnyTekst(b).includes(':'));
      if (zDwukropkiem[0] && !zDwukropkiem.slice(1).some(Boolean) && widoczne.length > 1) {
        // „Czas: pauza” + „1×” + „3×” → jeden wiersz „Czas” z trzema wyborami
        const [et, wart] = czytelnyTekst(widoczne[0]).split(/:\s*/);
        h += `<div class="look-row"><span class="look-label">${esc(et)}</span><div class="seg">${przyciskPelnomocnika(widoczne[0], wart)}${widoczne.slice(1).map((b) => przyciskPelnomocnika(b, czytelnyTekst(b))).join('')}</div></div>`;
        continue;
      }
      const luzem = [];
      for (const b of widoczne) {
        const t = czytelnyTekst(b), k = t.indexOf(':');
        if (k > 0) h += `<div class="look-row"><span class="look-label">${esc(t.slice(0, k))}</span><div class="seg">${przyciskPelnomocnika(b, t.slice(k + 1).trim())}</div></div>`;
        else luzem.push(b);
      }
      if (luzem.length) h += `<div class="look-row"><div class="seg">${luzem.map((b) => przyciskPelnomocnika(b, czytelnyTekst(b))).join('')}</div></div>`;
    }
  }
  $('ub-lookPanel').innerHTML = h;
}
function setLookMenu(open) {
  const panel = $('ub-lookPanel');
  if (open) buildLook();
  panel.classList.toggle('open', open); panel.inert = !open; panel.setAttribute('aria-hidden', String(!open));
  $('ub-lookButton').setAttribute('aria-expanded', String(open));
}
function ustawInterfejs(dawny) {
  document.body.classList.toggle('ui-dawny', dawny); document.body.classList.toggle('ui-nowy', !dawny);
  try { localStorage.setItem(KLUCZ_UI, dawny ? 'dawny' : 'nowy'); } catch { /* bez pamięci — tylko ta sesja */ }
  previousHint = '';
  if (dawny) { setLookMenu(false); if (state.info >= 0) setInfo(state.info); }
  else { state.tool = -1; state.toolsOpen = false; state.grupa = null; rozgladanie(); }
  updateUI();
}

// ---------------------------------------------------------------------------------- panele szczegółów (bez zmyślonych liczb)
const grp = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ' ');
const demand = { names: ['Mieszkania', 'Handel', 'Przemysł'], short: ['M', 'H', 'P'], colors: ['#4f9b5c', '#4b7fc4', '#c9962e'], scopes: ['Lokalny', 'Układ Słoneczny', 'Galaktyka'], scopeShort: ['Lokalny', 'Układ', 'Galakt.'], chart: 0 };
function liczby() { try { const m = window.__budowa?.miasto; return m ? liczbyMiasta(m) : null; } catch { return null; } }
/**
 * Treść panelu. Panele odświeżają się co pół sekundy, a podmiana treści między wciśnięciem a puszczeniem myszy zgubiłaby kliknięcie,
 * więc wtedy czeka. Ta sama treść nie rusza strony.
 */
const wpisane = new Map();
let wcisniety = false;
addEventListener('pointerdown', () => { wcisniety = true; }, true);
for (const z of ['pointerup', 'pointercancel', 'blur']) addEventListener(z, () => { wcisniety = false; }, true);
function wpisz(id, html) { if (wcisniety || wpisane.get(id) === html) return; wpisane.set(id, html); $(id).innerHTML = html; }
/** Gospodarka z `__budowa.gospodarka()` (`src/game/cityBuilder/gospodarkaBudowy.js`): ludzie, praca, media, zadowolenie, popyt. */
function gospodarkaStrony() { try { return window.__budowa?.gospodarka?.() || null; } catch { return null; } }
const wiersz = (n, v, klasa = '') => `<div class="info-row"><span>${n}</span><b class="${klasa}">${v}</b></div>`;
const pasekPoziomu = (n, v) => `<div class="lvl"><span>${n}</span><i style="--v:${clamp(Math.round(v ?? 0), 0, 100)}%"></i><span>${v === null ? '—' : Math.round(v)}</span></div>`;
const moc = (kw) => `${(kw / 1000).toFixed(1).replace('.', ',')} MW`;
function opisStatku(s) {
  if (s.za === null) return 'po pierwszym domu';
  return `za ${s.za} s, ${s.przyleci ? `przywiezie ${grp(s.przyleci)}` : 'przyleci pusty'}`;
}
/** Patrycjusze (z żądaniem) i roboty. Grupa, której w mieście jeszcze nie ma, zajmuje najwyżej jeden wiersz. */
function wierszeGrup(q) {
  if (!q) return '';
  const p = q.patrycjusze, r = q.roboty, Z = p.zadanie;
  return `<div class="info-row"><span>Patrycjusze</span><b>${p.ile ? `${grp(p.ile)}, rezydencji ${grp(p.rezydencje)}` : p.przyjmuj ? `od renomy ${p.renomaOd}` : 'nie przyjmujesz'}</b></div>
    <div class="info-przyciski"><button class="small-btn" data-patrycjusze="${p.przyjmuj ? 0 : 1}" aria-pressed="${!!p.przyjmuj}">Przyjmuj patrycjuszy</button></div>
    ${Z ? `<div class="info-zadanie"><p>${esc(Z.opis)}</p><p class="info-note">Na odpowiedź zostało ${Z.za} s.</p><div class="info-przyciski">${Z.rodzaj === 'gala' ? '' : '<button class="small-btn" data-zadanie="1">Zgoda</button>'}<button class="small-btn" data-zadanie="0">Odmowa</button></div></div>` : ''}
    ${r.miejsc ? wiersz('Roboty', `${grp(r.sprawne)} z ${grp(r.miejsc)}, pracuje ${grp(r.pracuje)}`) : ''}`;
}
function renderPeople() {
  const L = liczby(), g = gospodarkaStrony();
  if (g) {
    wpisz('ub-infoPeople', `<h3>${icon('people')}Ludność</h3>
    ${wiersz('Mieszkańcy', grp(g.ludnosc))}
    ${g.wCytadeli ? wiersz('w tym w cytadeli', grp(g.wCytadeli)) : ''}
    ${g.wPrzebudowie ? wiersz('czeka na nowy dom', grp(g.wPrzebudowie)) : ''}
    ${wiersz('Wolne mieszkania', `${grp(g.wolneMieszkania)} z ${grp(g.mieszkan)}`)}
    ${wiersz('Pracuje', `${grp(g.pracujacy)}, wolnych etatów ${grp(g.wolnaPraca)}`)}
    ${wiersz('Bez pracy', grp(g.bezrobotni), g.bezrobotni > 0.1 * (g.pracujacy + g.bezrobotni) ? 'neg' : '')}
    ${wiersz('Prąd', `${moc(g.prad.zuzycie)} z ${moc(g.prad.moc)}`, g.prad.bez ? 'neg' : '')}
    ${g.prad.magazyn ? wiersz('W magazynach', `${(g.prad.magazyn.energia / 1000).toFixed(1).replace('.', ',')} z ${(g.prad.magazyn.pojemnosc / 1000).toFixed(1).replace('.', ',')} MWh`) : ''}
    ${g.prad.zMagazynow > 0 ? wiersz('Oddają teraz', moc(g.prad.zMagazynow)) : ''}
    ${g.prad.prognoza?.brak > 0 ? `<p class="info-note">${esc(g.prad.prognoza.opis)}</p>` : ''}
    ${wiersz('Woda na dobę', `${grp(g.woda.zuzycie)} z ${grp(g.woda.moc)} m³`, g.woda.bez ? 'neg' : '')}
    <div class="info-block">${pasekPoziomu('Zadowolenie', g.zadowolenie)}${pasekPoziomu('Renoma', g.renoma)}</div>
    ${wiersz('Następny statek', opisStatku(g.statek))}
    ${wierszeGrup(g.grupy)}
    <div class="info-przyciski"><button class="small-btn" data-imprezy="imprezy">Imprezy i rozrywka</button>${saPozary() ? '<button class="small-btn" data-pozary>Pożary</button>' : ''}
    <button class="small-btn" data-wartosc="1" aria-pressed="${!!window.__budowa.wartosc?.()}">Mapa wartości</button></div>
    ${L ? wiersz('Budynki, drogi', `${grp(L.budynki)}, ${L.drogiKm} km`) : ''}
    ${g.uwagi.length ? `<ul class="info-uwagi">${g.uwagi.slice(0, 4).map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}`);
    return;
  }
  wpisz('ub-infoPeople', `<h3>${icon('people')}Ludność</h3>
    <div class="info-row"><span>Mieszkańcy</span><b>—</b></div>
    <div class="info-row"><span>Budynki</span><b>${L ? grp(L.budynki) : '—'}</b></div>
    <div class="info-row"><span>Strefy</span><b>${L ? grp(L.strefy) : '—'}</b></div>
    <div class="info-row"><span>Drogi</span><b>${L ? `${L.drogiKm} km` : '—'}</b></div>
    <p class="info-note">Mieszkańcy, praca i wiek — gdy logika miasta zacznie ich liczyć.</p>`);
}
// BUDŻET z `__budowa.budzet()` (`src/game/cityBuilder/budzetBudowy.js`): konto, bilans bieżący, postęp miesiąca gry
function budzetStrony() { try { return window.__budowa?.budzet?.() || null; } catch { return null; } }
const znak = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${grp(v)}`;
const kwota = (v) => `${v < 0 ? '−' : ''}${grp(v)}`;
function renderCredits() {
  const B = budzetStrony();
  const suma = (l) => l.reduce((s, [, v]) => s + v, 0);
  const wiersze = (l) => l.map(([n, v]) => `<div class="info-row"><span>${n}</span><b>${grp(v)} kr</b></div>`).join('');
  wpisz('ub-infoCredits', `<h3>${icon('credit')}Kredyty</h3>
    <div class="info-row"><span>Stan konta</span><b>${B ? `${kwota(B.konto)} kr` : '—'}</b></div>
    <div class="info-row"><span>Przychód / mies.</span><b class="pos">${B ? `${grp(suma(B.przychod))} kr` : '—'}</b></div>
    ${B ? wiersze(B.przychod) : ''}
    <div class="info-row"><span>Koszty / mies.</span><b class="neg">${B ? `${grp(suma(B.koszty))} kr` : '—'}</b></div>
    ${B ? wiersze(B.koszty) : ''}
    <div class="info-row info-total"><span>Różnica / mies.</span><b class="${B && B.roznica < 0 ? 'neg' : 'pos'}">${B ? `${znak(B.roznica)} kr` : '—'}</b></div>
    ${B ? `<p class="info-note">Miesiąc gry: ${Math.round(B.czasMiesiaca)} / ${B.miesiacS} s czasu (pauza go zatrzymuje, 3× przyspiesza)${B.ostatni ? `; ostatni rozliczony: ${znak(B.ostatni.roznica)} kr` : ''}. Drogi płaci się przy budowie, „Cofnij” zwraca całość.</p>` : ''}
    <button class="small-btn" data-podatki="1">Podatki i ulgi</button>
    ${window.__budowa?.bank?.jest() ? '<button class="small-btn" data-bank="1">Bank i pożyczki</button>' : RODZAJE_BUDOWLI.includes('bank') ? `<div class="info-lock">${icon('lock')}<span>Pożyczki będą dostępne po zbudowaniu banku.</span></div>` : ''}`);
}
/** Pasek: kwota konta i bilans miesięczny pod nią (+ / −), panel kredytów — odświeżany, gdy otwarty. */
function odswiezKredyty() {
  const B = budzetStrony(); if (!B) return;
  const k = `${kwota(B.konto)}`, d = `${znak(B.roznica)} / mies.`;
  if ($('ub-kredyty').textContent !== k) $('ub-kredyty').textContent = k;
  const el = $('ub-creditDelta');
  if (el.textContent !== d) { el.textContent = d; el.classList.toggle('down', B.roznica < 0); el.classList.toggle('zero', B.roznica === 0); }
  if (state.info === 1) renderCredits();
  panelPodatkow?.odswiez(); panelImprez?.odswiez(); panelBanku?.odswiez(); panelPozarow?.odswiez();
  odswiezOgien();
}
/** Panele podatków (`podatki.js`), imprez (`imprezy.js`) i banku (`bank.js`) stoją w tym samym miejscu, więc otwarty jest najwyżej jeden. */
let panelPodatkow = null, panelImprez = null, panelBanku = null, panelPozarow = null;
const panele = () => [panelPodatkow, panelImprez, panelBanku, panelPozarow];
const saPozary = () => !!window.__budowa?.pozary?.widac();
/** Alarm obok zegara: widać go tylko wtedy, gdy coś się pali. */
function odswiezOgien() {
  const e = $('ub-ogien'), n = saPozary() ? window.__budowa.pozary.dane().pali.length : 0;
  if (e.hidden !== !n) e.hidden = !n;
  if (n && +e.dataset.ile !== n) { e.dataset.ile = n; e.innerHTML = `${icon('fire')}<b>Pożar${n > 1 ? `y: ${n}` : ''}</b>`; }
}
const panelOtwarty = () => panele().some((p) => p?.otwarty());
function zamknijPanele() { for (const p of panele()) if (p?.otwarty()) p.otworz(false); }
function otworzPanel(panel, zakladka) { if (state.info >= 0) setInfo(-1); zamknijPanele(); panel.otworz(true, zakladka); renderBudynek(); }
/** Pasek: ludność i słupki popytu, otwarty panel szczegółów i karta budynku. */
function odswiezLudzi() {
  const g = gospodarkaStrony(); if (!g) return;
  const t = grp(g.ludnosc);
  if ($('ub-ludnosc').textContent !== t) $('ub-ludnosc').textContent = t;
  [...$('ub-meters').children].forEach((m, i) => m.style.setProperty('--value', `${Math.round(100 * [g.popyt.mieszkania, g.popyt.handel, g.popyt.przemysl][i])}%`));
  if (state.info === 0) renderPeople(); else if (state.info === 2) renderDemand();
  renderBudynek();
}
const czasT = (s) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
const MIEJSCA = { mieszkaniowa: 'dom', handlowa: 'sklepy', przemyslowa: 'zakład', biurowa: 'biura', cytadela: 'cytadela' };
/** Karta klikniętego auta: kto jedzie, skąd, dokąd, po co i ile zostało. */
function kartaAgenta(o) {
  const miejsce = (b) => (b ? esc(b.nazwa || MIEJSCA[b.typ] || b.typ) : '—');
  return `<h3>${icon('people')}${esc(o.kto)}</h3>
    ${o.robi ? `<p class="info-note">${esc(o.robi)}.</p>` : ''}
    ${o.razem?.length ? `<p class="info-note">${o.osob > 4 ? `Jedzie ${grp(o.osob)} osób.` : `Razem z: ${esc(o.razem.join(', '))}.`}</p>` : ''}
    ${o.jak === 'placem' ? wiersz('Gdzie', `${miejsce(o.skad)}, plac`) : `${wiersz('Skąd', miejsce(o.skad))}${wiersz('Dokąd', miejsce(o.dokad))}${wiersz('Po co', esc(o.poCo))}`}
    ${o.jak === 'placem' ? '' : o.naMiejscu ? wiersz('Stan', 'pracuje na miejscu') : `${wiersz('W drodze', czasT(o.jedzie))}${wiersz('Zostało', czasT(o.zostalo))}`}
    ${o.jak === 'jedzie' && !o.naMiejscu ? wiersz('Spóźnienie przez ruch', o.spoznienie < 5 ? 'brak' : czasT(o.spoznienie), o.spoznienie < 5 ? '' : 'neg') : ''}`;
}
/** Karta klikniętego budynku: ludzie, media, zadowolenie z powodami i czego brakuje strefie do następnego poziomu. */
function renderBudynek() {
  const el = $('ub-budynek'), wolne = state.info < 0 && !panelOtwarty(), a = wolne ? window.__budowa?.agent?.() : null, b = wolne && !a ? window.__budowa?.budynek?.() : null, on = !!(a || b);
  if (a) wpisz('ub-budynek', kartaAgenta(a));
  else if (on) {
    const S = b.strefa, tak = (v) => (v ? 'jest' : 'brak');
    wpisz('ub-budynek', `<h3>${icon(b.typ === 'mieszkaniowa' ? 'house' : b.typ === 'handlowa' ? 'shop' : b.typ === 'przemyslowa' ? 'factory' : 'office')}${esc(b.nazwa)}</h3>${b.czeka ? '<p class="info-note">Budynek dopiero się wprowadza.</p>' : `
      ${b.mieszkan ? wiersz('Mieszkańcy', `${grp(b.mieszkancy)} z ${grp(b.mieszkan)}`) : ''}
      ${b.etaty ? wiersz('Pracownicy', `${grp(b.pracuje)} z ${grp(b.etaty)}`) : ''}
      ${wiersz('Prąd', tak(b.prad), b.prad ? '' : 'neg')}${wiersz('Woda', tak(b.woda), b.woda ? '' : 'neg')}
      ${b.zadowolenie === null ? '' : `<div class="info-block">${pasekPoziomu('Zadowolenie', b.zadowolenie)}</div>`}
      ${b.punkty.filter((p) => p.pkt).map((p) => wiersz(esc(p.opis), `${p.pkt > 0 ? '+' : '−'}${Math.abs(Math.round(p.pkt))}`, p.pkt > 0 ? 'pos' : 'neg')).join('')}
      ${b.miejsce ? wiersz('Wartość miejsca', b.miejsce.wartosc) : ''}
      ${b.uwagi.length ? `<ul class="info-uwagi">${b.uwagi.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}
      ${BUDOWLE[b.rodzaj]?.rola === 'rozrywka' ? `<button class="small-btn" data-imprezy="${b.rodzaj.startsWith('stadion') ? 'imprezy' : 'miejsca'}">Imprezy i rozrywka</button>` : ''}${b.rodzaj === 'straz-pozarna' && saPozary() ? '<button class="small-btn" data-pozary>Pożary w mieście</button>' : ''}
      ${S ? `<div class="info-row info-total"><span>Strefa</span><b>poziom ${S.poziom} z ${S.sufit}</b></div>${S.poziom >= S.sufit ? '<p class="info-note">Wyższy poziom daje szersza droga.</p>' : S.braki.length ? `<p class="info-note">Do poziomu ${S.poziom + 1} brakuje:</p><ul class="info-uwagi">${S.braki.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : `<p class="info-note">Warunki poziomu ${S.poziom + 1} spełnione, dzielnica czeka na przebudowę.</p>`}` : ''}`}`);
  }
  if (el.classList.contains('open') === on) return;
  el.classList.toggle('open', on); el.inert = !on; el.setAttribute('aria-hidden', String(!on));
}
function ringChart(wartosci) {
  const cx = 75, cy = 75, radii = [25, 41, 57], gap = 5, pt = (r, a) => { const t = a * Math.PI / 180; return `${(cx + r * Math.sin(t)).toFixed(2)} ${(cy - r * Math.cos(t)).toFixed(2)}`; };
  let s = '<svg viewBox="0 0 150 150" width="150" height="150" role="img" aria-label="Popyt: trzy pierścienie od środka — lokalny, Układ Słoneczny, galaktyka">';
  for (let k = 0; k < 3; k++) {
    const a0 = k * 120 + gap, a1 = (k + 1) * 120 - gap;
    for (let j = 0; j < 3; j++) s += `<path class="ring-track" d="M${pt(radii[j], a0)}A${radii[j]} ${radii[j]} 0 0 1 ${pt(radii[j], a1)}" stroke-width="11"/>`;
    if (wartosci) s += `<path class="ring-fill" pathLength="100" d="M${pt(radii[0], a0)}A${radii[0]} ${radii[0]} 0 0 1 ${pt(radii[0], a1)}" stroke="${demand.colors[k]}" stroke-width="11" style="--o:${100 - Math.round(100 * wartosci[k])}"/>`;
    const t = (k * 120 + 60) * Math.PI / 180; s += `<text class="ring-letter" x="${(cx + 70 * Math.sin(t)).toFixed(1)}" y="${(cy - 70 * Math.cos(t)).toFixed(1)}">${demand.short[k]}</text>`;
  }
  return `${s}<circle cx="75" cy="75" r="5" fill="#86682d"/><circle cx="75" cy="75" r="9.5" fill="none" stroke="#86682d" stroke-width=".8"/></svg>`;
}
function barChart(wartosci) {
  return `<div class="gbars">${demand.names.map((n, k) => `<div class="gbar-group"><div class="gbar-set">${[0, 1, 2].map((j) => `<i style="--h:${j || !wartosci ? 0 : Math.round(100 * wartosci[k])}%;--c:${demand.colors[k]};opacity:${[1, 0.68, 0.4][j]}"></i>`).join('')}</div><span>${n}</span></div>`).join('')}</div>`;
}
function renderDemand() {
  const d = demand, g = gospodarkaStrony(), w = g && [g.popyt.mieszkania, g.popyt.handel, g.popyt.przemysl];
  wpisz('ub-infoDemand', `<h3>${icon('demand')}Popyt<div class="seg" role="group" aria-label="Rodzaj wykresu"><button data-chart="0" aria-pressed="${d.chart === 0}">Koło</button><button data-chart="1" aria-pressed="${d.chart === 1}">Słupki</button></div></h3>
    <div class="chart-wrap">${d.chart === 0 ? ringChart(w) : barChart(w)}
      <table class="dem-table"><tr><th></th>${d.scopeShort.map((n) => `<th>${n}</th>`).join('')}</tr>
      ${d.names.map((n, k) => `<tr><td><span class="dot" style="--c:${d.colors[k]}"></span>${n}</td><td>${w ? `${Math.round(100 * w[k])}%` : '—'}</td><td>—</td><td>—</td></tr>`).join('')}</table></div>
    <p class="info-note">${d.chart === 0 ? 'Pierścienie od środka: popyt lokalny, Układ Słoneczny, galaktyka.' : 'W każdej grupie od lewej: popyt lokalny, Układ Słoneczny, galaktyka.'} Handel z Układem i galaktyką dojdzie później.</p>`);
}
const infoPanels = () => [$('ub-infoPeople'), $('ub-infoCredits'), $('ub-infoDemand')];
function placeInfo() {
  const bar = $('ub-bar'), br = bar.getBoundingClientRect(), tray = $('ub-tray');
  const lift = tray.classList.contains('open') ? (parseFloat(tray.style.height) || tray.offsetHeight) + 8 : 0;
  bar.style.setProperty('--lift', `${lift}px`);
  if (state.info < 0) return;
  const el = infoPanels()[state.info], right = el.classList.contains('right'), w = el.offsetWidth, h = el.offsetHeight;
  const btn = bar.querySelector(`[data-info="${state.info}"]`);
  let shift = right ? 0 : Math.max(0, btn.offsetLeft - 6);
  const bottom = br.top - 8 - lift, top = bottom - h;
  for (const id of ['ub-compass', 'ub-view']) {
    const o = $(id).getBoundingClientRect(); if (o.bottom <= top || o.top >= bottom) continue;
    if (right) { const r = br.right - shift; if (o.left < r && o.right > r - w) shift = Math.ceil(br.right - o.left + 8); }
    else { const l = br.left + shift; if (o.right > l && o.left < l + w) shift = Math.ceil(o.right - br.left + 8); }
  }
  el.style.setProperty('--shift', `${shift}px`);
}
function setInfo(i) {
  state.info = i === state.info ? -1 : i;
  if (state.info >= 0) zamknijPanele();
  if (state.info === 0) renderPeople(); else if (state.info === 1) renderCredits(); else if (state.info === 2) renderDemand();
  infoPanels().forEach((el, j) => { const on = j === state.info; el.classList.toggle('open', on); el.inert = !on; el.setAttribute('aria-hidden', String(!on)); });
  document.querySelectorAll('#ub-bar [data-info]').forEach((b) => b.setAttribute('aria-expanded', String(+b.dataset.info === state.info)));
  $('ub-dock').classList.toggle('info-open', state.info >= 0);
  placeInfo(); renderBudynek();
}

// ---------------------------------------------------------------------------------- dymki
function hideTip() { $('ub-tip').classList.remove('open'); }
function showTip(el) {
  const tip = $('ub-tip'); if (!el || !el.closest('#ui-budowy') || el.disabled || el.closest('[inert]')) { hideTip(); return; }
  tip.replaceChildren(document.createTextNode(el.dataset.tip));
  if (el.dataset.key) { const k = document.createElement('kbd'); k.textContent = el.dataset.key; tip.append(k); }
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = `${clamp(r.left + (r.width - t.width) / 2, 7, innerWidth - t.width - 7)}px`;
  tip.style.top = `${r.top >= t.height + 12 ? r.top - t.height - 7 : r.bottom + 7}px`; tip.classList.add('open');
}

// ---------------------------------------------------------------------------------- kompas i skala z prawdziwej kamery
const SKALE = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
let ostatniKompas = '';
function kompas() {
  const k = window.__budowa?.kompas?.(); if (!k || !Number.isFinite(k.kurs) || !(k.skala > 0)) return;
  // kurs = kierunek świata u góry ekranu (π/2 — północ u góry); igła obraca się o (kurs − π/2) zgodnie z zegarem
  const deg = ((k.kurs - Math.PI / 2) * 180 / Math.PI);
  let m = SKALE[0]; for (const s of SKALE) if (s * k.skala <= 120) m = s;
  const klucz = `${deg.toFixed(1)}|${m}|${(m * k.skala).toFixed(0)}`; if (klucz === ostatniKompas) return; ostatniKompas = klucz;
  $('ub-needle').style.transform = `rotate(${deg.toFixed(2)}deg)`;
  $('ub-scaleText').textContent = m >= 1000 ? `${m / 1000} km` : `${m} m`;
  $('ub-scaleLine').style.width = `${Math.max(8, Math.round(m * k.skala))}px`;
}

// ---------------------------------------------------------------------------------- start
function start() {
  const root = document.createElement('div'); root.id = 'ui-budowy'; root.innerHTML = HTML;
  document.body.append(root);
  let dawny = false; try { dawny = localStorage.getItem(KLUCZ_UI) === 'dawny'; } catch { /* bez pamięci */ }
  document.body.classList.toggle('ui-dawny', dawny); document.body.classList.toggle('ui-nowy', !dawny);
  makeUI(root);
  const zPodatkow = (n) => (...a) => window.__budowa?.podatki?.[n](...a);
  panelPodatkow = utworzPanelPodatkow($('ub-bar'), { dane: zPodatkow('dane'), prognoza: zPodatkow('prognoza'), zatwierdz: zPodatkow('zatwierdz'), danina: zPodatkow('danina') });
  const zBanku = (n) => (...a) => window.__budowa?.bank?.[n](...a);
  panelBanku = utworzPanelBanku($('ub-bar'), { dane: zBanku('dane'), wez: zBanku('wez'), splac: zBanku('splac') });
  const zRozrywki = (n) => (...a) => window.__budowa?.rozrywka?.[n](...a);
  panelImprez = utworzPanelImprez($('ub-bar'), Object.fromEntries(['dane', 'prognoza', 'przeszkoda', 'zamow', 'odwolaj', 'cena', 'limit'].map((n) => [n, zRozrywki(n)])));

  const zPozarow = (n) => (...a) => window.__budowa?.pozary?.[n](...a);
  const pozary = utworzPanelPozarow($('ub-bar'), { dane: zPozarow('dane'), ustaw: zPozarow('ustaw'), pokaz: zPozarow('pokaz') });
  panelPozarow = { otworz: pozary.otworz, odswiez: pozary.odswiez, otwarty: () => pozary.otwarty };   // ten panel podaje `otwarty` jako pole, reszta jako funkcję

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled || b.closest('[inert]')) return;
    const d = b.dataset; hideTip(); b.blur();
    if ('podatki' in d) otworzPanel(panelPodatkow);
    else if ('bank' in d) otworzPanel(panelBanku);
    else if ('imprezy' in d) otworzPanel(panelImprez, d.imprezy);
    else if ('pozary' in d) otworzPanel(panelPozarow);
    else if ('wartosc' in d) { const H = window.__budowa; H.wartosc(!H.wartosc()); renderPeople(); }
    else if ('patrycjusze' in d) { window.__budowa.patrycjusze.przyjmuj(d.patrycjusze === '1'); renderPeople(); }
    else if ('zadanie' in d) { window.__budowa.patrycjusze.odpowiedz(d.zadanie === '1'); renderPeople(); }
    else if ('info' in d) setInfo(+d.info);
    else if ('chart' in d) { demand.chart = +d.chart; renderDemand(); placeInfo(); }
    else if ('tool' in d) selectTool(+d.tool);
    else if ('cofnij' in d) klik('#n-cofnij');
    else if ('back' in d) back(true);
    else if ('road' in d) chooseRoad(+d.road);
    else if ('shape' in d) { state.ksztalt = d.shape; klik(`[data-ksztalt="${d.shape}"]`); updateUI(); }
    else if ('ring' in d) { klik(`[data-rondo="${d.ring}"]`); updateUI(); }
    else if ('zone' in d) { state.zone = +d.zone; klik(`[data-strefa="${ZONES[state.zone][0]}"]`); updateUI(); }
    else if ('bud' in d) { klik(`[data-budowla="${d.bud}"]`); updateUI(); }
    else if ('grupa' in d) chooseGroup(d.grupa);
    else if ('view' in d) klik(d.view);
    else if ('proxy' in d) {
      const cel = lookProxies[+d.proxy];
      klik(cel);
      if (cel?.id === 'w-zachod') setLookMenu(false);
      else setTimeout(buildLook, 30);
    }
    else if ('ui' in d) ustawInterfejs(d.ui === '1');
    else if (b.id === 'ub-powrot') ustawInterfejs(false);
    else if (b.id === 'ub-lookButton') setLookMenu($('ub-lookPanel').inert);
    else if ('close' in d) zamknijMenu();
    else if (b.id === 'ub-roadChip') back();
    else if (b.id === 'ub-lower') klik('#p-nizej');
    else if (b.id === 'ub-raise') klik('#p-wyzej');
    else if (b.id === 'ub-snap') klik('#n-siatka');
    else if (b.id === 'ub-upgrade') { if (narzedzieStrony() === 'klasa') klik(`[data-ksztalt="${ksztaltStrony()}"]`); else klik('#n-klasa'); updateUI(); }
  });
  document.addEventListener('pointerover', (e) => showTip(e.target.closest?.('[data-tip]')));
  document.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-tip]') !== e.relatedTarget?.closest?.('[data-tip]')) hideTip(); });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('#ub-appearance')) setLookMenu(false);
    if (state.info >= 0 && !e.target.closest?.('#ub-bar .info,[data-info],#ub-appearance')) setInfo(-1);
  }, true);
  // klawisze: 1–5 kategorie, w otwartym menu cyfra wybiera pozycję, B — buldożer, Esc — krok wstecz (strona obsługuje swoje: M / N, P, K, Q / E, Home,
  // Ctrl + Z, Esc)
  window.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('ui-nowy') || document.body.classList.contains('tryb-orbita') || document.body.classList.contains('tryb-lot')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input,textarea,select')) return;
    if (e.code === 'Escape') {
      if (!$('ub-lookPanel').inert) { setLookMenu(false); e.stopImmediatePropagation(); return; }
      if (panelOtwarty()) { zamknijPanele(); e.stopImmediatePropagation(); return; }
      if (state.info >= 0) { setInfo(-1); e.stopImmediatePropagation(); return; }
      if (state.tool >= 0) back();
      return;
    }
    if (e.code === 'KeyB' && !e.repeat) { e.preventDefault(); hideTip(); selectTool(TOOL_DOZER); return; }
    const m = /^Digit([1-9])$/.exec(e.code);
    if (!m || e.repeat) return;
    e.preventDefault(); hideTip();
    if (currentPage?.querySelector('[data-poz]')) currentPage.querySelector(`[data-poz="${m[1]}"]`)?.click();
    else if (+m[1] <= categories.length) selectTool(+m[1] - 1);
  }, true);

  // lustro dawnego panelu i paska: każda zmiana klas, tekstów, disabled, display
  let zaplanowane = false;
  const odswiez = () => { if (zaplanowane) return; zaplanowane = true; setTimeout(() => { zaplanowane = false; try { updateUI(); } catch (e) { console.warn('[pasek budowy]', e); } }, 0); };
  const obs = new MutationObserver(odswiez);
  for (const id of ['panel', 'pasek', 'panel-start']) { const el = $(id); if (el) obs.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'style'] }); }
  new ResizeObserver(() => placeInfo()).observe($('ub-tray'));
  addEventListener('resize', () => { placeInfo(); measureTray(); });

  updateUI();
  // gotowa strona: bez narzędzia (przeciąganie przesuwa mapę, jak w makiecie), kompas co 1/8 s
  const czekaj = setInterval(() => {
    const hak = window.__budowa; if (!hak) return;
    if (hak.error) { clearInterval(czekaj); return; }
    if (!hak.ready) return;
    clearInterval(czekaj);
    state.gotowa = true;
    if (document.body.classList.contains('ui-nowy')) { state.tool = -1; state.toolsOpen = false; rozgladanie(); }
    updateUI();
    setInterval(() => { try { kompas(); } catch { /* bez kompasu */ } }, 125);
    setInterval(() => { try { odswiezZegar(); } catch { /* strona bez zegara */ } }, 500);
    setInterval(() => { try { odswiezKredyty(); } catch { /* bez budżetu */ } }, 500);
    const ludzie = () => { try { odswiezLudzi(); } catch (e) { console.warn('[pasek budowy]', e); } };
    setInterval(ludzie, 500);
    window.addEventListener('budowa:budynek', ludzie);
  }, 100);
}

try { start(); } catch (e) { console.warn('[pasek budowy] nie wystartował — zostaje dawny panel:', e); document.body.classList.remove('ui-nowy', 'ui-dawny'); }
