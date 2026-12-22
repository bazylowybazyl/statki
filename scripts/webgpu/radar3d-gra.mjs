// Radar kokpitu w PRAWDZIWEJ GRZE (`gra.html`): skan X, klik w kontakt = namiar, kółko, orientacja, zgodność z kamerą, tłum
// i koszt rysunku.
//   node scripts/webgpu/radar3d-gra.mjs [--rozm 1600x900] [--start ziemia|terra-nova] [--tlum 140] [--query …]
//     [--limit 240 (s na start gry)] [--out .tmp/radar-3d/gra]
//   --start terra-nova potrzebuje modeli budynków spoza gita (`dema/budynki-miasta/tn2` i sąsiednie).
//   --klatka 1 [--rundy 16] — zamiast sprawdzeń: czas CAŁEJ klatki gry z radarem i z radarem zatrzymanym, na przemian w tłumie.
// Mysz i klawisze idą prawdziwymi zdarzeniami przeglądarki (CDP). Zrzuty i `raport.json` → <out>; kod wyjścia 1, gdy coś się
// nie zgadza, przy błędzie konsoli i przy pipeline'ie skompilowanym w klatce. Podgląd samego obrazu bez gry — `radar3d-podglad.mjs`.
import { existsSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng, writeJson } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';

const args = parseArgs();
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const out = join(repo, args.out || '.tmp/radar-3d/gra');
const start = args.start === 'terra-nova' ? 'planeta21=ring' : '';
const tlum = Number(args.tlum ?? 140);
if (start && !existsSync(join(repo, 'dema/budynki-miasta/tn2'))) {
  console.error('Ring Terra Novy potrzebuje modeli budynków, których nie ma w gicie (dema/budynki-miasta/{ccg,lz,modele,tn,tn2,…}, .gitignore).\n'
    + 'W osobnym drzewie roboczym SKOPIUJ je z głównego folderu — dowiązanie katalogu przy usuwaniu drzewa skasuje oryginały.');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const { server, base } = await startVite(5630 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const raport = { rozm: [W, H], start: args.start || 'ziemia', zle: [], bledyKonsoli: [] };
const zle = (t) => { raport.zle.push(t); console.log(`ŹLE: ${t}`); };

const G = 'window.__gra', IF = `${G}.interfejs`, R3 = `${IF}.radar3d`;
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${G}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(3); };

// ---- mysz i klawisze ----
const mysz = (type, x, y, o = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...o });
async function klik(x, y, trzymaj = 0) {
  await mysz('mouseMoved', x, y);
  await mysz('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  if (trzymaj) await czekaj(trzymaj);
  await mysz('mouseReleased', x, y, { button: 'left', clickCount: 1 });
}
async function klawiszX() {
  const o = { code: 'KeyX', key: 'x', windowsVirtualKeyCode: 88 };
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...o });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...o });
}

// ---- zrzuty: cały ekran i sama kopuła ----
const zapisz = (f) => relative(repo, f).replace(/\\/g, '/');
async function zrzut(nazwa, { caly = false } = {}) {
  const f = join(out, `${nazwa}.png`);
  await screenshotPng(cdp, f);
  const r = await json(`(() => { const e = document.getElementById('cockpit-ui-host').shadowRoot, r = e.getElementById('radarCanvas').getBoundingClientRect(); return [r.left, r.top, r.width]; })()`);
  const a = readPng(f), s = r[2] / 1.05, x0 = Math.max(0, Math.round(r[0] + r[2] / 2 - s * 0.62)), y0 = Math.max(0, Math.round(a.height - s * 0.78));
  const w = Math.min(a.width - x0, Math.round(s * 1.24)), h = a.height - y0, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(a.data.subarray(((y0 + y) * a.width + x0) * 4, ((y0 + y) * a.width + x0 + w) * 4), y * w * 4);
  const k = join(out, `${nazwa}-kopula.png`);
  writePng(k, { width: w, height: h, data: d });
  console.log(`  zrzut ${zapisz(k)}${caly ? ` i ${zapisz(f)}` : ''}`);
}

/** Czasy rysunku i kroku śledzenia zbierane na stronie w każdej klatce (średnia — zegar Chrome ma krok 0,1 ms). */
const POMIAR = `(() => {
  const w = ${R3}.widok(), P = window.__pomiarRadaru = { rys: [], krok: [], wl: false };
  const k0 = w.klatka, r0 = w.render;
  w.klatka = function (...a) { const r = k0.apply(this, a); if (P.wl && r) P.rys.push(this.stats.drawMs); return r; };
  w.render = function (...a) { if (window.__tlumRadaru) window.__tlumRadaru(a[3]); const r = r0.apply(this, a); if (P.wl) P.krok.push(this.stats.stepMs); return r; };
  return true;
})()`;
const sr = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
/** Rozkład czasów: średnia z 95% najkrótszych (jeden przestój zajętego komputera nie zmienia obrazu), p95 i maksimum osobno. */
const rozklad = (a) => {
  const s = a.slice().sort((x, y) => x - y), k = Math.max(1, Math.ceil(s.length * 0.95)), z = (v) => +(v || 0).toFixed(3);
  return { ms: z(sr(s.slice(0, k))), p95: z(s[k - 1]), maks: z(s[s.length - 1]) };
};
/** Koszt przez `ms` czasu: stojąca kamera albo obrót kamery wolnej co klatkę. */
async function koszt(ms, obrot) {
  if (obrot) await json(`${G}.kamera({ tryb: 'wolna', az: 0, kat: 40 })`);
  const p = await json(`(async () => { const P = window.__pomiarRadaru; P.rys.length = P.krok.length = 0; P.wl = true; ${G}.perf.wyczysc(); const t0 = performance.now(); let a = 0, klatek = 0;
    while (performance.now() - t0 < ${ms}) { ${obrot ? `a += 0.6; ${G}.kamera({ tryb: 'wolna', az: a % 360, kat: 40 });` : ''} await new Promise(requestAnimationFrame); klatek++; }
    P.wl = false; return { rys: P.rys, krok: P.krok, klatek, s: (performance.now() - t0) / 1000 }; })()`, ms + 30000);
  // czas całej klatki gry (ile strona, ile karta) i przyczyny długich klatek według nakładki wydajności
  const gra = await json(`(() => { const q = ${G}.perf.stan(), p = {}; for (const s of q.skoki) { const k = s.przyczyna + (s.czesc ? ' · ' + s.czesc : ''); p[k] = (p[k] || 0) + 1; }
    return { cpuMs: q.cpuSrMs, kartaMs: q.kartaMs, obliczeniaKartyMs: q.computeMs, krokFizykiMs: q.krokSrMs, medianaMs: q.medianaMs, przyczyny: p }; })()`);
  if (obrot) { await json(`${G}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await czekaj(700); }
  const r = rozklad(p.rys);
  return { gra, rysunekMs: r.ms, p95Ms: r.p95, maksMs: r.maks, krokMs: rozklad(p.krok).ms, rysunkowNaS: +(p.rys.length / p.s).toFixed(1), klatekNaS: +(p.klatek / p.s).toFixed(1) };
}

/**
 * Cała klatka gry NA PRZEMIAN: odcinki po 0,8 s tego samego kołysania kamery, raz z radarem, raz z zatrzymanym (nic nie rysuje,
 * śledzenie idzie dalej). Komputer bywa zajęty przez inne gry i testy, a zakłócenia tylko dodają czasu: z odcinka bierze się
 * dolny kwartyl klatek, a liczy różnica w obrębie jednej rundy. `pewnosc` — środkowa połowa różnic; gdy obejmuje zero,
 * radaru nie widać w szumie.
 */
async function calaKlatka(rundy) {
  const stany = ['radar', 'zatrzymany'];
  const q = await json(`(async () => {
    const w = ${R3}.widok(), klatka0 = w.klatka, stany = ${JSON.stringify(stany)}, T = 800, out = {}, rAF = () => new Promise(requestAnimationFrame);
    for (const s of stany) out[s] = [];
    for (let r = 0; r < ${rundy}; r++) for (let i = 0; i < stany.length; i++) {
      const s = stany[(i + r) % stany.length], odstepy = [];
      w.klatka = s === 'zatrzymany' ? () => false : klatka0;
      for (let k = 0; k < 6; k++) await rAF();
      const t0 = await rAF();
      for (let p = t0, t = t0; t - t0 < T; p = t) {
        ${G}.kamera({ tryb: 'wolna', az: 30 + 25 * Math.sin(2 * Math.PI * (t - t0) / T), kat: 40 });
        t = await rAF();
        if (t - t0 > 100) odstepy.push(t - p);
      }
      out[s].push(odstepy);
    }
    w.klatka = klatka0;
    return out;
  })()`, rundy * stany.length * 1600 + 60000);
  const kw = (a, u) => { const b = a.slice().sort((x, y) => x - y), i = (b.length - 1) * u, k = Math.floor(i); return b.length ? b[k] + (b[Math.min(k + 1, b.length - 1)] - b[k]) * (i - k) : NaN; };
  const z = (v) => +v.toFixed(3), czysta = (s) => q[s].map((a) => kw(a, 0.25)), R = czysta('radar'), Z = czysta('zatrzymany'), roznice = R.map((v, i) => v - Z[i]);
  return { radarMs: z(kw(R, 0.5)), zatrzymanyMs: z(kw(Z, 0.5)), doplata: z(kw(roznice, 0.5)), pewnosc: [z(kw(roznice, 0.25)), z(kw(roznice, 0.75))], rundy: { radar: R.map(z), zatrzymany: Z.map(z) } };
}

/** Wszystkie sprawdzenia na zwykłej scenie; idZly — okręt oznaczony przez „misję”. */
async function sprawdzenia(idZly) {
  await json(`${IF}.namierz(null)`);
  await json(`${IF}.zasiegRadaru(10000)`);
  await mysz('mouseMoved', W / 2, H * 0.2);
  await czekaj(2600);
  await zrzut('1-start', { caly: true });

  // skan X prawdziwym klawiszem: fala na radarze, kontakty namalowane, gdy do nich dojdzie
  const ping0 = await json(`${R3}.widok().tracker.ping.serial`);
  await klawiszX();
  // pauza w klatce, w której fala minie 4,5 km (warunek na stronie — z narzędzia fala zdążyłaby uciec)
  await json(`new Promise((ok) => { const t0 = performance.now(); (function klatka() { const p = ${R3}.widok().tracker.ping;
    if ((p.active && p.serial !== ${ping0} && p.r > 4500) || performance.now() - t0 > 3000) { ${G}.ustaw({ pauza: true }); ok(p.r); } else requestAnimationFrame(klatka); })(); })`);
  await klatki(6);
  await zrzut('2-skan');
  await json(`${G}.ustaw({ pauza: false })`); await czekaj(1200);
  const wykryte = await json(`${IF}.stan().skaner.wykryte.map((q) => q.klucz)`);
  raport.skan = { wykryte, namalowane: await json(`${R3}.widok().tracker.list.filter((t) => t.kind === 'ship' && Number.isFinite(t.pingT) && t.pingT > 0).length`) };
  // okręty w zasięgu skanu (90 km) — przy ringu kukły startowe stoją dalej, pod Ziemią
  const swiat = await json(`${G}.walka.okrety()`), ja = swiat.find((o) => o.gracz).pozycja;
  const okretow = swiat.filter((o) => !o.gracz && Math.hypot(o.pozycja[0] - ja[0], o.pozycja[1] - ja[1], o.pozycja[2] - ja[2]) < 9e4).length;
  if (wykryte.length < okretow) zle(`skan wykrył ${wykryte.length} z ${okretow} okrętów`);

  // klik w symbol = namiar na ten okręt; cel misji też; LPM na radarze nie strzela
  const strzaly = () => json(`${G}.walka.stats().rdzen.strzaly`);
  const symbole = (await json(`${R3}.wskazania()`)).filter((q) => q.kind === 'ship' && q.id), zly = `okret-${idZly}`;
  raport.symbole = symbole.map((q) => q.nazwa);
  const s0 = await strzaly();
  raport.klik = [];
  for (const q of [...symbole.filter((o) => o.id !== zly), ...symbole.filter((o) => o.id === zly)]) {
    const p = (await json(`${R3}.wskazania()`)).find((o) => o.id === q.id);
    await json(`${IF}.namierz(null)`);
    await klik(p.x, p.y, 250);
    await klatki(4);
    const n = await json(`${IF}.stan().namiar`);
    // znacznik namiaru w świecie = rzut celu, oba czytane w tej samej chwili (kamera bywa jeszcze w ruchu)
    const roz = await json(`(() => { const c = ${IF}.stan().nakladka.celPx, r = ${IF}.rzut('${q.klucz}'); return c && r && !c.krawedz && r.depth > 0 ? Math.max(Math.abs(c.x - r.x), Math.abs(c.y - r.y)) : null; })()`);
    raport.klik.push({ cel: q.nazwa, namiar: n.id === q.id, znacznikPx: roz === null ? null : +roz.toFixed(3) });
    if (roz > 0.5) zle(`znacznik namiaru ${q.nazwa} o ${roz.toFixed(2)} px od rzutu celu`);
    if (n.id !== q.id) zle(`klik w ${q.nazwa} (${q.id}) → namiar ${n.id}`);
  }
  if (!symbole.some((q) => q.id === zly)) zle('przemytnika nie ma na radarze');
  const s1 = await strzaly();
  if (s1 !== s0) zle(`klik w radar strzelił (${s1 - s0})`);
  await czekaj(700);
  await zrzut('3-namiar-kursor', { caly: true });
  // kontrola próby: LPM na kanwie gry strzela
  await mysz('mouseMoved', W / 2, H * 0.2);
  await klik(W * 0.5, H * 0.25, 700); await czekaj(500);
  raport.strzaly = { przyKlikuWRadar: s1 - s0, naKanwie: (await strzaly()) - s1 };
  if (!(raport.strzaly.naKanwie > 0)) zle('LPM na kanwie gry nie strzela — próba „radar nie strzela” nic nie mówi');

  // kółko nad radarem = zasięg, zoom kamery stoi
  const srodek = await json(`(() => { const r = ${R3}.plotno().getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.7]; })()`);
  const z0 = await json(`[${R3}.stan().zasieg, ${G}.stats().kamera.zoom]`);
  await mysz('mouseWheel', srodek[0], srodek[1], { deltaX: 0, deltaY: 100 }); await klatki(4);
  const z1 = await json(`[${R3}.stan().zasieg, ${G}.stats().kamera.zoom]`);
  await mysz('mouseWheel', srodek[0], srodek[1], { deltaX: 0, deltaY: -100 }); await klatki(4);
  const z2 = await json(`${R3}.stan().zasieg`);
  raport.kolko = { zasieg: [z0[0], z1[0], z2], zoom: [z0[1], z1[1]] };
  if (!(z1[0] > z0[0]) || z2 !== z0[0] || Math.abs(z1[1] - z0[1]) > 1e-6) zle(`kółko ${JSON.stringify(raport.kolko)}`);

  // przycisk orientacji po kolei
  const przycisk = `document.getElementById('cockpit-ui-host').shadowRoot.getElementById('rdOrient')`;
  raport.orientacja = [];
  for (let i = 0; i < 3; i++) {
    const p = await json(`(() => { const r = ${przycisk}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await klik(p[0], p[1]); await czekaj(600);
    raport.orientacja.push(await json(`${przycisk}.textContent`));
    if (i === 0) await zrzut(`4-${raport.orientacja[0].toLowerCase()}`);
  }
  if (raport.orientacja.join() !== 'H-UP,N-UP,KAMERA') zle(`przycisk orientacji ${raport.orientacja}`);
  const fokus = await json(`document.getElementById('cockpit-ui-host').shadowRoot.activeElement?.id || ''`);
  if (fokus) zle(`po kliknięciu fokus został na przycisku ${fokus} (Enter przestawiałby radar)`);
  await mysz('mouseMoved', W / 2, H * 0.2);

  // kamera: to, co na ekranie po prawej, jest po prawej na radarze (stan zablokowany i wolny obrócony)
  raport.kamera = [];
  for (const kam of [{ tryb: 'zablokowana' }, { tryb: 'wolna', az: 75, kat: 40 }, { tryb: 'wolna', az: 200, kat: 55 }]) {
    await json(`${G}.kamera(${JSON.stringify(kam)})`); await czekaj(700);
    const q = await json(`(() => { const I = ${IF}, W = ${R3}.wskazania(), g = I.rzut('gracz'), c = ${R3}.plotno().getBoundingClientRect(), r = c.width / 2, zle = [];
      let n = 0;
      for (const k of ['bellator', 'iron-skull', 'hasta', 'custos', 'frachtowiec']) {
        const e = I.rzut(k), w = W.find((o) => o.klucz === k); if (!e || !w || !(e.depth > 0)) continue;
        const na = (w.x - c.left - r) / r; if (Math.abs(na) < 0.08) continue;
        n++; if (Math.sign(e.x - g.x) !== Math.sign(na)) zle.push(k);
      }
      return { n, zle }; })()`);
    const opis = `${kam.tryb} ${kam.az ?? ''}`.trim();
    raport.kamera.push({ kamera: opis, porownane: q.n, zle: q.zle });
    if (q.zle.length || !q.n) zle(`strona na radarze ≠ strona na ekranie (${opis}): ${JSON.stringify(q)}`);
    if (kam.az === 75) await zrzut('5-kamera-obrocona', { caly: true });
  }
  await json(`${G}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await czekaj(700);
  raport.koszt = { stoi: await koszt(2500, false), obrot: await koszt(2500, true) };
}

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${[start, args.query].filter(Boolean).join('&')}` });
  // start gry z etapami z kurtyny: nieudany start mówi, na czym stanął
  const t0 = Date.now(), limit = 1000 * (Number(args.limit) || 240);
  for (let etap = ''; ;) {
    let q = null;
    try { q = JSON.parse(await evaluate(cdp, `JSON.stringify({ ready: !!${G}?.ready, blad: ${G}?.error ? String(${G}.error) : '', etap: document.getElementById('kurtyna-tekst')?.textContent || '' })`, 60000)); } catch { /* strona się ładuje */ }
    const s = Math.round((Date.now() - t0) / 1000);
    if (q?.blad) throw new Error(`gra: ${q.blad}`);
    if (q && q.etap !== etap && !q.ready) { etap = q.etap; console.log(`  ładowanie ${s} s: ${etap}`); }
    if (q?.ready) { raport.ladowanieS = s; console.log(`  gra gotowa po ${s} s`); break; }
    if (Date.now() - t0 > limit) throw new Error(`gra nie wstała w ${limit / 1000} s — etap „${etap}”`);
    await sleep(500);
  }
  await czekaj(800);
  const pocz = await json(`${R3}.stan()`);
  if (!(pocz.rysunki > 0) || pocz.orientacja !== 'kamera') zle(`radar po starcie: ${JSON.stringify(pocz)}`);

  // scena: kukły startowe + Hasta (swój, wyżej) i Custos (neutralny, niżej) — Custos jest celem misji
  const g0 = (await json(`${G}.walka.okrety()`)).find((o) => o.gracz).pozycja;
  const dodaj = (model, dx, dy, dz, strona) => json(`${G}.walka.dodajOkret('${model}', { x: ${g0[0] + dx}, y: ${g0[1] + dy}, z: ${g0[2] + dz}, kurs: 0.4, strona: '${strona}', ai: false })`);
  await dodaj('hasta', -3200, 2400, 320, 'tn');
  const idZly = await dodaj('custos', 4600, 5200, -640, 'neutralny');
  await json(`(() => { ${R3}.widok().znakiFabuly.set('przemytnik', { okret: ${idZly}, label: 'PRZEMYTNIK' }); return true; })()`);
  // broń w ręku: strzela tylko LPM na kanwie gry — klik w radar ma nie strzelać
  for (const gr of [1, 2]) await json(`${G}.walka.ustawAuto(${gr}, false)`);
  await json(POMIAR);
  if (!args.klatka) await sprawdzenia(idZly);

  // TŁOK: 140 neutralnych w kanale ringu (encje dokładane do danych radaru — śledzenie i rysunek są te same co w grze)
  if (tlum > 0) {
    await json(`(async () => {
      const { zbudujScene } = await import('/scripts/webgpu/radar3d-sceny.mjs');
      const w = ${R3}.widok(), o = w.we.okret, s = zbudujScene('tlok'), g = s.sw.gracz, zly = s.znaki.get('przemytnik').entity, ring = w.we.teren.pierscienie.find((r) => r.kanal);
      s.sw.npcs.splice(0, Math.max(0, s.sw.npcs.length - 1 - ${tlum}));
      // scena stoi wokół (0, 0) z osią ringu na (−352000, 40000) → w miejsce gracza, wzdłuż kanału prawdziwego ringu
      const kat = ring ? Math.atan2(ring.y - o.y, ring.x - o.x) - Math.atan2(40000, -352000) : 0, c = Math.cos(kat), d = Math.sin(kat);
      for (const e of s.sw.npcs) {
        const { x, y, vx, vy } = e;
        e.x = o.x + x * c - y * d; e.y = o.y + x * d + y * c; e.vx = vx * c - vy * d; e.vy = vx * d + vy * c; e.z += o.z - g.z; e.angle = Math.atan2(e.vy, e.vx);
      }
      g.vx = g.vy = 0;
      let t0 = 0, ost = null, razem = -1;
      window.__tlumRadaru = (feed) => {
        const t = performance.now(); if (t0) s.krok(Math.min(0.1, (t - t0) / 1000)); t0 = t;
        if (feed.stamp === ost && feed.count === razem) return;   // to samo zebranie co w poprzednim kroku
        g.x = feed.own.x; g.y = feed.own.y; g.z = feed.own.z;
        const f = s.feed(); let n = feed.count;
        for (let i = 0; i < f.count; i++, n++) feed.targets[n] = Object.assign(feed.targets[n] || {}, f.targets[i]);
        ost = feed.stamp; razem = feed.count = n;
      };
      w.znakiFabuly.clear(); w.znakiFabuly.set('przemytnik', { entity: zly, label: 'PRZEMYTNIK' });
      return true;
    })()`);
    await json(`${IF}.namierz(null)`);
    await json(`${IF}.zasiegRadaru(20000)`);
    await mysz('mouseMoved', W / 2, H * 0.2);
    await czekaj(2600);
    raport.sladyTlok = (await json(`${R3}.stan()`)).slady;
    if (raport.sladyTlok < tlum * 0.7) zle(`tłok ma ${raport.sladyTlok} śladów z ${tlum}`);
    if (args.klatka) raport.calaKlatka = await calaKlatka(Number(args.rundy) || 16);
    else {
      await zrzut('6-tlok', { caly: true });
      raport.kosztTlok = { stoi: await koszt(2500, false), obrot: await koszt(2500, true) };
      // KONTROLA: ten sam obrót zaraz po zdjęciu tłumu — czy klatki zabrał tłum, czy zajęty komputer (karta wspólna z inną grą)
      await json(`(() => { window.__tlumRadaru = null; return true; })()`);
      await czekaj(1000);
      raport.kontrolaBezTlumu = await koszt(2500, true);
    }
  }

  const s = await json(`${G}.stats()`);
  raport.pipelineSync = s.pipelineSync;
  raport.bledyGry = s.bledy;
  if (s.pipelineSync > 0) zle(`pipeline'y w klatce: ${s.pipelineSync}`);
  if (s.bledy.length) zle(`błędy gry: ${s.bledy.join(' | ')}`);
} catch (e) {
  zle(e?.stack || String(e));
} finally {
  raport.bledyKonsoli = L.errors().filter((l) => !/favicon/.test(l));
  if (raport.bledyKonsoli.length) zle(`konsola: ${raport.bledyKonsoli.slice(0, 5).join('\n')}`);
  writeJson(join(relative(repo, out), 'raport.json'), raport);
  await chrome.close();
  await server.close();
}
const wiersz = (k) => `stoi ${k.stoi.rysunekMs} ms × ${k.stoi.rysunkowNaS}/s, obrót kamery ${k.obrot.rysunekMs} ms (p95 ${k.obrot.p95Ms}, maks. ${k.obrot.maksMs}; gra ${k.obrot.klatekNaS} kl/s: strona ${k.obrot.gra.cpuMs} ms, karta ${k.obrot.gra.kartaMs} ms), krok śledzenia ${k.stoi.krokMs} ms`;
if (raport.koszt) console.log(`zwykła scena: ${wiersz(raport.koszt)}`);
if (raport.kosztTlok) console.log(`tłok (${raport.sladyTlok} śladów): ${wiersz(raport.kosztTlok)}`);
if (raport.calaKlatka) {
  const q = raport.calaKlatka;
  console.log(`cała klatka gry, na przemian, ${raport.sladyTlok} śladów, kamera w ruchu: z radarem ${q.radarMs} ms, z zatrzymanym ${q.zatrzymanyMs} ms, dopłata ${q.doplata} ms (środkowa połowa rund ${q.pewnosc.join(' … ')})`);
}
if (raport.kontrolaBezTlumu) console.log(`ten sam obrót zaraz po zdjęciu tłumu: gra ${raport.kontrolaBezTlumu.klatekNaS} kl/s, strona ${raport.kontrolaBezTlumu.gra.cpuMs} ms, karta ${raport.kontrolaBezTlumu.gra.kartaMs} ms`);
console.log(raport.zle.length ? `NIE PRZESZŁO (${raport.zle.length})` : 'OK');
await sleep(50);
process.exit(raport.zle.length ? 1 : 0);
