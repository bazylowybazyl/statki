// WIEŻE RINGU TERRA NOVY w prawdziwej grze: kadry z miejsc gracza i z bliska, obrót kul za celem, koszt karty i procesora z wieżami i bez nich, pipeline'y w klatce.
//   node scripts/webgpu/wieze21-gra.mjs [--out .tmp/lewa21/ksztalt/wieze] [--kadry start,rog] [--rozm 1920x1080] [--karta 40] [--noc 1] [--ruch 1] [--query ukladPlanet=…]
//     [--obrysy 1]   bryły z obrysów (`tests/helpers/zestawWiez.mjs`) zamiast modeli: podgląd shaderów, zanim modele powstaną
// Kadr: okręt { s, bok, z } i oko { s, bok, z } patrzące na `cel`, wszystko w osiach ringu [m]; `start: true` — pierwszy kadr gry bez zmian. Kod wyjścia 1: błąd strony,
// konsoli albo pipeline zbudowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), OUT = resolve(repo, args.out || '.tmp/lewa21/ksztalt/wieze'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number), R59 = 112020, M65 = 122980, G4 = 144780;
export const KADRY = {
  start: { start: true },
  'dolot-brama': { okret: [G4, 24000, -300], oko: [G4 + 900, 26500, 700], cel: [G4, 11000, -900] },
  'kanal-121': { okret: [120400, 0, -200], oko: [119000, -300, 900], cel: [124500, 6200, -500] },
  'kanal-165': { okret: [165600, 0, -200], oko: [167000, -300, 900], cel: [161500, 6200, -500] },
  'z-gory': { okret: [125000, 16000, 0], oko: [125000, 13500, 9500], cel: [122500, 8000, -900] },
  'spod-ringu': { okret: [125000, 14000, -5000], oko: [126500, 12000, -8000], cel: [122000, 7000, -2600] },
  rog: { okret: [R59 + 3400, 14500, -1500], oko: [R59 + 2600, 15600, 500], cel: [R59, 11272, -1900] },
  'kula-przod': { okret: [R59 + 4000, 16000, -4000], oko: [R59 - 250, 12750, 120], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] },
  'kula-bok': { okret: [R59 + 4000, 16000, -4000], oko: [R59 + 1450, 11600, 60], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] },
  'kula-tyl': { okret: [R59 + 4000, 16000, -4000], oko: [R59 + 700, 10050, 260], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] },
  'kula-dol': { okret: [R59 + 4000, 16000, 0], oko: [R59 - 700, 12900, -5150], cel: [R59, 11272, -4300], celKul: [R59 - 1200, 16500, -9000] },
  'kula-sciana': { okret: [R59 + 4000, 16000, -4000], oko: [R59 + 1500, 13200, -1900], cel: [R59 + 350, 11950, -2371] },
  mur: { okret: [M65 + 2000, 9000, 0], oko: [M65 + 1100, 8300, 350], cel: [M65 - 400, 5600, -1500] },
  'mur-kula': { okret: [M65 + 4000, 12000, 0], oko: [M65 + 420, 6900, -330], cel: [M65, 6030, -560] },
  molo: { okret: [G4 + 4000, 19000, 0], oko: [G4 + 3400, 17000, -350], cel: [G4 + 2330, 14900, -900] },
  'daleko-20km': { okret: [100000, 16000, 0], oko: [92000, 17000, 3000], cel: [113000, 9000, -1500] },
  'orbita-130': { okret: [120000, 15000, 2000], oko: [112000, 60000, 118000], cel: [125000, 4000, -900] },
  'orbita-335': { okret: [120000, 15000, 2000], oko: [100000, 130000, 300000], cel: [130000, 4000, -900] },
  'noc-rog': { noc: true, okret: [R59 + 3400, 14500, -1500], oko: [R59 + 2600, 15600, 500], cel: [R59, 11272, -1900] },
  'noc-kanal': { noc: true, okret: [120400, 0, -200], oko: [119000, -300, 900], cel: [124500, 6200, -500] },
  'noc-kula': { noc: true, okret: [R59 + 4000, 16000, -4000], oko: [R59 + 900, 12600, 160], cel: [R59, 11272, -330], celKul: [R59 - 1200, 16500, 900] }
};
const WYBRANE = args.kadry ? String(args.kadry).split(',') : Object.keys(KADRY).filter((k) => args.noc !== '0' || !KADRY[k].noc);
mkdirSync(OUT, { recursive: true });
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome); let server = null, kod = 0;
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server?.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t)), raport = { rozm: [W, H], obrysy: !!args.obrysy, kadry: {}, uwagi: [] };
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
/** Oko narzędzia: podmienia kamerę klatki tuż po policzeniu, zanim przeczyta ją pierwszy moduł, więc wszystko (listy, rzuty, cienie, zakres głębi) liczy się z niej. */
const OKO = `const { modulPerf } = await import('/src/gra/perf/modul.js'), { zastosujKadr } = await import('/src/gra/kamera.js'), stare = modulPerf.poKamerze; window.__oko = null;
  modulPerf.poKamerze = function (ctx, t) { const q = window.__oko, c = t.cam; if (q) { const f = [0, 1, 2].map((i) => q.cel[i] - q.oko[i]), l = Math.hypot(...f); f.forEach((v, i) => { f[i] = v / l; }); const g0 = Math.abs(f[2]) > .985 ? q.gora : [0, 0, 1], p = [f[1] * g0[2] - f[2] * g0[1], f[2] * g0[0] - f[0] * g0[2], f[0] * g0[1] - f[1] * g0[0]], m = Math.hypot(...p); p.forEach((v, i) => { p[i] = v / m; }); const g = [p[1] * f[2] - p[2] * f[1], p[2] * f[0] - p[0] * f[2], p[0] * f[1] - p[1] * f[0]];
      c.position.x = q.oko[0]; c.position.y = q.oko[1]; c.position.z = q.oko[2]; for (let i = 0; i < 3; i++) { c.przod[i] = f[i]; c.prawo[i] = p[i]; c.gora[i] = g[i]; c.cel[i] = q.cel[i]; } c.odleglosc = Math.min(l, 4000);
      const [a, b, d, e, h, i2, j, k, n] = [p[0], g[0], -f[0], p[1], g[1], -f[1], p[2], g[2], -f[2]], s = a + h + n, Q = c.quaternion; if (s > 0) { const r = .5 / Math.sqrt(s + 1); Q.w = .25 / r; Q.x = (k - i2) * r; Q.y = (d - j) * r; Q.z = (e - b) * r; } else if (a > h && a > n) { const r = 2 * Math.sqrt(1 + a - h - n); Q.w = (k - i2) / r; Q.x = .25 * r; Q.y = (b + e) / r; Q.z = (d + j) / r; } else if (h > n) { const r = 2 * Math.sqrt(1 + h - a - n); Q.w = (d - j) / r; Q.x = (b + e) / r; Q.y = .25 * r; Q.z = (i2 + k) / r; } else { const r = 2 * Math.sqrt(1 + n - a - h); Q.w = (e - b) / r; Q.x = (d + j) / r; Q.y = (i2 + k) / r; Q.z = .25 * r; }
      c.pxNaJednostke = c.zoom = c.viewH / (2 * c.odleglosc * Math.tan(c.fov * Math.PI / 360)); zastosujKadr(c, null, ctx.kule); } return stare?.call(this, ctx, t); }; return 1`;
const OBRYSY = `if (h.wieze21) return 'modele'; const { modulWiez: M } = await import('/src/gra/wieze21/modul.js'), { modulKolizji: Z } = await import('/src/gra/kolizje/modul.js'), a = await import('/src/3d/wieze21/wieze3D.js'), z = await import('/tests/helpers/zestawWiez.mjs'); M.wczytaj = async () => ({ wczytajWieze: (q) => a.wczytajWieze({ ...q, zestaw: z.zestawWiez() }) });
  let ctx = null; const pk = Z.poKrokuFizyki; Z.poKrokuFizyki = function (c, s) { ctx = c; if (M.obraz) M.poKrokuFizyki(c); return pk?.call(this, c, s); }; h.ustaw({ pauza: false }); while (!ctx) await h.runFrames(1); await M.start(ctx); Z.poKamerze = (c, t) => M.poKamerze(c, t); Z.przedRenderem = (c) => M.przedRenderem(c); h.wieze21 = M.hak(ctx); for (let i = 0; i < 600 && !M.gotowe; i++) await h.runFrames(1); return 'obrysy, gotowe: ' + M.gotowe`;
const KARTA = (n) => `const C = window.Core3D, m = (a, q = .5) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * q)].toFixed(3) : null; }, id = [], c = [[], []], g = [], bez = []; for (let i = 0; i < ${2 * n}; i++) { const wl = Math.floor(i / 8) % 2 === 0; h.wieze21?.pokaz(wl); await h.runFrames(1); c[wl ? 0 : 1].push(h.stats().klatka.cpuMs); id.push(C.gpuFrameId); bez.push(i % 8 < 2 ? -1 : wl ? 0 : 1); g.push(-1); for (let j = Math.max(0, i - 40); j <= i; j++) if (g[j] < 0) g[j] = C.gpuFrameMsOf(id[j]); }
  h.wieze21?.pokaz(true); const w = (nr) => m(g.filter((_, i) => bez[i] === nr)), s = h.wieze21?.stan(); return { kartaMs: w(0), bezWiezMs: w(1), rysunki: h.stats().klatka.rysunki, wieze: s && { rysunki: s.rysunki, trojkaty: s.trojkaty, kawalki: s.kawalki, brak: s.brak, tryby: s.tryby } }`;
const naScene = `const { u, F, kam } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, P = ([s, b, z]) => { const a = o.kat - s / o.r, r = o.r + b; return [c.x + r * Math.cos(a), c.y + r * Math.sin(a), z]; };`;

try {
  let base; ({ server, base } = await startVite(5880 + Math.floor(Math.random() * 30))); const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy${args.query ? '&' + args.query : ''}` });
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 400000) throw new Error('strona nie wstała'); await sleep(500); }
  raport.start = ((Date.now() - t0) / 1000) | 0; console.log(`gra gotowa po ${raport.start} s`); await js("document.body.classList.add('bez-hud'); await h.runFrames(30); return 1"); await js(OKO); if (args.obrysy) console.log(await js(OBRYSY, 240000));
  console.log('wieże', JSON.stringify(await js('return h.wieze21?.stan() ?? null')));
  for (const nazwa of WYBRANE) {
    const q = KADRY[nazwa]; if (!q) { zle('nieznany kadr ' + nazwa); continue; }
    await js(`${naScene} const q = ${JSON.stringify(q)}; h.ustaw({ pauza: false, klawisze: [] }); h.miastoB?.noc(q.noc ? true : undefined); if (!q.start) { const p = P(q.okret); if (kam.ring) kam.ring.podglad = false; await F.ustawGracza(p[0] - u.X, p[1] - u.Y, p[2], Math.atan2(p[1] - c.y, p[0] - c.x) - Math.PI / 2); const e = o.kat - q.oko[0] / o.r; window.__oko = { oko: P(q.oko), cel: P(q.cel), gora: [Math.sin(e), -Math.cos(e), 0] }; } else window.__oko = null; h.wieze21?.cel(q.celKul ? { s: q.celKul[0], bok: q.celKul[1], z: q.celKul[2] } : null); await h.runFrames(12); return 1`);
    await sleep(q.start ? 600 : q.celKul ? 14000 : 3200); await js('h.ustaw({ pauza: true }); await h.runFrames(14); return 1'); await screenshotPng(cdp, join(OUT, nazwa + '.png'));
    const m = await js(KARTA(Number(args.karta) || 40)), s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); raport.kadry[nazwa] = m; console.log(nazwa.padEnd(13), `karta ${m.kartaMs} ms, bez wież ${m.bezWiezMs}  rysunki ${m.rysunki}  ${JSON.stringify(m.wieze)}`);
    if (s.bledy?.length) zle(`${nazwa}: ${JSON.stringify(s.bledy).slice(0, 600)}`); if (s.sync) zle(`${nazwa}: pipeline w klatce ${s.sync} ${JSON.stringify(s.nazwy).slice(0, 400)}`);
  }
  if (args.ruch !== '0') {      // kula za celem, który przelatuje przed murem: kąt na ekranie klatka po klatce, bez piły
    raport.ruch = await js(`${naScene} h.miastoB?.noc(); h.ustaw({ pauza: false }); const e = o.kat - ${M65} / o.r; window.__oko = { oko: P([${M65} + 1100, 8300, 350]), cel: P([${M65}, 6030, -560]), gora: [Math.sin(e), -Math.cos(e), 0] }; const M = (await import('/src/gra/wieze21/modul.js')).modulWiez, id = 'M65:G', nr = M.uklad.kule.find((k) => k.id === id).nr, K = M.obraz.bufory.katy, U = M.obraz.uniformy, kat = () => K[8 * nr] + K[8 * nr + 1] * U.alfa.value;
      const L = []; let s = ${M65} - 5000; for (let i = 0; i < 1500; i++) { s = ${M65} - 5000 + h.wnetrze.fiz.czas % 60 * 160; h.wieze21.cel({ s, bok: 11000, z: 1500, vs: 160 }); await h.runFrames(1); if (i > 700) L.push([h.wnetrze.fiz.czas - (1 - U.alfa.value) / 60, kat(), M.stan.TRYB[nr]]); } h.wieze21.cel(null); let zle = 0, naj = 0; for (let i = 2; i < L.length; i++) { const v1 = (L[i][1] - L[i - 1][1]) / (L[i][0] - L[i - 1][0]), v0 = (L[i - 1][1] - L[i - 2][1]) / (L[i - 1][0] - L[i - 2][0]); if (Number.isFinite(v1 - v0)) { naj = Math.max(naj, Math.abs(v1 - v0)); if (v1 * v0 < -1e-6) zle++; } }
      return { klatek: L.length, zmianaPredkosci: naj * 180 / Math.PI, zwrotowWstecz: zle, tryby: [...new Set(L.map((q) => q[2]))], moduly: (await import('/src/gra/moduly.js')).NAZWY_MODULOW.includes('wieze21') }`, 200000); console.log('ruch', JSON.stringify(raport.ruch));
    raport.procesor = await js(`const M = (await import('/src/gra/wieze21/modul.js')).modulWiez, t = { krok: 0, klatka: 0, n: 0, k: 0 }, a = M.poKrokuFizyki, b = M.poKamerze; M.poKrokuFizyki = function (...x) { const p = performance.now(); a.apply(this, x); t.krok += performance.now() - p; t.k++; }; M.poKamerze = function (...x) { const p = performance.now(); b.apply(this, x); t.klatka += performance.now() - p; t.n++; }; await h.runFrames(400); M.poKrokuFizyki = a; M.poKamerze = b; return { krokMs: +(t.krok / t.k).toFixed(4), klatkaMs: +(t.klatka / t.n).toFixed(4), krokow: t.k, klatek: t.n }`); console.log('procesor', JSON.stringify(raport.procesor));
    const s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); if (s.sync || s.bledy?.length) zle('ruch: ' + JSON.stringify(s).slice(0, 600));
  }
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 1200));
} catch (e) { zle(String(e?.stack || e)); }
writeFileSync(join(OUT, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', OUT); process.exit(kod);
