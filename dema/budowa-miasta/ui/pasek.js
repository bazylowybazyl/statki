// PASEK BUDOWY — interfejs z makiety `.tmp/ui-budowy/ui-v2.html` (zaakceptowany wygląd i zachowanie) na prawdziwej stronie
// budowy miasta. To „skóra” na dawnym panelu: narzędzia i przełączniki wołają `.click()` ISTNIEJĄCYCH przycisków `#panel`
// (`[data-klasa]`, `[data-ksztalt]`, `[data-rondo]`, `[data-strefa]`, `#n-…`, `#p-…`, `#w-…`), a ich stan (klasa `.wl`,
// tekst, `disabled`, `display`) czyta z DOM przez MutationObserver — `budowa-miasta.js` działa bit w bit jak przed paskiem.
// Podpowiedź i komunikat — lustro `#podpowiedz` / `#stan`; etykieta długości przy kursorze to dawny `#dlugosc`.
// Panel „Wygląd” buduje się GENERYCZNIE z grup „Wzrost zabudowy” i „Widok” dawnego panelu oraz `#w-start` — przycisk
// dopisany tam jutro pojawi się sam. Przełącznik „Interfejs: nowy / dawny (panel)” zapamiętany w localStorage.
// Kompas i skala — z `__budowa.kompas()` (kurs widoku i px/m). Błąd tego modułu nie zatrzymuje strony (try / catch).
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
const categories = ['Drogi', 'Strefy', 'Budowle', 'Buldożer', 'Cofnij'], categoryIcons = ['roads', 'zones', 'build', 'dozer', 'undo'];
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
<symbol id="ub-i-left" viewBox="0 0 24 24"><path d="m7 4-4 4 5 3M3 8c5-4 16-2 17 4 1 4-3 7-8 7"/></symbol>
<symbol id="ub-i-right" viewBox="0 0 24 24"><path d="m17 4 4 4-5 3m5-3C16 4 5 6 4 12c-1 4 3 7 8 7"/></symbol>
<symbol id="ub-i-home" viewBox="0 0 24 24"><path d="m2 20 10-4 10 4M6 17v-6l4-2v6m0 0V6l3-4 2 5v9m2 1v-6l3 2v5"/></symbol>
<symbol id="ub-i-house" viewBox="0 0 24 24"><path d="m2 11 10-8 10 8M5 9v12h14V9M10 21v-6h4v6"/></symbol>
<symbol id="ub-i-shop" viewBox="0 0 24 24"><path d="M3 11 5 4h14l2 7M3 11q2 4 4 0 2 4 5 0 3 4 5 0 2 4 4 0M5 14v7h14v-7M9 21v-5h5v5"/></symbol>
<symbol id="ub-i-factory" viewBox="0 0 24 24"><path d="M2 21V11l7-4v5l6-4v5h2l1-10h3l1 18ZM6 16v2m5-2v2m5-2v2"/></symbol>
<symbol id="ub-i-office" viewBox="0 0 24 24"><path d="M4 21h16M6 21V5l11-3v19M9 8h1m3-1h1m-5 5h1m3-1h1m-5 5h1m3-1h1"/></symbol>
<symbol id="ub-i-erase" viewBox="0 0 24 24"><path d="m3 14 9-10 9 8-9 9H9Zm5-5 9 8m-5 4h10"/></symbol>
<symbol id="ub-i-power" viewBox="0 0 24 24"><path d="m13 2-9 12h7l-1 8 10-13h-7Z"/></symbol>
<symbol id="ub-i-store" viewBox="0 0 24 24"><path d="M3 21V8l9-5 9 5v13ZM7 21V11h10v10M7 14h10M7 17h10"/></symbol>
</defs></svg>`;

const HTML = `${SVG_DEFS}
<header id="ub-status" class="dark" aria-label="Terra Nova">
  <div class="identity">
    <svg viewBox="0 0 38 40" fill="none" aria-hidden="true"><path d="m19 2 16 9v18l-16 9-16-9V11Z" stroke="currentColor"/><path d="m9 27 10-19 10 19-10-5Z" fill="currentColor"/><path d="m19 13 1 8 5 3Z" fill="#33413b"/><path d="m12 30 7-3 7 3" stroke="currentColor"/></svg>
    <span class="wordmark">TERRA<br>NOVA</span>
  </div>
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
    <div id="ub-buildingPanel" class="tray-page" inert><div class="tray-head"></div><div id="ub-buildings" class="building-grid"></div></div>
  </section>
  <div id="ub-bar" class="dark">
    <button class="stat" data-info="0" aria-expanded="false" aria-controls="ub-infoPeople">${icon('people')}<span class="stat-label">Ludność</span><strong id="ub-ludnosc">—</strong></button>
    <button class="stat three" data-info="1" aria-expanded="false" aria-controls="ub-infoCredits">${icon('credit')}<span class="stat-label">Kredyty</span><strong id="ub-kredyty">—</strong><em id="ub-creditDelta" class="stat-delta zero">— / mies.</em></button>
    <nav id="ub-toolbar" aria-label="Narzędzia budowy"></nav>
    <button class="demand" data-info="2" aria-expanded="false" aria-controls="ub-infoDemand" aria-label="Popyt"><span class="meters" id="ub-meters"></span></button>
    <section id="ub-infoPeople" class="info" aria-label="Ludność — szczegóły" aria-hidden="true" inert></section>
    <section id="ub-infoCredits" class="info" aria-label="Kredyty — szczegóły" aria-hidden="true" inert></section>
    <section id="ub-infoDemand" class="info right" aria-label="Popyt — szczegóły" aria-hidden="true" inert></section>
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
const state = { tool: -1, toolsOpen: false, road: 1, zone: 0, info: -1, gotowa: false };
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
const nocStrony = () => (stary('#w-pora')?.textContent || '').trim() === 'Dzień';

function pressed(el, v) { el?.setAttribute('aria-pressed', String(!!v)); }
/** Ikona budowli osobnej w tacy (rola z katalogu strony nie jest tu znana — po rodzaju). */
const IKONY_BUDOWLI = { 'stacja-mediow': 'power', elektrownia: 'power', magazyn: 'store', komisariat: 'office', 'straz-pozarna': 'factory', szpital: 'house' };
/**
 * Taca „Budowle”: przyciski budowli osobnych z dawnego panelu (`#g-budowle [data-budowla]` — strona tworzy je z katalogu
 * `BUDOWLE`); przed nimi — napis „wczytywanie”. Klik paska klika przycisk strony (jak strefy).
 */
function budujBudowle() {
  const el = $('ub-buildings'); if (!el) return;
  const stare = [...(document.querySelectorAll('#g-budowle [data-budowla]') || [])];
  if (!stare.length) { el.innerHTML = '<button class="building" disabled>Budowle — wczytywanie…</button>'; el.classList.remove('pelna'); return; }
  el.classList.add('pelna');
  el.innerHTML = stare.map((b) => {
    const r = b.dataset.budowla, kw = (/([\d ]+) kr,/.exec(b.title) || [])[1];
    return `<button class="building aktywna" data-bud="${esc(r)}" data-tip="${esc(b.title)}"><span class="building-icon">${icon(IKONY_BUDOWLI[r] || 'build')}</span><span class="building-txt">${esc(b.textContent.trim())}${kw ? `<small>${esc(kw.trim())} kr</small>` : ''}</span></button>`;
  }).join('');
}
function makeUI(root) {
  $('ub-toolbar').innerHTML = categories.map((n, i) => (i === 3 ? '<span class="toolbar-rule"></span>' : '') +
    `<button class="tool" data-tool="${i}" data-tip="${n}" data-key="${i + 1}" aria-keyshortcuts="${i + 1}">${icon(categoryIcons[i])}<span>${n}</span><kbd>${i + 1}</kbd></button>`).join('');
  for (const [i, t] of roadTypes.entries()) {
    const b = document.createElement('button'); b.className = 'road-card'; b.dataset.road = i; b.dataset.tip = t.tip;
    if (!t.klasa) b.setAttribute('aria-disabled', 'true');
    b.append(roadArt(i), document.createTextNode(t.name));
    if (!t.klasa) b.insertAdjacentHTML('beforeend', '<span class="soon">wkrótce</span>');
    $('ub-classes').append(b);
  }
  $('ub-shapes').innerHTML = SHAPES.map(([k, n, ic]) => `<button data-shape="${k}">${icon(ic)}${n}</button>`).join('');
  $('ub-rings').innerHTML = RINGS.map(([k, n, ic]) => `<button data-ring="${k}" data-tip="${esc(stary(`[data-rondo="${k}"]`)?.title || n)}">${icon(ic)}${n}</button>`).join('');
  for (const [id, i] of [['ub-zonePanel', 1], ['ub-buildingPanel', 2]]) {
    $(id).querySelector('.tray-head').innerHTML = `${icon(categoryIcons[i])}<h1>${categories[i]}</h1><span class="head-rule"></span><button class="close" data-close data-tip="Zamknij tacę" data-key="Esc" aria-label="Zamknij tacę"><kbd>Esc</kbd>${icon('close')}</button>`;
  }
  $('ub-zones').innerHTML = ZONES.map(([k, n, c, ic], i) => `<button class="zone" data-zone="${i}" style="--zone:${c}" data-tip="${esc(stary(`[data-strefa="${k}"]`)?.title || n)}"><span class="zone-icon">${icon(ic)}</span>${n}</button>`).join('');
  budujBudowle();
  $('ub-view').innerHTML = [['camera', 'Kamera: swobodna 3D / gry', 'K', '#w-kamera'], ['sun', 'Dzień / Noc', 'P', '#w-pora'], ['left', 'Obrót w lewo', 'Q', '#w-obrot-l'], ['right', 'Obrót w prawo', 'E', '#w-obrot-p'], ['home', 'Cytadela', 'Home', '#w-cytadela']]
    .map(([ic, label, key, sel], i) => `<button id="ub-v${i}" class="view-btn dark" data-view="${sel}" data-tip="${label}" aria-label="${label} (${key})" data-key="${key}">${icon(ic)}<kbd>${key}</kbd></button>`).join('');
  $('ub-hint').innerHTML = Array.from({ length: 2 }, () => '<div class="hint-copy"><i class="hint-dot"></i><span class="hint-body"><span class="hint-text"></span><span class="hint-msg"></span></span><span class="readout"></span></div>').join('');
  $('ub-meters').innerHTML = [['M', '#8fcb95', 'mieszkania'], ['H', '#89ade0', 'handel'], ['P', '#dfba73', 'przemysł']]
    .map(([s, c, n]) => `<span class="meter" style="--value:0%;--color:${c}" data-tip="Popyt lokalny na ${n}: — (etap 3)"><i></i><b>${s}</b></span>`).join('');
  root.classList.toggle('noc', nocStrony());
}

// ---------------------------------------------------------------------------------- podpowiedź (lustro #podpowiedz / #stan)
let previousHint = '', hintIndex = 0;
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
  if (state.tool === 2) return stary('#g-budowle button.wl')?.textContent.trim() || 'Budowle';
  if (state.tool === 3) return 'Buldożer';
  return wl('#w-kamera') ? 'Kamera swobodna 3D' : 'Kamera gry';
}
function hint() {
  let msg;
  if (state.tool === 0 && !state.toolsOpen) msg = 'Wybierz rodzaj drogi.';
  else if (state.tool === 2) msg = narzedzieStrony() === 'budowla' ? (stary('#podpowiedz')?.textContent || '').trim() : 'Wybierz budowlę — usługi i media stawiasz frontem do drogi.';
  else if (state.tool === -1) msg = (stary('#podpowiedz')?.textContent || '').trim() || 'Wybierz narzędzie budowy lub przesuń mapę.';
  else msg = (stary('#podpowiedz')?.textContent || '').trim();
  const stanEl = stary('#stan'), kom = (stanEl?.textContent || '').trim(), blad = !!stanEl?.querySelector('.blad');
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
function syncTray() {
  const tray = $('ub-tray'), open = state.tool >= 0 && state.tool <= 2;
  const next = open ? $(state.tool === 0 ? (state.toolsOpen ? 'ub-roadTools' : 'ub-roadList') : state.tool === 1 ? 'ub-zonePanel' : 'ub-buildingPanel') : null;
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
  if (next) { tray.setAttribute('aria-label', usingRoad() ? 'Narzędzia drogi' : categories[state.tool]); measureTray(); }
  else { tray.style.height = '0px'; if (old) tray.style.width = `${Math.round(old.offsetWidth * 0.85)}px`; }
  if (moveFocus) {
    const target = next === null ? document.querySelector(`#ui-budowy [data-tool="${old.id === 'ub-zonePanel' ? 1 : old.id === 'ub-buildingPanel' ? 2 : 0}"]`)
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
  if (n === 'buldozer') state.tool = 3;
  else if (n === 'droga' || n === 'klasa' || n === 'rondo') { state.tool = 0; state.toolsOpen = true; }
  else if (n === 'strefa') state.tool = 1;
  else if (n === 'budowla') state.tool = 2;
  else if (n === 'widok') {
    if (state.tool === 1 || state.tool === 3 || (usingRoad() && wl('#w-zachod'))) state.tool = -1;
    else if (usingRoad()) state.toolsOpen = false;
  }
}
function updateUI() {
  const root = $('ui-budowy');
  uzgodnij();
  root.querySelectorAll('[data-tool]').forEach((b) => {
    const i = +b.dataset.tool; if (i < 4) pressed(b, state.tool === i);
    if (i < 3) { b.setAttribute('aria-expanded', String(state.tool === i)); b.setAttribute('aria-controls', 'ub-tray'); }
  });
  root.querySelectorAll('[data-road]').forEach((b) => pressed(b, +b.dataset.road === state.road));
  const n = narzedzieStrony();
  root.querySelectorAll('[data-shape]').forEach((b) => pressed(b, n === 'droga' && b.dataset.shape === ksztaltStrony()));
  root.querySelectorAll('[data-ring]').forEach((b) => pressed(b, n === 'rondo' && wl(`[data-rondo="${b.dataset.ring}"]`)));
  root.querySelectorAll('[data-zone]').forEach((b) => pressed(b, +b.dataset.zone === state.zone));
  if (!root.querySelector('[data-bud]')) budujBudowle();
  root.querySelectorAll('[data-bud]').forEach((b) => pressed(b, wl(`[data-budowla="${b.dataset.bud}"]`)));
  pressed($('ub-snap'), wl('#n-siatka')); pressed($('ub-upgrade'), n === 'klasa');
  pressed($('ub-v0'), wl('#w-kamera'));
  const noc = nocStrony(); pressed($('ub-v1'), noc); root.classList.toggle('noc', noc);
  $('ub-v1').querySelector('use').setAttribute('href', noc ? '#ub-i-moon' : '#ub-i-sun');
  const lv = poziomStrony(); $('ub-levelName').textContent = lv.nazwa; $('ub-levelMeters').textContent = lv.metry;
  $('ub-lower').disabled = !!stary('#p-nizej')?.disabled; $('ub-raise').disabled = !!stary('#p-wyzej')?.disabled;
  const L = liczby(), cof = root.querySelector('[data-tool="4"]'); if (cof) cof.disabled = !!L && !L.historia;
  syncTray(); hint();
  if (!$('ub-lookPanel').inert) buildLook();
}

// ---------------------------------------------------------------------------------- polecenia paska → przyciski strony
function rozgladanie() { if (narzedzieStrony() !== 'widok') klik('#w-przesun'); }
function selectTool(i) {
  if (i === 4) { klik('#n-cofnij'); return; }
  const was = state.tool;
  state.tool = was === i ? -1 : i; state.toolsOpen = false;
  if (state.tool === 1) klik(`[data-strefa="${ZONES[state.zone][0]}"]`);
  else if (state.tool === 3) klik('#n-buldozer');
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
function back() {
  if (usingRoad()) state.toolsOpen = false; else state.tool = -1;
  rozgladanie(); updateUI();
}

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
  else { state.tool = -1; state.toolsOpen = false; rozgladanie(); }
  updateUI();
}

// ---------------------------------------------------------------------------------- panele szczegółów (bez zmyślonych liczb)
const grp = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ' ');
const demand = { names: ['Mieszkania', 'Handel', 'Przemysł'], short: ['M', 'H', 'P'], colors: ['#4f9b5c', '#4b7fc4', '#c9962e'], scopes: ['Lokalny', 'Układ Słoneczny', 'Galaktyka'], scopeShort: ['Lokalny', 'Układ', 'Galakt.'], chart: 0 };
function liczby() { try { const m = window.__budowa?.miasto; return m ? liczbyMiasta(m) : null; } catch { return null; } }
function renderPeople() {
  const L = liczby();
  $('ub-infoPeople').innerHTML = `<h3>${icon('people')}Ludność</h3>
    <div class="info-row"><span>Mieszkańcy</span><b>—</b></div>
    <div class="info-row"><span>Budynki</span><b>${L ? grp(L.budynki) : '—'}</b></div>
    <div class="info-row"><span>Strefy</span><b>${L ? grp(L.strefy) : '—'}</b></div>
    <div class="info-row"><span>Drogi</span><b>${L ? `${L.drogiKm} km` : '—'}</b></div>
    <p class="info-note">Mieszkańcy, praca i wiek — gdy logika miasta zacznie ich liczyć.</p>`;
}
// BUDŻET z `__budowa.budzet()` (`src/game/cityBuilder/budzetBudowy.js`): konto, bilans bieżący, postęp miesiąca gry
function budzetStrony() { try { return window.__budowa?.budzet?.() || null; } catch { return null; } }
const znak = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${grp(v)}`;
const kwota = (v) => `${v < 0 ? '−' : ''}${grp(v)}`;
function renderCredits() {
  const B = budzetStrony();
  const suma = (l) => l.reduce((s, [, v]) => s + v, 0);
  const wiersze = (l) => l.map(([n, v]) => `<div class="info-row"><span>${n}</span><b>${grp(v)} kr</b></div>`).join('');
  $('ub-infoCredits').innerHTML = `<h3>${icon('credit')}Kredyty</h3>
    <div class="info-row"><span>Stan konta</span><b>${B ? `${kwota(B.konto)} kr` : '—'}</b></div>
    <div class="info-row"><span>Przychód / mies.</span><b class="pos">${B ? `${grp(suma(B.przychod))} kr` : '—'}</b></div>
    ${B ? wiersze(B.przychod) : ''}
    <div class="info-row"><span>Koszty / mies.</span><b class="neg">${B ? `${grp(suma(B.koszty))} kr` : '—'}</b></div>
    ${B ? wiersze(B.koszty) : ''}
    <div class="info-row info-total"><span>Różnica / mies.</span><b class="${B && B.roznica < 0 ? 'neg' : 'pos'}">${B ? `${znak(B.roznica)} kr` : '—'}</b></div>
    ${B ? `<p class="info-note">Miesiąc gry: ${Math.round(B.czasMiesiaca)} / ${B.miesiacS} s czasu (pauza go zatrzymuje, 3× przyspiesza)${B.ostatni ? `; ostatni rozliczony: ${znak(B.ostatni.roznica)} kr` : ''}. Drogi płaci się przy budowie, „Cofnij” zwraca całość.</p>` : ''}
    <div class="info-lock">${icon('lock')}<span>Pożyczki będą dostępne po zbudowaniu banku.</span></div>`;
}
/** Pasek: kwota konta i bilans miesięczny pod nią (+ / −), panel kredytów — odświeżany, gdy otwarty. */
function odswiezKredyty() {
  const B = budzetStrony(); if (!B) return;
  const k = `${kwota(B.konto)}`, d = `${znak(B.roznica)} / mies.`;
  if ($('ub-kredyty').textContent !== k) $('ub-kredyty').textContent = k;
  const el = $('ub-creditDelta');
  if (el.textContent !== d) { el.textContent = d; el.classList.toggle('down', B.roznica < 0); el.classList.toggle('zero', B.roznica === 0); }
  if (state.info === 1) renderCredits();
}
function ringChart() {
  const cx = 75, cy = 75, radii = [25, 41, 57], gap = 5, pt = (r, a) => { const t = a * Math.PI / 180; return `${(cx + r * Math.sin(t)).toFixed(2)} ${(cy - r * Math.cos(t)).toFixed(2)}`; };
  let s = '<svg viewBox="0 0 150 150" width="150" height="150" role="img" aria-label="Popyt: trzy pierścienie od środka — lokalny, Układ Słoneczny, galaktyka">';
  for (let k = 0; k < 3; k++) {
    const a0 = k * 120 + gap, a1 = (k + 1) * 120 - gap;
    for (let j = 0; j < 3; j++) s += `<path class="ring-track" d="M${pt(radii[j], a0)}A${radii[j]} ${radii[j]} 0 0 1 ${pt(radii[j], a1)}" stroke-width="11"/>`;
    const t = (k * 120 + 60) * Math.PI / 180; s += `<text class="ring-letter" x="${(cx + 70 * Math.sin(t)).toFixed(1)}" y="${(cy - 70 * Math.cos(t)).toFixed(1)}">${demand.short[k]}</text>`;
  }
  return `${s}<circle cx="75" cy="75" r="5" fill="#86682d"/><circle cx="75" cy="75" r="9.5" fill="none" stroke="#86682d" stroke-width=".8"/></svg>`;
}
function barChart() {
  return `<div class="gbars">${demand.names.map((n, k) => `<div class="gbar-group"><div class="gbar-set">${[0, 1, 2].map((j) => `<i style="--h:0%;--c:${demand.colors[k]};opacity:${[1, 0.68, 0.4][j]}"></i>`).join('')}</div><span>${n}</span></div>`).join('')}</div>`;
}
function renderDemand() {
  const d = demand;
  $('ub-infoDemand').innerHTML = `<h3>${icon('demand')}Popyt<div class="seg" role="group" aria-label="Rodzaj wykresu"><button data-chart="0" aria-pressed="${d.chart === 0}">Koło</button><button data-chart="1" aria-pressed="${d.chart === 1}">Słupki</button></div></h3>
    <div class="chart-wrap">${d.chart === 0 ? ringChart() : barChart()}
      <table class="dem-table"><tr><th></th>${d.scopeShort.map((n) => `<th>${n}</th>`).join('')}</tr>
      ${d.names.map((n, k) => `<tr><td><span class="dot" style="--c:${d.colors[k]}"></span>${n}</td><td>—</td><td>—</td><td>—</td></tr>`).join('')}</table></div>
    <p class="info-note">${d.chart === 0 ? 'Pierścienie od środka: popyt lokalny, Układ Słoneczny, galaktyka.' : 'W każdej grupie od lewej: popyt lokalny, Układ Słoneczny, galaktyka.'} Model popytu jeszcze nie liczy — wartości pojawią się w kolejnym etapie.</p>`;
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
  if (state.info === 0) renderPeople(); else if (state.info === 1) renderCredits(); else if (state.info === 2) renderDemand();
  infoPanels().forEach((el, j) => { const on = j === state.info; el.classList.toggle('open', on); el.inert = !on; el.setAttribute('aria-hidden', String(!on)); });
  document.querySelectorAll('#ub-bar [data-info]').forEach((b) => b.setAttribute('aria-expanded', String(+b.dataset.info === state.info)));
  $('ub-dock').classList.toggle('info-open', state.info >= 0);
  placeInfo();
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

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled || b.closest('[inert]')) return;
    const d = b.dataset; hideTip(); b.blur();
    if ('info' in d) setInfo(+d.info);
    else if ('chart' in d) { demand.chart = +d.chart; renderDemand(); placeInfo(); }
    else if ('tool' in d) selectTool(+d.tool);
    else if ('road' in d) chooseRoad(+d.road);
    else if ('shape' in d) { state.ksztalt = d.shape; klik(`[data-ksztalt="${d.shape}"]`); updateUI(); }
    else if ('ring' in d) { klik(`[data-rondo="${d.ring}"]`); updateUI(); }
    else if ('zone' in d) { state.zone = +d.zone; klik(`[data-strefa="${ZONES[state.zone][0]}"]`); updateUI(); }
    else if ('bud' in d) { klik(`[data-budowla="${d.bud}"]`); updateUI(); }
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
    else if ('close' in d || b.id === 'ub-roadChip') back();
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
  // klawisze: 1–5 narzędzia, Esc — krok wstecz (strona obsługuje swoje: M / N, P, K, Q / E, Home, Ctrl + Z, Esc)
  window.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('ui-nowy') || document.body.classList.contains('tryb-orbita') || document.body.classList.contains('tryb-lot')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input,textarea,select')) return;
    if (e.code === 'Escape') {
      if (!$('ub-lookPanel').inert) { setLookMenu(false); e.stopImmediatePropagation(); return; }
      if (state.info >= 0) { setInfo(-1); e.stopImmediatePropagation(); return; }
      if (state.tool >= 0) back();
      return;
    }
    const m = /^Digit([1-5])$/.exec(e.code);
    if (m && !e.repeat) { e.preventDefault(); hideTip(); selectTool(+m[1] - 1); }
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
    setInterval(() => { try { odswiezKredyty(); } catch { /* bez budżetu */ } }, 500);
  }, 100);
}

try { start(); } catch (e) { console.warn('[pasek budowy] nie wystartował — zostaje dawny panel:', e); document.body.classList.remove('ui-nowy', 'ui-dawny'); }
