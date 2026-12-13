// BUDOWLA POKAZOWA (beton / stal, obraz z części) w demie lotu nad miastem (`dema/miasto-razem.html?budowla=beton|stal`,
// `dema/miasto-lot/budowlaStalowa.js`) — harness bez okna. Wzór i wspólne kawałki: `scripts/webgpu/miasto-okret.mjs`.
//
// node scripts/webgpu/miasto-budowla.mjs --material stal|beton [--scenariusz pobudka,yamato,tempest,taran,koszt]
//   [--rozm 1600x1000] [--out .tmp/miasto-budowla/<katalog>] [--nagraj 1] [--zoom 1.2] [--punkt lx,ly,lz] [--salwy 3]
//   [--tempestS 18] [--taranS 6 --taranZ 170 --dopalacz 0] [--kosztS 6]
//
// (dalej opis wspólny z harnessem okrętu)
// PRÓBA „OKRĘT NA WOKSELACH” w demie lotu nad miastem (`dema/miasto-razem.html?cel=stoi|leci&cele=N`,
// `dema/miasto-lot/celeOkretow.js`) — harness bez okna.
//
// node scripts/webgpu/miasto-okret.mjs [--cel stoi|leci] [--cele 1|4|16] [--scenariusz pobudka,ostrzal,taran,koszt]
//   [--rozm 1600x1000] [--out .tmp/miasto-okret/<katalog>] [--nagraj 1 — klatki screencastu do GIF-ów (Pillow)]
//   [--odl 800 — środek pierwszego celu przed dziobem gracza] [--zoom <px/m>] [--ogien 14 --yamato 12 — sekundy ognia]
//   [--taranS 6 --dopalacz 1] [--kosztS 5] [--query "…"] [--mimoGry 1]
// Scenariusze:
//  - pobudka: kadr celu śpiącego, pobudka bez trafienia, kadr w następnej klatce i po 3 s (różnica pikseli > 24/255),
//    kształt z karty (odchyłka węzłów od sztywnej ramy);
//  - ostrzal: kursor za punktem celu, Tempest przez --ogien s, potem Yamato przez --yamato s; kadry, stan pul odcinków,
//    przełamanie, kształt; `--nagraj 1` — GIF;
//  - taran: odbudowa, okręt gracza pełnym ciągiem w cel; prędkość gracza i celu przed i po, styki, pęd; GIF;
//  - koszt: GPU (render, compute) przez --kosztS s przy celach śpiących i po pobudce wszystkich (`gpuCzas=1`), pipeline'y
//    w klatce (ma być 0), czas pobudki (CPU).
// Strona na WŁASNYM porcie Vite (5611+; 5173 to serwer użytkownika), Chrome bez okna z `--mute-audio`. Wyniki tylko do
// .tmp/. Pomiar czasu karty tylko, gdy użytkownik potwierdził, że karta jest wolna.
import { mkdirSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';

const args = parseArgs();
const HAK = 'window.__drogi';
const KOD = { OK: 0, BLAD: 1, UZYCIE: 2, GRA: 3, KOLEJKA: 4 };
class Blad extends Error { constructor(m, kod = KOD.BLAD) { super(m); this.kod = kod; } }
const raport = { narzedzie: 'scripts/webgpu/miasto-budowla.mjs', start: new Date().toISOString(), ok: false, scenariusze: {}, bledy: [] };
let vite = null, chrome = null, logs = null, blokada = null, out = null;
const tak = (v, d = false) => (v === undefined ? d : !/^(0|false|nie)$/i.test(String(v)));

async function zakoncz(kod, blad = null) {
  try { if (logs) raport.bledy = [...new Set(logs.errors())].slice(0, 80); } catch { /* */ }
  raport.kod = kod; raport.ok = kod === KOD.OK;
  if (blad) raport.blad = String(blad.stack || blad.message || blad);
  if (out) { try { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n'); } catch { /* */ } }
  if (chrome) { try { await chrome.close(); } catch { /* */ } }
  if (vite) { try { await Promise.race([vite.server.close(), sleep(8000)]); } catch { /* */ } }
  if (blokada) { try { unlinkSync(blokada); } catch { /* */ } }
  if (kod === KOD.OK) console.log(`gotowe: ${relative(repo, out).replace(/\\/g, '/')}`);
  else { console.error(`NIEUDANE (kod ${kod}): ${raport.blad}`); for (const l of (raport.bledy || []).slice(0, 14)) console.error(`  ${l}`); }
  process.exit(kod);
}

/** Klatki JPEG z katalogu → GIF (Pillow): co `co` klatkę, szerokość `szer`. */
function gif(kat, plik, { co = 2, szer = 960, ms = 50 } = {}) {
  const py = `import sys, glob
from PIL import Image
fs = sorted(glob.glob(sys.argv[1] + '/*.jpg'))[::${co}]
ims = []
for f in fs:
    im = Image.open(f).convert('RGB')
    h = round(im.height * ${szer} / im.width)
    ims.append(im.resize((${szer}, h), Image.LANCZOS).convert('P', palette=Image.ADAPTIVE, colors=192))
ims[0].save(sys.argv[2], save_all=True, append_images=ims[1:], duration=${ms}, loop=0, optimize=True)
print(len(ims))
`;
  const f = join(out, '_gif.py');
  writeFileSync(f, py);
  const r = spawnSync('python', [f, kat, plik], { encoding: 'utf8' });
  return r.status === 0 ? { gif: relative(repo, plik).replace(/\\/g, '/'), klatek: Number(r.stdout.trim()) } : { blad: (r.stderr || '').slice(0, 400) };
}

/** Różnica dwóch PNG: ułamek pikseli z różnicą kanału > prog/255 (Pillow). */
function roznica(a, b, prog = 24) {
  const py = `import sys
from PIL import Image, ImageChops
A = Image.open(sys.argv[1]).convert('RGB'); B = Image.open(sys.argv[2]).convert('RGB')
d = ImageChops.difference(A, B)
px = d.getdata(); n = 0; mx = 0
for p in px:
    m = max(p)
    if m > ${prog}: n += 1
    if m > mx: mx = m
print(n, len(px), mx)
`;
  const f = join(out, '_roznica.py');
  writeFileSync(f, py);
  const r = spawnSync('python', [f, a, b], { encoding: 'utf8' });
  if (r.status !== 0) return { blad: (r.stderr || '').slice(0, 300) };
  const [n, all, mx] = r.stdout.trim().split(/\s+/).map(Number);
  return { pikseli: n, ulamek: +(n / all).toExponential(3), procent: +(100 * n / all).toFixed(4), maks: mx };
}

async function przebieg() {
  const rozm = /^(\d{3,5})x(\d{3,5})$/i.exec(String(args.rozm || '1600x1000'));
  if (!rozm) throw new Blad('--rozm: <szer>x<wys>', KOD.UZYCIE);
  const W = Number(rozm[1]), H = Number(rozm[2]);
  out = resolve(repo, String(args.out || '.tmp/miasto-budowla/zrzuty'));
  mkdirSync(out, { recursive: true });
  const gry = args.mimoGry ? [] : await gryUzytkownika();
  if (gry.length) throw new Blad(`użytkownik gra — wstrzymane (${gry.join(', ')})`, KOD.GRA);
  const t0c = Date.now();
  for (;;) {
    const obce = (await obceProcesy()).filter((p) => /remote-debugging-port/.test(p.cmd) && /--headless/.test(p.cmd));
    if (!obce.length) break;
    if ((Date.now() - t0c) / 1000 > Number(args.czekaj || 900)) throw new Blad('cudza przeglądarka bez okna dalej działa', KOD.KOLEJKA);
    if (Date.now() - t0c < 4000) console.log('czekam na koniec cudzego harnessu…');
    await sleep(5000);
  }
  mkdirSync(resolve(repo, '.tmp/miasto-budowla'), { recursive: true });
  blokada = resolve(repo, '.tmp/miasto-budowla/harness.lock');
  try { writeFileSync(blokada, String(process.pid), { flag: 'wx' }); } catch { blokada = null; throw new Blad('blokada .tmp/miasto-budowla/harness.lock zajęta', KOD.KOLEJKA); }
  vite = await startVite(5611);
  if (Number(new URL(vite.base).port) === 5173) throw new Blad('Vite wstał na porcie gry użytkownika');
  chrome = await startChrome({ width: W, height: H, takt: tak(args.takt, true) });
  logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);
  const json = async (w, limit) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, limit));
  const scen = String(args.scenariusz || 'pobudka').split(',');
  const MAT = String(args.material || 'stal');
  const q = ['panel=0', `kadr=${args.kadr || 'centrum'}`, `budowla=${MAT}`];
  if (scen.includes('koszt')) q.push('gpuCzas=1');
  if (args.query) q.push(String(args.query).replace(/^[?&]+/, ''));
  const adres = `${vite.base}/dema/miasto-razem.html?${q.join('&')}`;
  raport.adres = adres;
  console.log(`strona ${adres}`);
  const nav = await cdp.send('Page.navigate', { url: adres });
  if (nav.errorText) throw new Blad(`nawigacja: ${nav.errorText}`);
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await ev(`(() => { const h = ${HAK}; return h ? JSON.stringify({ ready: !!h.ready, error: h.error ? String(h.error) : null }) : null; })()`, 30000); } catch { /* ładuje się */ }
    if (s) { const o = JSON.parse(s); if (o.error) throw new Blad(`strona zgłosiła błąd: ${o.error}`); if (o.ready) break; }
    if (Date.now() - t0 > 480000) throw new Blad('strona nie zgłosiła gotowości w 480 s');
    await sleep(300);
  }
  raport.gotowoscMs = Date.now() - t0;
  const s0 = await json(`${HAK}.stats()`);
  raport.statsStart = { czasy: s0.czasy, pipelineSync: s0.pipelineSync, pipelineSyncNazwy: s0.pipelineSyncNazwy, uwagi: s0.uwagi, budowla: s0.zniszczenia?.budowla ?? null };
  console.log(`gotowa w ${raport.gotowoscMs} ms, pipeline'y w klatce: ${s0.pipelineSync}, uwagi: ${JSON.stringify(s0.uwagi).slice(0, 300)}`);
  if (!s0.zniszczenia?.budowla) throw new Blad(`strona bez budowli (uwagi: ${JSON.stringify(s0.uwagi).slice(0, 400)})`);
  console.log(`budowla: ${JSON.stringify(s0.zniszczenia.budowla)}`);
  // wysokość okrętu gracza (--z): Yamato strzela najwyżej ~5° pod lufę, więc do wieży okręt schodzi nisko
  if (args.z) await ev(`(() => { const s = ${HAK}.lot.stan(); s.z = ${Number(args.z)}; s.p.z = ${Number(args.z)}; return 1; })()`);
  const zoom = Number(args.zoom || (H / 800));
  const [kx, ky, kz] = String(args.kamera || '0,0,140').split(',').map(Number);
  await json(`${HAK}.setView({ zoom: ${zoom} })`);
  await json(`${HAK}.budowla.kamera(${kx}, ${ky}, ${kz})`);
  await ev(`${HAK}.runFrames(20)`);

  const NAGRAJ = tak(args.nagraj);
  let nagranie = null;
  cdp.on((msg) => {
    if (msg.method !== 'Page.screencastFrame') return;
    cdp.send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
    if (nagranie) nagranie.klatki.push({ t: msg.params.metadata?.timestamp ?? Date.now() / 1000, data: msg.params.data });
  });
  const nagrajStart = async (nazwa) => { if (!NAGRAJ) return; nagranie = { nazwa, klatki: [] }; await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 }); };
  const nagrajStop = async () => {
    if (!NAGRAJ || !nagranie) return null;
    await cdp.send('Page.stopScreencast');
    const n = nagranie; nagranie = null;
    const kat = join(out, `${n.nazwa}-klatki`);
    mkdirSync(kat, { recursive: true });
    for (const f of readdirSync(kat)) if (f.endsWith('.jpg')) unlinkSync(join(kat, f));
    n.klatki.forEach((k, i) => writeFileSync(join(kat, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(k.data, 'base64')));
    const dl = n.klatki.length ? n.klatki[n.klatki.length - 1].t - n.klatki[0].t : 0;
    const fps = n.klatki.length / Math.max(dl, 1e-3);
    const co = Math.max(1, Math.round(fps / 15));
    const g = gif(kat, join(out, `${n.nazwa}.gif`), { co, ms: Math.round(1000 * co / fps), szer: Number(args.gifSzer || 540) });
    console.log(`  nagranie ${n.nazwa}: ${n.klatki.length} klatek, ${dl.toFixed(1)} s → ${JSON.stringify(g)}`);
    return { klatek: n.klatki.length, s: +dl.toFixed(2), ...g };
  };
  const kadr = async (nazwa) => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); const f = join(out, `${nazwa}.png`); writeFileSync(f, Buffer.from(data, 'base64')); return f; };
  const czekaj = (s) => sleep(s * 1000);
  const stanB = () => json(`${HAK}.budowla.stats()`);
  const odbuduj = async () => { await json(`${HAK}.budowla.celuj(null)`); await json(`${HAK}.zniszczenia.odbuduj()`); await ev(`${HAK}.runFrames(6)`); };
  const [lx, ly, lz] = String(args.punkt || '-38,0,170').split(',').map(Number);

  if (scen.includes('pobudka')) {
    const rap = raport.scenariusze.pobudka = {};
    await ev(`${HAK}.runFrames(10)`);
    const a = await kadr('pobudka-1-przed');
    rap.obudzony = await json(`${HAK}.budowla.obudz()`);
    await ev(`${HAK}.runFrames(2)`);
    const b = await kadr('pobudka-2-po');
    rap.roznicaPo = roznica(a, b);
    await czekaj(3);
    rap.roznica3s = roznica(a, await kadr('pobudka-3-po3s'));
    rap.czesci = await json(`${HAK}.budowla.trybyCzesci()`);
    rap.stan = await stanB();
    const st = await json(`${HAK}.stats()`);
    rap.pipelineSync = st.pipelineSync;
    console.log(`pobudka: różnica po ${JSON.stringify(rap.roznicaPo)}, po 3 s ${JSON.stringify(rap.roznica3s)}, części ${JSON.stringify(rap.czesci)}, pobudka ${rap.stan.pobudkaMs} ms CPU, pipeline'y ${st.pipelineSync}`);
    await odbuduj();
  }
  const ogien = async (nazwa, grupa, T, ileStrzalow = Infinity) => {
    const rap = raport.scenariusze[nazwa] = {};
    await json(`${HAK}.budowla.celuj(${lx}, ${ly}, ${lz})`);
    await json(`${HAK}.bron.wybierz('${grupa}')`);
    await ev(`${HAK}.runFrames(90)`);
    await kadr(`${nazwa}-0`);
    await nagrajStart(nazwa);
    await json(`${HAK}.bron.spust(true)`);
    const t0s = Date.now();
    let strzaly = 0;
    while ((Date.now() - t0s) / 1000 < T) {
      const st = await json(`${HAK}.stats()`);
      strzaly = st.zniszczenia?.strzelanie?.grupy?.[grupa]?.strzaly ?? 0;
      if (strzaly >= ileStrzalow) break;
      const sw = Number(args.przesuw || 0);
      if (sw) await json(`${HAK}.budowla.celuj(${lx} + ${sw} * Math.sin(${(Date.now() - t0s) / 1000} * 1.1), ${ly}, ${lz} + ${sw} * 0.6 * Math.cos(${(Date.now() - t0s) / 1000} * 0.7))`);
      await sleep(100);
    }
    await json(`${HAK}.bron.spust(false)`);
    await czekaj(Number(args.po || 5));
    rap.nagranie = await nagrajStop();
    await kadr(`${nazwa}-koniec`);
    rap.strzaly = strzaly;
    rap.czesci = await json(`${HAK}.budowla.trybyCzesci()`);
    const st = await json(`${HAK}.stats()`);
    rap.pipelineSync = st.pipelineSync;
    console.log(`${nazwa}: strzały ${strzaly}, części [przy budowli, na oderwanym kawałku, wolne, rozerwane] ${JSON.stringify(rap.czesci)}, pipeline'y ${st.pipelineSync}`);
    await odbuduj();
  };
  if (scen.includes('yamato')) await ogien('yamato', 'yamato', Number(args.yamatoS || 16), Number(args.salwy || 3) * 2);
  if (scen.includes('tempest')) await ogien('tempest', 'tempest', Number(args.tempestS || 18));
  if (scen.includes('taran')) {
    const rap = raport.scenariusze.taran = { probki: [] };
    const zT = Number(args.taranZ || 170);
    await ev(`(() => { const s = ${HAK}.lot.stan(); s.z = ${zT}; s.p.z = ${zT}; s.vx = 0; s.vy = 0; return 1; })()`);
    await json(`${HAK}.budowla.kamera(${Number(args.kameraTaranX ?? -120)}, 0, 120)`);
    await ev(`${HAK}.runFrames(30)`);
    await kadr('taran-0');
    await nagrajStart('taran');
    await ev(`(() => { const w = ${HAK}.lot.wejscie; w.naprzod = true; w.dopalacz = ${tak(args.dopalacz, false)}; return 1; })()`);
    const T = Number(args.taranS || 6), t0s = Date.now();
    while ((Date.now() - t0s) / 1000 < T) {
      const s = await json(`${HAK}.stats()`);
      rap.probki.push({ t: +((Date.now() - t0s) / 1000).toFixed(2), gracz: s.lot.predkosc, kontakt: s.zniszczenia.kadlub?.kontakt, stan: s.zniszczenia.budowla?.stan });
      await sleep(250);
    }
    await ev(`(() => { const w = ${HAK}.lot.wejscie; w.naprzod = false; w.dopalacz = false; return 1; })()`);
    await czekaj(Number(args.po || 5));
    rap.nagranie = await nagrajStop();
    await kadr('taran-koniec');
    rap.czesci = await json(`${HAK}.budowla.trybyCzesci()`);
    const st = await json(`${HAK}.stats()`);
    rap.pipelineSync = st.pipelineSync;
    console.log(`taran: ${JSON.stringify(rap.probki.filter((_, i) => i % 3 === 0).map((p) => [p.t, p.gracz, p.kontakt]))}, części ${JSON.stringify(rap.czesci)}, pipeline'y ${st.pipelineSync}`);
  }
  if (scen.includes('koszt')) {
    const rap = raport.scenariusze.koszt = {};
    const T = Number(args.kosztS || 6);
    const pomiar = async (nazwa) => {
      await json(`${HAK}.setView({})`);
      await czekaj(T);
      const st = await json(`${HAK}.stats()`);
      rap[nazwa] = { gpu: st.gpu, odstep: st.klatka.odstepMs, rysunki: st.klatka.rysunki, trojkaty: st.klatka.trojkaty, pipelineSync: st.pipelineSync };
      console.log(`  ${nazwa}: GPU render p50/p95 ${st.gpu?.renderMs?.p50}/${st.gpu?.renderMs?.p95} ms, compute p50/p95 ${st.gpu?.computeMs?.p50}/${st.gpu?.computeMs?.p95} ms, odstęp p50 ${st.klatka.odstepMs?.p50} ms, pipeline'y ${st.pipelineSync}`);
    };
    await pomiar('spi');
    await json(`${HAK}.budowla.obudz()`);
    await ev(`${HAK}.runFrames(30)`);
    await pomiar('obudzona');
    rap.krok = [];
    for (let k = 0; k < Number(args.krokPowt || 3); k++) rap.krok.push(await json(`${HAK}.zniszczenia.zmierzKrok(120)`));
    console.log(`  krok solvera (opróżniona kolejka, ${MAT}): ${JSON.stringify(rap.krok)}`);
  }
  const st = await json(`${HAK}.stats()`);
  raport.koniec = { pipelineSync: st.pipelineSync, pipelineSyncNazwy: st.pipelineSyncNazwy, uwagi: st.uwagi };
}

przebieg().then(() => zakoncz(KOD.OK), (e) => zakoncz(e.kod ?? KOD.BLAD, e));
