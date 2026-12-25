// Światła okrętów: zrzuty wszystkich scen podglądu (`dema/swiatla-okretow.html`), czas karty z światłami i bez na zmianę, potoki w klatce
// i błędy konsoli, w jednym uruchomieniu Chrome. Własny serwer Vite (nigdy 5173), kolejka Chrome na cały komputer (wspolne.mjs).
//   node scripts/webgpu/swiatla-okretow-demo.mjs [--tryb nowe|stare] [--sceny SAM,RING,…] [--out .tmp/swiatla/stare] [--rozm 2560x1440]
//     [--bez 0] [--para stare] [--koszt SAM,BITWA,BITWA:nisko,… | 0] [--czesci BITWA] [--rund 4] [--limit 420]
// Bez `--tryb` bierze nowe światła, a gdy modułu jeszcze nie ma, stare. ZEGAR STOI na czas zrzutu i pomiaru, więc ta sama scena wychodzi zawsze
// w tej samej chwili. GASNIE to seria klatek (chwile w `dema/swiatla-okretow/sceny.js`).
// `--para stare`: każde ujęcie jeszcze raz w drugim trybie, w tej samej chwili (<SCENA>-<ujęcie>-stare.png), do porównań.
// Wynik w `--out`: <SCENA>-<ujęcie>.png, <SCENA>-ruch-<chwila>.png (seria sceny, gdy ją ma), <SCENA>-bez.png (pierwsze ujęcie bez świateł), arkusz.png i arkusz-gasnie.png (małe kadry w kolejności
// z raportu), raport.json. LICZBY: `srednia` i udziały pikseli z luminancji ekranu 0–1 (`ciemne` < 0,08, `biale` > 0,95).
// KOSZT: rundy z światłami / bez świateł na tej samej stojącej klatce; `swiatlaMs` = mediana różnic w parach rund.
// CZĘŚCI (`--czesci`): ile z kosztu to snopy, lampy kadłuba i mapy cienia. Każda część gaśnie osobno przez nastawy modułu.
// KRÓTKO NA KARCIE: strona rysuje 60 klatek na sekundę, limit schodzi tylko na czas pomiaru kosztu. Ujęcia jednej sceny idą z tej samej chwili
// bez przewijania od zera, a liczby i arkusze powstają z plików dopiero po zamknięciu Chrome, gdy miejsce w kolejce jest już wolne.
// Kod wyjścia 1: błąd strony albo konsoli, potok skompilowany w klatce, brak zrzutu.
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readPng, writePng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const lista = (v) => String(v).split(',').filter(Boolean);
const HAK = 'window.__swiatla', PARA = args.para || null, KOSZT = args.koszt === '0' ? [] : lista(args.koszt || 'SAM,RING,BITWA,BITWA:nisko'), RUND = Number(args.rund || 4), PROBEK = 4;
const mediana = (a) => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN; };

/** Hak strony przed startem: pamięć karty żywych tekstur i buforów, osobno te, które moduł świateł nazwał `swiatlaOkretow…`. */
function hakPamieci() {
  if (!self.GPUDevice || self.__karta) return;
  const P = self.__karta = { razem: 0, swiatla: 0 }, D = GPUDevice.prototype, wpisy = new WeakMap();
  const BPP = { r8: 1, rg8: 2, rgba8: 4, bgra8: 4, r16: 2, rg16: 4, rgba16: 8, r32: 4, rg32: 8, rgba32: 16, rgb10a2: 4, rg11b10: 4, depth16: 2, depth24: 4, depth32: 4 };
  const bajty = (t) => {
    const bc = /^bc(\d)/.exec(t.format), na = bc ? (bc[1] === '1' || bc[1] === '4' ? 0.5 : 1) : BPP[/^(depth\d+|rgb10a2|rg11b10|[a-z]+\d+)/.exec(t.format)?.[1]] ?? 4;
    let s = 0;
    for (let m = 0; m < t.mipLevelCount; m++) s += Math.max(1, t.width >> m) * Math.max(1, t.height >> m) * (t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> m) : t.depthOrArrayLayers);
    return s * na * t.sampleCount;
  };
  const dodaj = (o, n, nazwa) => { const w = { n, moje: /swiatlaOkretow/.test(nazwa || '') }; wpisy.set(o, w); P.razem += n; if (w.moje) P.swiatla += n; return o; };
  const ct = D.createTexture, cb = D.createBuffer;
  D.createTexture = function (d) { const t = ct.call(this, d); return dodaj(t, bajty(t), d.label); };
  D.createBuffer = function (d) { return dodaj(cb.call(this, d), d.size, d.label); };
  for (const K of [GPUTexture, GPUBuffer]) {
    const f = K.prototype.destroy;
    K.prototype.destroy = function () { const w = wpisy.get(this); if (w) { wpisy.delete(this); P.razem -= w.n; if (w.moje) P.swiatla -= w.n; } return f.call(this); };
  }
}

/** Luminancja ekranu (0–1) i udziały: czy snop nie jest białym stożkiem, a okręt czarną plamą. */
function liczby(img) {
  const D = img.data, n = img.width * img.height;
  let s = 0, ciemne = 0, biale = 0;
  for (let i = 0; i < D.length; i += 4) { const l = (0.2126 * D[i] + 0.7152 * D[i + 1] + 0.0722 * D[i + 2]) / 255; s += l; if (l < 0.08) ciemne++; if (l > 0.95) biale++; }
  return { srednia: +(s / n).toFixed(4), ciemne: +(ciemne / n).toFixed(4), biale: +(biale / n).toFixed(5) };
}
/** Kadr pomniejszony `k` razy (średnia pikseli). */
function maly(img, k) {
  const w = Math.floor(img.width / k), h = Math.floor(img.height / k), out = new Uint8Array(w * h * 4), D = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = ((y * k + j) * img.width + x * k + i) * 4; r += D[o]; g += D[o + 1]; b += D[o + 2]; }
    const o = (y * w + x) * 4, n = k * k;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
  }
  return { width: w, height: h, data: out };
}
function arkusz(plik, kadry, kolumn = 4, odstep = 6) {
  if (!kadry.length) return;
  const { width: w, height: h } = kadry[0], wierszy = Math.ceil(kadry.length / kolumn), AW = kolumn * w + (kolumn + 1) * odstep, AH = wierszy * h + (wierszy + 1) * odstep;
  const out = new Uint8Array(AW * AH * 4).fill(40);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  kadry.forEach((m, n) => {
    const x0 = odstep + (n % kolumn) * (w + odstep), y0 = odstep + Math.floor(n / kolumn) * (h + odstep);
    for (let y = 0; y < h; y++) out.set(m.data.subarray(y * w * 4, (y + 1) * w * 4), ((y0 + y) * AW + x0) * 4);
  });
  writePng(plik, { width: AW, height: AH, data: out });
}

let kod = 0;
const raport = { czas: new Date().toISOString(), rozm: [W, H], tryb: null, zrzuty: [], koszt: {}, bledy: [] };
const { server, base } = await startVite(5620 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const straznik = setTimeout(async () => {
  console.error('LIMIT: przebieg przerwany');
  try { await chrome.close(); } catch { /* już zamknięty */ }
  process.exit(2);
}, Number(args.limit || 420) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome);
const json = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const stats = () => json(`${HAK}.stats()`), tryb = (t) => json(`${HAK}.tryb('${t}')`), scena = (id, ujecie = 0) => json(`${HAK}.scena({ id: '${id}', ujecie: ${ujecie} })`);
let out = '';
const pliki = [];     // { f, seria, wpis } w kolejności zrzutów
async function zrzut(nazwa, seria = false) {
  await jeden(nazwa, seria);
  if (!PARA) return;
  await tryb(PARA); await jeden(`${nazwa}-${PARA}`, seria); await tryb(raport.tryb);
}
async function jeden(nazwa, seria) {
  const f = join(out, `${nazwa}.png`), st = await stats();
  await screenshotPng(cdp, f);
  const wpis = { plik: relative(repo, f).replace(/\\/g, '/'), chwila: st.czas, slonce: st.slonce, okrety: st.okrety, wieze: st.wieze, siatka: st.siatka, swiatla: st.swiatla };
  raport.zrzuty.push(wpis); pliki.push({ f, seria, wpis, nazwa });
}
/** Liczby i arkusze z gotowych plików, po zamknięciu Chrome. */
function obejrzyj() {
  const male = [], maleGasnie = [], k = Math.max(1, Math.round(W / 640));
  for (const { f, seria, wpis, nazwa } of pliki) {
    const img = readPng(f), L = liczby(img);
    Object.assign(wpis, L); (seria ? maleGasnie : male).push(maly(img, k));
    console.log(`  ${nazwa}: ${JSON.stringify(L)}`);
  }
  arkusz(join(out, 'arkusz.png'), male); arkusz(join(out, 'arkusz-gasnie.png'), maleGasnie, 6);
}

/** Czas karty na tej samej stojącej klatce. Wynik zegara karty wraca po kilkudziesięciu klatkach, więc dwie pierwsze próbki przepadają. */
async function probki(t) {
  await tryb(t); await json(`${HAK}.klatki(40)`);
  let q = (await stats()).klatka;
  const nowa = async (od) => { for (const t0 = Date.now(); Date.now() - t0 < 8000; await json(`${HAK}.klatki(4)`)) { const s = (await stats()).klatka; if (s.probki >= od) return s; } throw new Error('zegar karty nie oddał próbki w 8 s'); };
  q = await nowa(q.probki + 2);
  const g = [], c = [];
  for (let i = 0; i < PROBEK; i++) { q = await nowa(q.probki + 1); g.push(q.gpuMs + q.gpuObliczeniaMs); c.push(q.cpuMs); }
  return [mediana(g), mediana(c)];
}

try {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${hakPamieci})();` });
  await cdp.send('Page.navigate', { url: `${base}/dema/swiatla-okretow.html` });
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`, 20000); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 240000) throw new Error('strona nie wstała w 240 s');
    await sleep(400);
  }
  raport.gotowoscMs = Date.now() - t0;
  await evaluate(cdp, `document.body.classList.add('bez-panelu')`);
  const s0 = await stats(), chwila = await json(`${HAK}.chwila`), spis = await json(`${HAK}.sceny`);
  const T = args.tryb || (s0.swiatla.dostepne.includes('nowe') ? 'nowe' : 'stare');
  if (!s0.swiatla.dostepne.includes(T)) throw new Error(`nie ma świateł „${T}”, są: ${s0.swiatla.dostepne.join(', ')}`);
  raport.tryb = T; raport.start = s0.czasy; raport.uwagi = s0.uwagi;
  out = join(repo, args.out || `.tmp/swiatla/${T}`);
  mkdirSync(out, { recursive: true });
  const sceny = args.sceny ? lista(args.sceny) : Object.keys(spis);
  if (!args.sceny) for (const f of readdirSync(out)) if (f.endsWith('.png')) unlinkSync(join(out, f));
  console.log(`strona gotowa w ${raport.gotowoscMs} ms (${JSON.stringify(s0.czasy)}), światła: ${T}`);
  for (const id of sceny) {
    const sc = spis[id];
    if (!sc) throw new Error(`nie ma sceny ${id}`);
    await tryb(T);
    if (sc.klatki) {
      await scena(id);
      for (const t of sc.klatki) { await json(`${HAK}.przewin(${t})`); await zrzut(`${id}-${t.toFixed(2).padStart(5, '0').replace('.', '_')}`, true); }
      continue;
    }
    // Najpierw ujęcia bez reflektora za myszą i pierwszy kadr bez świateł: ta sama chwila, zmienia się tylko kamera. Reflektor musi się obrócić.
    await scena(id); await json(`${HAK}.przewin(${chwila})`);
    const stojace = sc.ujecia.map((_, u) => u).filter((u) => !sc.szukacz[u]), obrotowe = sc.ujecia.map((_, u) => u).filter((u) => sc.szukacz[u]);
    for (const u of stojace) { if (u) await json(`${HAK}.ujecie(${u})`); await zrzut(`${id}-${sc.ujecia[u]}`); }
    if (args.bez !== '0') { await tryb('bez'); await json(`${HAK}.ujecie(0)`); await jeden(`${id}-bez`, false); await tryb(T); }
    for (const u of obrotowe) { await scena(id, u); await json(`${HAK}.przewin(${chwila})`); await zrzut(`${id}-${sc.ujecia[u]}`); }
  }
  // serie w ruchu: ta sama kamera, kolejne chwile
  for (const id of sceny) if (spis[id].seria) { const q = spis[id].seria; await scena(id, q.ujecie); for (const t of q.klatki) { await json(`${HAK}.przewin(${t})`); await zrzut(`${id}-ruch-${t.toFixed(2).padStart(5, '0').replace('.', '_')}`, true); } }
  raport.zrzutyMs = Date.now() - t0 - raport.gotowoscMs;
  const t1 = Date.now();
  for (const id of KOSZT.filter((k) => spis[k.split(':')[0]])) {
    const [sc, uj] = id.split(':');
    await tryb(T); await scena(sc, uj ? spis[sc].ujecia.indexOf(uj) : 0); await json(`${HAK}.przewin(${chwila})`);
    const z = [], b = [], cz = [], cb = [], wSiatce = async (t) => { await tryb(t); return (await stats()).siatka.swiatla; };
    // zegar stoi, więc światła muszą wrócić od razu po włączeniu, bez rozpalania: inaczej pomiar porównałby ciemność z ciemnością
    const siatka = [await wSiatce(T), await wSiatce('bez'), await wSiatce(T)];
    if (siatka[0] !== siatka[2] || siatka[0] <= siatka[1]) throw new Error(`koszt ${id}: światła w siatce włączone / zgaszone / włączone: ${siatka}`);
    await evaluate(cdp, `${HAK}.limit = 0`);
    for (let r = 0; r < RUND; r++) for (const t of r % 2 ? ['bez', T] : [T, 'bez']) { const [g, c] = await probki(t); (t === 'bez' ? b : z).push(g); (t === 'bez' ? cb : cz).push(c); }
    await evaluate(cdp, `${HAK}.limit = 60`);
    const d = z.map((v, i) => v - b[i]);
    raport.koszt[id] = { siatka, zMs: +mediana(z).toFixed(3), bezMs: +mediana(b).toFixed(3), swiatlaMs: +mediana(d).toFixed(3), rundy: d.map((v) => +v.toFixed(3)), cpuMs: +mediana(cz.map((v, i) => v - cb[i])).toFixed(3) };
    console.log(`  koszt ${id}: ${JSON.stringify(raport.koszt[id])}`);
  }
  const NASTAWY = `${HAK}.wnetrze.swiatla.nowe.strojenie`, CZESCI = {
    snopy: ['n.obraz.snopy = 0', 'n.obraz.snopy = 1'], soczewki: ['n.obraz.soczewki = 0', 'n.obraz.soczewki = 1'], cienie: ['n.obraz.cienie = false', 'n.obraz.cienie = true'],
    lampy: ['n.lampy.podswietlenie.I = n.lampy.podswietlenie.poklad = 0', 'n.lampy.podswietlenie.I = n.lampy.podswietlenie.poklad = 1'] };
  for (const id of T === 'nowe' && args.czesci ? lista(args.czesci) : []) {
    const [sc, uj] = id.split(':');
    await tryb(T); await scena(sc, uj ? spis[sc].ujecia.indexOf(uj) : 0); await json(`${HAK}.przewin(${chwila})`); await evaluate(cdp, `${HAK}.limit = 0`);
    const w = (raport.koszt[id] ??= {}).czesci = {};
    for (const [co, [gas, zapal]] of Object.entries(CZESCI)) {
      const d = [];
      for (let r = 0; r < 3; r++) { const z = (await probki(T))[0]; await evaluate(cdp, `(() => { const n = ${NASTAWY}; ${gas}; })()`); const b = (await probki(T))[0]; await evaluate(cdp, `(() => { const n = ${NASTAWY}; ${zapal}; })()`); d.push(z - b); }
      w[co] = +mediana(d).toFixed(3);
    }
    await evaluate(cdp, `${HAK}.limit = 60`);
    console.log(`  części ${id}: ${JSON.stringify(w)}`);
  }
  raport.pomiarMs = Date.now() - t1;
  const k = await json('window.__karta');
  raport.pamiecKartyMB = k ? { razem: Math.round(k.razem / 1048576), swiatla: +(k.swiatla / 1048576).toFixed(1) } : null;
} catch (e) {
  kod = 1; raport.blad = String(e?.stack || e);
  console.error('PRZEBIEG:', raport.blad.slice(0, 1500));
} finally {
  let s1 = null;
  try { s1 = await stats(); } catch { /* strona nie odpowiada */ }
  raport.bledy = [...(s1?.bledy ?? []), ...L.errors()];
  raport.potokiWKlatce = s1?.pipelineSync ?? null; raport.potokiNazwy = s1?.pipelineSyncNazwy ?? [];
  clearTimeout(straznik);
  try { await chrome.close(); } catch { /* już zamknięty */ }
  try { await server.close(); } catch { /* już zamknięty */ }
  if (raport.bledy.length) { kod = 1; console.log(`BŁĘDY (${raport.bledy.length}):`); for (const b of raport.bledy.slice(0, 10)) console.log('  ', String(b).slice(0, 900)); }
  if (raport.potokiWKlatce) { kod = 1; console.log(`POTOKI W KLATCE: ${raport.potokiWKlatce}`, raport.potokiNazwy); }
  if (!raport.zrzuty.length) kod = 1;
  if (out) {
    try { obejrzyj(); } catch (e) { kod = 1; raport.bledy.push(`liczby: ${e?.stack || e}`); console.log('LICZBY:', e?.message); }
    writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  }
  console.log(`koniec: ${raport.zrzuty.length} zrzutów w ${raport.zrzutyMs} ms, pomiar ${raport.pomiarMs} ms, pamięć karty ${JSON.stringify(raport.pamiecKartyMB)}, kod ${kod}`);
}
process.exit(kod);
