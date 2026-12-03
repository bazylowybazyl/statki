// Kadry i pomiary „huta — bateria trzech pieców” (headless Chrome z GPU przez CDP, własny Vite 5458).
//
//   node scripts/webgpu/huta-bateria.mjs [--out .tmp/huta/bateria/etap6/kadry] [--rozmiar 5120x1440]
//        [--tylko start,kadry,obrot,galezie,ksiega,naZywo,zgodnosc,podglad] [--query gazJakosc=1] [--port 5458]
//        [--obrotS 280] [--ksiegaS 600] [--naZywoS 20] [--galezieKotly K-P,K-S]
//
//   start     pierwsza klatka po rozbiegu (kadry 1, 2, 3; PNG + JPEG), czas startu strony i harnessu, stan baterii, rysunki
//             z rozbiciem na grupy (`drawBreakdown`), pipeline'y render / compute przy starcie
//   kadry     wszystkie widoki strony (1, 2, 3, X, C, V, N, K) i zoomy gry (G) w chwili, gdy jeden kocioł leje (kolumna metalu
//             w gałęzi — 2 s po pierwszym metalu na wardze)
//   dym       kadry 1, N i C, gdy komin któregoś kotła dymi (emisja ≥ `--dymTs` t/s), dwa razy
//   obrot     SERIA kadru 1 co 10 s przez `--obrotS` s (pełny obrót baterii; JPEG) i kadr 3 w chwili każdego zrzutu (PNG + JPEG)
//   galezie   SERIA kadru 3 co 0,25 s od zgody na zrzut kotła bocznego (K-P) do końca ogona w jego gałęzi (JPEG; czoło w gałęzi →
//             kolumna → ogon) i to samo dla środkowego (K-S); zbliżenie K z ukosa na gałąź z metalem; stan gałęzi w każdej
//             klatce (`galezie-<kocioł>.json`: czoło, ogon, masa, zawór, kolumna)
//   ksiega    `--ksiegaS` s symulacji (≥ 2 pełne obroty, ≥ 6 zrzutów) — księga po każdym kroku w przeglądarce z workerami:
//             `ksiega.json` (konta co 1 s, najgorszy bilans, złe kroki, zrzuty i kolejność metali, wargi, głód linii,
//             trzymanie kul, pas dokowy)
//   zgodnosc  ten sam przebieg z workerami i z `?worker=0` (stanowiska na wątku strony): skrót stanu po rozbiegu + 60 s
//   naZywo    pętla na żywo (`?shot` bez — rAF w takcie monitora) `--naZywoS` s: kl/s, ms kroku strony (mediana, p95, szczyt),
//             ms klatki, rysunki, pipeline'y synchroniczne po starcie (0), błędy
//   podglad   (etap U) `?zywa=0` — scena stała: kadry 1 i 3
//   (etap 8) wydajnosc, ab, profil, kadryG, zgodnoscRozklad — opisy przy funkcjach; (K2-P) `wydajnosc` zapisuje GŁÓWNE
//             LICZBY kadru (`glowne`: kl/s w takcie monitora, CPU klatki mediana / p95 / p99 i % > 4,17 ms, GPU passów,
//             compute gazu, kopia kanwy 3D → 2D) i stan opcji K2-P; `ab --abKonf k2p` (bufor rudy, linia przed końcem
//             kroku — obraz ten sam) i `--abKonf kopce` (stosy przed resztą passa, D-20) — przełączane w biegu co `--abDwell` s
//   zgodnoscObrazu (K2-P) ta sama chwila po `framesLive` (klatki na żywo z zegarem wstrzykniętym, stanowiska na wątku
//             strony) z opcjami K2-P wyłączonymi i włączonymi: kadry 1, 3, X, zbliżenie nad lejącym kotłem, skrót stanu
//   kopceDal  (K2-P, D-20) kadry 1, 2 i zoomy nad zasiekiem w tej samej chwili: dziś × 2 (rozrzut) i z `kopceDal`
// Strona kroczy tylko przez API (`simulate`, `until`, `renderFrames`). Wynik: PNG + JPEG (jakość 90) i raport.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '5120x1440').split('x').map(Number);
if (W > 5120 || H > 1440) throw new Error('kadr najwyżej 5120 × 1440');
const out = resolve(repo, args.out || '.tmp/huta/bateria/etap6/kadry');
mkdirSync(out, { recursive: true });
const only = args.tylko ? String(args.tylko).split(',') : ['start', 'kadry', 'dym', 'obrot', 'galezie', 'ksiega', 'naZywo'];
const want = (k) => only.includes(k);
const q = args.query ? `&${args.query}` : '';

const { server, base } = await startVite(Number(args.port || 5458));
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 1800000) => evaluate(cdp, e, t);
const report = { rozmiar: [W, H], kadry: {}, bledy: [] };
const r2 = (v) => +(+v).toFixed(2);

async function jpeg(file) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, captureBeyondViewport: false });
  writeFileSync(file, Buffer.from(data, 'base64'));
}
async function shot(name, { frames = 3, png = true } = {}) {
  const info = await ev(`window.__bateria.renderFrames(${frames})`);
  if (png) await screenshotPng(cdp, join(out, `${name}.png`));
  await jpeg(join(out, `${name}.jpg`));
  const s = await ev('window.__bateria.stats()');
  report.kadry[name] = { widok: s.view, rysunki: info.calls, syncPoStarcie: s.pipelines.syncAfterReady, bledy: s.errors.length };
  return info;
}
async function open(query, label) {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/dema/huta-bateria.html?${query}${q}` });
  const ok = await waitFor(cdp, 'window.__bateria && (window.__bateria.ready || window.__bateria.errors.length > 0)', 900000);
  if (!ok) throw new Error(`strona nie wstała (${label})`);
  const errs = await ev('window.__bateria.errors');
  if (errs.length) throw new Error(`błąd strony (${label}): ${errs[0]}`);
  return Date.now() - t0;
}
const bat = () => ev('window.__bateria.battery()');
const kotlyTxt = (b) => b.kotly.map((k) => `${k.id} ${k.faza}${k.leje ? ' LEJE' : ''}${k.gotowy ? ` gotowy ${k.trzyma}s` : ''}${k.galaz && k.galaz.t > 0 ? ` gałąź ${k.galaz.t}t` : ''}`).join(' | ');

/** START: pierwsza klatka po rozbiegu. */
async function start() {
  const ms = await open('shot=1', 'start');
  const s0 = await ev('window.__bateria.stats()');
  const b = await bat();
  const R = report.start = {
    msHarness: ms, msStrony: s0.startMs, montaz: s0.mount.czasyBudowy, krokRozbiegu: s0.mount.krok,
    pipelines: { render: s0.pipelines.total, renderSync: s0.pipelines.sync, syncLista: s0.pipelines.syncList, compute: s0.pipelines.compute },
    bateria: b, komory: await ev('window.__bateria.chambers()'), kadry: {}
  };
  console.log(`start: strona ${s0.startMs} ms (harness ${ms} ms); rozbieg modelu ${Math.round(s0.mount.krok.runUpMs)} ms, ogon ${Math.round(s0.mount.krok.tailMs)} ms; czas ${b.czas} s; ${kotlyTxt(b)}`);
  for (const v of ['1', '2', '3']) {
    await ev(`window.__bateria.view(${JSON.stringify(v)})`);
    const name = `00-start-w${v}-${W}x${H}`;
    await shot(name);
    const br = await ev('window.__bateria.drawBreakdown()');
    R.kadry[v] = { rysunki: br.suma, grupy: br.grupy, naKociol: br.naKociol };
    console.log(`  ${name}: rysunki ${br.suma}`, JSON.stringify(br.grupy));
  }
  const sF = await ev('window.__bateria.stats()');
  R.poKadrach = { syncPoStarcie: sF.pipelines.syncAfterReady, syncLista: sF.pipelines.syncAfterReadyList, computePoStarcie: sF.pipelines.computeAfterReady, bledy: sF.errors };
}

/** KADRY: wszystkie widoki, gdy jeden kocioł leje (kolumna w gałęzi). */
async function kadry() {
  await open('shot=1', 'kadry');
  const u = await ev('window.__bateria.until("warga", 300)');
  await ev('window.__bateria.simulate(2, 8)');
  const b = await bat();
  report.kadryChwila = { zdarzenie: u.zdarzenie, bateria: b };
  console.log(`kadry: ${u.zdarzenie && u.zdarzenie.kociol} na wardze (t ${u.czas} s), ${kotlyTxt(b)}`);
  const views = await ev('window.__bateria.views()');
  for (const v of views.filter((x) => x.key !== 'G')) {
    await ev(`window.__bateria.view(${JSON.stringify(v.key)})`);
    const info = await shot(`10-leje-w${v.key}-${W}x${H}`);
    console.log(`  w${v.key}: rysunki ${info.calls}`);
  }
  const n = (await ev('window.__bateria.gameCams()')).length;
  for (let i = 0; i < n; i++) { await ev(`window.__bateria.gameCam(${i})`); await shot(`11-leje-g${i}-${W}x${H}`); }
}

/** DYM: kadry 1, N i C, gdy komin któregoś kotła dymi (emisja ≥ `--dymTs` t/s), i 8 s później. */
async function dym() {
  await open('shot=1', 'dym');
  const prog = Number(args.dymTs || 0.25);
  report.dym = [];
  let shots = 0;
  for (let t = 0; t < 300 && shots < 2; t++) {
    await ev('window.__bateria.simulate(1, 4)');
    const b = await bat();
    const kom = b.kotly.map((k) => k.komin * 60);
    const mx = Math.max(...kom);
    if (mx < prog) continue;
    const id = b.kotly[kom.indexOf(mx)].id;
    report.dym.push({ czas: b.czas, kominy: kom.map((v) => +v.toFixed(3)), kotly: kotlyTxt(b) });
    console.log(`dym: t ${b.czas} s, komin ${id} ${mx.toFixed(2)} t/s; ${kotlyTxt(b)}`);
    for (const v of ['1', 'N', 'C']) { await ev(`window.__bateria.view(${JSON.stringify(v)})`); await shot(`15-dym-${id}-${shots}-w${v}-${W}x${H}`); }
    shots++;
    await ev('window.__bateria.simulate(8, 4)');
  }
}

/** OBRÓT: seria kadru 1 co 10 s i kadr 3 w chwili każdego zrzutu. */
async function obrot() {
  await open('shot=1', 'obrot');
  const S = Number(args.obrotS || 280);
  const rows = [];
  let lastN = (await ev('window.__bateria.events()')).reduce((m, e) => Math.max(m, e.n), 0);
  for (let t = 0; t <= S; t += 10) {
    await ev('window.__bateria.view("1")');
    await shot(`20-obrot-w1-t${String(t).padStart(3, '0')}`, { png: false });
    const b = await bat();
    rows.push({ t, czas: b.czas, kotly: b.kotly.map((k) => ({ id: k.id, faza: k.faza, leje: k.leje, gotowy: k.gotowy, galaz: k.galaz })), linia: b.linia, statki: b.statki });
    console.log(`obrót t+${t}: ${kotlyTxt(b)}`);
    if (t >= S) break;
    // 10 s w krokach 0,5 s: zrzut → kadr 3 w tej chwili
    for (let k = 0; k < 20; k++) {
      await ev('window.__bateria.simulate(0.5, 8)');
      const evs = await ev(`window.__bateria.events(${lastN})`);
      for (const e of evs) {
        lastN = Math.max(lastN, e.n);
        if (e.e !== 'zrzut') continue;
        await ev('window.__bateria.view("3")');
        const name = `21-zrzut-${e.kociol}-t${Math.round(e.t)}-w3-${W}x${H}`;
        await shot(name);
        console.log(`  zrzut ${e.kociol} (${e.metal}) t ${r2(e.t)} s → ${name}`);
      }
    }
  }
  report.obrot = rows;
  writeFileSync(join(out, 'obrot.json'), JSON.stringify(rows, null, 1) + '\n');
}

/** GAŁĘZIE: seria kadru 3 co 0,25 s od zgody do końca ogona (kocioł boczny i środkowy), zbliżenie K z ukosa. */
async function galezie() {
  await open('shot=1', 'galezie');
  const kotly = String(args.galezieKotly || 'K-P,K-S').split(',');
  report.galezie = {};
  for (const id of kotly) {
    const u = await ev(`window.__bateria.until(${JSON.stringify(`zrzut:${id}`)}, 400, 0.25)`);
    console.log(`gałęzie ${id}: zgoda t ${u.czas} s (czekano ${u.czekano} s)`);
    const rows = [];
    const ki = ['K-N', 'K-S', 'K-P'].indexOf(id);
    let had = false;
    let closeup = false;
    await ev('window.__bateria.view("3")');
    for (let k = 0; k < 220; k++) {
      const b = await bat();
      const g = b.kotly[ki].galaz;
      rows.push({ k, t: b.czas, faza: b.kotly[ki].faza, galaz: g, kolektor: b.kolektor });
      await ev('window.__bateria.view("3")');
      await shot(`30-galaz-${id}-${String(k).padStart(3, '0')}`, { frames: 2, png: false });
      if (g && g.t > 0.5) had = true;
      // zbliżenie z ukosa, gdy kolumna pełna
      if (!closeup && g && g.kolumna > 0 && g.t > 20) {
        closeup = true;
        const K = await ev(`window.__bateria.layout.KOTLY[${ki}]`);
        const XLx = await ev('window.__bateria.layout.LINIA_B.x');
        const ZLz = await ev('window.__bateria.layout.LINIA_B.z');
        const zc = ki === 1 ? ZLz : (ZLz + (K.z - ZLz) * 0.55);
        const xc = ki === 1 ? XLx + 150 : XLx + 670;
        // z ukosa od strony hali (wschód) — kominy i kotły nie zasłaniają przewodu
        await ev(`window.__bateria.cine(${ki === 1 ? 0.35 : (ki === 0 ? -0.3 : 0.3)}, 0.55, 2400, ${xc}, -560, ${zc})`);
        await shot(`31-galaz-${id}-ukos-${W}x${H}`);
        await ev(`window.__bateria.camera(${xc}, ${zc}, 1)`);
        await shot(`31-galaz-${id}-gora-z1-${W}x${H}`);
        await ev('window.__bateria.view("3")');
        await shot(`31-galaz-${id}-w3-kolumna-${W}x${H}`);
      }
      if (had && g && g.t <= 0.001 && k > 8) break;
      await ev('window.__bateria.simulate(0.25, 8)');
    }
    // monotoniczność: czoło nie cofa się w fazie czoła, ogon nie cofa się po końcu dopływu
    let headBack = 0; let tailBack = 0; let prevHead = -1; let prevTail = -1;
    for (const r of rows) {
      const g = r.galaz;
      if (!g || g.t <= 0) { prevHead = -1; prevTail = -1; continue; }
      if (prevHead >= 0 && g.czolo < prevHead - 1) headBack++;
      if (prevTail > 0 && g.ogon >= 0 && g.ogon < prevTail - 1) tailBack++;
      prevHead = g.czolo; prevTail = g.ogon;
    }
    report.galezie[id] = { klatek: rows.length, cofniecCzola: headBack, cofniecOgona: tailBack, start: u };
    writeFileSync(join(out, `galezie-${id}.json`), JSON.stringify(rows, null, 1) + '\n');
    console.log(`  ${id}: ${rows.length} klatek, cofnięcia czoła ${headBack}, ogona ${tailBack}`);
  }
}

/** KSIĘGA: ≥ 2 obroty z księgą po każdym kroku. */
async function ksiega() {
  await open('shot=1', 'ksiega');
  await ev('window.__bateria.ledgerReset()');
  const S = Number(args.ksiegaS || 600);
  const t0 = Date.now();
  // co 1 s: pozy statków rudy (migawki z ostatnich kroków) — obrysy nie mogą na siebie zachodzić (SAT prostokątów)
  const overlap = (A, B) => {
    for (const P of [A, B]) {
      for (let k = 0; k < 4; k++) {
        const a = P[k]; const b = P[(k + 1) % 4];
        const nx = b[1] - a[1]; const nz = a[0] - b[0];
        let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
        for (const q of A) { const d = q[0] * nx + q[1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
        for (const q of B) { const d = q[0] * nx + q[1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
        if (a1 < b0 || b1 < a0) return false;
      }
    }
    return true;
  };
  let shipHits = 0; let shipSamples = 0;
  for (let t = 0; t < S; t++) {
    await ev('window.__bateria.simulate(1, 3)');
    const sp = (await ev('window.__bateria.shipPoses()')).filter((s) => s.widoczny);
    shipSamples++;
    for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) if (overlap(sp[i].obrys, sp[j].obrys)) shipHits++;
    if ((t + 1) % 20 === 0) {
      const a = await ev('window.__bateria.audit()');
      process.stdout.write(`księga t+${t + 1}: bilans ${a.bilans}, złych ${a.zlychKrokow}/${a.krokow}, statki zachodzą ${shipHits}\r`);
    }
  }
  console.log('');
  const L = await ev('window.__bateria.ledger()');
  const st = await ev('window.__bateria.batteryStats()');
  const a = await ev('window.__bateria.audit()');
  const metale = st.zrzuty.map((z) => z.metal);
  const K = {
    sekund: S, msSciany: Date.now() - t0, krokow: L.krokow, zlychKrokow: L.zlychKrokow, najgorszyBilans: L.najgorszyBilans, najgorszeStyki: L.najgorszeStyki, pierwszyZly: L.pierwszyZly,
    zrzutow: st.zrzuty.length, kolejnoscMetali: metale, zrzuty: st.zrzuty, wargi: st.wargi, glodLiniiS: st.glodS, poZaPracaS: st.poZaPraca, blonaMin: st.blonaMin, blonaMax: st.blonaMax,
    trzymanieKul: st.zrzuty.filter((z) => z.t > 130).map((z) => z.trzymanie), pas: st.pas, wsadyPrzyciete: st.krotkie, zamowien: st.zamowien, koniec: { bilans: a.bilans, styki: a.styki, tony: a.tony },
    statki: { probek: shipSamples, zachodzacychPar: shipHits },
    // (etap 7b) magazyn trzech metali i kosz złomu: liczniki (czekanie na torze, przelew, przepełnienie kosza), strefy, wydane
    magazyn: await ev('(() => { const m = window.__bateria.magazyn(); return { liczniki: m.liczniki, strefy: m.strefy, wydane: m.wydane, metale: m.metale, ksiega: m.ksiega, kosz: { t: m.kosz.t, wymian: m.kosz.wymian, wywiezione: m.kosz.wywiezione, Twywozu: m.kosz.Twywozu, najwiecej: m.kosz.najwiecej } }; })()'),
    probki: L.probki
  };
  report.ksiega = { ...K, probki: L.probki.length };
  writeFileSync(join(out, 'ksiega.json'), JSON.stringify(K, null, 1) + '\n');
  console.log(`księga: ${S} s, złych kroków ${L.zlychKrokow} z ${L.krokow}, najgorszy bilans ${L.najgorszyBilans}, zrzutów ${st.zrzuty.length} (${metale.join(' → ')}), głód ${st.glodS} s, statki zachodzą ${shipHits} / ${shipSamples} s`);
  console.log(`  magazyn: ${JSON.stringify(K.magazyn.liczniki)}; wydane ${JSON.stringify(K.magazyn.wydane)}; styki ${a.styki.length}`);
}

/** ZGODNOŚĆ: workery i wątek strony — skrót stanu po rozbiegu + 60 s. */
async function zgodnosc() {
  const res = {};
  for (const [tag, qq] of [['workery', 'shot=1'], ['watek', 'shot=1&worker=0']]) {
    await open(qq, tag);
    const h0 = await ev('window.__bateria.hash()');
    await ev('window.__bateria.simulate(60, 8)');
    const h1 = await ev('window.__bateria.hash()');
    res[tag] = { poRozbiegu: h0, po60s: h1 };
    console.log(`zgodność ${tag}: ${h1.slice(0, 120)}`);
  }
  res.rowne = res.workery.po60s === res.watek.po60s && res.workery.poRozbiegu === res.watek.poRozbiegu;
  report.zgodnosc = res;
  console.log('zgodność workery = wątek strony:', res.rowne);
}

/**
 * (etap 8) ROZKŁAD KROKU NA STRONIE: po rozbiegu `--rozkladKroki` kroków (domyślnie 1 800 = 30 s) przez `simulate`
 * (pełne kroki) i przez klatki na żywo z zegarem 240 kl/s (`framesLive` — jednostki kroku w kolejnych klatkach): ten sam
 * skrót stanu; `?worker=0` i z workerami.
 */
async function zgodnoscRozklad() {
  const N = Number(args.rozkladKroki || 1800);
  const res = {};
  for (const [tag, qq] of [['watek', 'shot=1&worker=0'], ['workery', 'shot=1']]) {
    await open(qq, `${tag} simulate`);
    await ev(`window.__bateria.simulate(${N / 60}, 8)`);
    const hA = await ev('window.__bateria.hash()');
    await open(qq, `${tag} framesLive`);
    const fl = await ev(`window.__bateria.framesLive(${N}, 240)`);
    const hB = await ev('window.__bateria.hash()');
    res[tag] = { simulate: hA.slice(0, 160), framesLive: hB.slice(0, 160), rowne: hA === hB, klatki: fl };
    console.log(`zgodność rozkładu ${tag}: ${hA === hB ? 'RÓWNE' : 'RÓŻNE'}; klatek ${fl.klatek}, jednostek na klatkę najwięcej ${fl.jednostekNaKlatkeMax}`);
  }
  report.zgodnoscRozklad = res;
}

/**
 * (K2-P) ZGODNOŚĆ OBRAZU NA ŻYWO: ta sama chwila (warga + 2 s, potem `--zgodnoscKroki` kroków klatkami na żywo przy
 * `--zgodnoscFps` kl/s z zegarem wstrzykniętym — `framesLive`; stanowiska na wątku strony, bez zatrzymań) z opcjami K2-P
 * wyłączonymi (`rudaBufor=0&liniaWczesniej=0`) i włączonymi (stan domyślny); kadry 1, 3, X i zbliżenie nad kotłem, który
 * leje, skrót stanu. Porównanie kadrów: `scripts/webgpu/porownaj.mjs` (katalogi `zgodnosc-wyl`, `zgodnosc-wl`).
 */
async function zgodnoscObrazu() {
  const N = Number(args.zgodnoscKroki || 600);
  const fps = Number(args.zgodnoscFps || 240);
  const res = {};
  for (const [tag, qq] of [['wyl', 'shot=1&worker=0&rudaBufor=0&liniaWczesniej=0'], ['wl', 'shot=1&worker=0']]) {
    await open(qq, `zgodność obrazu ${tag}`);
    await ev('window.__bateria.until("warga", 300)');
    await ev('window.__bateria.simulate(2, 8)');
    const fl = await ev(`window.__bateria.framesLive(${N}, ${fps})`);
    const h = await ev('window.__bateria.hash()');
    const b = await bat();
    const K = await ev('window.__bateria.layout.KOTLY');
    const dir = join(out, `zgodnosc-${tag}`);
    mkdirSync(dir, { recursive: true });
    const s0 = await ev('window.__bateria.stats()');
    for (const v of ['1', '3', 'X']) { await ev(`window.__bateria.view(${JSON.stringify(v)})`); await shot(`zgodnosc-${tag}/Z-w${v}-${W}x${H}`); }
    const li = b.leje ? K.findIndex((k) => k.id === b.leje) : 1;
    await ev(`window.__bateria.camera(${K[li].x}, ${K[li].z}, 3.2, 0)`);
    await shot(`zgodnosc-${tag}/Z-zoom-${K[li].id}-${W}x${H}`);
    res[tag] = { hash: h.slice(0, 200), klatki: fl, czas: b.czas, kotly: kotlyTxt(b), opcje: s0.mount.k2p };
    console.log(`zgodność obrazu ${tag}: t ${b.czas} s; ${kotlyTxt(b)}; klatek ${fl.klatek}; opcje ${JSON.stringify(s0.mount.k2p)}`);
  }
  res.rowneSkroty = res.wyl.hash === res.wl.hash;
  console.log(`zgodność obrazu: skróty stanu ${res.rowneSkroty ? 'RÓWNE' : 'RÓŻNE'}`);
  report.zgodnoscObrazu = res;
}

/**
 * (K2-P, D-20) KOPCE Z DALEKA — kadry 1 i 2 oraz zoomy gry nad zasiekiem S-B (`--kopceZoomy`, okolica progu ziarna 1,5 px)
 * w TEJ SAMEJ chwili: `a` i `b` — stan dzisiejszy dwa razy (rozrzut bazy), `dal` — z opcją `kopceDal` (przełączana w biegu,
 * `__bateria.ab`); do kadrów wielkość ziarna na ekranie i to, czy rysuje się sama wierzchnia warstwa. Porównanie: `porownaj.mjs`
 * (`kopce-a` ↔ `kopce-b` — rozrzut, `kopce-a` ↔ `kopce-dal` — zmiana).
 */
async function kopceDal() {
  const { pathToFileURL } = await import('node:url');
  const { STANOWISKA } = await import(pathToFileURL(resolve(repo, 'dema/ring-dzielnice/huta/kompleks/ukladBaterii.js')).href);
  const g = STANOWISKA[1].geo.bunker;
  const cx = STANOWISKA[1].dx + g.x0 + g.nx * 3;
  const cz = g.z0 + g.nz * 3;
  const zooms = String(args.kopceZoomy || '0.12,0.15,0.17,0.19,0.21,0.24,0.28').split(',').map(Number);
  await open('shot=1', 'kopce D-20');
  await ev('window.__bateria.until("warga", 300)');
  await ev('window.__bateria.simulate(2, 8)');
  const res = { zoomy: zooms, kadry: {} };
  for (const [tag, on] of [['a', false], ['b', false], ['dal', true]]) {
    await ev(`window.__bateria.ab({ kopceDal: ${on} })`);
    mkdirSync(join(out, `kopce-${tag}`), { recursive: true });
    const shots = [];
    for (const v of ['1', '2']) shots.push([`K-w${v}`, `window.__bateria.view(${JSON.stringify(v)})`]);
    for (const z of zooms) shots.push([`K-z${z}`, `window.__bateria.camera(${cx}, ${cz}, ${z}, 0)`]);
    for (const [name, cmd] of shots) {
      await ev(cmd);
      await shot(`kopce-${tag}/${name}-${W}x${H}`);
      const k = await ev('window.__bateria.stats().mount.k2p.kopce');
      res.kadry[`${tag}/${name}`] = { ziarnoPx: +k.ziarnoPx.toFixed(3), tylkoWierzch: k.tylkoWierzch };
    }
    console.log(`kopce ${tag}: ${shots.map(([n]) => `${n} ${res.kadry[`${tag}/${n}`].ziarnoPx} px${res.kadry[`${tag}/${n}`].tylkoWierzch ? ' (wierzch)' : ''}`).join(', ')}`);
  }
  await ev('window.__bateria.ab({ kopceDal: false })');
  report.kopceDal = res;
}

/** NA ŻYWO: pętla rAF w takcie monitora. */
async function naZywo() {
  const ms = await open('', 'na żywo');
  await ev('window.__bateria.view("1")');
  await new Promise((ok) => setTimeout(ok, 3000));
  await ev('window.__bateria.profReset()');
  const S = Number(args.naZywoS || 20);
  await new Promise((ok) => setTimeout(ok, S * 1000));
  const p = await ev('window.__bateria.prof()');
  const s = await ev('window.__bateria.stats()');
  const br = await ev('window.__bateria.drawBreakdown()');
  const b = await bat();
  report.naZywo = { start: ms, sekund: S, kl: s.fps, prof: p, rysunki: s.calls, grupy: br.grupy, syncPoStarcie: s.pipelines.syncAfterReady, syncLista: s.pipelines.syncAfterReadyList, computePoStarcie: s.pipelines.computeAfterReady, bledy: s.errors, bateria: { czas: b.czas, kotly: kotlyTxt(b) } };
  await jpeg(join(out, `40-na-zywo-w1-${W}x${H}.jpg`));
  console.log(`na żywo: ${s.fps} kl/s, krok strony mediana ${p.krok.mediana} ms p95 ${p.krok.p95} szczyt ${p.krok.szczyt}; klatka mediana ${p.klatka.mediana} p95 ${p.klatka.p95}; rysunki ${s.calls}; sync po starcie ${s.pipelines.syncAfterReady}; błędy ${s.errors.length}`);
}

/**
 * (etap 7b) MAGAZYN TRZECH METALI I KOSZ ZŁOMU — części `--magazynCzesci` (domyślnie wszystkie):
 *   start    kadry X i 1 po rozbiegu (PNG + JPEG), rysunki z rozbiciem, pipeline'y, stan magazynu;
 *   p300     po ok. 300 s (zapas urósł): kadry X i 1, z ukosa skład K z torem i skład R, zbliżenie kosza;
 *   kaseta   SERIA z kamery gry co 0,5 s: najbliższa NOWA kaseta od końca toru WYJAZD przez zakręty i węzły do podnośnika,
 *            suwnicy i miejsca (ślad co krok — `91-kaseta.json`);
 *   krag     to samo dla kręgu (sanie → podnośnik → suwnica → miejsce);
 *   wydanie  wydanie najstarszej kasety i kręgu (suwnica, stół, klapy) co 0,5 s;
 *   kosz     kawałek złomu z tunelu do kosza co 0,1 s (pole hamuje, opuszcza na stos) i WYMIANA kosza co 0,5 s.
 * Kamera gry z góry (zoom w px CSS na jednostkę przy szerokości 5120 — skalowany do `W`).
 */
async function magazyn() {
  const czesc = (k) => !args.magazynCzesci || String(args.magazynCzesci).split(',').includes(k);
  await open('shot=1', 'magazyn');
  const R = report.magazyn = {};
  const zs = W / 5120;
  const CAM = { tor: [11000, 7520, 0.66], R: [10120, 11080, 0.85], kosz: [12060, 9250, 1.55], K: [9300, 6980, 0.95] };
  const camAt = (c) => ev(`window.__bateria.camera(${c[0]}, ${c[1]}, ${c[2] * zs}, 0)`);
  const mag = () => ev('window.__bateria.magazyn()');
  const slad = (id) => ev(`window.__bateria.magazynSlad(${id})`);
  const wyrTxt = (m) => m.strefy.map((z) => `${z.bay ? 'R' : 'K'} ${z.nazwa} ${z.n}/${z.cap}`).join(', ');
  const brief = (m) => ({ czas: m.czas, strefy: m.strefy, przelew: m.przelew, awaria: m.awaria, wydane: m.wydane, kosz: { t: m.kosz.t, stan: m.kosz.stan, wymian: m.kosz.wymian, Tsr: m.kosz.Tsr }, obraz: m.obraz });
  if (czesc('start')) {
    for (const v of ['X', '1']) {
      await ev(`window.__bateria.view(${JSON.stringify(v)})`);
      await shot(`60-magazyn-start-w${v}-${W}x${H}`);
      const br = await ev('window.__bateria.drawBreakdown()');
      R[`start-${v}`] = { rysunki: br.suma, grupy: br.grupy };
      console.log(`magazyn start w${v}: rysunki ${br.suma}`, JSON.stringify(br.grupy));
    }
    const m = await mag();
    R.start = brief(m);
    console.log(`  ${wyrTxt(m)}; kosz ${m.kosz.t} t`);
  }
  /** Ślad wyrobu `id` co krok, klatka co `every` kroków; koniec — `done(ślad)` + `tail` s. */
  async function trace(tag, id, cam, done, { every = 30, maxS = 120, tail = 2, extra = null } = {}) {
    const rows = [];
    let endAt = -1;
    let k = 0;
    await camAt(cam);
    for (; k < maxS * 60; k++) {
      const s = await slad(id);
      rows.push(s);
      if (endAt < 0 && done(s)) endAt = k + Math.round(tail * 60);
      if (k % every === 0) { await camAt(cam); await shot(`${tag}-${String(k / every).padStart(3, '0')}`, { frames: 1, png: false }); }
      if (endAt >= 0 && k >= endAt) break;
      await ev(`window.__bateria.simulate(1 / 60, ${extra || 1})`);
    }
    writeFileSync(join(out, `${tag}.json`), JSON.stringify({ id, dt: 1 / 60, every, rows }) + '\n');
    const s = await ev('window.__bateria.stats()');
    R[tag] = { id, krokow: rows.length, klatek: Math.ceil(rows.length / every), syncPoStarcie: s.pipelines.syncAfterReady, bledy: s.errors.length };
    console.log(`magazyn ${tag}: wyrób ${id}, kroków ${rows.length}, sync ${s.pipelines.syncAfterReady}`);
    return rows;
  }
  const waitCond = (cond, max = 400, krok = 1 / 15, fn = 'magazyn') => ev(`(async () => { const B = window.__bateria; let t = 0; while (t < ${max}) { const m = B.${fn}(); if ((${cond})(m)) return t; await B.simulate(${krok}, 1); t += ${krok}; } return -1; })()`);
  const newest = async (typ) => {
    const m0 = await mag();
    const maxId = Math.max(-1, ...m0.wyroby.map((w) => w[0]));
    const t = await waitCond(`(m) => m.wyroby.some((w) => w[1] === ${typ} && w[0] > ${maxId})`, 500);
    if (t < 0) throw new Error(`brak nowego wyrobu typu ${typ}`);
    return ev(`window.__bateria.magazyn().wyroby.find((w) => w[1] === ${typ} && w[0] > ${maxId})[0]`);
  };
  if (czesc('kaseta')) await trace('91-kaseta', await newest(0), CAM.tor, (s) => s.w && s.w[0] === 7, { maxS: 120 });
  if (czesc('krag')) await trace('92-krag', await newest(1), CAM.R, (s) => s.w && s.w[0] === 7, { maxS: 90 });
  if (czesc('wydanie')) {
    for (const [tag, bay, cam] of [['93-wydanie-kaseta', 0, CAM.K], ['94-wydanie-krag', 1, CAM.R]]) {
      // suwnica dostaje zadanie WYDAJ (dojazd po wyrób) — ślad tego wyrobu do zniknięcia pod klapami stołu
      const pick = `(s) => s.sw.slice(${2 * bay}, ${2 * bay + 2}).some((q) => q[11] === 2 && q[9] === 1 && q[10] >= 0)`;
      const t = await waitCond(pick, 600, 1 / 15, 'magazynSlad');
      if (t < 0) { console.log(`magazyn ${tag}: brak wydania`); continue; }
      const pid = await ev(`window.__bateria.magazynSlad(-1).sw.slice(${2 * bay}, ${2 * bay + 2}).find((q) => q[11] === 2 && q[9] === 1 && q[10] >= 0)[10]`);
      await trace(tag, pid, cam, (s) => !s.w, { maxS: 80, tail: 1.5 });
    }
  }
  if (czesc('kosz')) {
    // kawałek: pierwszy, który wejdzie w pole kosza (co 0,1 s, kamera nad koszem)
    const t = await waitCond('(m) => m.kosz.pole.length > 0', 700, 1 / 30);
    if (t >= 0) {
      const rows = [];
      await camAt(CAM.kosz);
      for (let k = 0; k < 90; k++) {
        const s = await ev('window.__bateria.kosz()');
        rows.push(s);
        await shot(`95-kosz-kawalek-${String(k).padStart(3, '0')}`, { frames: 1, png: false });
        if (k > 10 && s.pole.length === 0 && rows[k - 6].pole.length === 0) break;
        await ev('window.__bateria.simulate(0.1, 3)');
      }
      writeFileSync(join(out, '95-kosz-kawalek.json'), JSON.stringify(rows) + '\n');
      R.koszKawalek = { klatek: rows.length, start: t };
      console.log(`magazyn kosz — kawałek: ${rows.length} klatek`);
    }
    // wymiana: od ruszenia na odbiór do powrotu pustego (co 0,5 s)
    const t2 = await waitCond("(m) => m.kosz.stan !== 'stoi (łapie)'", 900, 0.25);
    if (t2 >= 0) {
      const rows = [];
      await camAt(CAM.kosz);
      for (let k = 0; k < 140; k++) {
        const s = await ev('window.__bateria.kosz()');
        rows.push(s);
        await shot(`96-kosz-wymiana-${String(k).padStart(3, '0')}`, { frames: 1, png: false });
        if (k > 4 && s.stan === 'stoi (łapie)') break;
        await ev('window.__bateria.simulate(0.5, 3)');
      }
      writeFileSync(join(out, '96-kosz-wymiana.json'), JSON.stringify(rows) + '\n');
      R.koszWymiana = { klatek: rows.length, start: t2 };
      console.log(`magazyn kosz — wymiana: ${rows.length} klatek`);
    }
  }
  if (czesc('p300')) {
    const t0 = (await mag()).czas;
    const left = Math.max(0, 300 - t0 + 110);
    await ev(`window.__bateria.simulate(${left}, 8)`);
    const m = await mag();
    R.p300 = brief(m);
    console.log(`magazyn po ${m.czas} s: ${wyrTxt(m)}; kosz ${m.kosz.t} t; wydane ${JSON.stringify(m.wydane)}`);
    for (const v of ['X', '1']) { await ev(`window.__bateria.view(${JSON.stringify(v)})`); await shot(`70-magazyn-p300-w${v}-${W}x${H}`); }
    await camAt(CAM.K); await shot(`71-magazyn-p300-K-gra-${W}x${H}`);
    await camAt(CAM.R); await shot(`71-magazyn-p300-R-gra-${W}x${H}`);
    await camAt(CAM.kosz); await shot(`71-magazyn-p300-kosz-gra-${W}x${H}`);
    await ev('window.__bateria.cine(0.7, 0.42, 4600, 11000, -350, 7500)'); await shot(`72-magazyn-ukos-K-${W}x${H}`);
    await ev('window.__bateria.cine(1.25, 0.5, 3600, 10120, 0, 11000)'); await shot(`72-magazyn-ukos-R-${W}x${H}`);
    await ev('window.__bateria.cine(0.55, 0.45, 2200, 12050, -700, 9250)'); await shot(`72-magazyn-ukos-kosz-${W}x${H}`);
  }
  const sF = await ev('window.__bateria.stats()');
  R.koniec = { syncPoStarcie: sF.pipelines.syncAfterReady, syncLista: sF.pipelines.syncAfterReadyList, computePoStarcie: sF.pipelines.computeAfterReady, bledy: sF.errors, start: sF.startMs };
  console.log(`magazyn: sync po starcie ${sF.pipelines.syncAfterReady}, błędy ${sF.errors.length}, start ${sF.startMs} ms`);
}

/**
 * (etap 8) KADRY ZASADY G: w dwóch chwilach symulacji (2 s po pierwszym metalu na wardze i 40 s dalej) kadry 1, 2, 3, X
 * i zoom gry 3,2 nad każdym kotłem (gaz komory z bliska); skrót stanu w każdej chwili (`kadryG.json`) — przed / po zmianach
 * w tej samej chwili symulacji.
 */
async function kadryG() {
  await open('shot=1', 'kadryG');
  const u = await ev('window.__bateria.until("warga", 300)');
  await ev('window.__bateria.simulate(2, 8)');
  const res = { warga: u.czas, chwile: [] };
  const K = await ev('window.__bateria.layout.KOTLY');
  for (const [tag, dalej] of [['A', 0], ['B', 40]]) {
    if (dalej) await ev(`window.__bateria.simulate(${dalej}, 8)`);
    const h = await ev('window.__bateria.hash()');
    const ch = await ev('window.__bateria.chambers()');
    const b = await bat();
    res.chwile.push({ tag, czas: b.czas, hash: h, kotly: kotlyTxt(b), gaz: ch.map((c) => c.gaz) });
    console.log(`kadryG ${tag}: t ${b.czas} s; ${kotlyTxt(b)}; gaz ${ch.map((c) => (c.gaz && !c.gaz.spi ? c.gaz.masaPola : '-')).join(' / ')}`);
    for (const v of ['1', '2', '3', 'X']) { await ev(`window.__bateria.view(${JSON.stringify(v)})`); await shot(`G-${tag}-w${v}-${W}x${H}`); }
    for (let i = 0; i < K.length; i++) {
      await ev(`window.__bateria.camera(${K[i].x}, ${K[i].z}, 3.2, 0)`);
      await shot(`G-${tag}-zoom-${K[i].id}-${W}x${H}`);
    }
  }
  report.kadryG = res;
  writeFileSync(join(out, 'kadryG.json'), JSON.stringify(res, null, 1) + '\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// (etap 8) WYDAJNOŚĆ — pętla na żywo w takcie monitora, sonda rAF wstrzyknięta po starcie strony (bez zmian strony):
// każda klatka — odstęp rAF, czas CPU wszystkich wywołań rAF tej klatki, rozbicie klatki montażu (krok: komory, linia,
// wizualia i księga, stanowiska; obraz rudy; reszta obrazu), rysunki, GPU ms (`Core3D.gpuFrameMs` / `gpuComputeMs` — nowe
// próbki), kadr. Kadry przełącza sonda co `dwell` s (cykl), więc każdy kadr widzi wszystkie fazy obrotu baterii.
const SONDA = `(() => {
  if (window.__sonda) return 'jest';
  const N = 1 << 18;
  const S = window.__sonda = {
    n: 0, raf: new Float32Array(N), cpu: new Float32Array(N), calls: new Uint16Array(N), view: new Uint8Array(N), gpu: new Float32Array(N).fill(NaN),
    gpuC: new Float32Array(N).fill(NaN), step: new Float32Array(N), kom: new Float32Array(N), lin: new Float32Array(N), wiz: new Float32Array(N),
    ruda: new Float32Array(N), obraz: new Float32Array(N), kroki: new Uint8Array(N), jedn: new Uint8Array(N), gazAktywne: new Uint8Array(N),
    prevNow: 0, cur: { now: -1, cpu: 0 }, C3: null, gS: 0, cS: 0, mount: null, cycle: null, viewIdx: 0, on: false,
    core: new Float32Array(N), blit: new Float32Array(N), coreAcc: 0, blitAcc: 0
  };
  // rysunek 3D (Core3D.renderSingle — owijane po wstrzyknięciu C3) i kopia kanwy WebGPU na kanwę 2D (drawImage z kanwy)
  const di = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (img, ...a) {
    if (!(img instanceof HTMLCanvasElement)) return di.call(this, img, ...a);
    const t0 = performance.now();
    try { return di.call(this, img, ...a); } finally { S.blitAcc += performance.now() - t0; }
  };
  S.wrapCore = (C) => {
    if (!C || C.__sondaWrap) return;
    C.__sondaWrap = true;
    const rs = C.renderSingle;
    C.renderSingle = function (...a) { const t0 = performance.now(); try { return rs.apply(this, a); } finally { S.coreAcc += performance.now() - t0; } };
  };
  const orig = window.requestAnimationFrame.bind(window);
  S.orig = orig;
  window.requestAnimationFrame = (cb) => orig((now) => {
    if (S.cur.now !== now) { S.flush(); S.cur.now = now; S.cur.cpu = 0; if (S.on && S.cycle) S.cycle(now); }
    const t0 = performance.now();
    try { cb(now); } finally { S.cur.cpu += performance.now() - t0; }
  });
  S.flush = () => {
    if (!S.on || S.cur.now < 0) return;
    const i = S.n % N;
    S.raf[i] = S.prevNow > 0 ? S.cur.now - S.prevNow : 0;
    S.prevNow = S.cur.now;
    S.cpu[i] = S.cur.cpu;
    S.core[i] = S.coreAcc; S.blit[i] = S.blitAcc; S.coreAcc = 0; S.blitAcc = 0;
    S.view[i] = S.viewIdx;
    const C = S.C3;
    if (C) {
      const info = C.lastFrameRenderInfo?.total || C.renderer?.info?.render;
      S.calls[i] = info ? info.calls || 0 : 0;
      if (C.gpuFrameSamples !== S.gS) { S.gS = C.gpuFrameSamples; S.gpu[i] = C.gpuFrameMs; } else S.gpu[i] = NaN;
      if (C.gpuComputeSamples !== S.cS) { S.cS = C.gpuComputeSamples; S.gpuC[i] = C.gpuComputeMs; } else S.gpuC[i] = NaN;
    }
    const fp = S.mount && S.mount.fp;
    if (fp) { S.step[i] = fp[0]; S.kom[i] = fp[1]; S.lin[i] = fp[2]; S.wiz[i] = fp[3]; S.ruda[i] = fp[4]; S.obraz[i] = fp[5] - fp[0] - fp[4]; S.kroki[i] = fp[7]; S.jedn[i] = fp[6]; }
    if (S.mount && S.mount.wnetrza) { let g = 0; for (const c of S.mount.wnetrza) if (c.gaz && !c.gaz.asleep) g++; S.gazAktywne[i] = g; }
    S.n++;
  };
  return 'ok';
})()`;
const pct = (arr, q) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] : 0);
const r3 = (v) => +(+v).toFixed(3);
function statOf(list) {
  const a = list.filter((v) => Number.isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  let s = 0; for (const v of a) s += v;
  return { mediana: r3(pct(a, 0.5)), p95: r3(pct(a, 0.95)), p99: r3(pct(a, 0.99)), szczyt: r3(a[a.length - 1]), srednia: r3(s / a.length), n: a.length };
}
const PROC_PS = "$a = Get-Process | Select Id, ProcessName, CPU; Start-Sleep 3; Get-Process | % { $p = $_; $o = $a | ? Id -eq $p.Id; if ($o -and $p.CPU) { [pscustomobject]@{ k = ('{0}:{1}' -f $p.ProcessName, $p.Id); d = [math]::Round(($p.CPU - $o.CPU) / 3 * 100) } } } | Sort-Object d -Descending | Select -First 5 | % { '{0} {1}%' -f $_.k, $_.d }";
/** Obciążenie maszyny: GPU (nvidia-smi), CPU (WMI) i procesy z największym CPU przez 3 s (procent rdzenia). */
async function obciazenie() {
  const { execSync } = await import('node:child_process');
  const run = (c) => { try { return execSync(c, { encoding: 'utf8', timeout: 20000 }).trim(); } catch (e) { return `? ${String(e.message).slice(0, 80)}`; } };
  return {
    czas: new Date().toISOString(), gpuProc: run('nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader'),
    cpuProc: run('powershell -NoProfile -Command "(Get-CimInstance Win32_Processor).LoadPercentage"'),
    // najwięcej CPU przez 3 s (procent rdzenia; przed wejściem na stronę — Chrome harnessu jeszcze bez strony)
    procesyCpu: run(`powershell -NoProfile -EncodedCommand ${Buffer.from(PROC_PS, 'utf16le').toString('base64')}`).split(/\r?\n/)
  };
}
/** Statystyki sondy po kadrach (`names[i]` — nazwa kadru i). */
async function sondaWynik(names) {
  const D = await ev(`(() => { const S = window.__sonda; const m = Math.min(S.n, S.raf.length); const pick = (a) => Array.from(a.subarray(0, m)); return { n: S.n, raf: pick(S.raf), cpu: pick(S.cpu), calls: pick(S.calls), view: pick(S.view), gpu: pick(S.gpu).map((v) => (Number.isFinite(v) ? v : null)), gpuC: pick(S.gpuC).map((v) => (Number.isFinite(v) ? v : null)), step: pick(S.step), core: pick(S.core), blit: pick(S.blit), kom: pick(S.kom), lin: pick(S.lin), wiz: pick(S.wiz), ruda: pick(S.ruda), obraz: pick(S.obraz), kroki: pick(S.kroki), jedn: pick(S.jedn), gaz: pick(S.gazAktywne) }; })()`, 600000);
  const out = {};
  for (let v = 0; v < names.length; v++) {
    const idx = []; for (let i = 0; i < D.raf.length; i++) if (D.view[i] === v && D.raf[i] > 0) idx.push(i);
    if (!idx.length) continue;
    const col = (k) => idx.map((i) => D[k][i]);
    const raf = col('raf');
    let tot = 0; for (const x of raf) tot += x;
    const withStep = idx.filter((i) => D.kroki[i] > 0);
    out[names[v]] = {
      klatek: idx.length, klS: +(1000 * idx.length / tot).toFixed(1), raf: statOf(raf), cpu: statOf(col('cpu')), ponad417: +(100 * col('cpu').filter((x) => x > 4.17).length / idx.length).toFixed(2),
      rafPonad417: +(100 * raf.filter((x) => x > 4.6).length / idx.length).toFixed(2),
      rysunki: statOf(col('calls')), gpu: statOf(col('gpu').filter((x) => x !== null)), gpuCompute: statOf(col('gpuC').filter((x) => x !== null)),
      rysunek3D: statOf(col('core')), kopia2D: statOf(col('blit')),
      krokNaKlatke: statOf(col('step')), komory: statOf(col('kom')), linia: statOf(col('lin')), wizualiaIKsiega: statOf(col('wiz')), ruda: statOf(col('ruda')), obrazReszta: statOf(col('obraz')),
      krokWKlatceZKrokiem: statOf(withStep.map((i) => D.step[i])), klatekZKrokiem: withStep.length, jednostekNaKlatke: statOf(col('jedn')),
      gazPolaAktywne: statOf(col('gaz'))
    };
  }
  return { klatekRazem: D.n, kadry: out };
}
/**
 * (K2-P) GŁÓWNE LICZBY kadru (krytyk, W4): kl/s w takcie monitora, CPU klatki mediana / p95 / p99 i udział klatek ponad
 * 4,17 ms, GPU osobno — passy (`Core3D.gpuFrameMs`) i compute pól gazu (`gpuComputeMs`), czas CPU kopii kanwy 3D → 2D
 * (`drawImage` kanwy WebGPU — sonda), rysunki.
 */
function glowneLiczby(wynik) {
  const out = {};
  const f = (s, k = 'mediana') => (s ? s[k] : null);
  for (const [k, v] of Object.entries(wynik.kadry)) {
    out[k] = {
      klS: v.klS, cpu: v.cpu ? [v.cpu.mediana, v.cpu.p95, v.cpu.p99] : null, ponad417: v.ponad417,
      gpu: f(v.gpu), gpuP95: f(v.gpu, 'p95'), gpuCompute: f(v.gpuCompute), gpuRazem: v.gpu && v.gpuCompute ? r3(v.gpu.mediana + v.gpuCompute.mediana) : f(v.gpu),
      kopia2D: f(v.kopia2D), kopia2DP95: f(v.kopia2D, 'p95'), rysunek3D: f(v.rysunek3D), rysunki: f(v.rysunki),
      krokWKlatceKonca: v.krokWKlatceZKrokiem ? [v.krokWKlatceZKrokiem.mediana, v.krokWKlatceZKrokiem.p95, v.krokWKlatceZKrokiem.p99] : null,
      linia: v.linia ? [v.linia.mediana, v.linia.p99] : null, ruda: v.ruda ? [v.ruda.mediana, v.ruda.p99] : null
    };
  }
  return out;
}

/**
 * WYDAJNOŚĆ (etap 8): dla każdego presetu gazu (`--presety 0,1,2`) pętla na żywo `--wydS` s (domyślnie 280 — pełny obrót) na
 * `huta-bateria.html` z cyklem kadrów 1, 3, X, 2 i zoomu 3,2 nad kotłem z największym gazem (co `--dwell` s); potem
 * `ring-dzielnica.html?d=huta` (kadr dzielnicy i kadr baterii, `--dzS` s) i `huta.html?bateria=0` (kadr 1, `--dzS` s).
 * `--wydQuery` dokłada parametry adresu (np. `rozklad=0`). Wynik: `wydajnosc.json` w `--out`.
 */
async function wydajnosc() {
  const presety = String(args.presety ?? '0,1,2').split(',').filter((x) => x !== '').map(Number);
  const S = Number(args.wydS || 280);
  const dwell = Number(args.dwell || 4);
  const DZ = Number(args.dzS || 60);
  const extra = args.wydQuery ? `&${args.wydQuery}` : '';
  const strony = String(args.strony || 'bateria,dzielnica,kociol').split(',');
  const R = report.wydajnosc = { warunki: [], bateria: {}, dzielnica: null, kociol: null, wydS: S, dwell, query: extra };
  const settle = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const injectC3 = async () => ev(`(async () => { const S = window.__sonda; S.C3 = (await import('/src/3d/core3d.js')).Core3D; S.wrapCore(S.C3); return !!S.C3; })()`);
  if (strony.includes('bateria')) {
    for (const p of presety) {
      R.warunki.push({ strona: `bateria p${p}`, ...(await obciazenie()) });
      const t0 = Date.now();
      await cdp.send('Page.navigate', { url: `${base}/dema/huta-bateria.html?gazJakosc=${p}${extra}${q}` });
      const ok = await waitFor(cdp, 'window.__bateria && (window.__bateria.ready || window.__bateria.errors.length > 0)', 900000);
      if (!ok) throw new Error('bateria nie wstała');
      const startHarness = Date.now() - t0;
      await ev(SONDA);
      await injectC3();
      const K = await ev('window.__bateria.layout.KOTLY');
      const names = String(args.kadry || '1,3,X,2,gaz').split(',');
      // cykl kadrów w sondzie: zmiana kadru na początku klatki rAF (przed klatką strony)
      await ev(`(() => { const S = window.__sonda; const B = window.__bateria; S.mount = B.mount; const K = ${JSON.stringify(K.map((k) => [k.x, k.z]))};
        const names = ${JSON.stringify(names)}; let at = -1; let k = -1;
        S.cycle = (now) => { if (at >= 0 && now - at < ${dwell * 1000}) return; at = now; k = (k + 1) % names.length; S.viewIdx = k;
          if (names[k] === 'gaz') { const ch = B.chambers(); let best = 1, bm = -1; ch.forEach((c, i) => { const m = c.gaz && !c.gaz.spi ? c.gaz.masaPola : -1; if (m > bm) { bm = m; best = i; } }); B.camera(K[best][0], K[best][1], 3.2, 0); }
          else B.view(names[k]); };
        return true; })()`);
      await ev('window.__bateria.view("1")');
      await settle(3000);
      const s0 = await ev('window.__bateria.stats()');
      await ev('(() => { const S = window.__sonda; S.n = 0; S.prevNow = 0; S.on = true; })()');
      await settle(S * 1000);
      await ev('(() => { window.__sonda.on = false; window.__sonda.cycle = null; })()');
      const wynik = await sondaWynik(names);
      const s1 = await ev('window.__bateria.stats()');
      const mem = await ev(`(() => { const C = window.__sonda.C3; const m = performance.memory; const g = window.__bateria.mount.wnetrza.map((c) => c.gaz ? c.gaz.grid.bytes : 0);
        return { jsHeapMB: m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : null, gazPolaMiB: +((g[0] ? window.__bateria.mount.wnetrza[0].gaz.grid.sharedBytes : 0) / 1048576 + window.__bateria.mount.wnetrza.reduce((s, c) => s + (c.gaz ? c.gaz.grid.ownBytes : 0), 0) / 1048576).toFixed(1),
          info: C && C.renderer ? { ...C.renderer.info.memory } : null }; })()`);
      const b = await bat();
      const migawki = await ev('window.__bateria.ore() ? window.__bateria.ore().migawki : null');
      R.bateria[`p${p}`] = { startStronyMs: s0.startMs, startHarnessMs: startHarness, montaz: s0.mount.czasyBudowy, rozbieg: { runUpMs: Math.round(s0.mount.krok.runUpMs), tailMs: Math.round(s0.mount.krok.tailMs) }, ...wynik, glowne: glowneLiczby(wynik), opcjeK2p: s1.mount.k2p || null, migawkiRudy: migawki, pamiec: mem, syncPoStarcie: s1.pipelines.syncAfterReady, computePoStarcie: s1.pipelines.computeAfterReady, bledy: s1.errors, koniec: { czas: b.czas, kotly: kotlyTxt(b) } };
      for (const [k, v] of Object.entries(glowneLiczby(wynik))) console.log(`wydajność bateria p${p} kadr ${k}: ${v.klS} kl/s | CPU klatki ${v.cpu} ms (mediana / p95 / p99), ponad 4,17 ms ${v.ponad417} % | GPU passów ${v.gpu} + compute ${v.gpuCompute} ms | kopia 3D→2D (CPU) ${v.kopia2D} ms | rysunki ${v.rysunki}`);
      console.log(`  start ${s0.startMs} ms; sync po starcie ${s1.pipelines.syncAfterReady}; opcje ${JSON.stringify(s1.mount.k2p || null)}`);
      writeFileSync(join(out, 'wydajnosc.json'), JSON.stringify(R, null, 1) + '\n');
    }
  }
  if (strony.includes('dzielnica')) {
    R.warunki.push({ strona: 'dzielnica', ...(await obciazenie()) });
    const t0 = Date.now();
    await cdp.send('Page.navigate', { url: `${base}/dema/ring-dzielnica.html?d=huta${extra}` });
    const ok = await waitFor(cdp, 'window.__dzielnica && (window.__dzielnica.ready || window.__dzielnica.errors.length > 0)', 900000);
    if (!ok) throw new Error('dzielnica nie wstała');
    const startHarness = Date.now() - t0;
    await ev(SONDA);
    await injectC3();
    const views = await ev('window.__dzielnica.views()');
    // kadr 1 — całość baterii (widok dzielnicy 1), kadr 3 — rząd kotłów; cykl co `dwell` s
    await ev(`(() => { const S = window.__sonda; const D = window.__dzielnica; const P = D.part('huta'); S.mount = P && P.mount ? P.mount() : null;
      const keys = [1, 3]; let at = -1; let k = -1;
      S.cycle = (now) => { if (at >= 0 && now - at < ${dwell * 1000}) return; at = now; k = (k + 1) % keys.length; S.viewIdx = k; D.view(keys[k]); };
      return !!S.mount; })()`);
    await settle(3000);
    await ev('(() => { const S = window.__sonda; S.n = 0; S.prevNow = 0; S.on = true; })()');
    await settle(DZ * 1000);
    await ev('(() => { window.__sonda.on = false; window.__sonda.cycle = null; })()');
    const wynik = await sondaWynik(['dzielnica-1', 'dzielnica-3']);
    const st = await ev('window.__dzielnica.stats()');
    R.dzielnica = { startHarnessMs: startHarness, widoki: views.slice(0, 4), ...wynik, syncPoStarcie: st.pipelines.syncAfterReady, bledy: st.errors };
    console.log(`wydajność dzielnica: start ${startHarness} ms; ${Object.entries(wynik.kadry).map(([k, v]) => `${k} ${v.klS} kl/s CPU med ${v.cpu.mediana} p99 ${v.cpu.p99} GPU ${v.gpu && v.gpu.mediana} rys ${v.rysunki.mediana}`).join(' | ')}`);
    writeFileSync(join(out, 'wydajnosc.json'), JSON.stringify(R, null, 1) + '\n');
  }
  if (strony.includes('kociol')) {
    R.warunki.push({ strona: 'kociol', ...(await obciazenie()) });
    const t0 = Date.now();
    await cdp.send('Page.navigate', { url: `${base}/dema/huta.html?bateria=0` });
    const ok = await waitFor(cdp, 'window.__huta && (window.__huta.ready || (window.__huta.errors || []).length > 0)', 900000);
    if (!ok) throw new Error('huta (jeden kocioł) nie wstała');
    const startHarness = Date.now() - t0;
    await ev(SONDA);
    await injectC3();
    await ev('(() => { const S = window.__sonda; if (window.__huta.view) window.__huta.view("1"); S.viewIdx = 0; return true; })()');
    await settle(3000);
    await ev('(() => { const S = window.__sonda; S.n = 0; S.prevNow = 0; S.on = true; })()');
    await settle(DZ * 1000);
    await ev('(() => { window.__sonda.on = false; })()');
    const wynik = await sondaWynik(['kociol-1']);
    R.kociol = { startHarnessMs: startHarness, ...wynik };
    const v = wynik.kadry['kociol-1'];
    console.log(`wydajność jeden kocioł: ${v.klS} kl/s CPU med ${v.cpu.mediana} p99 ${v.cpu.p99} GPU ${v.gpu && v.gpu.mediana} rys ${v.rysunki.mediana}`);
  }
  writeFileSync(join(out, 'wydajnosc.json'), JSON.stringify(R, null, 1) + '\n');
}

/**
 * (etap 8) A/B W BIEGU na tej samej stronie i w tej samej chwili obrotu: konfiguracje przełączane co `--abDwell` s
 * (`__bateria.ab`), przez `--abS` s, kadr `--abKadr` (domyślnie 1), preset gazu `--abPreset`; statystyki sondy
 * na konfigurację (+ przebudowy bryły ruchomej komór w czasie każdej konfiguracji).
 */
async function ab() {
  const preset = Number(args.abPreset ?? 1);
  const S = Number(args.abS || 200);
  const dwell = Number(args.abDwell || 5);
  // (K2-P) zestawy: `k2p` — podwójny bufor rudy i linia przed końcem kroku (obraz ten sam), `kopce` — kolejność stosów
  // i D-20 (D-20 zmienia obraz — tylko pomiar); przełączane W BIEGU przez `__bateria.ab({ … })`
  const K2P = { rozklad: true, rudaBufor: true, liniaWczesniej: true, kopceGora: false, kopceDal: false };
  const presetK2p = {
    k2p: [
      { nazwa: 'K2-P wszystko', ...K2P },
      { nazwa: 'bez bufora rudy', ...K2P, rudaBufor: false },
      { nazwa: 'bez linii przed koncem kroku', ...K2P, liniaWczesniej: false },
      { nazwa: 'jak przed K2-P', ...K2P, rudaBufor: false, liniaWczesniej: false }
    ],
    kopce: [
      { nazwa: 'kopce jak dzis', ...K2P },
      { nazwa: 'stosy przed reszta passa (kopceGora)', ...K2P, kopceGora: true },
      { nazwa: 'D-20 wierzchnia warstwa z daleka (kopceDal)', ...K2P, kopceDal: true },
      { nazwa: 'kopceGora + kopceDal', ...K2P, kopceGora: true, kopceDal: true }
    ]
  };
  const konf = presetK2p[args.abKonf] ? presetK2p[args.abKonf] : args.abKonf === 'rozklad' ? [{ nazwa: 'z rozkladem kroku', rozklad: true }, { nazwa: 'bez rozkladu kroku', rozklad: false }] : args.abKonf === 'stosy' ?[['wszystko', ''], ['bez stosow zasieku', 'nazwa:^Ruda_partia_bunker_stos'], ['bez stosow ladowni', 'nazwa:^Ruda_partia_hold_stos'], ['bez drugiej warstwy (far_1)', 'nazwa:^Ruda_partia_.*_stos_far_1'], ['bez warstw 1-2 (near_1, near_2)', 'nazwa:^Ruda_partia_.*_stos_near_[12]']].map(([n, u]) => ({ nazwa: n, ukryj: u })) : args.abKonf === 'ruda' ?[['wszystko', ''], ['bez stosow (partia)', 'nazwa:^Ruda_partia_.*stos'], ['bez ziaren w ruchu (partia)', 'nazwa:^Ruda_partia_ruch'], ['bez cieni ziaren', 'nazwa:^Ruda_partia_cien'], ['bez tasm', 'nazwa:^Tasma_'], ['bez pylu', 'nazwa:[Pp]yl'], ['bez podkladow i ladowni', 'nazwa:^Ruda_(?!partia)']].map(([n, u]) => ({ nazwa: n, ukryj: u })) : args.abKonf === 'grupy' ?['', 'ruda', 'wnetrza', 'kotly', 'linia', 'budowle'].map((g) => ({ nazwa: g ? `bez: ${g}` : 'wszystko', ukryj: g })) : args.abKonf === 'gaz' ?[{ nazwa: 'z obrazem gazu', gazObraz: true }, { nazwa: 'bez obrazu gazu (pomiar)', gazObraz: false }] : args.abKonf ? JSON.parse(String(args.abKonf)) : [
    { nazwa: 'wszystko', dynCache: true, rozklad: true },
    { nazwa: 'bez pamieci bryly ruchomej', dynCache: false, rozklad: true },
    { nazwa: 'bez rozkladu kroku', dynCache: true, rozklad: false },
    { nazwa: 'jak przed (bez obu)', dynCache: false, rozklad: false }
  ];
  const warunki = await obciazenie();
  await cdp.send('Page.navigate', { url: `${base}/dema/huta-bateria.html?gazJakosc=${preset}${args.wydQuery ? `&${args.wydQuery}` : ''}${q}` });
  const ok = await waitFor(cdp, 'window.__bateria && (window.__bateria.ready || window.__bateria.errors.length > 0)', 900000);
  if (!ok) throw new Error('bateria nie wstała');
  await ev(SONDA);
  await ev(`(async () => { const S = window.__sonda; S.C3 = (await import('/src/3d/core3d.js')).Core3D; S.wrapCore(S.C3); return true; })()`);
  const kadr = String(args.abKadr || '1');
  if (kadr.startsWith('zoom')) { const K = await ev('window.__bateria.layout.KOTLY'); const k = K[Number(kadr.slice(4)) || 0]; await ev(`window.__bateria.camera(${k.x}, ${k.z}, 3.2, 0)`); } else await ev(`window.__bateria.view(${JSON.stringify(kadr)})`);
  await ev(`(() => { const S = window.__sonda; const B = window.__bateria; S.mount = B.mount; const K = ${JSON.stringify(konf)}; let at = -1; let k = -1;
    S.dyn = K.map(() => [0, 0, 0]); S.dyn0 = null;
    S.cycle = (now) => { if (at >= 0 && now - at < ${dwell * 1000}) return;
      const d = B.ab().dyn; if (S.dyn0 && k >= 0) for (let i = 0; i < 3; i++) S.dyn[k][i] += d[i] - S.dyn0[i];
      at = now; k = (k + 1) % K.length; S.viewIdx = k; B.ab(K[k]); S.dyn0 = B.ab().dyn; };
    return true; })()`);
  await new Promise((r) => setTimeout(r, 3000));
  await ev('(() => { const S = window.__sonda; S.n = 0; S.prevNow = 0; S.on = true; })()');
  await new Promise((r) => setTimeout(r, S * 1000));
  await ev('(() => { window.__sonda.on = false; window.__sonda.cycle = null; window.__bateria.ab({ dynCache: true, rozklad: true, gazObraz: true, rudaBufor: true, liniaWczesniej: true, kopceGora: false, kopceDal: false }); })()');
  const wynik = await sondaWynik(konf.map((c) => c.nazwa));
  const migawki = await ev('window.__bateria.ore() ? window.__bateria.ore().migawki : null');
  const dyn = await ev('window.__sonda.dyn');
  const s1 = await ev('window.__bateria.stats()');
  report.ab = { warunki, preset, kadr, sekund: S, dwell, ...wynik, glowne: glowneLiczby(wynik), migawkiRudy: migawki, przebudowyBrylyRuchomej: Object.fromEntries(konf.map((c, i) => [c.nazwa, dyn[i]])), syncPoStarcie: s1.pipelines.syncAfterReady, bledy: s1.errors };
  writeFileSync(join(out, 'ab.json'), JSON.stringify(report.ab, null, 1) + '\n');
  for (const c of konf) { const v = wynik.kadry[c.nazwa]; if (v) console.log(`A/B ${c.nazwa}: ${v.klS} kl/s CPU med ${v.cpu.mediana} p95 ${v.cpu.p95} p99 ${v.cpu.p99} max ${v.cpu.szczyt} (> 4,17 ms: ${v.ponad417} %) | 3D ${v.rysunek3D.mediana} | kopia 2D ${v.kopia2D && v.kopia2D.mediana} | obraz ${v.obrazReszta.mediana} | ruda p99 ${v.ruda && v.ruda.p99} | linia p99 ${v.linia && v.linia.p99} | krok p99 ${v.krokNaKlatke.p99} max ${v.krokNaKlatke.szczyt} | GPU ${v.gpu && v.gpu.mediana} + compute ${v.gpuCompute && v.gpuCompute.mediana}`); }
}

/**
 * (etap 8) PROFIL CPU strony na żywo (`--profilS` s, kadr `--profilKadr`, domyślnie 1): `.cpuprofile` do `--out`
 * (analiza: `.tmp/huta/bateria/etap8/analiza-prof.mjs`).
 */
async function profil() {
  const S = Number(args.profilS || 15);
  const extra = args.wydQuery ? `&${args.wydQuery}` : '';
  await cdp.send('Page.navigate', { url: `${base}/dema/huta-bateria.html?gazJakosc=1${extra}${q}` });
  const ok = await waitFor(cdp, 'window.__bateria && (window.__bateria.ready || window.__bateria.errors.length > 0)', 900000);
  if (!ok) throw new Error('bateria nie wstała');
  const kadr = String(args.profilKadr || '1');
  if (kadr.startsWith('zoom')) { const K = await ev('window.__bateria.layout.KOTLY'); const k = K[Number(kadr.slice(4)) || 0]; await ev(`window.__bateria.camera(${k.x}, ${k.z}, 3.2, 0)`); } else await ev(`window.__bateria.view(${JSON.stringify(kadr)})`);
  await new Promise((r) => setTimeout(r, 3000));
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
  await cdp.send('Profiler.start');
  await new Promise((r) => setTimeout(r, S * 1000));
  const { profile: prof } = await cdp.send('Profiler.stop');
  const file = join(out, `profil-${kadr}${args.wydQuery ? '-' + String(args.wydQuery).replace(/[^a-z0-9]+/gi, '_') : ''}.cpuprofile`);
  writeFileSync(file, JSON.stringify(prof));
  console.log(`profil: ${file}`);
}

/** PODGLĄD (etap U): scena stała. */
async function podglad() {
  await open('shot=1&zywa=0', 'podgląd');
  for (const v of ['1', '3']) { await ev(`window.__bateria.view(${JSON.stringify(v)})`); await shot(`50-podglad-w${v}-${W}x${H}`); }
}

try {
  if (want('start')) await start();
  if (want('kadry')) await kadry();
  if (want('dym')) await dym();
  if (want('galezie')) await galezie();
  if (want('obrot')) await obrot();
  if (want('ksiega')) await ksiega();
  if (want('zgodnosc')) await zgodnosc();
  if (want('naZywo')) await naZywo();
  if (want('podglad')) await podglad();
  if (want('kadryG')) await kadryG();
  if (want('wydajnosc')) await wydajnosc();
  if (want('profil')) await profil();
  if (want('ab')) await ab();
  if (want('zgodnoscRozklad')) await zgodnoscRozklad();
  if (want('zgodnoscObrazu')) await zgodnoscObrazu();
  if (want('kopceDal')) await kopceDal();
  if (want('magazyn')) await magazyn();
  report.bledy = logs.errors();
} catch (err) {
  report.wyjatek = String(err.stack || err);
  report.bledy = logs.errors();
  console.error(err);
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2) + '\n');
  await chrome.close();
  await server.close();
}
process.exit(report.bledy?.length || report.wyjatek ? 1 : 0);
