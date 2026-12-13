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
const raport = { narzedzie: 'scripts/webgpu/miasto-okret.mjs', start: new Date().toISOString(), ok: false, scenariusze: {}, bledy: [] };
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
  out = resolve(repo, String(args.out || '.tmp/miasto-okret/zrzuty'));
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
  mkdirSync(resolve(repo, '.tmp/miasto-okret'), { recursive: true });
  blokada = resolve(repo, '.tmp/miasto-okret/harness.lock');
  try { writeFileSync(blokada, String(process.pid), { flag: 'wx' }); } catch { blokada = null; throw new Blad('blokada .tmp/miasto-okret/harness.lock zajęta', KOD.KOLEJKA); }

  vite = await startVite(5611);
  if (Number(new URL(vite.base).port) === 5173) throw new Blad('Vite wstał na porcie gry użytkownika');
  chrome = await startChrome({ width: W, height: H, takt: tak(args.takt, true) });
  logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);
  const json = async (w, limit) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, limit));
  const scen = String(args.scenariusz || 'pobudka').split(',');
  const CEL = String(args.cel || 'stoi'), ILE = Number(args.cele || 1);
  const q = ['panel=0', `kadr=${args.kadr || 'centrum'}`, `cel=${CEL}`, `cele=${ILE}`];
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
  raport.statsStart = { czasy: s0.czasy, pipelineSync: s0.pipelineSync, pipelineSyncNazwy: s0.pipelineSyncNazwy, uwagi: s0.uwagi, cele: s0.zniszczenia?.cele ?? null };
  console.log(`gotowa w ${raport.gotowoscMs} ms (rozgrzewka ${s0.czasy?.rozgrzewkaMs} ms), pipeline'y w klatce: ${s0.pipelineSync}, uwagi: ${JSON.stringify(s0.uwagi).slice(0, 300)}`);
  if (!s0.zniszczenia?.cele) throw new Blad(`strona bez celów (uwagi: ${JSON.stringify(s0.uwagi).slice(0, 400)})`);
  const c0 = s0.zniszczenia.cele;
  console.log(`cele: ${c0.ile} × ${c0.wezlyNaOkret} węzłów (kotwic ${c0.kotwic}), kawałki ${c0.trojkatyKawalkow} trójkątów, szablon ${c0.szablonMs} ms`);

  // kadr: cel blisko przed graczem (--odl), zoom — gracz i cel w kadrze
  const L = await json(`(() => { const s = ${HAK}.lot.stan(); return { x: s.x, y: s.y, z: s.z, kurs: s.kurs, kursDeg: s.kurs * 180 / Math.PI }; })()`);
  const odl = Number(args.odl || 800);
  const ustawCele = async () => {
    const st = await json(`(() => { const s = ${HAK}.lot.stan(); return { x: s.x, y: s.y, z: s.z, kurs: s.kurs, kursDeg: s.kurs * 180 / Math.PI }; })()`);
    const back = 1500 - odl;
    await json(`${HAK}.cele.ustawStart({ x: ${st.x} - Math.cos(${st.kurs}) * ${back}, y: ${st.y} - Math.sin(${st.kurs}) * ${back}, z: ${st.z}, kurs: ${st.kurs} })`);
  };
  await ustawCele();
  const zoom = Number(args.zoom || (H / 1900));
  await json(`${HAK}.setView({ zoom: ${zoom} })`);
  // kadr przesunięty naprzód o --naprzod m (pomiar kosztu: wszystkie cele w kadrze)
  if (args.naprzod) await ev(`(() => { const s = ${HAK}.lot.stan(); ${HAK}.lot.kameraPrzes = [Math.cos(s.kurs) * ${Number(args.naprzod)}, Math.sin(s.kurs) * ${Number(args.naprzod)}]; return 1; })()`);
  // kadr na cel (--kadrCel 1): środek kadru w połowie drogi okręt — cel albo na celu (--kadrCel 2)
  const kadrCel = Number(args.kadrCel || 0);
  if (kadrCel) {
    const f = kadrCel === 2 ? odl : odl / 2;
    await ev(`(() => { const s = ${HAK}.lot.stan(); ${HAK}.lot.kameraPrzes = [Math.cos(s.kurs) * ${f}, Math.sin(s.kurs) * ${f}]; return 1; })()`);
  }
  await ev(`${HAK}.runFrames(20)`);
  raport.L = { x: Math.round(L.x), y: Math.round(L.y), z: Math.round(L.z), kursDeg: L.kursDeg, zoom };

  // nagranie (screencast JPEG) i kadry PNG
  const NAGRAJ = tak(args.nagraj);
  let nagranie = null;
  cdp.on((msg) => {
    if (msg.method !== 'Page.screencastFrame') return;
    cdp.send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
    if (nagranie) nagranie.klatki.push({ t: msg.params.metadata?.timestamp ?? Date.now() / 1000, data: msg.params.data });
  });
  const nagrajStart = async (nazwa) => {
    if (!NAGRAJ) return;
    nagranie = { nazwa, klatki: [] };
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  };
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
    const g = gif(kat, join(out, `${n.nazwa}.gif`), { co, ms: Math.round(1000 * co / fps), szer: Number(args.gifSzer || 960) });
    console.log(`  nagranie ${n.nazwa}: ${n.klatki.length} klatek, ${dl.toFixed(1)} s → ${JSON.stringify(g)}`);
    return { klatek: n.klatki.length, s: +dl.toFixed(2), ...g };
  };
  const kadr = async (nazwa) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const f = join(out, `${nazwa}.png`);
    writeFileSync(f, Buffer.from(data, 'base64'));
    return f;
  };
  const czekaj = async (s) => { await sleep(s * 1000); };
  const cele = () => json(`${HAK}.cele.stats()`);
  const ksztalt = (k = 0) => json(`${HAK}.cele.ksztalt(${k})`);

  // — POBUDKA: bez trafienia, kadry przed i po (różnica pikseli), kształt z karty
  if (scen.includes('pobudka')) {
    const rap = raport.scenariusze.pobudka = {};
    await ev(`${HAK}.runFrames(10)`);
    const a = await kadr('pobudka-1-przed');
    const ok = await json(`${HAK}.cele.obudz(0)`);
    await ev(`${HAK}.runFrames(2)`);
    const b = await kadr('pobudka-2-po');
    rap.obudzony = ok;
    rap.roznicaPo = roznica(a, b);
    rap.ksztaltPo = await ksztalt(0);
    await czekaj(3);
    const c = await kadr('pobudka-3-po3s');
    rap.roznica3s = roznica(a, c);
    rap.ksztalt3s = await ksztalt(0);
    await czekaj(5);
    rap.ksztalt8s = await ksztalt(0);
    rap.cele = await cele();
    const st = await json(`${HAK}.stats()`);
    rap.pipelineSync = st.pipelineSync; rap.pipelineSyncNazwy = st.pipelineSyncNazwy;
    console.log(`pobudka: różnica po ${JSON.stringify(rap.roznicaPo)}, po 3 s ${JSON.stringify(rap.roznica3s)}; kształt po ${JSON.stringify(rap.ksztaltPo)}, 3 s ${JSON.stringify(rap.ksztalt3s)}, 8 s ${JSON.stringify(rap.ksztalt8s)}; pobudka ${rap.cele.cele[0].pobudkaMs} ms CPU; pipeline'y ${st.pipelineSync}`);
    await json(`${HAK}.zniszczenia.odbuduj()`);
    await ustawCele();
    await ev(`${HAK}.runFrames(4)`);
  }

  // — LOT (cel leci): kształt na prostej i w zakręcie, bez strzałów
  if (scen.includes('lot')) {
    const rap = raport.scenariusze.lot = { probki: [] };
    if (args.zoomLot) await json(`${HAK}.setView({ zoom: ${Number(args.zoomLot)} })`);
    await json(`${HAK}.cele.kamera(0)`);
    await ev(`${HAK}.runFrames(10)`);
    await json(`${HAK}.cele.obudz(0)`);
    await nagrajStart('lot');
    for (let k = 0; k < Number(args.lotProbki || 16); k++) {
      await czekaj(0.75);
      const s = await ksztalt(0);
      rap.probki.push(s);
      console.log(`  lot ${(0.75 * (k + 1)).toFixed(2)} s: ${JSON.stringify(s)}`);
    }
    rap.nagranie = await nagrajStop();
    await kadr('lot-koniec');
    rap.cele = await cele();
    await json(`${HAK}.zniszczenia.odbuduj()`);
    await ustawCele();
  }

  // — OSTRZAŁ: kursor za punktem celu, Tempest, potem Yamato
  if (scen.includes('ostrzal')) {
    const rap = raport.scenariusze.ostrzal = { chwile: [] };
    const [lx, ly, lz] = String(args.punkt || '0,0,30').split(',').map(Number);
    await json(`${HAK}.cele.celuj(0, ${lx}, ${ly}, ${lz})`);
    if (tak(args.kameraCel)) await json(`${HAK}.cele.kamera(0)`);
    await ev(`${HAK}.runFrames(30)`);
    if (!NAGRAJ) await kadr('ostrzal-0');
    await nagrajStart('ostrzal');
    await json(`${HAK}.bron.wybierz('tempest')`);
    await json(`${HAK}.bron.spust(true)`);
    const T1 = Number(args.ogien ?? 14), T2 = Number(args.yamato ?? 12);
    const t0s = Date.now();
    let zrobione = 0;
    const chwile = [2, 5, 9, 14, 20, 26, 32];
    let przelamanieT = null;
    while ((Date.now() - t0s) / 1000 < T1 + T2 + 6) {
      const t = (Date.now() - t0s) / 1000;
      if (t >= T1 && zrobione === 0) { await json(`${HAK}.bron.wybierz('yamato')`); await json(`${HAK}.bron.spust(true)`); zrobione = 1; }
      if (t >= T1 + T2 && zrobione === 1) { await json(`${HAK}.bron.spust(false)`); zrobione = 2; }
      const sw = Number(args.przesuw || 0);
      if (sw) await json(`${HAK}.cele.celuj(0, ${lx} + ${sw} * Math.sin(${t} * 1.3), ${ly}, ${lz})`);
      const cs = await cele();
      if (przelamanieT === null && cs.przelamania > 0) { przelamanieT = +t.toFixed(2); console.log(`  przełamanie w ${przelamanieT} s`); }
      if (chwile.length && t >= chwile[0]) {
        const ch = chwile.shift();
        const s = await ksztalt(0);
        rap.chwile.push({ t: ch, hp: cs.cele[0].hp, trafienia: cs.cele[0].trafienia, stan: cs.cele[0].stan, ksztalt: s });
        console.log(`  ${ch} s: hp ${JSON.stringify(cs.cele[0].hp)}, trafienia ${cs.cele[0].trafienia}, stan ${cs.cele[0].stan}, kształt ${JSON.stringify(s)}`);
      }
      await sleep(250);
    }
    rap.przelamanieS = przelamanieT;
    rap.nagranie = await nagrajStop();
    await kadr('ostrzal-koniec');
    const st = await json(`${HAK}.stats()`);
    rap.cele = await cele();
    rap.strzelanie = st.zniszczenia?.strzelanie ?? null;
    rap.pipelineSync = st.pipelineSync; rap.pipelineSyncNazwy = st.pipelineSyncNazwy;
    console.log(`ostrzał: przełamanie ${przelamanieT} s, strzały ${JSON.stringify(rap.strzelanie?.grupy)}, pipeline'y ${st.pipelineSync}`);
    await json(`${HAK}.cele.celuj(null)`);
    await json(`${HAK}.zniszczenia.odbuduj()`);
    await ustawCele();
    await ev(`${HAK}.runFrames(4)`);
  }

  // — YAMATO: jedna salwa Yamato w punkt celu (--punkt), kadry i nagranie
  if (scen.includes('yamato')) {
    const rap = raport.scenariusze.yamato = {};
    const [lx, ly, lz] = String(args.punkt || '0,0,30').split(',').map(Number);
    await json(`${HAK}.cele.celuj(0, ${lx}, ${ly}, ${lz})`);
    await json(`${HAK}.bron.wybierz('yamato')`);
    await ev(`${HAK}.runFrames(90)`);
    await kadr('yamato-0');
    await nagrajStart('yamato');
    await json(`${HAK}.bron.spust(true)`);
    const t0s = Date.now();
    let strzaly = 0;
    while ((Date.now() - t0s) / 1000 < Number(args.yamatoS || 6)) {
      const st = await json(`${HAK}.stats()`);
      strzaly = st.zniszczenia?.strzelanie?.grupy?.yamato?.strzaly ?? 0;
      if (strzaly >= Number(args.salwy || 1)) break;
      await sleep(30);
    }
    await json(`${HAK}.bron.spust(false)`);
    await czekaj(Number(args.poSalwie || 5));
    rap.nagranie = await nagrajStop();
    await kadr('yamato-koniec');
    rap.ksztalt = await ksztalt(0);
    rap.plyty = await json(`${HAK}.cele.trybyPlyt(0)`);
    rap.cele = await cele();
    console.log(`yamato: płyty ${JSON.stringify(rap.plyty)}, strzały ${strzaly}, kształt ${JSON.stringify(rap.ksztalt)}, hp ${JSON.stringify(rap.cele.cele[0].hp)}`);
    await json(`${HAK}.cele.celuj(null)`);
    await json(`${HAK}.zniszczenia.odbuduj()`);
    await ustawCele();
    await ev(`${HAK}.runFrames(4)`);
  }

  // — TARAN: pełny ciąg (z dopalaczem) w cel przed dziobem
  if (scen.includes('taran')) {
    const rap = raport.scenariusze.taran = { probki: [] };
    await ev(`${HAK}.runFrames(10)`);
    await nagrajStart('taran');
    await ev(`(() => { const w = ${HAK}.lot.wejscie; w.naprzod = true; w.dopalacz = ${tak(args.dopalacz, true)}; return 1; })()`);
    const T = Number(args.taranS || 6);
    const t0s = Date.now();
    const TC = Number(args.taranCiagS || 0);
    let puszczony = false;
    while ((Date.now() - t0s) / 1000 < T) {
      const t = (Date.now() - t0s) / 1000;
      if (TC > 0 && t >= TC && !puszczony) { puszczony = true; await ev(`(() => { const w = ${HAK}.lot.wejscie; w.naprzod = false; w.dopalacz = false; return 1; })()`); }
      const s = await json(`${HAK}.stats()`);
      const cs = s.zniszczenia.cele;
      rap.probki.push({ t: +t.toFixed(2), gracz: s.lot.predkosc, cel: cs.cele.map((c) => ({ v: c.v, om: c.omDeg, stan: c.stan })), styki: cs.taranStyki, ped: Math.round(cs.taranPed), kontakt: s.zniszczenia.kadlub?.kontakt });
      await sleep(200);
    }
    await ev(`(() => { const w = ${HAK}.lot.wejscie; w.naprzod = false; w.dopalacz = false; return 1; })()`);
    await czekaj(2);
    rap.nagranie = await nagrajStop();
    await kadr('taran-koniec');
    rap.ksztalt = await ksztalt(0);
    rap.cele = await cele();
    console.log(`taran: ${JSON.stringify(rap.probki.filter((_, i) => i % 3 === 0).map((p) => [p.t, p.gracz, p.cel[0].v, p.cel[0].om, p.styki]))}; kształt ${JSON.stringify(rap.ksztalt)}`);
  }

  // — KOSZT: GPU przy celach śpiących i po pobudce wszystkich
  if (scen.includes('koszt')) {
    const rap = raport.scenariusze.koszt = {};
    const T = Number(args.kosztS || 5);
    if (args.zoomKoszt) await json(`${HAK}.setView({ zoom: ${Number(args.zoomKoszt)} })`);
    const pomiar = async (nazwa) => {
      await json(`${HAK}.setView({})`);
      await czekaj(T);
      const st = await json(`${HAK}.stats()`);
      const r = { gpu: st.gpu, odstep: st.klatka.odstepMs, rysunki: st.klatka.rysunki, trojkaty: st.klatka.trojkaty, renderCpuMs: st.klatka.renderCpuMs, pipelineSync: st.pipelineSync, zakres: st.zniszczenia?.zakres, wezly: st.zniszczenia?.wezly };
      rap[nazwa] = r;
      console.log(`  ${nazwa}: GPU render p50/p95 ${r.gpu?.renderMs?.p50}/${r.gpu?.renderMs?.p95} ms, compute p50/p95 ${r.gpu?.computeMs?.p50}/${r.gpu?.computeMs?.p95} ms, odstęp p50 ${r.odstep?.p50} ms, rysunki ${r.rysunki}, trójkąty ${r.trojkaty}, pipeline'y ${r.pipelineSync}`);
    };
    await pomiar('spia');
    await kadr('koszt-spia');
    const ok = await json(`${HAK}.cele.obudzWszystkie()`);
    rap.obudzone = ok.filter(Boolean).length;
    await ev(`${HAK}.runFrames(30)`);
    await pomiar('obudzone');
    await kadr('koszt-obudzone');
    rap.cele = await cele();
    rap.pobudkaMs = rap.cele.cele.map((c) => c.pobudkaMs);
    rap.krok = await json(`${HAK}.zniszczenia.zmierzKrok(60)`);
    console.log(`  krok solvera (opróżniona kolejka): ${JSON.stringify(rap.krok)}; pobudki CPU ms ${JSON.stringify(rap.pobudkaMs)}`);
  }
  const st = await json(`${HAK}.stats()`);
  raport.koniec = { pipelineSync: st.pipelineSync, pipelineSyncNazwy: st.pipelineSyncNazwy, uwagi: st.uwagi };
}

przebieg().then(() => zakoncz(KOD.OK), (e) => zakoncz(e.kod ?? KOD.BLAD, e));
