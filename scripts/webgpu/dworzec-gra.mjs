// Dworce ringu w PRAWDZIWEJ grze (gra.html, F2 → „Dworce na ringu”): zrzuty przy dworcach, czas klatki i karty, pipeline'y w biegu.
//   node scripts/webgpu/dworzec-gra.mjs [--uklad duzy|dzisiejszy] [--rozm 1920x1080] [--out .tmp/dworzec21/gra] [--hud 1] [--query torRingu=wlaczony]
//     [--podejscia DWORZEC-C,DWORZEC-C-HALA]     miejsca startu z listy F2 (domyślnie wszystkie dworce)
//     [--kadry "nazwa=TN-C:l,b,z:l,b,z;…"] własne ujęcia: dworzec, oko i cel w metrach od środka dworca (wzdłuż lotu, od osi kanału, wysokość); miejski: TN-M1, PN-M1
//     [--lot 1]     przelot kanałem przez Dworzec Centralny z wciśniętym W: czasy klatek, zacięcia i pipeline'y
//     [--ab 1]      te same kadry z ukrytym i widocznym dworcem: ile kosztuje na karcie
//     [--bez 1]     wyłączone dworce: gra nie wczytuje ich plików i nie ma ich siatek
//     [--zegar 1]   dwa zrzuty w odstępie kilku sekund: czy pociągi i ludzie się ruszają
//     [--sesja 600]  gra czeka na polecenia dopisywane do <out>/sesja.jsonl (jedno na linię) i kończy po podanym czasie albo po minucie i pół ciszy:
//                    {"p":"DWORZEC-C"} | {"k":"nazwa=TN-C:l,b,z:l,b,z"} | {"js":"return …"} | {"lot":1} | {"przeladuj":1} | {"koniec":1}; dopisek "ab":1 — koszt karty
// Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, przepełniona lista, brak dworca.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), uklad = args.uklad || 'duzy', out = join(repo, args.out || '.tmp/dworzec21/gra'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number), BEZ = !!args.bez;
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5740 + Math.floor(Math.random() * 40)), chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { uklad, rozm: [W, H], kadry: {}, uwagi: [] }; let kod = 0; const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
const jasnosc = (plik) => { const { data, width, height } = readPng(plik), n = width * height; let s = 0, c = 0, b = 0; for (let i = 0; i < n; i++) { const l = (.2126 * data[4 * i] + .7152 * data[4 * i + 1] + .0722 * data[4 * i + 2]) / 255; s += l; if (l < .03) c++; if (l > .97) b++; } return { srednia: +(s / n).toFixed(3), ciemne: +(c / n).toFixed(3), biale: +(b / n).toFixed(3) }; };
const KARTA = (ile) => `const C = window.Core3D, m = (a, q = .5) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(2) : null; }, id = [], k = [], c = [], g = []; let p = performance.now();
  for (let i = 0; i < ${ile}; i++) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; c.push(h.stats().klatka.cpuMs); id.push(C.gpuFrameId); g.push(-1); for (let j = Math.max(0, i - 40); j <= i; j++) if (g[j] < 0) g[j] = C.gpuFrameMsOf(id[j]); }
  return { kartaMs: m(g), kartaP95: m(g, .95), klatkaMs: m(k), klatkaP95: m(k, .95), cpuMs: m(c), cpuP95: m(c, .95) };`;
async function zrzut(nazwa) {
  const plik = join(out, nazwa + '.png'); await screenshotPng(cdp, plik); const s = await js('return { d: h.dworzec?.stan?.() ?? null, k: h.stats().kamera }'), j = jasnosc(plik); raport.kadry[nazwa] = { ...s, jasnosc: j };
  console.log(nazwa.padEnd(22), `trójkąty ${s.d?.trojkaty ?? '–'}  rysunki ${s.d?.rysunki ?? '–'}  składy ${s.d?.pociagi ?? '–'}  pasy ludzi ${s.d?.ludzie ?? '–'}  jasność ${j.srednia} (ciemne ${j.ciemne}, białe ${j.biale})`); if (s.d?.brak) zle(`${nazwa}: przepełniona lista (${s.d.brak})`); return s;
}
/** Swobodna kamera z okiem i celem w osiach dworca. */
const USTAW = (dw, oko, cel) => `const O = h.dworzec.wnetrze(), D = O.dworce.find((q) => q.d.id === '${dw}'), S = h.stocznia.stan().srodekRingu, r = Math.hypot(D.x, D.y);
  const pkt = ([l, b, z]) => { const a = D.a - l / r, R = r + b; return [S.x + R * Math.cos(a), S.y + R * Math.sin(a), z + (D.miejski ? D.z : 0)]; }, e = pkt(${JSON.stringify(oko)}), c = pkt(${JSON.stringify(cel)}), d = c.map((v, k) => v - e[k]), dl = Math.hypot(...d);
  h.kamera({ tryb: 'wolna' }); h.kamera({ przes: [0, 0, 0] }); await h.runFrames(2); const c0 = h.stats().kamera.cel, wys = 2 * dl * Math.tan(25 * Math.PI / 180);
  h.kamera({ az: Math.atan2(-d[0], d[1]) * 180 / Math.PI, kat: Math.acos(-d[2] / dl) * 180 / Math.PI, zoom: h.wnetrze.kam.viewH / wys, przes: c.map((v, k) => v - c0[k]) }); await h.runFrames(12); return 1;`;

const wstala = async (od) => { for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) return; if (Date.now() - od > 400000) throw new Error('strona nie wstała'); await sleep(500); } };
async function pomiar(nazwa, ab = args.ab) {
  const q = raport.kadry[nazwa].czas = await js(KARTA(args.szybko ? 40 : 90)); console.log(`  karta ${q.kartaMs} (p95 ${q.kartaP95}) ms, klatka ${q.klatkaMs}, procesor ${q.cpuMs} (p95 ${q.cpuP95}) ms`); if (!ab) return;
  await js("h.dworzec.wnetrze().siatki.forEach((m) => { m.layers.disableAll(); }); await h.runFrames(8); return 1"); const b = raport.kadry[nazwa].bez = await js(KARTA(60)); await js("h.dworzec.wnetrze().siatki.forEach((m) => { m.layers.set(0); }); await h.runFrames(4); return 1"); console.log(`  bez dworca: karta ${b.kartaMs}, procesor ${b.cpuMs} ms`);
}
async function podejscie(p, ab) { await js(`h.przelaczniki.ustaw('podejscieC', '${p}'); await h.runFrames(30); return 1`); await sleep(1500); await js('await h.runFrames(6); return 1'); await zrzut(p); await pomiar(p, ab); }
async function kadr(wpis, ab) {
  const [nazwa, reszta] = wpis.split('='), [dw, oko, cel] = reszta.split(':'), n3 = (q) => q.split(',').map(Number), pod = { 'TN-C': 'DWORZEC-C', 'TN-P': 'DWORZEC-P', PN: 'DWORZEC-N', 'TN-M1': 'DWORZEC-M', 'PN-M1': 'DWORZEC-NM' }[dw];
  await js(`if (h.przelaczniki.wartosc('podejscieC') !== '${pod}') { h.przelaczniki.ustaw('podejscieC', '${pod}'); await h.runFrames(30); } return 1`); await js(USTAW(dw, n3(oko), n3(cel))); await sleep(1200); await js('await h.runFrames(6); return 1'); await zrzut(nazwa); await pomiar(nazwa, ab);
}
async function lot() {
  await js("h.przelaczniki.ustaw('podejscieC', 'DWORZEC-C'); await h.runFrames(40); return 1"); await sleep(1000);
  const w = await js(`const M = await import('/src/gra/moduly.js'), Z = M.CZASY_MODULOW, L = [], T = performance.now(); M.POMIAR_MODULOW.wl = true; h.ustaw({ klawisze: ['KeyW'] }); let p = T;
    while (performance.now() - T < 24000) { Z.fill(0); await new Promise((ok) => requestAnimationFrame(ok)); const q = performance.now(), i = Z.indexOf(Math.max(...Z)); L.push([q - p, h.stats().klatka.cpuMs, Z[M.NAZWY_MODULOW.indexOf('dworzec')], M.NAZWY_MODULOW[i], Z[i], h.dworzec.stan().odleglosc]); p = q; } h.ustaw({ klawisze: [] }); return L;`, 60000);
  const m = (k, q = .5) => { const b = w.map((x) => x[k]).sort((a, c) => a - c); return +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(2); }; raport.lot = { klatek: w.length, klatkaMs: m(0), p95: m(0, .95), p99: m(0, .99), najdluzsza: m(0, 1), cpuMs: m(1), cpuP99: m(1, .99), dworzecMs: m(2), dworzecP99: m(2, .99), dworzecNaj: m(2, 1) }; console.log('lot', JSON.stringify(raport.lot));
  raport.zaciecia = w.filter((x) => x[0] > 20).sort((a, b) => b[0] - a[0]).slice(0, 8).map((x) => ({ ms: +x[0].toFixed(1), cpu: +x[1].toFixed(1), modul: x[3], modulMs: +x[4].toFixed(1), odleglosc: Math.round(x[5]) })); console.log('zacięcia', JSON.stringify(raport.zaciecia)); await zrzut('lot-koniec');
}
const bledy = async () => { const s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); Object.assign(raport, s); if (s.sync) zle(`pipeline'y w biegu: ${s.sync} ${JSON.stringify(s.nazwy)}`); for (const b of s.bledy) zle('błąd strony: ' + String(b).slice(0, 600)); };
async function sesja(url) {
  const plik = join(out, 'sesja.jsonl'), T = Date.now(); if (!existsSync(plik)) writeFileSync(plik, ''); let nr = 0, cisza = Date.now(); console.log('SESJA GOTOWA');
  for (;;) {
    const linie = readFileSync(plik, 'utf8').split('\n').filter((l) => l.trim()); if (nr >= linie.length) { if (Date.now() - cisza > 90000 || Date.now() - T > Number(args.sesja) * 1000) return; await sleep(400); continue; }
    try {
      const q = JSON.parse(linie[nr++]); if (q.koniec) return;
      if (q.p) await podejscie(q.p, q.ab); if (q.k) await kadr(q.k, q.ab); if (q.js) console.log('js', JSON.stringify(await js(q.js)).slice(0, 3000)); if (q.lot) await lot();
      if (q.przeladuj) { const t0 = Date.now(); await cdp.send('Page.navigate', { url: q.url ? base + q.url : url }); await sleep(1500); await wstala(t0); await js("document.body.classList.add('bez-hud'); return 1"); console.log('przeładowano', ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
      await bledy(); console.log(`#${nr} gotowe`);
    } catch (e) { zle(String(e?.stack || e).slice(0, 1500)); console.log(`#${nr} błąd`); }
    cisza = Date.now();
  }
}

try {
  await cdp.send('Network.enable').catch(() => {}); const zadania = []; cdp.on((m) => { if (m.method === 'Network.requestWillBeSent') zadania.push(m.params.request.url); });
  const swiat = uklad === 'dzisiejszy' ? 'ukladPlanet=dzisiejszy&planeta21=ring' : 'ukladPlanet=duzy', pierwsze = String(args.podejscia || 'DWORZEC-C').split(',')[0], t0 = Date.now();
  const url = `${base}/gra.html?${swiat}&dworceRingu=${BEZ ? 'wyl' : 'wl'}${BEZ ? '' : '&podejscieC=' + pierwsze}${args.query ? '&' + args.query : ''}`; await cdp.send('Page.navigate', { url });
  await wstala(t0);
  raport.start = await js('return h.stats().czasy'); console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s, ładowanie ${raport.start.ladowanieMs} ms`); if (!args.hud) await js("document.body.classList.add('bez-hud'); return 1");
  const pliki = zadania.filter((u) => /dworzec21/.test(u) && !/src\/(game|gra)\//.test(u));
  if (BEZ) {
    await js('await h.runFrames(60); return 1'); await zrzut('bez-dworcow'); const w = await js("let m = 0; h.wnetrze.Core3D.scene.traverse((o) => { if (/dworzec:/.test(o.name)) m++; }); return { siatki: m, stan: h.dworzec?.stan?.() ?? null }"); raport.bez = { ...w, pliki }; console.log(JSON.stringify(raport.bez)); if (pliki.length || w.siatki || w.stan) zle('wyłączone dworce zostawiają ślady w grze');
  } else {
    const st = await js('return h.dworzec.stan()'); if (!st?.gotowe) zle('dworce nie są gotowe po odsłonięciu: ' + JSON.stringify(st));
    const wszystkie = await js("return h.przelaczniki.lista?.().find((q) => q.id === 'podejscieC')?.opcje?.map((q) => q.wartosc ?? q).filter((q) => /^DWORZEC-/.test(q)) ?? null"), lista = args.podejscia ? String(args.podejscia).split(',') : args.kadry ? [] : wszystkie ?? ['DWORZEC-C', 'DWORZEC-C-TARASY', 'DWORZEC-C-GALERIA', 'DWORZEC-C-HALA', 'DWORZEC-P', 'DWORZEC-N', 'DWORZEC-N-TARASY'];
    if (args.sesja) await sesja(url); else {
      for (const p of lista) { await podejscie(p); if (args.zegar) { await sleep(3000); await zrzut(p + '-pozniej'); } }
      if (args.kadry) for (const wpis of String(args.kadry).split(';')) await kadr(wpis);
      if (args.lot) await lot();
    }
  }
  await bledy();
} catch (e) { zle(String(e?.stack || e).slice(0, 2000)); try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* bez obrazu */ } }
for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 10)) zle('konsola: ' + String(l).slice(0, 700));
writeFileSync(join(out, `raport${BEZ ? '-bez' : args.lot ? '-lot' : ''}.json`), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
