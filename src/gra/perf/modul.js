// ============================================================
// NOWA GRA — NAKŁADKA WYDAJNOŚCI (klawisz P; prośba użytkownika 2026-12-15: „perf (klawisz p) pokazujacy fps i spike'i”).
// Reguła `interfejs-gry`, § „Nakładka wydajności (P)”. Logika okna i skoków — czysty `oknoKlatek.js` (test `perfGry`).
//
// ZBIERANIE (zawsze, także przy schowanej nakładce — lista skoków sprzed włączenia; koszt: kilkanaście zapisów do tablic
// typowanych na klatkę, bez alokacji): hak `przedKrokiem` (moduł PIERWSZY na liście) otwiera klatkę N i wkłada próbkę:
// odstęp rAF N−1 → N i to, co zmierzyła strona w klatce N−1 (jej praca opóźniła N): części CPU pętli (`S.czesci` w
// `start.js`), krok fizyki z lustra (`fiz.stat` — czas ostatniego kroku workera, walka, AI, maszyny; kroki przyjęte
// i czekania z `F.zdalna.licz`), pipeline'y skompilowane w klatce (`S.pipelineSync`, dwie ostatnie klatki — przestój
// przychodzi zwykle klatkę po utworzeniu), numer klatki zegara GPU (`Core3D.gpuFrameId` — czas karty tej klatki
// przychodzi kilka–kilkadziesiąt klatek później, `rozliczGpu`; znaczniki są co 4. klatkę Core3D, więc skok w klatce bez
// próbki ma tylko średnią „karta (ostatnie)”). Czas modułów w hakach (`CZASY_MODULOW`) — tylko przy widocznej nakładce.
// Pętla nowej gry nie ma limitu klatek (`requestAnimationFrame` wprost); gdyby doszedł, próg skoku idzie od mediany
// okna, więc równe, celowo dłuższe klatki skokami nie są.
// OBRAZ: DOM i wykres (kanwa 2D) odświeżane co 250 ms i tylko przy widocznej nakładce — w `poRenderze`.
// GC: przeglądarka nie daje stronie zdarzeń odśmiecania (Chrome bez flag) — przerwa poza pętlą JS ląduje w „poza pętlą”.
// Hak narzędzi `window.__gra.perf`: stan(), pokaz(wl), wymusSkok(ms).
// ============================================================
import { utworzOknoKlatek, NAZWY_PRZYCZYN, PRZYCZYNA, PROG_KROTNOSC, PROG_MS, OKNO_MS } from './oknoKlatek.js';
import { CZASY_MODULOW, NAZWY_MODULOW, POMIAR_MODULOW, MODULY_GRY } from '../moduly.js';

export const KLUCZ_PERF = 'hullfall.gra.perf';
/** Nazwy części CPU pętli strony (kolejność `S.czesci` w `start.js`). */
export const NAZWY_CZESCI = Object.freeze(['wejście i moduły przed krokiem', 'lustro fizyki', 'obraz okrętów', 'kamera, świat, moduły', 'render Core3D', 'interfejs i HUD']);
const KROTKIE_CZESCI = ['wejście', 'lustro fizyki', 'okręty', 'świat', 'render', 'interfejs'];
const KROTKIE_PRZYCZYNY = ['PIPELINE', 'CPU', 'KARTA', 'poza pętlą JS'];
const ODSWIEZ_MS = 250, LISTA_MS = 1000;
const SKOKI_NA_LISCIE = 4;
const WYKRES_W = 360, WYKRES_H = 56, WYKRES_MAKS_MS = 40;

const P = {
  O: utworzOknoKlatek({ nCzesci: NAZWY_CZESCI.length }),
  widoczna: false, el: null, wykres: null, g2: null, pola: null,
  wlasneMs: 0, listaT: -1e9, listaPodpis: -1,     // EMA czasu haków modułu perf na klatkę (przy widocznej nakładce — z `CZASY_MODULOW`)
  poprzT: 0, pipePoprz: 0, pipeD1: 0, krokiPoprz: 0, czekaniaPoprz: 0, odswT: -1e9, wymus: 0,
  kolumny: new Float32Array(WYKRES_W), kolSkok: new Uint8Array(WYKRES_W),
  bufor: new Float32Array(4096), buforSkok: new Uint8Array(4096), magazyn: null
};

const f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '–').replace('.', ',');
const f2 = (v) => (Number.isFinite(v) ? v.toFixed(2) : '–').replace('.', ',');
const esc = (t) => String(t).replace(/[<>&]/g, (c) => (c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;'));

const CSS = `
#perf-gry { position: fixed; left: 12px; top: 18vh; z-index: 45; pointer-events: none; box-sizing: border-box; overflow: hidden;
  width: calc(380px * var(--pf, 1)); max-height: calc(82vh - 150px * var(--pf, 1)); padding: calc(7px * var(--pf, 1)) calc(9px * var(--pf, 1));
  background: rgba(5, 10, 20, .86); border: 1px solid #33405a; border-radius: 6px;
  font: calc(11px * var(--pf, 1))/1.3 ui-monospace, Consolas, monospace; color: #aab4c4; }
#perf-gry[hidden] { display: none; }
/* Przy porównywaniu LOD panel F2 zajmuje 360 px z lewej. Oba panele zostawiają 12 px odstępu. */
body:has(> #przelaczniki-panel:not([hidden])) > #perf-gry { left: 384px; }
@media (width < 928px) {
  body:has(> #przelaczniki-panel:not([hidden])) > #perf-gry { display: none; }
}
#perf-gry .tyt { display: flex; justify-content: space-between; color: #6c7890; font-size: .85em; letter-spacing: 1.2px; text-transform: uppercase; }
#perf-gry .fps { font-size: 1.9em; font-weight: 700; line-height: 1.1; }
#perf-gry .fps small { font-size: .45em; font-weight: 400; color: #8b97aa; margin-left: .6em; }
#perf-gry .dobrze { color: #4f8; } #perf-gry .srednio { color: #fd4; } #perf-gry .zle { color: #f55; }
#perf-gry .w { color: #8b97aa; } #perf-gry .w b { color: #dfe6ee; font-weight: 600; }
#perf-gry canvas { position: static; display: block; pointer-events: none; width: 100%; height: calc(${WYKRES_H}px * var(--pf, 1)); margin: 5px 0 4px; background: #02060c; border: 1px solid #1d2638; }
#perf-gry .skoki { margin-top: 2px; }
#perf-gry .skok { margin-top: 2px; padding-left: 6px; border-left: 2px solid #f55; }
#perf-gry .skok .gl { color: #f9c0c0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #perf-gry .skok .rz { color: #7f8aa0; font-size: .92em; }
#perf-gry .sep { border-top: 1px solid #1d2638; margin: 5px 0 3px; }
body.bez-hud #perf-gry { display: none; }
`;

function zbuduj(doc) {
  const st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st);
  const el = doc.createElement('div'); el.id = 'perf-gry'; el.hidden = true;
  el.innerHTML = `<div class="tyt"><span>Wydajność</span><span>P — schowaj</span></div>
<div class="fps" data-p="fps">–</div>
<div class="w" data-p="okno">–</div>
<div class="w" data-p="ekran">–</div>
<canvas></canvas>
<div class="w" data-p="prog">–</div>
<div class="skoki" data-p="skoki"></div>
<div class="sep"></div>
<div class="w" data-p="krok">–</div>
<div class="w" data-p="karta">–</div>
<div class="w" data-p="liczby">–</div>`;
  doc.body.appendChild(el);
  const pola = {};
  for (const e of el.querySelectorAll('[data-p]')) pola[e.dataset.p] = e;
  P.el = el; P.pola = pola; P.wykres = el.querySelector('canvas');
  P.g2 = P.wykres.getContext('2d');
}

function skala() {
  // czytelność przy 5120 × 1440: skala z wysokości okna (≤ 1000 px CSS → 1; 1440 → 1,4)
  const s = Math.max(1, Math.min(1.4, innerHeight / 1000));
  P.el.style.setProperty('--pf', s.toFixed(3));
  const dpr = window.devicePixelRatio || 1;
  P.wykres.width = Math.round(WYKRES_W * s * dpr); P.wykres.height = Math.round(WYKRES_H * s * dpr);
}

function pokaz(ctx, wl) {
  P.widoczna = !!wl;
  POMIAR_MODULOW.wl = P.widoczna;
  if (!P.widoczna) CZASY_MODULOW.fill(0);
  if (P.el) { P.el.hidden = !P.widoczna; if (P.widoczna) { skala(); P.odswT = -1e9; } }
  try { P.magazyn?.setItem(KLUCZ_PERF, P.widoczna ? '1' : '0'); } catch { /* bez zapisu */ }
  return P.widoczna;
}

function klasaFps(fps, hz) { return fps >= hz * 0.95 ? 'dobrze' : fps >= hz * 0.7 ? 'srednio' : 'zle'; }

/** Części CPU rekordu od największej (≥ 0,3 ms), najwyżej `ile` — „render 4,8 · świat 3,3”. */
function czesciTekst(r, ile) {
  let t = '', uzyte = 0;
  for (let n = 0; n < ile; n++) {
    let k = -1, mx = 0.3;
    for (let i = 0; i < r.czesci.length; i++) if (!(uzyte & (1 << i)) && r.czesci[i] > mx) { mx = r.czesci[i]; k = i; }
    if (k < 0) break;
    uzyte |= 1 << k;
    t += `${t ? ' · ' : ''}${KROTKIE_CZESCI[k]} ${f1(r.czesci[k])}`;
  }
  return t;
}

/** Opis rekordu skoku: [wiersz główny, wiersz rozbicia] (tekst — przy odświeżeniu listy, nie w klatce). */
function opisSkoku(r, teraz) {
  let gl = `${f1(r.dt)} ms · ${f1((teraz - r.t) / 1000)} s temu · <b>${KROTKIE_PRZYCZYNY[r.przyczyna]}</b>`;
  if (r.przyczyna === PRZYCZYNA.PIPELINE) gl += ` ${esc(String(r.pipeNazwa || '?').slice(0, 48))}`;
  else if (r.przyczyna === PRZYCZYNA.CPU) gl += ` ${KROTKIE_CZESCI[r.czesc]} ${f1(r.czesci[r.czesc])}` + (r.modul >= 0 && r.modulMs > 0.3 * r.cpu ? ` (moduł ${NAZWY_MODULOW[r.modul]})` : '');
  else if (r.przyczyna === PRZYCZYNA.KARTA) gl += ` ${f1(r.gpuMs)} ms`;
  let rz = `CPU ${f1(r.cpu)}`;
  const cz = czesciTekst(r, 2); if (cz) rz += ` (${cz})`;
  if (r.modul >= 0) rz += ` · moduł ${NAZWY_MODULOW[r.modul]} ${f1(r.modulMs)}`;
  rz += r.gpuStan === 1 ? ` · karta ${f1(r.gpuMs)}` : r.gpuStan === 0 ? ' · karta …' : ` · karta ~${f1(r.gpuSr)}`;
  rz += ` · fizyka ${f2(r.krokMs)}`;
  if (r.czekania) rz += ` · worker spóźniony ×${r.czekania}`;
  if (r.pipe && r.przyczyna !== PRZYCZYNA.PIPELINE) rz += ` · pipeline ${r.pipe}`;
  return [gl, rz];
}

function rysujWykres() {
  const g = P.g2, cv = P.wykres, O = P.O;
  if (!g) return;
  const W = cv.width, H = cv.height;
  const n = O.kopiujOdstepy(P.bufor, P.buforSkok);
  const kol = P.kolumny, ks = P.kolSkok;
  kol.fill(0); ks.fill(0);
  // próbki okna na kolumny (maksimum w kolumnie — skok nie ginie w uśrednieniu); okno = OKNO_MS, nowe z prawej
  for (let i = 0; i < n; i++) {
    const c = Math.min(WYKRES_W - 1, Math.floor((i + (O.n - n)) * WYKRES_W / Math.max(1, O.n)));
    if (P.bufor[i] > kol[c]) kol[c] = P.bufor[i];
    if (P.buforSkok[i]) ks[c] = 1;
  }
  g.clearRect(0, 0, W, H);
  const sx = W / WYKRES_W, y = (ms) => H - Math.min(1, ms / WYKRES_MAKS_MS) * H;
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    for (let c = 0; c < WYKRES_W; c++) {
      if (!kol[c] || ks[c] !== pass) continue;
      g.rect(c * sx, y(kol[c]), Math.max(1, sx * 0.85), H - y(kol[c]));
    }
    g.fillStyle = pass ? '#ff5050' : '#4c9be8';
    g.fill();
  }
  // linie: budżet ekranu (zielona), próg skoku (czerwona przerywana)
  const linia = (ms, kolor, przer) => { if (!(ms > 0)) return; g.beginPath(); g.setLineDash(przer ? [4 * sx, 3 * sx] : []); g.moveTo(0, y(ms) + 0.5); g.lineTo(W, y(ms) + 0.5); g.strokeStyle = kolor; g.lineWidth = Math.max(1, sx); g.stroke(); };
  linia(O.okresMs, '#3fe07a', false);
  const pr = O.prog(); if (Number.isFinite(pr)) linia(pr, '#ff7070', true);
  g.setLineDash([]);
}

function odswiez(ctx, teraz) {
  const O = P.O.odswiez(teraz), pl = P.pola;
  P.O.rozliczGpu((f) => ctx.Core3D.gpuFrameMsOf(f));
  const hz = O.okresMs > 0 ? 1000 / O.okresMs : 60;
  const fpsB = ctx.S.fps;
  pl.fps.className = `fps ${klasaFps(fpsB, hz)}`;
  pl.fps.innerHTML = `${Math.round(fpsB)} kl/s<small>${f2(O.mediana)} ms (mediana)</small>`;
  pl.okno.innerHTML = `5 s: śr. <b>${Math.round(O.fpsSr)}</b> · 1% low <b>${Math.round(O.fps1Low)}</b> · najgorsza <b>${f1(O.maksDt)} ms</b>`;
  const proc = O.n ? (100 * O.zgubione / (O.n + O.zgubione)) : 0;
  pl.ekran.innerHTML = O.okresMs > 0 ? `ekran ~<b>${Math.round(hz)} Hz</b> · budżet <b>${f2(O.okresMs)} ms</b> · zgubione <b>${O.zgubione}</b> (${f1(proc)}%)` : 'ekran: wykrywanie…';
  pl.prog.innerHTML = `SKOKI 5 s: <b class="${O.nSkokow ? 'zle' : 'dobrze'}">${O.nSkokow}</b> · próg <b>${f1(O.prog())} ms</b> (${String(PROG_KROTNOSC).replace('.', ',')}× med. / med.+${PROG_MS}) · od startu ${O.wszystkichSkokow}`;
  // lista skoków: przebudowa przy nowym skoku / rozliczonej karcie albo co sekundę („s temu”)
  let podpis = O.wszystkichSkokow * 64;
  for (let k = 0; k < SKOKI_NA_LISCIE; k++) { const r = P.O.skokOd(k); if (r) podpis += r.gpuStan * (k + 1); }
  if (podpis !== P.listaPodpis || teraz - P.listaT >= LISTA_MS) {
    P.listaPodpis = podpis; P.listaT = teraz;
    let h = '';
    for (let k = 0; k < SKOKI_NA_LISCIE; k++) {
      const r = P.O.skokOd(k); if (!r) break;
      const [gl, rz] = opisSkoku(r, teraz);
      h += `<div class="skok"><div class="gl">${gl}</div><div class="rz">${rz}</div></div>`;
    }
    pl.skoki.innerHTML = h || '<div class="w">brak skoków</div>';
  }
  const st = ctx.fiz?.stat || {};
  pl.krok.innerHTML = `fizyka (worker): śr. <b>${f2(O.krokSr)}</b> / maks. <b>${f2(O.krokMaks)}</b> ms · walka ${f2(st.walkaMs)} · AI ${f2(st.aiMs)} · maszyny ${f2(st.mysliwceMs)}<br>CPU klatki: śr. <b>${f2(O.cpuSr)}</b> / maks. <b>${f2(O.cpuMaks)}</b> ms`;
  const C = ctx.Core3D;
  pl.karta.innerHTML = `karta (co ${C.gpuTimerSampleEvery}. kl.): <b>${f2(C.gpuFrameMs)}</b> + compute <b>${f2(C.gpuComputeMs)}</b> ms${C.gpuTimerSupported ? '' : ' (brak pomiaru)'} · pipeline'y w grze <b class="${ctx.S.pipelineSync ? 'zle' : 'dobrze'}">${ctx.S.pipelineSync}</b>`;
  const fw = ctx.fiz?.walka, bw = Math.floor((C.width || 0) * (C.pixelRatio || 1)), bh = Math.floor((C.height || 0) * (C.pixelRatio || 1));
  pl.liczby.innerHTML = `okręty <b>${ctx.fiz?.okrety?.length ?? 0}</b> · pociski <b>${fw?.n ?? 0}</b> · maszyny <b>${ctx.fiz?.mysliwce?.lustro?.n ?? 0}</b> · małe cele <b>${fw?.maleIle ?? 0}</b><br>bufor <b>${bw}×${bh}</b> · pxScale <b>${f2(C.pxScale)}</b>`;
  rysujWykres();
}

/** Synchroniczna praca ~ms na stronie (sztuczny skok CPU — narzędzia). Czas z zegara strony, bez alokacji. */
function zajmij(ms) { const t0 = performance.now(); let x = 0; while (performance.now() - t0 < ms) x += Math.sqrt(x + 1); return x; }

export const modulPerf = {
  nazwa: 'perf',
  start(ctx) {
    try { P.magazyn = window.localStorage; } catch { P.magazyn = null; }
    zbuduj(document);
    window.addEventListener('resize', () => { if (P.widoczna) skala(); });
    let zapis = null;
    try { zapis = P.magazyn?.getItem(KLUCZ_PERF); } catch { zapis = null; }
    if (zapis === '1') pokaz(ctx, true);
  },
  akcja(id, ctx) {
    if (id !== 'perf.nakladka') return false;
    pokaz(ctx, !P.widoczna);
    return true;
  },
  przedKrokiem(ctx, t) {
    const S = ctx.S, teraz = t.teraz;
    if (!S.odsloniete || !ctx.F) { P.poprzT = teraz; P.pipePoprz = S.pipelineSync; return; }
    const dt = P.poprzT ? teraz - P.poprzT : 0;
    P.poprzT = teraz;
    const p = P.O.p, st = ctx.fiz.stat, L = ctx.F.zdalna?.licz;
    p.teraz = teraz; p.dt = dt; p.cpu = S.msCpu; p.czesci.set(S.czesci);
    p.krokMs = st.fizMs || 0; p.walkaMs = st.walkaMs || 0; p.aiMs = st.aiMs || 0; p.mysliwceMs = st.mysliwceMs || 0;
    const kroki = L ? L.kroki : 0, czek = L ? L.czekania : 0;
    p.kroki = kroki - P.krokiPoprz; p.czekania = czek - P.czekaniaPoprz; P.krokiPoprz = kroki; P.czekaniaPoprz = czek;
    // pipeline'y: dwie ostatnie klatki (utworzenie w klatce N−1 albo N−2 — przestój bywa klatkę później)
    const d = S.pipelineSync - P.pipePoprz; P.pipePoprz = S.pipelineSync;
    p.pipe = d + P.pipeD1; P.pipeD1 = d;
    p.pipeNazwa = p.pipe > 0 ? (S.pipelineSyncNazwy[S.pipelineSyncNazwy.length - 1] || '') : '';
    // moduły (tylko przy widocznej nakładce): najwolniejszy w klatce N−1, potem zero
    p.modul = -1; p.modulMs = 0;
    if (POMIAR_MODULOW.wl) {
      P.wlasneMs = P.wlasneMs * 0.98 + CZASY_MODULOW[0] * 0.02;
      for (let i = 0; i < CZASY_MODULOW.length; i++) if (CZASY_MODULOW[i] > p.modulMs) { p.modulMs = CZASY_MODULOW[i]; p.modul = i; }
      CZASY_MODULOW.fill(0);
    }
    const C = ctx.Core3D;
    p.gpuFid = C.gpuFrameId - 1;     // klatka Core3D poprzedniej klatki strony (numer rośnie na końcu render())
    p.gpuSr = (C.gpuFrameMs || 0) + (C.gpuComputeMs || 0);
    P.O.zapisz();
    if (P.wymus > 0) { const ms = P.wymus; P.wymus = 0; zajmij(ms); }
  },
  poRenderze(ctx, t) {
    if (!P.widoczna || t.teraz - P.odswT < ODSWIEZ_MS) return;
    P.odswT = t.teraz;
    odswiez(ctx, t.teraz);
  },
  hak(ctx) {
    return {
      /** Liczby okna i lista skoków (najnowszy pierwszy). */
      stan() {
        const teraz = P.poprzT, O = P.O.odswiez(teraz);
        P.O.rozliczGpu((f) => ctx.Core3D.gpuFrameMsOf(f));
        const skoki = [];
        for (let k = 0; k < P.O.skokiN; k++) {
          const r = P.O.skokOd(k);
          skoki.push({ dtMs: +r.dt.toFixed(2), sTemu: +((teraz - r.t) / 1000).toFixed(2), prog: +r.prog.toFixed(2), przyczyna: NAZWY_PRZYCZYN[r.przyczyna],
            czesc: r.czesc >= 0 ? NAZWY_CZESCI[r.czesc] : null, cpuMs: +r.cpu.toFixed(2), czesci: Object.fromEntries(NAZWY_CZESCI.map((n, i) => [n, +r.czesci[i].toFixed(3)])),
            modul: r.modul >= 0 ? NAZWY_MODULOW[r.modul] : null, modulMs: +r.modulMs.toFixed(3), kartaMs: r.gpuStan === 1 ? +r.gpuMs.toFixed(3) : null,
            kartaStan: ['czeka', 'znana', 'brak próbki'][r.gpuStan], kartaSrMs: +r.gpuSr.toFixed(3), krokMs: +r.krokMs.toFixed(3), kroki: r.kroki, czekania: r.czekania,
            pipeline: r.pipe, pipelineNazwa: r.pipeNazwa || null, opis: opisSkoku(r, teraz) });
        }
        return { widoczna: P.widoczna, oknoMs: OKNO_MS, probki: O.n, fps: Math.round(ctx.S.fps), fpsSr: +O.fpsSr.toFixed(1), fps1Low: +O.fps1Low.toFixed(1),
          medianaMs: +O.mediana.toFixed(3), p99Ms: +O.p99.toFixed(3), maksMs: +O.maksDt.toFixed(3), okresEkranuMs: +O.okresMs.toFixed(3), zgubione: O.zgubione,
          progMs: +O.prog().toFixed(3), skokiWOknie: O.nSkokow, skokiOdStartu: O.wszystkichSkokow, przerwy: O.przerwy,
          cpuSrMs: +O.cpuSr.toFixed(3), cpuMaksMs: +O.cpuMaks.toFixed(3), krokSrMs: +O.krokSr.toFixed(3), krokMaksMs: +O.krokMaks.toFixed(3),
          kartaMs: +(ctx.Core3D.gpuFrameMs || 0).toFixed(3), computeMs: +(ctx.Core3D.gpuComputeMs || 0).toFixed(3), skoki };
      },
      pokaz: (wl = true) => pokaz(ctx, wl),
      /** Sztuczny skok CPU strony: synchroniczna praca `ms` w najbliższej klatce (w `przedKrokiem` modułu perf). */
      wymusSkok(ms = 50) { P.wymus = Math.max(0, Math.min(500, +ms || 0)); return P.wymus; },
      // Pierwszy odstęp po wyzerowaniu zawiera jeszcze koszt poprzedniej klatki (np. rozstawienia flot).
      wyczysc() { P.O.wyczysc(); P.poprzT = 0; return true; },
      /** Koszt jednego odświeżenia nakładki (DOM, wykres, wymuszony układ strony) [ms] — średnia z `n` (narzędzia). */
      kosztOdswiezenia(n = 20) {
        if (!P.el || !P.widoczna) return null;
        const mierz = (lista) => {
          const t0 = performance.now();
          for (let i = 0; i < n; i++) { if (lista) P.listaT = -1e9; odswiez(ctx, P.poprzT); P.el.getBoundingClientRect(); void P.el.offsetHeight; }
          return +((performance.now() - t0) / n).toFixed(4);
        };
        return { zwykleMs: mierz(false), zListaMs: mierz(true) };
      },
      /**
       * Narzut pomiaru (narzędzia): ms własnych haków modułu perf na klatkę (EMA, z odświeżeniem DOM co 250 ms) i koszt
       * zegara czasu modułów — µs na `performance.now()` × wywołań na klatkę (2 na moduł z hakiem, 5 haków klatki).
       */
      narzut(n = 20000) {
        const t0 = performance.now(); let x = 0;
        for (let i = 0; i < n; i++) x += performance.now();
        const us = (performance.now() - t0) * 1000 / n;
        let par = 0;
        for (const h of ['przedKrokiem', 'poKrokuFizyki', 'poKamerze', 'przedRenderem', 'poRenderze']) for (const m of MODULY_GRY) if (typeof m[h] === 'function') par++;
        return { wlasneMs: +P.wlasneMs.toFixed(4), zegarUs: +us.toFixed(4), wywolanNaKlatke: 2 * par, zegarMsNaKlatke: +(2 * par * us / 1000).toFixed(4), x: x > 0 };
      },
      /** Prostokąt nakładki (px CSS) — wycinek zrzutu. */
      prostokat() { if (!P.el || !P.widoczna) return null; const r = P.el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }
    };
  }
};
