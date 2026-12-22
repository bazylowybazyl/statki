// Hologram okrętu w kokpicie NOWEJ GRY (`gra.html`, przełącznik F2 „Kadłub i tarcza w kokpicie”): zrzuty, sprawdzenie
// przełączania na żywo, prawdziwe trafienia, reset, chowanie z HUD-em i koszt. Własny serwer Vite z drzewa (wolny port,
// NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU (wspolne.mjs).
//
//   node scripts/webgpu/hologram-gra.mjs [--out .tmp/hologram-gra] [--rozm 1600x900] [--okret atlas|supercapital-tn|supercapital-mars]
//        [--start stocznia|kosmos] [--tryby start,przelacznik,radar,tla,walka,uszkodzenia,smierc,okno,oknoSeria,koszt] [--wrogow 3] [--limit 240] [--query …]
// `--start`: stocznia — tak jak zaczyna gracz (jasna droga przy R01, trudne tło hologramu), kosmos — bez makiety stoczni (walka).
//
// Tryby:
//  • start — zrzut po odsłonięciu, wycinek hologramu, liczby (budowa bryły, trójkąty, cel);
//  • przelacznik — hologram → łuki → hologram na żywo (hak panelu F2), H chowa i oddaje, Pause — hologram stoi;
//  • radar — radar 3D w kopule przy łukach i przy hologramie, w trzech wielkościach okna: płótno na tarczy kopuły i na całym pikselu,
//    na wierzchu poza jego przyciskami, hologram na nie nie wchodzi, klik w kontakt namierza;
//  • tla — hologram na jasnym i ruchliwym tle w spokoju i w walce, z podkładem (`szklo`) i bez niego;
//  • walka — wrogowie z AI strzelają w gracza: trafienia pola, spadek tarczy (prawdziwe zdarzenia walki z workera);
//  • uszkodzenia — seria strzałów rdzenia wprost w kadłub gracza (rozkaz `strzelM`, bez pola): burta, dziób, stan po kolei,
//    zgodność dziur z okrętem, F9 — hologram znów cały;
//  • smierc — wybuch reaktora gracza: wrak na hologramie zgodny z okrętem i bez pulsu, F9 — hologram znów cały;
//  • okno — zmiana rozmiaru okna w biegu (F11, przeciągnięty brzeg): hologram na swoim miejscu, cel w nowej wielkości;
//  • oknoSeria — 12 zmian okna pod rząd z włączonym hologramem (po `smierc`: wybuch, F9 i od razu okno), bez zrzutów;
//  • koszt — CPU i GPU klatki: łuki / hologram w rytmie gry / hologram rysowany w każdej klatce, `--rund` 6 na przemian, najdłużej `--kosztS` 75 s.
// Wynik: <out>/*.png, <out>/raport.json. Kod wyjścia 1: błąd strony / konsoli, pipeline w klatce albo niespełniony warunek.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/hologram-gra');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const tryby = String(args.tryby || 'start,przelacznik,walka,uszkodzenia').split(',').filter(Boolean);
const okret = String(args.okret || 'atlas'), P = args.przedrostek ? `${args.przedrostek}-` : '';
mkdirSync(out, { recursive: true });

const HAK = 'window.__gra', IF = `${HAK}.interfejs`, ID = 'hologramOkretu';
const raport = { czas: new Date().toISOString(), rozm: [W, H], okret, tryby, zrzuty: [], sceny: {}, zle: [] };
let kod = 0;
const { server, base } = await startVite(5560 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const straznik = setTimeout(async () => {
  console.error('LIMIT — przebieg przerwany');
  for (const b of L.errors().slice(0, 10)) console.log('  ', String(b).slice(0, 900));
  try { await chrome.close(); } catch { /* już zamknięty */ }
  try { await server.close(); } catch { /* już zamknięty */ }
  process.exit(2);
}, Number(args.limit || 240) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 90000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const stats = () => json(`${HAK}.stats()`);
/** n klatek gry. Pętla strony staje po 20 błędnych klatkach z rzędu i `runFrames` nie wróciłoby nigdy — stąd limit i lista błędów. */
const klatki = async (n) => {
  const r = await json(`Promise.race([${HAK}.runFrames(${n}), new Promise((ok) => setTimeout(() => ok('stoi'), 20000))])`);
  if (r === 'stoi') throw new Error(`pętla gry stoi: ${JSON.stringify((await stats()).bledy.slice(-3)).slice(0, 1800)}`);
  return r;
};
const holo = async () => (await json(`${IF}.stan()`)).hologram;
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };
const mediana = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
const warunek = (ok, opis) => { if (!ok) { raport.zle.push(opis); kod = 1; console.log(`  ŹLE: ${opis}`); } return ok; };
const zrzut = async (nazwa) => { const f = join(out, `${P}${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${P}${nazwa}.png`); return f; };
/** Wycinek zrzutu wokół hologramu i kopuły. */
const wycinek = (plik, nazwa, x0, y0, w, h) => {
  const a = readPng(plik);
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); w = Math.min(a.width - x0, Math.round(w)); h = Math.min(a.height - y0, Math.round(h));
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(a.data.subarray(((y0 + y) * a.width + x0) * 4, ((y0 + y) * a.width + x0 + w) * 4), y * w * 4);
  const f = join(out, `${P}${nazwa}.png`); writePng(f, { width: w, height: h, data: d }); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/'));
  return { data: d, width: w, height: h };
};
/** Udział pikseli różnych o więcej niż 24 / 255 w górnych 70% wycinków (sam model z powłoką, bez liczb i szyny broni). */
const roznica = (a, b) => { const m = a.width * Math.floor(a.height * 0.7); let n = 0; for (let i = 0; i < m; i++) { let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(a.data[i * 4 + k] - b.data[i * 4 + k])); if (d > 24) n++; } return +(n / m).toFixed(3); };
let px = null;                                               // prostokąt hologramu (px CSS)
const zrzutHolo = async (nazwa, calosc = false) => {
  const f = await zrzut(nazwa), q = px, s = W / 2 - q.x;
  if (calosc) wycinek(f, `${nazwa}-kokpit`, q.x - 20, q.y - 30, 2 * s + 40, H - q.y + 30);
  return wycinek(f, `${nazwa}-holo`, q.x - 6, q.y - 6, q.w + 12, H - q.y + 6);
};
/** Strzał rdzenia w kadłub gracza: początek i kierunek w ramie okrętu (bez pola tarczy). */
const wKadlub = (lista) => json(`(async () => { const w = ${HAK}.wnetrze, i = w.fiz.okrety.indexOf(w.fiz.gracz); let n = 0;
  for (const [b, o, d] of ${JSON.stringify(lista)}) { const l = Math.hypot(...d); const r = await w.F.zdalna.rozkaz('strzelM', b, o[0], o[1], o[2], d[0] / l, d[1] / l, d[2] / l, i); if (r && r.trafienie !== false) n++; } return n; })()`);
const obrys = () => json(`(() => { const o = ${HAK}.wnetrze.fiz.gracz.d.obrys; return { x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1, z0: o.z0, z1: o.z1 }; })()`);
const stanGracza = () => json(`(() => { const ok = ${HAK}.wnetrze.fiz.gracz, h = ${IF}.hologram(), S = ok.stan.stan; let w = 0, wh = 0, zerw = 0, maks = 0;
  for (let o = 0; o < S.length; o++) if (S[o] !== 0) w++;
  if (h) for (let o = 0; o < h.holo.nPlyt; o++) { if (h.holo.stanPlyt[o * 4 + 1] >= 0) wh++; maks = Math.max(maks, h.holo.stanPlyt[o * 4]); }
  for (let e = 0; e < ok.zerw.length; e++) if (ok.zerw[e]) zerw++;
  return { kadlub: ok.wnStan ? ok.wnStan.kadlub : null, rdzen: ok.wnStan ? ok.wnStan.rdzen : null, tarcza: ok.tarcza ? +ok.tarcza.udzial().toFixed(3) : null, stanTarczy: ok.tarcza ? ok.tarcza.stan : null,
    plytNaOkrecieBrak: w, plytWHologramieBrak: wh, belekZerwanych: zerw, uszkodzenia: ok.uszkodzenia ? ok.uszkodzenia.length : 0, zuzycieMaks: +maks.toFixed(3), zniszczony: !!ok.zniszczony }; })()`);

try {
  const q = [args.query, `okretGracza=${okret}`, args.start === 'kosmos' ? 'stoczniaKlocki=wylaczona' : ''].filter(Boolean).join('&');
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${q}` });
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 150000) throw new Error('strona nie wstała w 150 s');
    await sleep(400);
  }
  raport.gotowoscMs = Date.now() - t0;
  const s0 = await stats(), h0 = await holo();
  raport.start = { czasy: s0.czasy, uwagi: s0.uwagi, hologram: h0 };
  console.log(`gra gotowa w ${raport.gotowoscMs} ms; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}; uwagi ${JSON.stringify(s0.uwagi)}`);
  console.log(`  hologram: ${JSON.stringify(h0)}`);
  if (!warunek(h0 && h0.jest && h0.wl && h0.gotowy && h0.model === okret, `hologram stoi i jest rozgrzany po starcie (${JSON.stringify(h0)})`)) throw new Error('bez hologramu nie ma czego sprawdzać');
  px = h0.prostokat;
  const zoom0 = s0.kamera.zoom;

  for (const tr of tryby) {
    console.log(`== ${tr}`);
    if (tr === 'start') {
      await czekaj(3500);                                    // rozruch pola
      await zrzutHolo('start', true);
      raport.sceny.start = { stan: await stanGracza(), hologram: await holo() };
      console.log(`  ${JSON.stringify(raport.sceny.start)}`);
    }
    if (tr === 'przelacznik') {
      const wyb = (v) => json(`${HAK}.przelaczniki.wybierz('${ID}', '${v}')`);
      const lista = (await json(`${HAK}.przelaczniki.lista()`)).find((w) => w.id === ID);
      warunek(!!lista, 'przełącznik jest w panelu F2');
      await json(`${HAK}.przelaczniki.panel(true)`); await czekaj(400);
      warunek(await ev(`(() => { const e = document.querySelector('#przelaczniki-panel .wpis[data-id="${ID}"]'); e?.scrollIntoView({ block: 'center' }); return !!e; })()`), 'wpis hologramu jest w otwartym panelu F2');
      await czekaj(300); await zrzut('f2-panel');
      await json(`${HAK}.przelaczniki.panel(false)`);
      await wyb('luki'); await czekaj(500);
      const h1 = await holo(), l = await zrzutHolo('f2-luki', true);
      warunek(!h1.wl, `po „łuki” hologram jest wyłączony (${JSON.stringify(h1)})`);
      const strefa = (await json(`${IF}.stan()`)).ciala.strefy[8];
      warunek(strefa && strefa.x1 === 0, `strefa hologramu zerowana przy łukach (${JSON.stringify(strefa)})`);
      await wyb('hologram'); await czekaj(500);
      const h2 = await holo(), g = roznica(await zrzutHolo('f2-hologram', true), l);
      warunek(h2.wl && h2.rysunki === 1, `po „hologram” rysuje się znowu (${JSON.stringify(h2)})`);
      warunek(g > 0.2, `hologram widać, a przy łukach miejsce jest puste (różnica ${g})`);
      await ev(`document.body.classList.add('bez-hud')`); await czekaj(300);
      const b = roznica(await zrzutHolo('bez-hud'), l);
      await ev(`document.body.classList.remove('bez-hud')`); await czekaj(300);
      warunek(b < 0.5 * g, `H chowa hologram (różnica do łuków ${b}, z hologramem ${g})`);
      await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(300);
      const p = roznica(await zrzutHolo('pauza'), l);
      await json(`${HAK}.ustaw({ pauza: false })`);
      warunek(p > 0.2, `w pauzie hologram zostaje na ekranie (różnica ${p})`);
      raport.sceny.przelacznik = { hologram: g, bezHud: b, pauza: p };
      console.log(`  różnica obrazu do łuków: ${JSON.stringify(raport.sceny.przelacznik)}`);
    }
    if (tr === 'radar') {
      const mysz = (type, x, y, o = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...o }), wyn = [];
      const pomiar = () => json(`(() => {
        const e = ${IF}.radar3d.plotno(), k = e.getRootNode(), P = (q) => { const r = k.querySelector(q).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
        const r = P('#radar3d'), t = P('#radarCanvas'), nad = {}, R = r.w / 2; let na = 0, n = 0;
        for (let i = 1; i < 24; i++) for (let j = 1; j < 14; j++) {                     // siatka punktów w kopule: co leży na wierzchu
          const x = r.x + r.w * i / 24, y = r.y + r.h * j / 14;
          if (y < r.y + R && Math.hypot(x - r.x - R, y - r.y - R) > R - 3) continue;     // róg poza zaokrągleniem
          n++; const g = k.elementFromPoint(x, y); if (g === e) na++; else { const o = g ? g.id || g.className || g.tagName : 'nic'; nad[o] = (nad[o] || 0) + 1; }
        }
        const s = ${IF}.stan().ciala.strefy[8];
        return { plotno: r, piksele: [e.width, e.height], srodekX: r.x + R - t.x - t.w / 2, goraY: r.y - t.y, naWierzchu: na, punktow: n, nad, strefa: s, klastra: P('#cluster') }; })()`);
      for (const [w, h] of [[W, H], [5120, 1440], [1280, 720]]) {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await czekaj(900);
        const para = {};
        for (const v of ['luki', 'hologram']) {
          await json(`${HAK}.przelaczniki.wybierz('${ID}', '${v}')`); await czekaj(500);
          const m = para[v] = await pomiar(), q = m.plotno, gdzie = `${v} ${w}×${h}`;
          warunek(Math.abs(m.srodekX) <= 1 && Math.abs(m.goraY) <= 1, `${gdzie}: płótno radaru na tarczy kopuły (środek ${m.srodekX.toFixed(2)}, góra ${m.goraY.toFixed(2)} px)`);
          warunek(Math.abs(q.x - Math.round(q.x)) < 0.02 && Math.abs(q.y - Math.round(q.y)) < 0.02 && Math.abs(q.w - m.piksele[0]) < 0.02, `${gdzie}: płótno na całym pikselu, 1:1 (${JSON.stringify(q)}, ${m.piksele})`);
          warunek(v === 'luki' ? m.strefa.x1 === 0 : m.strefa.x1 > 0 && m.strefa.x1 <= q.x, `${gdzie}: hologram nie wchodzi na radar (${JSON.stringify(m.strefa)})`);
          const cel = (await json(`${IF}.radar3d.wskazania()`)).find((o) => o.kind === 'ship' && o.id);
          if (warunek(!!cel, `${gdzie}: na radarze jest okręt do namierzenia`)) {
            await json(`${IF}.namierz(null)`);
            await mysz('mouseMoved', cel.x, cel.y); await mysz('mousePressed', cel.x, cel.y, { button: 'left', buttons: 1, clickCount: 1 }); await czekaj(200);
            await mysz('mouseReleased', cel.x, cel.y, { button: 'left', clickCount: 1 }); await klatki(4);
            const n = (await json(`${IF}.stan()`)).namiar; m.klik = n.id === cel.id;
            warunek(m.klik, `${gdzie}: klik w kontakt namierza (${cel.id} → ${n.id})`);
            await json(`${IF}.namierz(null)`); await mysz('mouseMoved', w / 2, h * 0.3); await czekaj(200);
          }
          const f = await zrzut(`radar-${w}x${h}-${v}`), c = m.klastra; wycinek(f, `radar-${w}x${h}-${v}-kopula`, c.x - 60, c.y - 50, c.w + 120, h - c.y + 50);
        }
        const [a, b] = [para.luki, para.hologram];
        warunek(JSON.stringify(a.plotno) === JSON.stringify(b.plotno), `${w}×${h}: płótno stoi w tym samym miejscu w obu stanach`);
        warunek(a.naWierzchu === b.naWierzchu && JSON.stringify(a.nad) === JSON.stringify(b.nad), `${w}×${h}: na wierzchu to samo w obu stanach (${a.naWierzchu} / ${b.naWierzchu} z ${a.punktow}; ${JSON.stringify(a.nad)} / ${JSON.stringify(b.nad)})`);
        console.log(`  ${w}×${h}: płótno ${JSON.stringify(a.plotno)}, na wierzchu ${a.naWierzchu}/${b.naWierzchu} z ${a.punktow}, nad nim ${JSON.stringify(a.nad)}, klik ${a.klik}/${b.klik}, środek ${a.srodekX.toFixed(2)}/${b.srodekX.toFixed(2)}`);
        wyn.push({ okno: [w, h], ...para });
      }
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await czekaj(600);
      raport.sceny.radar = wyn;
    }
    if (tr === 'tla') {
      const H = `${IF}.hologram()`, uwaga = (v) => json(`(${H}._ostTraf = ${v ? `${H}.czas` : -1e9}, 1)`), szklo = (v) => json(`(${H}.holo.U.szklo.value = ${v})`);
      const kadry = [['a', null], ['b', { az: 150, kat: 84 }], ['c', { az: -60, kat: 80 }], ['d', { az: 40, kat: 20 }]];
      for (const [n, k] of kadry) {
        if (k) await json(`${HAK}.kamera(${JSON.stringify({ tryb: 'wolna', ...k })})`);
        await uwaga(false); await czekaj(1500); await zrzutHolo(`tlo-${n}-spokoj`);
        await uwaga(true); await czekaj(500); await zrzutHolo(`tlo-${n}-walka`);
        if (n === 'a') { await szklo(0); await czekaj(150); await zrzutHolo(`tlo-${n}-bez-szkla`); await szklo(0.5); }
      }
      await json(`${HAK}.kamera({ tryb: 'zablokowana' })`); await czekaj(900);
    }
    if (tr === 'walka') {
      const n = Number(args.wrogow || 3), przed = await holo();
      // gracz bierny (jak scena `aiPojedynek`): automat dział wyłączony, obrona punktowa tylko u wrogów
      await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawObrone?.('wrogowie') ?? null`);
      for (let i = 0; i < n; i++) await json(`${HAK}.ai.dodaj('bellator', { odl: ${2600 + i * 250}, bok: ${(i - (n - 1) / 2) * 1300} })`);
      const T = Date.now(), prob = [];
      let blysk = false, sl = false, bezPola = 0;
      while (Date.now() - T < Number(args.walkaS || 45) * 1000) {
        await czekaj(350);
        const g = await stanGracza(), h = await holo();
        prob.push([+((Date.now() - T) / 1000).toFixed(1), g.tarcza, g.kadlub, h.trafienPola, h.trafienKadluba]);
        if (!blysk && h.trafienPola > przed.trafienPola + 6) { blysk = true; await zrzutHolo('walka-1-trafienia-pola', true); }
        if (!sl && g.tarcza < 0.5) { sl = true; await zrzutHolo('walka-2-slaba-tarcza', true); }
        if (g.stanTarczy === 0 || g.stanTarczy === 3) { if (bezPola === 0) await zrzutHolo('walka-3-pole-padlo', true); if (++bezPola > 24) break; }
      }
      const h = await holo(), g = await stanGracza();
      await zrzutHolo('walka-4-koniec', true);
      raport.sceny.walka = { wrogow: n, przebieg: prob.filter((_, i) => i % 6 === 0 || i === prob.length - 1), stan: g, hologram: h };
      console.log(`  ${JSON.stringify(raport.sceny.walka.przebieg)}\n  ${JSON.stringify(g)}`);
      warunek(h.trafienPola > przed.trafienPola, 'zdarzenia trafień pola dochodzą do hologramu');
      for (const o of await json(`${HAK}.walka.okrety()`)) if (!o.gracz) await json(`${HAK}.walka.usunOkret(${o.id})`);
    }
    if (tr === 'uszkodzenia') {
      await json(`${HAK}.reset()`); await czekaj(1500);
      const ob = await obrys(), dl = ob.x1 - ob.x0, sz = ob.y1 - ob.y0, wyn = [];
      const los = (() => { let a = 12345; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; })();
      /** Seria w pas kadłuba: f0…f1 długości (0 rufa, 1 dziób), z prawej burty i z góry. */
      const seria = (ile, bron, f0, f1) => Array.from({ length: ile }, () => { const x = ob.x0 + dl * (f0 + (f1 - f0) * los()), y = ob.y0 + sz * (0.12 + 0.45 * los()); return [bron, [x, y - 900, 1200], [0, 900 - 200 * los(), -1200]]; });
      const etapy = [['1-lekkie', [...seria(10, 'ciezka', 0.55, 0.75), ...seria(4, 'rakieta', 0.58, 0.72)]],
        ['2-burta', [...seria(30, 'ciezka', 0.35, 0.8), ...seria(14, 'rakieta', 0.4, 0.75)]],
        ['3-ciezkie', [...seria(50, 'ciezka', 0.1, 0.95), ...seria(26, 'rakieta', 0.2, 0.95)]]];
      for (const [nazwa, lista] of etapy) {
        const n = await wKadlub(lista); await czekaj(1900);
        const g = await stanGracza(); wyn.push({ nazwa, strzalow: lista.length, trafien: n, ...g });
        await zrzutHolo(`uszk-${nazwa}`, true);
        console.log(`  ${nazwa}: ${JSON.stringify(wyn[wyn.length - 1])}`);
        if (!g.zniszczony) warunek(g.uszkodzenia > 0 && g.zuzycieMaks > 0, `${nazwa}: bajty uszkodzeń dochodzą z workera`);
        warunek(g.plytWHologramieBrak >= g.plytNaOkrecieBrak, `${nazwa}: płyty zerwane z okrętu znikają z hologramu (${g.plytWHologramieBrak} / ${g.plytNaOkrecieBrak})`);
      }
      // przełączenie na łuki i z powrotem przy uszkodzonym okręcie: ten sam stan, bez odlotów
      await json(`${HAK}.przelaczniki.wybierz('${ID}', 'luki')`); await czekaj(300);
      await json(`${HAK}.przelaczniki.wybierz('${ID}', 'hologram')`); await czekaj(300);
      await zrzutHolo('uszk-4-po-przelaczeniu', true);
      await json(`${HAK}.kamera({ zoom: ${zoom0 * 2.4} })`); await czekaj(900); await zrzut('uszk-5-okret-z-bliska'); await json(`${HAK}.kamera({ zoom: ${zoom0} })`);
      await json(`${HAK}.reset()`); await czekaj(3500);
      const g = await stanGracza(); await zrzutHolo('uszk-6-po-F9', true);
      raport.sceny.uszkodzenia = { etapy: wyn, poF9: g };
      console.log(`  po F9: ${JSON.stringify(g)}`);
      warunek(g.plytWHologramieBrak === 0 && g.zuzycieMaks < 0.02, `po F9 hologram jest cały (${JSON.stringify(g)})`);
    }
    if (tr === 'smierc') {
      await json(`${HAK}.reset()`); await czekaj(2500);
      const id = await json(`${HAK}.wnetrze.fiz.gracz.id`), zyje = () => json(`${IF}.hologram().holo.U.zyje.value`);
      warunek(await zyje() === 1 && await json(`${HAK}.wnetrznosci.zniszczRdzen(${id})`), 'okręt żyje i rozkaz wybuchu reaktora doszedł');
      await czekaj(350); await zrzutHolo('smierc-1-wybuch', true);
      await czekaj(3000); await zrzutHolo('smierc-2-wrak', true);
      const g = await stanGracza();
      console.log(`  wrak: ${JSON.stringify(g)}`);
      warunek(g.zniszczony && g.plytNaOkrecieBrak > 100 && g.plytWHologramieBrak >= g.plytNaOkrecieBrak, `wybuch wyrwał płyty, hologram ma te same dziury (${g.plytWHologramieBrak} / ${g.plytNaOkrecieBrak})`);
      warunek(await zyje() === 0, 'wrak nie pulsuje');
      await json(`${HAK}.reset()`); await czekaj(3500);
      const po = await stanGracza(); await zrzutHolo('smierc-3-po-F9', true);
      raport.sceny.smierc = { wrak: g, poF9: po };
      warunek(!po.zniszczony && po.plytWHologramieBrak === 0 && await zyje() === 1, `po F9 okręt i hologram są całe (${JSON.stringify(po)})`);
    }
    if (tr === 'okno') {
      const wyn = [], naOkno = (w, h) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      // najpierw sama gra (łuki): błąd tutaj nie jest błędem hologramu
      await json(`${HAK}.przelaczniki.wybierz('${ID}', 'luki')`); await naOkno(1920, 1080); await czekaj(1200);
      console.log(`  łuki 1920×1080: klatka ${(await stats()).klatka.numer}, błędy ${(await stats()).bledy.length}`);
      await json(`${HAK}.przelaczniki.wybierz('${ID}', 'hologram')`); await czekaj(600);
      console.log(`  hologram 1920×1080: klatka ${(await stats()).klatka.numer}, błędy ${(await stats()).bledy.length}`);
      for (const [w, h] of [[2560, 1080], [1280, 720], [W, H]]) {
        await naOkno(w, h); await czekaj(1200);
        const g = await holo(), q = g.prostokat, okno = await json('({ w: innerWidth, h: innerHeight })');
        wyn.push({ okno, prostokat: q, cel: g.cel });
        const f = await zrzut(`okno-${w}x${h}`); wycinek(f, `okno-${w}x${h}-kokpit`, q.x - 20, q.y - 30, 2 * (w / 2 - q.x) + 40, h - q.y + 30);
        console.log(`  ${JSON.stringify(wyn[wyn.length - 1])}`);
        warunek(okno.w === w && okno.h === h, `okno ${w}×${h} ustawione (${JSON.stringify(okno)})`);
        warunek(q.x > 0 && q.x + q.w < w / 2 && q.y > h / 2 && q.y + q.h < h, `hologram po lewej stronie kopuły w oknie ${w}×${h} (${JSON.stringify(q)})`);
        warunek(Math.abs(g.cel[0] - q.w * 2) <= 1 && Math.abs(g.cel[1] - q.h * 2) <= 1, `cel w nowej wielkości (${g.cel} dla ${JSON.stringify(q)})`);
        warunek(g.jest && g.wl && g.rysunki === 1, `hologram dalej się rysuje (${JSON.stringify(g)})`);
      }
      raport.sceny.okno = wyn;
    }
    if (tr === 'oknoSeria') {
      // zmiany okna pod rząd, od razu z hologramem (bez przejścia przez łuki) — najlepiej po trybie `smierc`: wybuch, F9, okno
      const R = [[2560, 1080], [1280, 720], [1920, 1080], [W, H]], n0 = (await stats()).klatka.numer;
      for (let i = 0; i < 12; i++) {
        const [w, h] = R[i % R.length];
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await czekaj(500);
        const g = await holo(), q = g.prostokat;
        warunek(g.wl && g.rysunki === 1 && Math.abs(g.cel[0] - q.w * 2) <= 1 && q.x + q.w < w / 2 && q.y + q.h < h, `zmiana ${i + 1}: hologram w oknie ${w}×${h} (${JSON.stringify(g)})`);
      }
      const st = await stats();
      console.log(`  12 zmian okna: klatek ${st.klatka.numer - n0}, błędy ${st.bledy.length}, pipeline'y w klatce ${st.klatka.pipelineSync ?? '—'}`);
      raport.sceny.oknoSeria = { klatek: st.klatka.numer - n0, bledy: st.bledy.length };
    }
    if (tr === 'koszt') {
      // Liczone na stronie, warianty na przemian, znaczniki czasu karty w KAŻDEJ klatce (próbka zegara = średnia klatek jednej paczki, więc
      // rytm 60 Hz hologramu wchodzi do niej w swojej proporcji). „kazda” = okręt rysowany w każdej klatce, najgorszy przypadek. Inne
      // programy na karcie tylko DODAJĄ czasu do znaczników, stąd dolny kwartyl fazy; faza bez próbek (karta zajęta) odpada z porównania.
      await json(`${HAK}.reset()`); await czekaj(3500);
      const w = await json(`(async () => {
        const g = ${HAK}, C = g.wnetrze.Core3D, H = ${IF}.hologram(), raf = () => new Promise(requestAnimationFrame);
        const kw = (A, p) => { const B = A.slice().sort((x, y) => x - y); return B.length > 2 ? B[Math.min(B.length - 1, Math.floor(p * B.length))] : null; };
        const coIle = C.gpuTimerSampleEvery, rytm = H.rytm, W3 = ['luki', 'kazda', 'gra'], rundy = [];
        C.gpuTimerSampleEvery = 1;
        const faza = async (k) => {
          g.przelaczniki.wybierz('${ID}', k === 'luki' ? 'luki' : 'hologram'); H.rytm = k === 'kazda' ? 0 : 1 / 60;
          for (let i = 0; i < 60; i++) await raf();
          const gpu = [], cpu = [], holo = []; let s = C.gpuFrameSamples, pomin = 2; const n0 = g.stats().klatka.numer, t0 = performance.now();
          while (gpu.length < 12 && performance.now() - t0 < 6000) {
            await raf(); if (C.gpuFrameSamples === s) continue; s = C.gpuFrameSamples; if (pomin-- > 0) continue;   // dwie pierwsze paczki — jeszcze poprzednia faza
            gpu.push(C.gpuFrameMs); cpu.push(g.stats().klatka.cpuMs); holo.push(k === 'luki' ? 0 : H.stat.ms);
          }
          return { gpu: kw(gpu, 0.25), cpu: kw(cpu, 0.5), holo: kw(holo, 0.5), probek: gpu.length, klatek: g.stats().klatka.numer - n0, ms: Math.round(performance.now() - t0) };
        };
        const t0 = performance.now();
        for (let r = 0; r < ${Number(args.rund || 6)} && performance.now() - t0 < ${Number(args.kosztS || 75) * 1000}; r++) { const x = {}; for (const k of r % 2 ? W3.slice().reverse() : W3) x[k] = await faza(k); rundy.push(x); }
        C.gpuTimerSampleEvery = coIle; H.rytm = rytm; g.przelaczniki.wybierz('${ID}', 'hologram');
        return { rundy, zegar: C._gpuClock ? C._gpuClock.stats : null };
      })()`, 200000);
      const W3 = ['luki', 'kazda', 'gra'], zaokr = (v, n = 3) => (Number.isFinite(v) ? +v.toFixed(n) : null), R = w.rundy;
      const roz = (k, pole) => R.filter((r) => r[k][pole] != null && r.luki[pole] != null).map((r) => r[k][pole] - r.luki[pole]);
      raport.sceny.koszt = { rund: R.length, zegar: w.zegar, rundy: R };
      for (const k of W3) {
        const dG = roz(k, 'gpu'), dC = roz(k, 'cpu'), sr = (pole) => zaokr(mediana(R.map((r) => r[k][pole]).filter((v) => v != null)));
        raport.sceny.koszt[k] = { gpuMs: sr('gpu'), cpuMs: sr('cpu'), hologramCpuMs: sr('holo'), wiecejGpuMs: zaokr(mediana(dG)), wiecejCpuMs: zaokr(mediana(dC)), rundyGpu: dG.map((x) => zaokr(x)),
          probek: R.reduce((s, r) => s + r[k].probek, 0), klNaS: Math.round(1000 * R.reduce((s, r) => s + r[k].klatek, 0) / R.reduce((s, r) => s + r[k].ms, 0)) };
        console.log(`  ${k}: ${JSON.stringify(raport.sceny.koszt[k])}`);
      }
      warunek(roz('gra', 'gpu').length >= Math.max(2, R.length / 2), `pomiar karty ma dość próbek (par ${roz('gra', 'gpu').length} z ${R.length}, zegar ${JSON.stringify(w.zegar)})`);
    }
  }
  const s1 = await stats(), bl = [...s1.bledy, ...L.errors()];
  raport.koniec = { klatka: s1.klatka, krokMs: s1.fizyka.krokMs, krokMaxMs: s1.fizyka.krokMaxMs, pipelineSync: s1.pipelineSync, pipelineSyncNazwy: s1.pipelineSyncNazwy, uwagi: s1.uwagi };
  raport.bledy = bl;
  if (bl.length) { kod = 1; console.log(`BŁĘDY (${bl.length}):`); for (const b of bl.slice(0, 8)) console.log('  ', String(b).slice(0, 900)); }
  if (s1.pipelineSync) { kod = 1; console.log(`PIPELINE'Y W KLATCE: ${s1.pipelineSync}`, s1.pipelineSyncNazwy); }
  console.log(`koniec: ${JSON.stringify(raport.koniec)}`);
} catch (e) {
  kod = 1; raport.blad = String(e?.stack || e);
  console.error('PRZEBIEG:', raport.blad.slice(0, 1500));
  for (const b of L.errors().slice(0, 10)) console.log('  ', String(b).slice(0, 900));
  try { await zrzut('blad'); } catch { /* strona nie odpowiada */ }
} finally {
  clearTimeout(straznik);
  writeFileSync(join(out, `${P}raport.json`), JSON.stringify(raport, null, 1));
  try { await chrome.close(); } catch { /* już zamknięty */ }
  try { await server.close(); } catch { /* już zamknięty */ }
}
process.exit(kod);
