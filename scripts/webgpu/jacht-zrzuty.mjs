// JACHT „STELLA NOVA” W GRZE — szyby, dekompresja i ludzie: zrzuty i liczby (Chrome headless, własny Vite; reguła `jacht-tn`).
//
//   node scripts/webgpu/jacht-zrzuty.mjs [--out .tmp/jacht/zrzuty] [--rozm 1600x900] [--sceny tarcza,promenada,pajeczyna,trafienie,koszt]
//   node scripts/webgpu/jacht-zrzuty.mjs --sceny wrog
//
//   tarcza    — pole jachtu trafione na próbę (tylko obraz), potem tarcze wyłączone;
//   promenada — kamera gry i wolna, ludzie z trzech odległości; pajeczyna — lekkie trafienia w jedną taflę dachu;
//   trafienie — ciężki pocisk w dach w kolejnych chwilach (pauza na czas zdjęcia), potem reset F9: wszyscy z powrotem na pokładzie;
//   koszt     — czas karty z ludźmi i bez, na zmianę;
//   wrog      — (sama, osobne uruchomienie) Atlas graczem, jacht przywołany w trakcie gry: postacie i pipeline'y wczytują się w tle.
// Kod wyjścia 1: błąd strony / konsoli, pipeline skompilowany w klatce albo wynik niezgodny z oczekiwaniem. Wynik: <out>/*.png, raport.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/jacht/zrzuty'), HAK = 'window.__gra';
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const SCENY = String(args.sceny || 'tarcza,promenada,pajeczyna,trafienie,koszt').split(','), WROG = SCENY.includes('wrog');
mkdirSync(out, { recursive: true });
const raport = { czas: new Date().toISOString(), sceny: SCENY, zrzuty: [], bledy: [] };
const { server, base } = await startVite(5870 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H, takt: true });
const limit = setTimeout(async () => { console.error('LIMIT CZASU'); try { await chrome.close(); await server.close(); } catch { /* */ } process.exit(3); }, 420000); limit.unref();
const { cdp } = chrome;
await attachLogs(chrome);
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const zrzut = async (n) => { await screenshotPng(cdp, join(out, `${n}.png`)); raport.zrzuty.push(n); };
const wymagaj = (ok, opis) => { if (!ok) raport.bledy.push(opis); };
const OKRET = `${HAK}.wnetrze.fiz.okrety.find((o) => o.d.klucz === 'jacht-tn')`;
const ludzie = () => json(`${HAK}.ludzie.stats().okrety[0] ?? null`);
const pauza = (wl) => json(`(${HAK}.ustaw({ pauza: ${wl} }), 1)`);
/** Wolna kamera na punkt modelu jachtu; az — od jego dziobu. */
const kamera = async (az, kat, zoom, x, y, z) => {
  await json(`(() => { const o = ${OKRET}, g = ${HAK}.wnetrze.fiz.gracz.model.ramaM.pos, c = o.d.com, P = o.model.zRamy(${x} - c[0], ${y} - c[1], ${z} - c[2], [0, 0, 0]), R = o.model.ramaM.R;
    return ${HAK}.kamera({ tryb: 'wolna', az: ${az} + Math.atan2(R[3], R[0]) * 180 / Math.PI, kat: ${kat}, zoom: ${zoom}, przes: [P[0] - g[0], P[1] - g[1], P[2] - g[2]] }); })()`);
  await klatki(8);
};
/** Strzał w punkt modelu z kierunku d → trafiona część. */
const strzal = (bron, x, y, z, d) => json(`(async () => { const h = ${HAK}, o = ${OKRET}, c = o.d.com, d = ${JSON.stringify(d)}, l = Math.hypot(...d), W = o.model.zRamy(${x} - c[0] - d[0] / l * 300, ${y} - c[1] - d[1] / l * 300, ${z} - c[2] - d[2] / l * 300, [0, 0, 0]),
  R = o.model.ramaM.R, k = [0, 3, 6].map((q) => (R[q] * d[0] + R[q + 1] * d[1] + R[q + 2] * d[2]) / l), F = h.wnetrze.F, gracz = o === h.wnetrze.fiz.gracz;
  const w = gracz ? await F.zdalna.rozkaz('strzelM', '${bron}', ${x} - c[0] - d[0] / l * 300, ${y} - c[1] - d[1] / l * 300, ${z} - c[2] - d[2] / l * 300, d[0] / l, d[1] / l, d[2] / l, 0) : await F.zdalna.rozkaz('strzelSwiat', '${bron}', ...W, ...k);
  window.__t0 = h.wnetrze.fiz.czas; return w?.traf ? o.d.M.nazwa[w.traf.o] : null; })()`);
const seria = async (nazwa, chwile) => {
  for (const t of chwile) {
    await pauza(false);
    await json(`(async () => { const h = ${HAK}; for (let i = 0; i < 4000 && h.wnetrze.fiz.czas - window.__t0 < ${t}; i++) await h.runFrames(1); h.ustaw({ pauza: true }); return h.runFrames(3); })()`);
    await zrzut(`${nazwa}-${t}s`);
  }
  await pauza(false);
};
const szyby = () => json(`(() => { const o = ${OKRET}, s = [0, 0, 0, 0]; o.d.M.klasa.forEach((k, i) => { if (k === 'szyba') s[o.stan.stan[i]]++; }); return { cale: s[0], wCalosci: s[1] + s[2], stluczone: s[3], powietrze: o.wnStan?.powietrze ?? 1 }; })()`);

try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${WROG ? '' : 'okretGracza=jacht-tn&'}stoczniaKlocki=wylaczona&tarcze=${SCENY.includes('tarcza') ? 'wl' : 'wyl'}${args.query ? `&${args.query}` : ''}` });
  for (;;) {
    let s = null;
    try { s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`, 20000); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 300000) throw new Error('strona nie wstała');
    await sleep(400);
  }
  raport.startMs = Date.now() - t0;
  await json(`(document.body.classList.add('bez-hud'), 1)`);
  // w słońcu, z boku Ziemi
  await json(`(async () => { const h = ${HAK}, K = h.kule(), E = K.find((k) => k.id === 'earth'), S = K.find((k) => /sun|slonce/i.test(k.id)) || { x: 6e7, y: 6e7 }, l = Math.hypot(E.x - S.x, E.y - S.y), x = (E.x - S.x) / l, y = -(E.y - S.y) / l;
    await h.ustawGracza('earth', (-x - y) * 9e4, (-y + x) * 9e4, 0, 0.6); return h.runFrames(10); })()`);

  if (WROG) {
    wymagaj((await json(`${HAK}.ludzie.stats().stan`)) === 'brak', 'postacie wczytały się bez jachtu w świecie');
    await json(`(async () => { const h = ${HAK}, g = h.wnetrze.fiz.gracz.model.ramaM.pos; await h.wnetrze.F.dodajOkret('jacht-tn', { x: g[0] + 1900, y: g[1] + 900, z: 0, kurs: 0.8, strona: 'piraci', ai: false }); for (let i = 0; i < 2000 && !h.ludzie.stats().okrety.length; i++) await h.runFrames(2); return 1; })()`, 90000);
    wymagaj((await ludzie())?.n === 1905, 'pasażerowie nie weszli na pokład jachtu przywołanego w biegu');
  }
  if (SCENY.includes('tarcza')) {
    await kamera(40, 42, 3, 0, 0, 0);
    await json(`(async () => { const h = ${HAK}, t = h.wnetrze.fiz.czas; h.tarcze.stres(1, 9); for (let i = 0; i < 4000 && h.wnetrze.fiz.czas - t < 2.5; i++) await h.runFrames(1); return 1; })()`);
    await zrzut('0-tarcza');
    raport.tarcza = await json(`${HAK}.tarcze.stan()`);
    const pole = raport.tarcza.okrety.find((o) => o.model === 'jacht-tn');
    wymagaj(pole?.slot >= 0, `pole jachtu się nie rysuje: ${JSON.stringify(pole)}`);     // bez miejsca w puli modeli (`MODELE_3D`) nie ma slotu
    await json(`(${HAK}.tarcze.stres(0), ${HAK}.tarcze.ustaw(false), ${HAK}.runFrames(40))`);
  }
  if (SCENY.includes('promenada')) {
    await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 3 })`); await klatki(40); await zrzut('1-kamera-gry');
    await kamera(40, 48, 12, 100, 0, 8); await zrzut('1-promenada');
    await kamera(25, 58, 34, 96, -2, 2); await zrzut('1-ludzie');
    raport.poziomy = (await ludzie()).poziomy;
    wymagaj(raport.poziomy[0] > 20, `z bliska widać ${raport.poziomy[0]} pełnych postaci`);
  }
  if (SCENY.includes('pajeczyna')) {
    await kamera(20, 50, 20, 105, 7, 14);
    raport.tafla = await strzal('lekka', 105, 7, 14, [-0.11, -0.58, -0.81]);
    await klatki(6); await zrzut('2-pajeczyna-1');
    await strzal('lekka', 105, 7, 14, [-0.11, -0.58, -0.81]);
    await klatki(6); await zrzut('2-pajeczyna-2');
    wymagaj((await json(`${OKRET}.stan.poza.reduce((n, v, i) => n + (i % 48 === 19 && v > 0 && ${OKRET}.d.M.klasa[(i - 19) / 48] === 'szyba' ? 1 : 0), 0)`)) > 0, 'po lekkim trafieniu żadna tafla nie ma pęknięć');
  }
  if (SCENY.includes('trafienie') || WROG) {
    await kamera(40, 46, 11, 90, 0, 10);
    await strzal('ciezka', 80, 6, 14, [0.3, 0.2, -1]);
    await seria(WROG ? '4-wrog-trafienie' : '3-trafienie', [0.1, 0.5, 1.2, 2.2, 4]);
    const s = raport.szyby = await szyby(), l = raport.ludzie = await ludzie();
    wymagaj(s.stluczone >= 12 && s.wCalosci === 0, `szyby po ciężkim trafieniu: ${JSON.stringify(s)}`);
    wymagaj(s.powietrze < 0.98, `powietrze ${s.powietrze}`);
    wymagaj(l.wylecialo > 40, `wyleciało ${l.wylecialo}`);
    if (!WROG) {
      await json(`(async () => { ${HAK}.reset(); return ${HAK}.runFrames(40); })()`);
      const r = await ludzie();
      wymagaj(r.naPokladzie === r.n && (await szyby()).stluczone === 0, `po F9: na pokładzie ${r.naPokladzie} z ${r.n}`);
    }
  }
  if (SCENY.includes('koszt')) {
    await kamera(40, 48, 12, 100, 0, 8);
    const P = { 1: [], 0: [] }, med = (t) => +[...t].sort((a, b) => a - b)[t.length >> 1].toFixed(3);
    for (let r = 0; r < Number(args.rundy || 4); r++) for (const w of r % 2 ? [0, 1] : [1, 0]) {
      await json(`${HAK}.ludzie.wl(${!!w})`); await klatki(40);
      P[w].push(...await json(`(async () => { const t = []; for (let i = 0; i < 80; i++) { await ${HAK}.runFrames(1); t.push(window.Core3D.gpuFrameMs); } return t; })()`));
    }
    await json(`${HAK}.ludzie.wl(true)`);
    raport.koszt = { kartaZ: med(P[1]), kartaBez: med(P[0]), procesorMs: (await json(`${HAK}.ludzie.stats()`)).ms };
    console.log('koszt ludzi', JSON.stringify(raport.koszt));
  }
  const st = await json(`(() => { const s = ${HAK}.stats(); return { bledy: s.bledy.map(String), uwagi: s.uwagi, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }; })()`);
  raport.stats = st;
  raport.bledy.push(...st.bledy);
  wymagaj(st.sync === 0, `pipeline'y w klatce: ${st.nazwy.join(', ')}`);
} catch (e) { raport.bledy.push(e?.stack || String(e)); }
writeFileSync(join(out, WROG ? 'raport-wrog.json' : 'raport.json'), JSON.stringify(raport, null, 1));
clearTimeout(limit);
await chrome.close(); await server.close();
for (const b of raport.bledy) console.error('BŁĄD', b);
console.log(raport.bledy.length ? 'BŁĘDY' : 'OK', out, `${raport.zrzuty.length} zrzutów`);
process.exit(raport.bledy.length ? 1 : 0);
