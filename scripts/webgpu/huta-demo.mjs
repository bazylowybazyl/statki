// Zrzuty, serie i pomiary dema „huta — cały kompleks” (headless Chrome z GPU przez CDP, własny Vite 5458).
// (etap 4b-b baterii) `dema/huta.html` domyślnie otwiera baterię trzech pieców — harness mierzy JEDEN KOCIOŁ: adres z `bateria=0`.
//
//   node scripts/webgpu/huta-demo.mjs [--out .tmp/huta/kompleks/etap3/zrzuty] [--metal 0] [--rozmiar 1600x900|5120x1440]
//        [--tylko start,kadry,przeglad,seria,przejscia,estakada,ukos,komin,ksiega,naZywo,para,zgodnosc] [--query worker=0] [--prefiks nazwa]
//        [--ksiegaCzas 660] [--seriaCzas 200] [--naZywoCzas 6] [--port 5458]
//
//   start     pierwsza klatka po rozbiegu (stan startowy: wszystko pracuje) — kadry 1, 2, 3, X i przesyp T; czas rozbiegu
//   kadry     kadry kamery gry 1 / 2 / 3 / X w chwili dokarmiania (rozmiar z --rozmiar; 32:9 — 5120 × 1440)
//   przeglad  wszystkie widoki (mapa klawiszy) w jednej chwili dokarmiania
//   seria     SERIA kadru 1 (cały kompleks z kamery gry) co 2 s przez `--seriaCzas` s (domyślnie dwa obiegi)
//   przejscia SERIE PRZEJŚĆ MIĘDZY ELEMENTAMI z kamery gry co 1/15 s: Z — skrętarka → zwijarka (start, program KRĘGI),
//             W — zrzut → rura → wylewka → rękaw, N — nóż → wyrzut → chwyt → grzebień (ARKUSZE), P — przesyp (koniec
//             taśmy rudy → okap → taśma komory), K — kaseta: odjazd → tunel → szyb P-K (co 0,5 s)
//   ksiega    `--ksiegaCzas` s symulacji całości (≥ 6 obiegów): konta masy i rytm (kopiec, zapas, lej, statek, faza,
//             program) co 0,25 s → ksiega.json, bilans po każdym kroku, obiegi
//   naZywo    pętla na żywo (panel, krok w czasie rzeczywistym): kl/s, ms kroku strony i workera rudy, GPU, rysunki,
//             pipeline'y synchroniczne po starcie — widoki 1, 2, 3, X
//   para      pary kontrolne (zasada G) — jak w etapie 2
//   zgodnosc  ten sam przebieg z workerem rudy i z gospodarzem na wątku strony (skrót po rozbiegu + 60 s)
//   ukos      (etap 4) kino z ukosa z czterech stron wokół obrysu kompleksu + dwa kadry od końca linii
//   estakada  (etap 4) przejście ziarna zasiek → estakada → okap → komora co 1/15 s: z góry i z ukosa
//   magazyn   (runda 2, etap 2) MAGAZYN WYROBÓW: kadry X i 1 na starcie; serie co 1/15 s (JPEG) z kamery gry nad składem —
//             kaseta (koniec toru → przesuw → podnośnik → suwnica → miejsce), krąg (sanie → podnośnik → suwnica → miejsce),
//             wydanie najstarszej kasety i kręgu; ślad co krok 1/60 s (`<seria>.json` — wykresy
//             `.tmp/huta/kompleks/runda2/etap2/wykresy.py`); cały magazyn (kadr X) co 5 s przez `--magazynCzas` s i zapas co 1 s
//             (`85-zapas.json`); `--magazynCzesci start,kaseta,krag,wydanie,calosc`
//   komin     (etap 5) KOMIN I SMUGA: szereg modelu komina co 0,1 s przez `--kominCzas` s (komin.json — wykres
//             `.tmp/huta/kompleks/etap5/wykres.py`), seria kadru 1 co 0,5 s przez cały obieg, seria co 1/15 s od
//             topienia (wyrzuty z kupy → kłąb dochodzi do komina z opóźnieniem), ukos z dwóch stron, kadr 1 przy kłębie zrzutu
//   separator (runda 2, etap 4) seria widoku 9 (odciąg i zbiorniki) co 8 s przez `--separatorCzas` s + stan separatora
//             (`90-separator.json`: zebrane, do zbiorników, do kanału, emisja, napełnienie zbiorników)
// Strona kroczy tylko przez API (`__huta.simulate`, `seek`, `until`, `renderFrames`). Raport: raport.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, screenshotPng, repo } from './wspolne.mjs';
import { KOMPLEKS, ODBIOR } from '../../dema/ring-dzielnice/huta/kompleks/uklad.js';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
if (W > 5120 || H > 1440) throw new Error('kadr najwyżej 5120 × 1440');
const out = resolve(repo, args.out || '.tmp/huta/kompleks/etap3/zrzuty');
mkdirSync(out, { recursive: true });
const metal = Number(args.metal || 0);
const only = args.tylko ? String(args.tylko).split(',') : null;
const want = (k) => !only || only.includes(k);
const pre = args.prefiks ? `${args.prefiks}-` : '';
const q = args.query ? `&${args.query}` : '';

const { server, base } = await startVite(Number(args.port || 5458));
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 900000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], metal, zrzuty: {}, serie: {} };
const r2 = (v) => +(+v).toFixed(2);

async function open(query) {
  await cdp.send('Page.navigate', { url: `${base}/dema/huta.html?bateria=0&${query}` });
  const ok = await waitFor(cdp, 'window.__huta && (window.__huta.ready || window.__huta.errors.length > 0)', 900000);
  if (!ok) throw new Error('demo nie wstało');
  const errs = await ev('window.__huta.errors');
  if (errs.length) throw new Error(`błąd strony: ${errs[0]}`);
}
const stats = () => ev('window.__huta.stats()');
const pick = (s, p = null) => ({
  czas: r2(s.time), krok: s.steps, faza: s.phase, wFazie: r2(s.phaseT), obieg: s.cycle, widok: s.view,
  ruda: { statek: s.ruda.statek, kopiecT: r2(s.ruda.kopiecT), dostepneT: r2(s.ruda.dostepneT), tasmaT: r2(s.ruda.tasmaT) },
  przesyp: s.przesyp, sterownik: s.sterownik.plan, linia: s.linia, wyroby: p,
  ksiega: { ok: s.ksiega.ok, bilans: s.ksiega.bilans, zlychKrokow: s.ksiega.zlychKrokow },
  rysunki: s.calls, syncPoStarcie: s.pipelines.syncAfterReady, bledy: s.errors.length
});
async function shot(name, frames = 3, log = true) {
  await ev(`window.__huta.renderFrames(${frames})`);
  const file = `${pre}${name}.png`;
  await screenshotPng(cdp, join(out, file));
  const s = await stats();
  const p = await ev('window.__huta.products()');
  report.zrzuty[file] = pick(s, p);
  if (log) console.log(file, `t=${s.time.toFixed(1)}s`, s.phase, `+${s.phaseT.toFixed(1)}`, s.ruda.statek, `kopiec ${s.ruda.kopiecT.toFixed(0)} t`, p ? p.program : '', 'rys.', s.calls, 'sync', s.pipelines.syncAfterReady, 'bilans', s.ksiega.ok ? 0 : JSON.stringify(s.ksiega.styki));
  return { s, p };
}
const sim = (t) => ev(`window.__huta.simulate(${t})`);
const view = (k) => ev(`window.__huta.view(${JSON.stringify(k)})`);
/** Kamera z góry nad punktem komory (xk, zk) — współrzędne kompleksu: x = xk + XC, z = zk + ZC (`kompleks/uklad.js`). */
const camK = (xk, zk, zoom) => ev(`window.__huta.camera(${xk + KOMPLEKS.XC}, ${zk + KOMPLEKS.ZC}, ${zoom}, 0)`);
/** Seria `n` klatek co `dt` s; `setCam` przed każdą klatką. */
async function series(tag, n, dt, setCam) {
  const rows = [];
  for (let k = 0; k < n; k++) {
    await setCam();
    const { s, p } = await shot(`${tag}-${String(k).padStart(3, '0')}`, 2, k % 15 === 0);
    rows.push({ k, ...pick(s, p) });
    if (k + 1 < n) await sim(dt);
  }
  const s = await stats();
  report.serie[tag] = { dt, klatek: n, syncPoStarcie: s.pipelines.syncAfterReady, syncLista: s.pipelines.syncAfterReadyList, wiersze: rows };
  console.log('seria', tag, n, 'klatek, sync po starcie', s.pipelines.syncAfterReady);
}

try {
  await open(`shot=1&metal=${metal}${q}`);
  const s0 = await stats();
  const p0 = await ev('window.__huta.products()');
  report.start = {
    czas: r2(s0.time), kroki: s0.steps, faza: s0.phase, wFazie: r2(s0.phaseT), obieg: s0.cycle, statek: s0.ruda.statek, kopiecT: r2(s0.ruda.kopiecT),
    wyroby: p0, linia: s0.linia, rozbiegMs: Math.round(s0.sim.runUpMs), rozbiegKroki: s0.sim.runUpSteps, rozbiegCzekan: s0.sim.runUpWaits,
    msKrokuStronyRozbieg: r2(s0.sim.stepMs), syncPrzedStartem: s0.pipelines.sync, syncLista: s0.pipelines.syncList, worker: s0.worker
  };
  console.log('start', JSON.stringify(report.start));
  if (want('start')) for (const v of ['1', '2', '3', 'X', 'T']) { await view(v); await shot(`00-start-w${v}`); }
  if (want('poziom')) {
    // (runda 2) POZIOM GRY: widok C (komin i smuga — ujęcie zrzutu użytkownika) i kadr 1 w stanie startowym + rzut linii
    // poziomu gry (płaszczyzna statku, h = 0 nad płaszczyzną) na ekran — do kopii roboczej zrzutu z zaznaczonym poziomem
    // (`.tmp/huta/kompleks/runda2/poziom.py`); w demie nic się nie rysuje
    const lay = await ev('window.__huta.layout()');
    const XCk = lay.XC;
    const ZCk = lay.ZC;
    const ring = [];
    for (let k = 0; k <= 96; k++) { const a = (k / 96) * Math.PI * 2; ring.push([XCk + Math.cos(a) * 650, 0, ZCk + Math.sin(a) * 650]); }
    const S = lay.stanowisko;
    const st = [[S.x0, 0, S.z0], [S.x1, 0, S.z0], [S.x1, 0, S.z1], [S.x0, 0, S.z1], [S.x0, 0, S.z0]];
    const bb = lay.bbox;
    const box = [[bb[0], 0, bb[1]], [bb[2], 0, bb[1]], [bb[2], 0, bb[3]], [bb[0], 0, bb[3]], [bb[0], 0, bb[1]]];
    const proj = {};
    // kocioł na obrazie: tworząca płaszcza (r 575) od strony kamery widoku C — od płaszczyzny gry (h 0) do kołnierza
    // (h = LIFT, 1:1) i do wysokości, jaką dałaby konwencja gry × 0,42 nad płaszczyzną
    const lift = lay.LIFT || 0;
    for (const v of ['C', '1']) {
      await view(v);
      await shot(`05-poziom-w${v}`);
      proj[v] = { kolo: await ev(`window.__huta.project(${JSON.stringify(ring)})`), stanowisko: await ev(`window.__huta.project(${JSON.stringify(st)})`), obrys: await ev(`window.__huta.project(${JSON.stringify(box)})`) };
      if (v === 'C') {
        const az = await ev('window.__huta.cineState().az');
        const gx = XCk + Math.cos(az) * 575;
        const gz = ZCk + Math.sin(az) * 575;
        const pts = await ev(`window.__huta.project(${JSON.stringify([[gx, 0, gz], [gx, lift, gz], [gx, lift * 0.42, gz]])})`);
        proj[v].kociol = { pkt: pts, px11: +Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]).toFixed(1), px042: +Math.hypot(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1]).toFixed(1), lift };
        console.log('kocioł nad płaszczyzną gry (widok C):', JSON.stringify(proj[v].kociol));
      }
    }
    writeFileSync(join(out, `${pre}05-poziom.json`), JSON.stringify({ rozmiar: [W, H], layout: lay, proj }) + '\n');
  }
  if (want('przejscia')) {
    // Z: start (program KRĘGI) — skrętarka → zwijarka; kamera gry nad zwijarkami (WIDOKI_DZ.zwijGora)
    await series('31-przejscieZ-zwijarka', 45, 1 / 15, () => camK(3950, 480, 0.75));
    // W: zrzut → masa w leju → rura → wylewka → struga → rękaw (kamera gry nad komorą i rękawem)
    await ev('window.__huta.seek("zrzut", 0)');
    await series('32-przejscieW-zrzut', 120, 1 / 15, () => camK(700, -150, 0.5));
    // N: ARKUSZE po zrzucie — nóż → wyrzut → lot → chwyt → przechył → grzebień
    await ev('window.__huta.until((s) => s.linia && s.linia.program === "ARKUSZE", 120, 0.5)');
    await sim(4);
    await series('33-przejscieN-noz-chwyt', 60, 1 / 15, () => camK(3650, -300, 0.8));
    // P: przesyp — czoło reszty wsadu dojeżdża do końca taśmy rudy przy prawie pustej taśmie komory
    await ev('window.__huta.until((s) => s.przesyp.kolejka > 0 && s.przesyp.tasmaKomory < 150, 120, 1/30)');
    await series('34-przejscieP-przesyp', 60, 1 / 15, () => ev(`window.__huta.camera(${KOMPLEKS.tail.x - 10}, ${KOMPLEKS.tail.z}, 1.6, 0)`));
    // K: pełna kaseta odjeżdża → odbiór → wyjazd bramą WYJAZD na plac odbioru P-K (co 0,5 s)
    await ev('window.__huta.until(() => { const p = window.__huta.products(); return p && p.kasety.some((c) => c[0] === "odjazd"); }, 120, 0.25)');
    await series('35-przejscieK-kaseta', 40, 0.5, () => ev(`window.__huta.camera(${ODBIOR.PK.x - 700}, ${ODBIOR.PK.z - 150}, 0.62, 0)`));
  }
  if (want('estakada')) {
    // (etap 4) R: PRZEJŚCIE ZIARNA zasiek → zasuwy → taśma → mur → ESTAKADA → okap → komora (co 1/15 s): kupa zamawiana
    // 2 s po początku zrzutu — czoło strugi rudy rusza spod zasuw i jedzie ok. 9 s do przesypu. Kamera gry z góry
    // (obrót −90°, zbliżenie 0,69 — ziarno ok. 4 px) i, przy następnym zrzucie, kino z ukosa od zachodu
    // (runda 2) kupa zamawiana 0,5 s przed zrzutem (w odsuwie), taśma pod górę 3 848 j. — czoło jedzie ok. 12 s do przesypu
    await ev('window.__huta.seek("odsuw", 2.0)');
    await series('36-przejscieR-estakada-gora', Number(args.estakadaKlatek || 200), 1 / 15, () => ev('window.__huta.camera(150, 9620, 0.6, -Math.PI / 2)'));
    await ev('window.__huta.seek("odsuw", 2.0)');
    await series('37-przejscieR-estakada-ukos', Number(args.estakadaKlatek || 200), 1 / 15, () => ev('window.__huta.cine(Math.PI + 0.35, 0.42, 2600, 100, 250, 9500)'));
  }
  if (want('ukos')) {
    // (etap 4) UKOS Z CZTERECH STRON — kamera kina wokół środka obrysu kompleksu (`__huta.layout()`; stara strona bez
    // niej — obrys z etapu 3): az 0 — od końca linii (+x, kierunek ze zrzutu użytkownika), π/2 — od kosmosu (+z),
    // π — od zachodu (−x), −π/2 — od drogi (−z); do tego dwa bliższe kadry od końca linii (niżej i wyżej)
    await ev('window.__huta.seek("dokarmianie", 6)');
    const lay = await ev('window.__huta.layout ? window.__huta.layout() : null');
    const bb = lay ? lay.bbox : [-1010, 7350, 6160, 13450];
    const cx = (bb[0] + bb[2]) / 2;
    const cz = (bb[1] + bb[3]) / 2;
    const span = Math.max(bb[2] - bb[0], bb[3] - bb[1]);
    const cams = [
      ['a-od-konca-linii', 0.18, 0.42, span * 1.05], ['b-od-kosmosu', Math.PI / 2, 0.5, span * 1.1],
      ['c-od-zachodu', Math.PI - 0.15, 0.45, span * 1.1], ['d-od-drogi', -Math.PI / 2, 0.5, span * 1.1],
      ['e-od-konca-linii-nisko', 0.3, 0.26, span * 0.72], ['f-od-konca-linii-ostro', 0.1, 0.7, span * 0.8]
    ];
    for (const [name, az, el, dist] of cams) {
      await ev(`window.__huta.cine(${az}, ${el}, ${dist}, ${cx}, 0, ${cz})`);
      await shot(`60-ukos-${name}`);
    }
    report.ukos = { bbox: bb, srodek: [cx, cz], kamery: cams };
  }
  if (want('komin')) {
    const czesc = (k) => !args.kominCzesci || String(args.kominCzesci).split(',').includes(k);   // szereg, calosc, wyrzut, ukos
    // (etap 5) szereg modelu komina (bez zrzutów): co 0,1 s, pola jak `seria.mjs` etapu 5
    await open(`shot=1&metal=${metal}${q}`);
    const T = czesc('szereg') ? Number(args.kominCzas || 200) : 0;
    const rows = [];
    const t0 = Date.now();
    for (let k = 0; k * 0.1 < T; k++) {
      await ev('window.__huta.simulate(0.1, 0)');
      const r = await ev('(() => { const k = window.__huta.komin(); return [k.czas, k.faza, k.collectFlow, k.flow, k.tExit, k.tGas, k.vExit, k.dym, k.collected / 1536, k.emitted / 1536, k.flue / 1536, k.rozbieg, k.kleby]; })()');
      rows.push(r.map((v) => +(+v).toFixed(3)));
    }
    const fazy = await ev('window.__huta.ledger().fazy');
    if (rows.length) writeFileSync(join(out, `${pre}komin.json`), JSON.stringify({ pola: ['t', 'faza', 'zebrane', 'emisja', 'Twyl', 'Tgaz', 'vwyl', 'dym', 'zebraneCum', 'emisjaCum', 'wDrodze', 'rozbieg', 'kleby'], fazy, rows }) + '\n');
    report.komin = { szereg: rows.length, msSciany: Date.now() - t0, kleby: rows.length ? Math.max(...rows.map((r) => r[12])) : 0 };
    // seria kadru 1 co 0,5 s przez cały obieg (od początku zbierania)
    if (czesc('calosc')) {
      await ev('window.__huta.seek("zbieranie", 0)');
      await series('70-komin-calosc-co0_5s', Number(args.kominKlatek || 196), 0.5, () => view('1'));
    }
    // seria co 1/15 s od topienia: wyrzuty z kupy → kłąb przez rurę, kanał, wentylator i trzon do wylotu
    // kadr: komora (z kupą i wyrzutami) i komin ze smugą na jednym kadrze kamery gry
    if (czesc('wyrzut')) {
      await ev('window.__huta.seek("topienie", 2)');
      await series('71-komin-wyrzut-co1_15s', Number(args.wyrzutKlatek || 270), 1 / 15, () => ev(`window.__huta.camera(${KOMPLEKS.XC + 690}, 10050, 0.36, 0)`));
    }
    if (!czesc('ukos')) args.kominBezUkosu = 1;
    // ukos z dwóch stron przy ciągu w dokarmianiu i kadr 1 przy kłębie zrzutu
    if (!args.kominBezUkosu) {
    await ev('window.__huta.seek("dokarmianie", 10)');
    await view('C'); await shot('72-komin-ukos-wschod');
    await ev(`window.__huta.cine(2.75, 0.34, 4600, ${KOMPLEKS.XC + 890}, 0, 10200)`); await shot('72-komin-ukos-zachod');
    await ev(`window.__huta.cine(1.57, 0.5, 9000, ${KOMPLEKS.XC + 1390}, 0, 10300)`); await shot('72-komin-ukos-od-kosmosu');
    await view('1'); await shot('73-komin-dokarmianie-w1');
    await ev('window.__huta.seek("zrzut", 14)');
    await view('1'); await shot('73-komin-zrzut-w1');
    await view('C'); await shot('73-komin-zrzut-ukos');
    }
  }
  if (want('magazyn')) {
    // (runda 2, etap 2) MAGAZYN WYROBÓW: start (kadry X i 1), serie co 1/15 s z kamery gry — kaseta: koniec toru →
    // przesuw → podnośnik → suwnica → miejsce; krąg: sanie → podnośnik → suwnica → miejsce; wydanie najstarszego; ślad co
    // krok (1/60 s) do wykresów (suwnica, wyrób, podnośniki); cały magazyn co 5 s przez `--magazynCzas` s (zapas rośnie
    // i maleje, gradient żaru); zapas co 1 s. Klatki serii w JPEG (seria to setki klatek).
    const czesc = (k) => !args.magazynCzesci || String(args.magazynCzesci).split(',').includes(k);   // start, kaseta, krag, wydanie, calosc
    await open(`shot=1&metal=${metal}${q}`);
    const jpg = async (name) => {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86, captureBeyondViewport: false });
      writeFileSync(join(out, `${pre}${name}.jpg`), Buffer.from(data, 'base64'));
    };
    const slad = (id) => ev(`window.__huta.magazynSlad(${id})`);
    const MAGK = [9570, 8223, 0.4];
    const MAGR = [6420, 11060, 0.58];
    const camAt = (c) => ev(`window.__huta.camera(${c[0]}, ${c[1]}, ${c[2] * W / 1600}, 0)`);
    report.magazyn = {};
    /** Ślad wyrobu `id` krok po kroku (co 1/60 s), klatka co `every` kroków; koniec — `done(ślad)` po `tail` s. */
    async function trace(tag, id, cam, done, { every = 4, maxS = 60, tail = 2 } = {}) {
      const rows = [];
      let endAt = -1;
      let k = 0;
      for (; k < maxS * 60; k++) {
        const s = await slad(id);
        rows.push(s);
        if (endAt < 0 && done(s)) endAt = k + Math.round(tail * 60);
        if (k % every === 0) { await camAt(cam); await ev('window.__huta.renderFrames(1)'); await jpg(`${tag}-${String(k / every).padStart(3, '0')}`); }
        if (endAt >= 0 && k >= endAt) break;
        await ev('window.__huta.simulate(1 / 60, 1)');
      }
      writeFileSync(join(out, `${pre}${tag}.json`), JSON.stringify({ id, dt: 1 / 60, every, rows }) + '\n');
      const s = await stats();
      report.magazyn[tag] = { id, krokow: rows.length, klatek: Math.ceil(rows.length / every), syncPoStarcie: s.pipelines.syncAfterReady, bilans: s.ksiega.ok };
      console.log('magazyn', tag, 'wyrób', id, 'kroków', rows.length, 'sync', s.pipelines.syncAfterReady, 'księga', s.ksiega.ok);
    }
    const waitFor2 = (cond, max = 400, krok = 0.25) => ev(`window.__huta.until(() => { const m = window.__huta.magazyn(); return (${cond})(m); }, ${max}, ${krok})`);
    if (czesc('start')) {
      for (const v of ['X', '1']) { await view(v); await shot(`80-magazyn-start-w${v}`); }
      report.magazyn.start = await ev('window.__huta.magazyn()');
    }
    /** Następny NOWY wyrób rodzaju `typ` (id większe niż wszystkie dziś w magazynie; sprawdzanie co 1/15 s — wyrób
     *  przy wolnym podnośniku schodzi z końca toru w tym samym kroku). */
    const newest = async (typ) => {
      const m0 = await ev('window.__huta.magazyn()');
      const maxId = Math.max(-1, ...m0.wyroby.map((w) => w[0]));
      await waitFor2(`(m) => m.wyroby.some((w) => w[1] === ${typ} && w[0] > ${maxId})`, 400, 1 / 15);
      return ev(`window.__huta.magazyn().wyroby.find((w) => w[1] === ${typ} && w[0] > ${maxId})[0]`);
    };
    if (czesc('kaseta')) await trace('81-kaseta', await newest(0), MAGK, (s) => s.w && s.w[0] === 7, { maxS: 70 });
    if (czesc('krag')) await trace('82-krag', await newest(1), MAGR, (s) => s.w && s.w[0] === 7, { maxS: 70 });
    if (czesc('wydanie')) {
      // wydanie: suwnica dostaje zadanie WYDAJ (dojazd) — ślad tego wyrobu do zniknięcia ze stanowiska wydawania
      for (const [tag, bay, cam] of [['83-wydanie-kaseta', 0, MAGK], ['84-wydanie-krag', 1, MAGR]]) {
        await ev(`window.__huta.until(() => { const s = window.__huta.magazynSlad(-1); return s.sw.slice(${2 * bay}, ${2 * bay + 2}).some((q) => q[11] === 2 && q[9] === 1); }, 400, 1 / 15)`);
        const id = await ev(`window.__huta.magazynSlad(-1).sw.slice(${2 * bay}, ${2 * bay + 2}).find((q) => q[11] === 2 && q[9] === 1)[10]`);
        await trace(tag, id, cam, (s) => !s.w, { maxS: 60, tail: 1 });
      }
    }
    if (czesc('calosc')) {
      const T = Number(args.magazynCzas || 300);
      const zap = [];
      for (let k = 0; k * 5 <= T; k++) {
        await view('X');
        await shot(`85-magazyn-co5s-${String(k).padStart(3, '0')}`, 2, k % 12 === 0);
        for (let j = 0; j < 5; j++) { const s = await slad(-1); zap.push([+s.t.toFixed(2), s.zapas[0], s.zapas[1], s.czeka[0], s.czeka[1]]); await sim(1); }
      }
      const m = await ev('window.__huta.magazyn()');
      writeFileSync(join(out, `${pre}85-zapas.json`), JSON.stringify({ pola: ['t', 'zapasK', 'zapasR', 'czekaK', 'czekaR'], zap, koniec: m }) + '\n');
      report.magazyn.calosc = { klatek: Math.floor(T / 5) + 1, koniec: { zapas: m.zapas, wydane: m.wydane, przelew: m.przelew, awaria: m.awaria, ksiega: m.ksiega } };
    }
  }
  if (want('separator')) {
    // (runda 2, etap 4) SEPARATOR GAZU (SPEC § 9): seria widoku 9 (odciąg i zbiorniki) co 8 s przez `--separatorCzas` s
    // (domyślnie dwa obiegi) i stan separatora przy każdej klatce (zebrane, do zbiorników, do kanału, emisja, napełnienie)
    await open(`shot=1&metal=${metal}${q}`);
    const T = Number(args.separatorCzas || 200);
    const rows = [];
    for (let k = 0; k * 8 <= T; k++) {
      await view('9');
      await shot(`90-separator-w9-co8s-${String(k).padStart(3, '0')}`, 2, true);
      rows.push(await ev('(() => { const k = window.__huta.komin(); return [k.czas, k.faza, k.collected / 1536, k.inflow / 1536, k.toTanks / 1536, k.toFlue / 1536, k.emitted / 1536, k.tanks / 1536, k.oxyOut / 1536, k.tank0, k.tank1, k.tank2, k.tankFill, k.tankDrain, k.sepDym]; })()'));
      if ((k + 1) * 8 <= T) await sim(8);
    }
    writeFileSync(join(out, `${pre}90-separator.json`), JSON.stringify({ pola: ['t', 'faza', 'zebrane', 'separator', 'doZbiornikow', 'doKanalu', 'emisja', 'wZbiornikach', 'tlenDoSieci', 'f0', 'f1', 'f2', 'napelniany', 'oprozniany', 'udzialDymu'], rows }) + '\n');
    const s = await stats();
    report.separator = { klatek: rows.length, syncPoStarcie: s.pipelines.syncAfterReady, ksiega: s.ksiega.ok, koniec: rows[rows.length - 1] };
    console.log('separator', JSON.stringify(report.separator));
  }
  if (want('kadry') || want('przeglad')) {
    await open(`shot=1&metal=${metal}${q}`);
    await ev('window.__huta.seek("dokarmianie", 6)');
    if (want('kadry')) for (const v of ['1', '2', '3', 'X']) { await view(v); await shot(`10-kadr-${W}x${H}-w${v}`); }
    if (want('przeglad')) {
      const vs = await ev('window.__huta.views().map((v) => v.key)');
      for (const v of vs) { await view(v); await shot(`11-przeglad-w${v}`); }
    }
  }
  if (want('seria')) {
    await open(`shot=1&metal=${metal}${q}`);
    const T = Number(args.seriaCzas || 200);
    await series('20-seria-calosc-co2s', Math.round(T / 2) + 1, 2, () => view('1'));
  }
  if (want('ksiega')) {
    await open(`shot=1&metal=${metal}${q}`);
    const T = Number(args.ksiegaCzas || 660);
    const t0 = Date.now();
    for (let done = 0; done < T; done += 20) await sim(Math.min(20, T - done));
    const s = await stats();
    const led = await ev('window.__huta.ledger()');
    writeFileSync(join(out, `${pre}ksiega.json`), JSON.stringify(led) + '\n');
    report.ksiega = { czasSymulacji: T, msSciany: Date.now() - t0, koniec: s.ksiega, rytm: s.rytm, linia: s.linia, msKroku: r2(s.sim.stepMs), msKrokuSzczyt: r2(s.sim.stepMax), postoje: s.sim.stalls, rudaMsKroku: r2(s.ruda.msKroku), rudaMsSzczyt: r2(s.ruda.msKrokuSzczyt) };
    console.log('księga', JSON.stringify(report.ksiega));
    await view('1');
    await shot('30-po-ksiedze-w1');
  }
  if (want('naZywo')) {
    await open(`metal=${metal}${q}`);
    const s1 = await stats();
    report.naZywo = { rozbiegMs: Math.round(s1.sim.runUpMs) };
    // pierwsze 3 s pętli na żywo (start): profil kroku, kroki ponad budżet, postoje
    await sleep(3000);
    report.naZywo.start = { prof: await ev('window.__huta.prof()'), postoje: (await stats()).sim.stalls };
    console.log('start na żywo', JSON.stringify(report.naZywo.start));
    const D = Number(args.naZywoCzas || 6);
    for (const v of ['1', '2', '3', 'X']) {
      await view(v);
      await sleep(3000);
      await ev('window.__huta.profReset()');
      const pr = [];
      for (let k = 0; k < D; k++) { await sleep(1000); pr.push(await stats()); }
      await screenshotPng(cdp, join(out, `${pre}40-na-zywo-${W}x${H}-w${v}.png`));
      const avg = (f) => +(pr.reduce((a, x) => a + f(x), 0) / pr.length).toFixed(3);
      const z = pr[pr.length - 1];
      const prof = await ev('window.__huta.prof()');
      report.naZywo[`w${v}`] = { prof, klatki: Math.round(avg((x) => x.fps)), msKrokuStrony: avg((x) => x.sim.stepMs), msKrokuSzczyt: r2(z.sim.stepMax), msKrokuRudy: avg((x) => x.ruda.msKroku), msKrokuRudySzczyt: r2(z.ruda.msKrokuSzczyt), gpuMs: avg((x) => x.gpuMs), gpuComputeMs: avg((x) => x.gpuComputeMs), rysunki: Math.round(avg((x) => x.calls)), trojkaty: z.triangles, postoje: z.sim.stalls, syncPoStarcie: z.pipelines.syncAfterReady, syncPoStarcieLista: z.pipelines.syncAfterReadyList, faza: z.phase, czas: r2(z.time), ksiegaOk: z.ksiega.ok, zlychKrokow: z.ksiega.zlychKrokow };
      console.log('na żywo', v, JSON.stringify(report.naZywo[`w${v}`]));
    }
  }
  if (want('para')) {
    await cdp.send('Page.navigate', { url: `${base}/dema/huta-ruda.html?shot=1&ruda=${metal === 1 ? 1 : 0}` });
    if (!(await waitFor(cdp, 'window.__ruda && (window.__ruda.ready || window.__ruda.errors.length > 0)', 600000))) throw new Error('demo rudy nie wstało');
    await ev('window.__ruda.view(1)');
    const cam = await ev('(() => { const c = window.__ruda.state.cam; return { x: c.x - 7080000, z: c.y - 6290000, zoom: c.zoom, roll: c.roll }; })()');
    await ev('window.__ruda.renderFrames(3)');
    await screenshotPng(cdp, join(out, `${pre}50-para-ruda-A-strona-rudy.png`));
    await open(`shot=1&metal=${metal}&rozbieg=0&slonce=ruda`);
    await ev(`window.__huta.camera(${cam.x}, ${cam.z}, ${cam.zoom}, ${cam.roll})`);
    await shot('50-para-ruda-B-kompleks');
    report.para = { rudaKamera: cam };
  }
  if (want('zgodnosc')) {
    const hs = {};
    for (const w of ['1', '0']) {
      await open(`shot=1&metal=${metal}&worker=${w}&gaz=0`);
      await ev('window.__huta.simulate(60, 0)');
      hs[w] = await ev('window.__huta.hash()');
      console.log('skrót', w === '1' ? 'worker' : 'wątek', hs[w]);
    }
    report.zgodnosc = { worker: hs['1'], watek: hs['0'], rowne: hs['1'] === hs['0'] };
  }
  // znane ostrzeżenie three z trybu zrzutów (krok gazu bez rysunku, pula zapytań znaczników czasu compute) — osobno
  const ZNANE = /Maximum number of queries exceeded/;
  report.ostrzezeniaZnane = logs.errors().filter((l) => ZNANE.test(l));
  report.bledy = logs.errors().filter((l) => !ZNANE.test(l));
  report.logi = logs.all().filter((l) => !l.startsWith('[log:')).slice(-30);
  console.log('błędy strony:', report.bledy.length, report.bledy.slice(0, 8).join('\n'));
} catch (err) {
  report.wyjatek = String(err && err.stack ? err.stack : err);
  report.bledy = logs.errors();
  console.error(report.wyjatek);
  console.error(report.bledy.slice(0, 12).join('\n'));
} finally {
  writeFileSync(join(out, args.raport || `${pre}raport.json`), JSON.stringify(report, null, 2) + '\n');
  await chrome.close();
  await server.close();
}
process.exit(report.bledy?.length || report.wyjatek ? 1 : 0);
