// Zrzuty MOSTKA VII drednota w generatorze kadłubów (dema/kreator-kadluba-webgpu.html?preset=dreadnought): widok gry
// (ortho + pochylenie miasta i mostka z przesadą), płaska kamera, ujęcia bryły kamerą 3D (z ukosa od dziobu, nisko, od
// rufy), A/B mostka istniejącego okrętu (Colossus, poziom VI). Jedna przeglądarka headless w takcie monitora, Vite
// z tego katalogu (port 5461).
//
//   node scripts/webgpu/mostek-drednota.mjs [--out .tmp/drednot/mostek/bryla] [--w 1600 --h 900]
//        [--kamery gra,plaska] [--ujecia mostek,mostekNisko,mostekRufa,projektor] [--colossus 1] [--bez 1] [--koszt 1]
//        [--projektor 1]
//
// --bez 1 — także kadry bez modelu mostka (samo gniazdo / klin), --colossus 0 — bez A/B Colossusa, --koszt 1 — GPU ms
// kadru (średnia z próbek zegara GPU Core3D) z modelami mostków i bez, w widoku gry: cały okręt, 3 600 j., 1 200 j.
// raport.json: pipeline'y synchroniczne (ma być 0), błędy konsoli, GPU ms kadru, liczby mostka (trójkąty, instancje).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, parseArgs, repo } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, String(args.out || '.tmp/drednot/mostek/bryla'));
const SW = Number(args.w || 1600), SH = Number(args.h || 900);
const KAMERY = String(args.kamery || 'gra,plaska').split(',').filter((k) => ['plaska', 'perspektywa', 'gra'].includes(k));
const UJECIA = String(args.ujecia ?? 'mostek,mostekNisko,mostekRufa').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });

const vite = await startVite(Number(args.port || 5461));
const chrome = await startChrome({ width: SW, height: SH, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 300000) => evaluate(cdp, e, t);
const raport = { kadry: {} };
const shot = async (id, opis) => {
  await ev('window.__kreator.runFrames(16, 60)');
  for (let q = 0; q < 30 && !(await ev('window.__kreator.stats().surfaceReady')); q++) await ev('window.__kreator.runFrames(4, 60)');
  await ev('window.__kreator.runFrames(8, 60)');
  await screenshotPng(cdp, join(out, `${id}.png`));
  const st = await ev(`JSON.stringify({ s: window.__kreator.stats(), gpu: window.Core3D.gpuFrameMs,
    b: (() => { const B = window.__kreator.bridge3D; if (!B) return null; const k = B.kinds.filter((k) => k.count > 0).map((k) => ({ kind: k.name, n: k.count, tri: k.model.triangleCount, em: k.emit.count })); return { kinds: k, draws: B.stats.drawCalls, emitters: B.stats.emitters }; })() })`).then(JSON.parse);
  raport.kadry[id] = { opis, syncPipes: st.s.syncPipes, syncNames: st.s.syncNames, gpuMs: st.gpu, mostki: st.b };
  console.log('zrzut', id, 'sync', st.s.syncPipes, 'GPU', st.gpu?.toFixed?.(2), JSON.stringify(st.b?.kinds || []));
};
try {
  await cdp.send('Page.navigate', { url: `${vite.base}/dema/kreator-kadluba-webgpu.html?test=1&ui=warsztat&preset=dreadnought&kamera=plaska` });
  if (!await waitFor(cdp, '!!(window.__kreator && (window.__kreator.ready || window.__kreator.error))', 300000, 500)) throw new Error('kreator nie wstał');
  const err = await ev('window.__kreator.error || null');
  if (err) throw new Error(`kreator: ${err}`);
  await ev('window.__kreator.built()');
  await ev('window.__kreator.cityIdle(90000)');
  raport.miasto = await ev('JSON.stringify(window.__kreator.city?.gen || null)').then(JSON.parse);
  await ev('document.body.classList.add("clean")');
  await ev('window.__kreator.setLean(6, true)');
  // wybór spod kursora w edytorze: nad projektorem i rdzeniem — ich moduły, w klinie poza zatokami — mostek VII
  raport.wybor = await ev(`JSON.stringify(Object.fromEntries([['projektor', -760, 0], ['rdzen', -1250, 300], ['klin', -1000, 0]]
    .map(([k, x, y]) => [k, window.__kreator.pickAt(x, y)])))`).then(JSON.parse);
  console.log('wybor', JSON.stringify(raport.wybor));
  // mostek VII w klinie: x −1 400 … −248 (środek pudła −824)
  const views = [
    ['k1-caly', -150, 0, Math.min(SW * 0.9 / 8000, SH * 0.9 / 3816), 'cały okręt'],
    ['k2-srodek-3600', -700, 0, SW / 3600, 'środek 3 600 j.'],
    ['k3-mostek-1200', -824, 0, SW / 1200, 'zbliżenie 1 200 j. na mostek'],
    // --projektor 1: projektory studni grawitacyjnej (modele 3D urządzeń — Bridge3D.drawDevices) z bliska
    ...(String(args.projektor ?? '0') === '1' ? [
      ['p1-projektor-dziedziniec-500', -760, 0, SW / 500, 'projektor studni na dziedzińcu cytadeli, 500 j.'],
      ['p2-projektor-grzbiet-500', 472, 0, SW / 500, 'projektor studni na grzbiecie miasta, 500 j.']
    ] : [])
  ];
  const camOpis = { plaska: 'płaska (ortho)', perspektywa: 'perspektywa z góry', gra: 'widok gry (pochylenie 6× z oddaleniem)' };
  const bez = String(args.bez ?? '0') === '1';
  for (const cam of KAMERY) {
    await ev(`window.__kreator.setCamMode(${JSON.stringify(cam)})`);
    for (const [id, x, y, z, opis] of views) {
      await ev(`window.__kreator.setCamera(${x}, ${y}, ${z})`);
      await shot(`${id}-${cam}`, `${opis}, kamera ${camOpis[cam]}`);
      if (bez && id !== 'k1-caly') {
        await ev('window.__kreator.setBridge3D(false)');
        await shot(`${id}-${cam}-bez-modelu`, `${opis}, kamera ${camOpis[cam]}, bez modelu mostka`);
        await ev('window.__kreator.setBridge3D(true)');
      }
    }
  }
  if (String(args.koszt ?? '0') === '1') {
    // koszt GPU: średnia z ~24 próbek zegara GPU (co 4. klatka), naprzemiennie z mostkami i bez (ten sam kadr)
    const gpuAvg = async () => {
      await ev('window.__kreator.runFrames(24, 60)');
      return ev(`(async () => { const C = window.Core3D; const s0 = C.gpuFrameSamples; let sum = 0, n = 0, last = s0;
        for (let i = 0; i < 400 && n < 24; i++) { await window.__kreator.runFrames(4, 60); await new Promise((ok) => setTimeout(ok, 8)); if (C.gpuFrameSamples !== last) { last = C.gpuFrameSamples; sum += C.gpuFrameMs; n++; } }
        return n ? sum / n : null; })()`);
    };
    await ev('window.__kreator.setCamMode("gra")');
    raport.koszt = {};
    for (const [id, x, y, z] of views) {
      await ev(`window.__kreator.setCamera(${x}, ${y}, ${z})`);
      const r = { z: [], bez: [] };
      for (let rep = 0; rep < 2; rep++) {
        await ev('window.__kreator.setBridge3D(true)'); r.z.push(await gpuAvg());
        await ev('window.__kreator.setBridge3D(false)'); r.bez.push(await gpuAvg());
      }
      await ev('window.__kreator.setBridge3D(true)');
      const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
      raport.koszt[id] = { zMostkami: +avg(r.z).toFixed(3), bezMostkow: +avg(r.bez).toFixed(3), roznica: +(avg(r.z) - avg(r.bez)).toFixed(3), proby: r };
      console.log('koszt', id, JSON.stringify(raport.koszt[id]));
    }
  }
  for (const k of UJECIA) {
    await ev(`window.__kreator.setOrbitView(${JSON.stringify(k)})`);
    await shot(`u-${k}`, `bryła, ujęcie kamerą 3D: ${k}`);
  }
  await ev('window.__kreator.setOrbitView(null)');
  if (String(args.colossus ?? '1') === '1') {
    // A/B mostka istniejącego okrętu: Colossus (poziom VI) z góry (płaska kamera = obraz gry) i w widoku gry
    await ev('window.__kreator.preset("colossus")');
    await ev('window.__kreator.built()');
    await ev('window.__kreator.cityIdle(30000)');
    for (const cam of ['plaska', 'gra']) {
      await ev(`window.__kreator.setCamMode(${JSON.stringify(cam)})`);
      await ev(`window.__kreator.setCamera(-150, 0, ${SW / 600})`);
      await shot(`c1-colossus-mostek-${cam}`, `Colossus, mostek VI, 600 j., kamera ${camOpis[cam]}`);
    }
  }
  raport.koniec = await ev('JSON.stringify(window.__kreator.stats())').then(JSON.parse);
} catch (e) {
  console.error(e);
  raport.blad = String(e?.stack || e);
} finally {
  raport.bledy = logs.errors().slice(0, 40);
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2));
  await chrome.close();
  await vite.server.close();
}
