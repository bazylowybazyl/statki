// Demo: HUTA — BATERIA TRZECH PIECÓW, PANEL STRONY (jedno źródło dla `dema/huta-bateria.html` i `dema/huta.html`).
// K1 (uwaga krytyka: `huta.html` pobierała `huta-bateria.html` i wstrzykiwała jej panel — każda zmiana drugiej strony
// psuła pierwszą): styl, panel, napis ładowania, tytuł i opis kanwy baterii są tutaj; `huta-bateria.js` wkłada je w stronę
// (`installBatteryPanel(document)`) przed pierwszym odczytem DOM. Strony to tylko skorupa (`#root` z kanwami `#webgl-layer`
// i `#c`, `#panel`, `#load`, `#errors`, `<style id="styl">`). `huta.html?bateria=0` zostaje przy własnym panelu jednego
// kotła (`huta.js`). Moduł bez importów i bez skutków przy imporcie (test statyczny w Node czyta stałe).

export const BATERIA_TYTUL = 'Huta — bateria trzech pieców';
export const BATERIA_ARIA = 'Bateria trzech pieców huty na żywo: statki z rudą przy pirsach, ssawy, kopce boksytu, rudy żelaza i rudy miedzi, taśmy pod górę do trzech kotłów, kotły glinu, stali i miedzi leją po kolei gałęziami rur pola do kolektora, struga, rękaw, walcownia, dzielenie, zwijarki, trzy kominy z dymem';
export const BATERIA_LOAD = 'Bateria — budowa…';

export const BATERIA_STYL = `
  :root { --ink: #dfe6ea; --muted: #7f8f99; --line: #f0a02033; --panel: #0a0d11e8; --accent: #f0a020; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: #030406; overflow: hidden; color: var(--ink); font: 12px/1.35 "Segoe UI", system-ui, sans-serif; }
  #root { position: fixed; inset: 0; overflow: hidden; background: #030406; }
  #webgl-layer { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
  #c { position: absolute; inset: 0; z-index: 1; outline: none; cursor: grab; }
  #panel { position: fixed; right: 10px; top: 10px; z-index: 40; width: 300px; max-height: calc(100vh - 20px); overflow-y: auto; padding: 10px 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; }
  #panel h1 { font-size: 13px; margin: 0 0 2px; letter-spacing: .06em; }
  #panel .sub { color: var(--muted); font-size: 11px; margin-bottom: 6px; }
  #panel h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 10px 0 5px; font-weight: 600; }
  .views { display: grid; grid-template-columns: 1fr; gap: 3px; }
  .views button { text-align: left; padding: 3px 6px; font-size: 11px; }
  .row { display: flex; gap: 4px; flex-wrap: wrap; }
  button { background: #141a20; color: var(--ink); border: 1px solid #3a2f1c; border-radius: 4px; padding: 4px 8px; font: inherit; cursor: pointer; }
  button:hover { border-color: var(--accent); }
  button.on { background: #3a2a10; border-color: var(--accent); color: #fff; }
  .hint { color: var(--muted); font-size: 11px; margin-top: 8px; }
  #summary, #counters { font: 11px/1.55 ui-monospace, Consolas, monospace; white-space: pre-wrap; color: #c9d3d9; }
  #summary .dim, #counters .dim { color: var(--muted); }
  #summary .hot { color: #ffb050; }
  #summary .m { display: inline-block; min-width: 92px; font-weight: 600; }
  #summary .m0 { color: #ff9a4a; } #summary .m1 { color: #ffc070; } #summary .m2 { color: #d0607a; }
  details { margin-top: 8px; } summary { cursor: pointer; color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .08em; }
  #info { font: 11px/1.5 ui-monospace, Consolas, monospace; white-space: pre-wrap; color: #c9d3d9; margin-top: 8px; }
  #errors { position: fixed; left: 50%; bottom: 10px; transform: translateX(-50%); z-index: 60; max-width: 70vw; max-height: 40vh; overflow: auto; padding: 8px; background: #2a0b0bee; border: 1px solid #a33; border-radius: 6px; font: 11px ui-monospace, monospace; white-space: pre-wrap; display: none; }
  #load { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 50; color: var(--muted); font-size: 13px; letter-spacing: .04em; }
  body.shot #panel, body.shot #load { display: none; }
  body.podglad .zywa { display: none; }
  body:not(.podglad) .podglad { display: none; }
`;

/** Zawartość `#panel` (identyfikatory czyta `huta-bateria.js`: views, viewSub, speeds, summary, ksiega, counters, info). */
export const BATERIA_PANEL = `
  <h1>HUTA — BATERIA TRZECH PIECÓW</h1>
  <div class="sub zywa">Na żywo: model baterii steruje kotłami, linią, stanowiskami rudy i kominami. Kotły leją po kolei: stal → miedź → glin.</div>
  <div class="sub podglad">Podgląd układu (?zywa=0): bryły stałe bez symulacji.</div>
  <h2>Widok</h2>
  <div class="views" id="views"></div>
  <div class="hint" id="viewSub"></div>
  <div class="zywa">
    <h2>Tempo</h2>
    <div class="row" id="speeds"></div>
    <h2>Zakład</h2>
    <div id="summary"></div>
    <details id="ksiega"><summary>Księga masy (B)</summary><div id="counters"></div></details>
  </div>
  <div id="info" class="podglad"></div>
  <div class="hint">Z góry (kamera gry): 1 — całość, 2 — strona rudy z pasem dokowym, 3 — rząd kotłów z kolektorem, X — magazyny, G — zoomy gry. Z ukosa: C — od przestrzeni, V — od wschodu wzdłuż linii, N — z góry-ukosa, K — kocioł z gałęzią rury. L — lot Atlasem, B — księga, Spacja — pauza. Z góry: przeciągnij, kółko — zoom; z ukosa: przeciągnij — obrót, kółko — odległość.</div>
`;

/** Identyfikatory skorupy strony, których panel nie tworzy (muszą być w HTML). */
export const BATERIA_SKORUPA = Object.freeze(['root', 'webgl-layer', 'c', 'panel', 'load', 'errors', 'styl']);

/**
 * Wkłada panel baterii w stronę: styl (`<style id="styl">` — tworzony, gdy go nie ma), zawartość `#panel`, napis `#load`,
 * tytuł, opis kanwy `#c`. Wołane raz, przed pierwszym odczytem DOM przez stronę baterii.
 */
export function installBatteryPanel(doc) {
  let st = doc.getElementById('styl');
  if (!st) { st = doc.createElement('style'); st.id = 'styl'; doc.head.appendChild(st); }
  st.textContent = BATERIA_STYL;
  doc.title = BATERIA_TYTUL;
  doc.getElementById('panel').innerHTML = BATERIA_PANEL;
  doc.getElementById('load').textContent = BATERIA_LOAD;
  doc.getElementById('c').setAttribute('aria-label', BATERIA_ARIA);
}
