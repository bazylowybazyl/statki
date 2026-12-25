// Tor szybkiego ruchu w PRAWDZIWEJ grze (gra.html, F2 → „Tor szybkiego ruchu”): start na platformie, W, przejazd do Korony i puszczenie.
//   node scripts/webgpu/tor-gra.mjs [--uklad duzy|dzisiejszy] [--rozm 1920x1080] [--out .tmp/tor21/gra] [--hud 1] [--okret atlas]
//     [--postoj 200,528.5,993]   zamiast jazdy: platforma stawiana kolejno w podanych przęsłach (szybkie zrzuty wyglądu)
//                                `przęsło@obrót:kąt:zoom[:x:y:z]` — wolna kamera: obrót względem kadru toru i kąt [°], mnożnik zbliżenia, przesunięcie celu
//                                [m]: wzdłuż toru, od planety, w górę
//                                `o150` zamiast numeru przęsła — 150 km od rozjazdu na obwodzie
//     [--miejsca 207,789]       to samo co `--postoj`, ale po scenach jazdy, w tej samej grze (jedno miejsce w kolejce Chrome)
//     [--sceny jazda,obwod,wstecz,alt,f9]  wstecz — rampa w mieście B po przyjeździe, tyłem do jazdy; jazda — przejazd do miasta B (domyślny kierunek); obwod — wybrany powrót (jak E): zakręt na burcie, pas powrotny, zjazd przed Bramę
//                                miasta A; alt — kamera wolna i kółko w biegu; f9 — powrót na start
//     [--kadry struna-1,kop-2]  tylko wybrane kadry jazdy (reszta drogi bez zatrzymań)
//     [--seria 250:8,690:8]      w podanym przęśle osiem kolejnych klatek jazdy (efekt stroboskopu, kop)
//     [--fps 60]                 zegar strony chodzi dokładnie co 1/60 s: świat jak przy tylu klatkach na sekundę
//     [--pedToru wylaczony]      siła efektu pędu z F2
//     [--f2 1]                   droga gracza: gra bez parametrów, F2 → tor włączony → „Zastosuj”, lista miejsc startu na żywo, wyłączenie toru
//     [--bez 1]                  tor wyłączony: gra startuje jak dotąd, żaden plik toru się nie wczytuje, rysunków toru nie ma
// Zrzuty w środku i na granicach odcinków robi się w pauzie, więc świat czeka na aparat, a rozmycie ruchu zostaje. Raport: czasy klatek
// i karty na odcinkach, oko nad osią lotu i od ścian w każdej klatce jazdy, trójkąty, jasność kadrów (progi kontraktu w tunelu).
// Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, oko poza skrajnią, ciemny tunel, brak puszczenia przy Koronie.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ODCINKI_TORU } from '../../src/game/tor21/trasa21.js';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), uklad = args.uklad || 'duzy', out = join(repo, args.out || `.tmp/tor21/gra-${uklad}`), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const SCENY = String(args.sceny || 'jazda,obwod,alt,f9').split(','), BEZ = !!args.bez;
/** [nazwa, przęsło]: środek odcinka, potem widok na granicę z ostatnich przęseł przed nią. */
const KADRY = [['wyrzutnia', 159.3], ['pod-lukiem', 160.9], ['za-brama', 162.6], ['zejscie', 172.5], ['zejscie-dol', 186], ['przedmiescie', 214.5], ['ladowanie-1', 227], ['granica-239', 235.6], ['kop-1-fala', 241.5], ['kop-1', 245], ['kop-1b', 254], ['struna-1', 318.5], ['granica-398', 394.6], ['fabryka', 453.5], ['granica-509', 505.6], ['kop-2', 517], ['kop-2b', 536], ['struna-2', 628.5], ['najszybciej', 700],
  ['granica-747', 743.6], ['hamowanie', 780], ['akwedukt', 803.5], ['czolo-b', 850], ['portal-b', 857.2], ['tunel', 915.5], ['granica-973', 969.6], ['nawa', 985.5], ['wjazd-rampa', 996.6], ['rampa', 999.2], ['rampa-otwor', 1001.2], ['rampa-gora', 1002.8]];
/** Kadry obwodu: km od rozjazdu (ujemne — jeszcze na pasie głównym). */
const KADRY_OBWODU = [['znak', -300], ['przed-zwrotnica', -40], ['zwrotnica', -9], ['wznosi-sie', 14], ['nad-pasami', 45], ['kladzie-sie', 66], ['przechyl-80', 88], ['planeta-nad-glowa', 150], ['srodek-luku', 235], ['wyjscie-z-luku', 370], ['powrot-na-ring', 520], ['zejscie-na-pas', 660], ['pas-powrotny', 780], ['powrot-fabryka', 1000], ['powrot-struna', 1220], ['zjazd-a', 1515], ['zjazd-w-gore', 1560], ['przed-brama', 1592]];
/** Scena `wstecz`: rampa w mieście B widziana po przyjeździe, tyłem do kierunku jazdy: 5, 12, 20 i 40 km za Koroną, znad pasaży, z wysoka i z oddalonym kółkiem. */
const WSTECZ = '1003@180:80:1:5000,1003@180:80:1:12000,1003@180:80:1:20000,1003@180:80:1:40000,1003@180:72:.6:9000:2700:1500,1003@180:35:.1:4000,1003@150:60:.04:9000';
const WYBRANE = args.kadry ? new Set(String(args.kadry).split(',')) : null, SERIE = args.seria ? String(args.seria).split(',').map((q) => q.split(':').map(Number)) : [];
const TUNEL = new Set(['tunel', 'granica-973', 'nawa', 'wjazd-rampa', 'rampa']);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5700 + Math.floor(Math.random() * 40));
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
// Zegar o stałym kroku: wywołania rAF czekają na swoją chwilę, a dostają znacznik równo co 1/fps s.
if (args.fps) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const raf = window.requestAnimationFrame.bind(window), I = 1000 / ${Number(args.fps)}; let lista = [], w = null, idzie = false;
  const tik = (t) => { if (w === null || t - w > 200) w = t - I; if (t < w + I - .6) { raf(tik); return; } w += I; const q = lista; lista = []; idzie = false; for (const f of q) f(w); };
  window.requestAnimationFrame = (f) => { lista.push(f); if (!idzie) { idzie = true; raf(tik); } return lista.length; }; })()` });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 1500) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { uklad, rozm: [W, H], kadry: {}, odcinki: {}, uwagi: [] };
let kod = 0;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };

/** Jasność jak w kontroli koncepcji: piksele PNG 0–1, wagi Rec. 709; udział prawie czarnych. */
function jasnosc(plik) {
  const { data, width, height } = readPng(plik), n = width * height; let s = 0, c = 0;
  for (let i = 0; i < n; i++) { const l = (.2126 * data[4 * i] + .7152 * data[4 * i + 1] + .0722 * data[4 * i + 2]) / 255; s += l; if (l < .03) c++; }
  return { srednia: +(s / n).toFixed(3), ciemne: +(c / n).toFixed(3) };
}
// Oko względem osi lotu w swoim miejscu; na obwodzie w ramie toru położonego na burtę.
const OKO = `const okoToru = () => { const T = h.tor.wnetrze(), E = T.rozklad.oko, S = h.wnetrze.fiz.torStan, O = T.trasa.obwod;
  if (O && S?.trzyma && S.s > 5e7) { const P = {}; let u = S.s - 1e8 - 3249; for (let i = 0; i < 4; i++) { O.poza(Math.max(0, u), 0, 0, P); const c = Math.cos(P.kat); u += (E.x - P.x) * Math.cos(P.kurs) * c + (E.y - P.y) * Math.sin(P.kurs) * c + (E.z - P.z) * Math.sin(P.kat); }
    O.poza(Math.max(0, u), 0, 0, P); const A = O.poza(Math.max(0, u), 1, 0, {}), B = O.poza(Math.max(0, u), 0, 1, {}), r = (q) => (E.x - P.x) * (q.x - P.x) + (E.y - P.y) * (q.y - P.y) + (E.z - P.z) * (q.z - P.z); return { nad: r(B), bok: r(A), s: S.s }; }
  const w = T.trasa.os(E.s, {}); return { nad: (E.z - w.z) * Math.cos(w.kat), bok: E.bok, s: E.s }; };`;
async function zrzut(nazwa) {
  const plik = join(out, nazwa + '.png');
  const w = await js(`${OKO} const s = h.stats(), t = h.tor.stan(), c = s.kamera; const o = t?.obraz ? okoToru() : null; return { s: t?.s, przeslo: t?.odcinek, v: t?.v, stan: t?.stan, obraz: t?.obraz, oko: o && { nad: Math.round(o.nad), bok: Math.round(o.bok) }, kat: c.kat, odl: c.odleglosc, near: c.near, rozmycie: h.rozmycie?.stan?.()?.czynne, rysunki: s.klatka.rysunki, sync: s.pipelineSync, ped: t?.ped }`);
  await screenshotPng(cdp, plik);
  const j = jasnosc(plik); raport.kadry[nazwa] = { ...w, jasnosc: j };
  console.log(nazwa.padEnd(14), `przęsło ${w.przeslo ?? '–'}  v ${Math.round(w.v ?? 0)}  oko ${w.oko ? `${w.oko.nad} / ${w.oko.bok}` : '–'}  kąt ${w.kat?.toFixed(1)}  jasność ${j.srednia} (ciemne ${j.ciemne})  trójkąty ${w.obraz?.trojkaty ?? '–'}  tor ${w.obraz?.rysunki ?? '–'}`);
  if (w.obraz?.brak) zle(`${nazwa}: przepełniona lista toru (${w.obraz.brak})`);
  return w;
}
/** Zapis każdej klatki jazdy: czas, przęsło, oko, moduł toru i numer klatki zegara karty. */
const NAGRYWAJ = `${OKO} const L = window.__klatki = []; let p = performance.now(), pauza = true; const C = window.Core3D;
  const M = await import('/src/gra/moduly.js'); const Z = M.CZASY_MODULOW, D = window.__moduly = { nazwy: M.NAZWY_MODULOW, lista: [] };
  const krok = () => { const q = performance.now(), t = h.tor.stan(), S = h.wnetrze.fiz.torStan; const stoi = !!window.__stoi;
    if (S && !stoi && !pauza) { const o = okoToru(); L.push([q - p, h.stats().klatka.cpuMs, S.s, S.v, o.nad, o.bok, C.gpuFrameId, t.obraz.trojkaty, t.obraz.rysunki, S.trzyma ? 1 : 0, -1]); D.lista.push(Array.from(Z)); }
    // czas karty przychodzi po kilku klatkach i zegar trzyma go krótko
    for (let i = Math.max(0, L.length - 60); i < L.length; i++) if (L[i][10] < 0) L[i][10] = C.gpuFrameMsOf(L[i][6]);
    M.POMIAR_MODULOW.wl = true; Z.fill(0); pauza = stoi; p = q; if (!window.__koniecNagrania) requestAnimationFrame(krok); };
  requestAnimationFrame(krok); return 1;`;
/** Czas karty i klatki na postoju: mediana z 90 klatek. */
const KARTA = `const C = window.Core3D, m = (a) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? +b[b.length >> 1].toFixed(2) : null; }, id = [], k = [], c = [], g = []; let p = performance.now();
  for (let i = 0; i < 90; i++) { await h.runFrames(1); const q = performance.now(); k.push(q - p); p = q; c.push(h.stats().klatka.cpuMs); id.push(C.gpuFrameId); g.push(-1); for (let j = Math.max(0, i - 40); j <= i; j++) if (g[j] < 0) g[j] = C.gpuFrameMsOf(id[j]); }
  return { kartaMs: m(g), klatkaMs: m(k), cpuMs: m(c), rysunki: h.tor.stan().obraz.rysunki };`;
const JEDZ_DO = (s, limit = 90000) => `window.__stoi = false; h.ustaw({ pauza: false }); const t0 = performance.now();
  while (performance.now() - t0 < ${limit}) { await h.runFrames(1); const t = h.wnetrze.fiz.torStan; if (!t?.trzyma || t.s >= ${s}) break; }
  window.__stoi = true; h.ustaw({ pauza: true }); const t = h.wnetrze.fiz.torStan; await h.runFrames(2); return { s: t?.s, trzyma: !!t?.trzyma, ms: performance.now() - t0 };`;
const med = (a, q = .5) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(2) : null; };

try {
  const t0 = Date.now();
  await cdp.send('Network.enable').catch(() => {});
  const zadania = []; cdp.on((m) => { if (m.method === 'Network.requestWillBeSent') zadania.push(m.params.request.url); });
  const wstala = async (od) => { for (;;) {
    const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) return;
    if (Date.now() - od > 400000) throw new Error('strona nie wstała');
    await sleep(500);
  } };
  if (args.f2) {
    const przeladuj = async (v) => { await js(`window.__stara = 1; h.przelaczniki.wybierz('torRingu', '${v}'); setTimeout(() => h.przelaczniki.zastosuj(), 50); return 1`); const od = Date.now(); while (Date.now() - od < 20000 && await evaluate(cdp, 'window.__stara === 1', 5000).catch(() => false)) await sleep(200); await wstala(Date.now()); await js('await h.runFrames(40); return 1'); };
    const stan = () => js('const t = h.tor?.stan?.() ?? null, g = h.stats().gracz, p = h.stocznia.stan(); return { stan: t?.stan ?? null, trzyma: !!t?.trzyma, gotowe: !!t?.gotowe, z: g.z, przerwa: p.orbita?.przerwa ?? null, lista: h.przelaczniki.wartosc("podejscieC") }');
    // kolej jest włączona od razu, więc „przed” trzeba ją najpierw wyłączyć; domyślne miejsce startu ma być z nią i bez niej to samo
    await cdp.send('Page.navigate', { url: `${base}/gra.html` }); await wstala(Date.now()); await przeladuj('wylaczony'); const a = await stan(); await zrzut('40-f2-przed');
    await przeladuj('wlaczony'); const b = await stan(); await zrzut('41-f2-tor');
    await js("h.przelaczniki.ustaw('podejscieC', 'BRAMA'); await h.runFrames(60); return 1"); await sleep(1500); const c = await stan(); await zrzut('42-f2-brama');
    await js("h.przelaczniki.ustaw('podejscieC', 'TOR'); await h.runFrames(60); return 1"); await sleep(1500); const d = await stan(); await zrzut('43-f2-platforma');
    await przeladuj('wylaczony'); const e = await stan(); await zrzut('44-f2-po');
    raport.f2 = { a, b, c, d, e }; console.log(JSON.stringify(raport.f2, null, 1));
    if (a.przerwa || a.stan || !(!b.trzyma && b.lista === a.lista && b.gotowe && b.przerwa) || c.trzyma || Math.abs(c.z) > 500 || !d.trzyma || e.przerwa || e.stan || e.lista !== a.lista) zle('droga przez F2: ' + JSON.stringify(raport.f2));
    writeFileSync(join(out, 'raport-f2.json'), JSON.stringify(raport, null, 1)); for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 400));
    await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
  }
  const swiat = uklad === 'dzisiejszy' ? 'ukladPlanet=dzisiejszy&planeta21=ring' : 'ukladPlanet=duzy';
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${swiat}&torRingu=${BEZ ? 'wylaczony' : 'wlaczony&podejscieC=TOR'}${args.pedToru ? '&pedToru=' + args.pedToru : ''}${args.okret ? '&okretGracza=' + args.okret : ''}${args.query ? '&' + args.query : ''}` });
  await wstala(t0);
  raport.start = await js('return h.stats().czasy'); console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s, ładowanie ${raport.start.ladowanieMs} ms`);
  const plikiToru = zadania.filter((u) => /tor21|\/tor\/modul/.test(u) && !/src\/(game|gra)\//.test(u));
  if (BEZ) {
    await js('await h.runFrames(90); return 1'); await zrzut('bez-toru');
    const w = await js(`let m = 0; h.wnetrze.Core3D.scene.traverse((o) => { if (/tor:/.test(o.name)) m++; }); const s = h.stats(); return { siatki: m, tor: h.tor?.stan?.() ?? null, torStan: h.wnetrze.fiz.torStan ?? null, przerwa: h.stocznia.stan().orbita?.przerwa ?? null, bledy: s.bledy, sync: s.pipelineSync, rysunki: s.klatka.rysunki }`);
    raport.bez = { ...w, plikiToru }; console.log(JSON.stringify(raport.bez).slice(0, 600));
    if (plikiToru.length || w.siatki || w.tor || w.torStan || w.przerwa) zle('wyłączony tor zostawia ślady w grze');
  } else {
    const st = await js('return h.tor.stan()'); if (!(st?.stan === 'czeka' && st.gotowe)) throw new Error('po odsłonięciu platforma nie stoi: ' + JSON.stringify(st));
    await js('await h.runFrames(60); return 1');
    raport.napis = (await js('return h.tor.stan().napis')); console.log('napis:', JSON.stringify(raport.napis));
    await zrzut('00-start-hud');
    if (!args.hud) await js("document.body.classList.add('bez-hud'); await h.runFrames(3); return 1");
    const naPostoju = async (lista) => { for (const wpis of String(lista).split(',')) {
      const [nr, widok] = wpis.split('@'), n = nr[0] === 'o' ? 1e5 + Number(nr.slice(1)) : Number(nr);
      await js(`await h.tor.przestaw(${n}); await h.runFrames(12); return 1`); if (widok) { const [az, kat, zoom, x = 0, y = 0, dz = 0] = widok.split(':').map(Number); await js(`h.kamera({ tryb: 'wolna' }); await h.runFrames(2); const c = h.kamera(), k = h.stats().kamera, T = h.tor.trasa(), a = T.kat - ${n} * T.krok / T.r; h.kamera({ az: k.az + ${az}, kat: ${kat}, zoom: c.zoom * ${zoom}, przes: [Math.sin(a) * ${x} + Math.cos(a) * ${y}, -Math.cos(a) * ${x} + Math.sin(a) * ${y}, ${dz}] }); await h.runFrames(20); return 1`); }
      await sleep(700); await js('await h.runFrames(6); return 1'); await zrzut(`p-${wpis.replace(/[@:]/g, '_')}`);
      const q = await js(KARTA); raport.kadry[`p-${wpis.replace(/[@:]/g, '_')}`].karta = q; console.log(`  karta ${q.kartaMs} ms, klatka ${q.klatkaMs} ms, procesor ${q.cpuMs} ms, rysunków toru ${q.rysunki}`); if (widok) await js("h.kamera({ tryb: 'zablokowana' }); await h.runFrames(3); return 1");
    } };
    if (args.postoj) await naPostoju(args.postoj);
    else {
      const T = await js('return h.tor.trasa()'), K = T.krok, S0 = 1e8, sR = T.sRozjazdu;
      if (SCENY.includes('obwod') && sR) {
        await js("await h.tor.start(); await h.tor.kierunek('prosto'); h.ustaw({ pauza: false }); await h.runFrames(20); return 1"); await js(NAGRYWAJ); await js("h.ustaw({ klawisze: ['KeyW'] }); await h.runFrames(12); h.ustaw({ klawisze: [] }); return 1");
        let nr = 50; const tO = Date.now();
        for (const [nazwa, km] of KADRY_OBWODU.filter((q) => !WYBRANE || WYBRANE.has(q[0]))) { const w = await js(JEDZ_DO(km < 0 ? sR + km * 1000 : S0 + km * 1000)); if (!w.trzyma) { zle(`${nazwa}: okręt spadł z platformy przed ${km} km obwodu`); break; } if (nazwa === 'znak' && args.znak) await js("document.body.classList.remove('bez-hud'); await h.runFrames(2); return 1"); await zrzut(`${nr++}-${nazwa}`); if (nazwa === 'przed-zwrotnica') { await js("document.body.classList.remove('bez-hud'); await h.runFrames(3); return 1"); await zrzut(`${nr - 1}b-znak-hud`); if (!args.hud) await js("document.body.classList.add('bez-hud'); await h.runFrames(3); return 1"); } if (nazwa === 'wznosi-sie' && !args.hud) await js("document.body.classList.add('bez-hud'); await h.runFrames(2); return 1"); }
        const w = await js(JEDZ_DO(1e12)); await zrzut(`${nr++}-puszczenie-a`); const kon = await js(`const g = h.stats().gracz; return { v: g.v, z: g.z }`); raport.obwod = { ...kon, ...w };
        if (w.trzyma || Math.abs(kon.v - 500) > 20 || Math.abs(kon.z) > 60) zle('obwód: brak puszczenia przed Bramą: ' + JSON.stringify(raport.obwod));
        await js("window.__stoi = false; h.ustaw({ pauza: false, klawisze: ['KeyW'] }); return 1"); await sleep(4000); await js('window.__stoi = true; h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); await zrzut(`${nr++}-ku-bramie-4s`);
        await js('window.__koniecNagrania = true; h.ustaw({ pauza: false, klawisze: [] }); return 1'); await sleep(200); raport.obwod.trwa = (Date.now() - tO) / 1000;
        const kl = await js('return window.__klatki'), md = await js('return window.__moduly'), granice = [['zwrotnica', 0, 40], ['wiraz', 40, 400], ['powrot-na-ring', 400, 726], ['pas-powrotny', 726, 1508], ['zjazd', 1508, 1700]];
        raport.odcinkiObwodu = Object.fromEntries(granice.map(([n, a, b]) => { const j = kl.map((k, i) => (k[9] && k[2] > S0 / 2 && (k[2] - S0) / 1000 >= a && (k[2] - S0) / 1000 < b ? i : -1)).filter((i) => i >= 0), q = j.map((i) => kl[i]), gpu = q.map((k) => k[10]).filter((x) => x >= 0); return [n, q.length ? { klatek: q.length, klatkaMs: med(q.map((k) => k[0])), p95: med(q.map((k) => k[0]), .95), najdluzsza: med(q.map((k) => k[0]), 1), cpuMs: med(q.map((k) => k[1])), kartaMs: med(gpu), kartaP95: med(gpu, .95), trojkaty: Math.max(...q.map((k) => k[7])), rysunkiToru: Math.max(...q.map((k) => k[8])), okoNad: [Math.round(Math.min(...q.map((k) => k[4]))), Math.round(Math.max(...q.map((k) => k[4])))], okoBok: Math.round(Math.max(...q.map((k) => Math.abs(k[5])))), modul: md.nazwy.map((x, m) => [x, med(j.map((i) => md.lista[i][m]))]).sort((x, y) => y[1] - x[1])[0].join(' ') } : null]; }).filter((q) => q[1])); console.table(raport.odcinkiObwodu);
        raport.zacieciaObwodu = kl.map((k, i) => ({ k, i })).filter((q) => q.k[0] > 25 && q.k[2] > S0 / 2).sort((a, b) => b.k[0] - a.k[0]).slice(0, 10).map(({ k, i }) => { const m = md.lista[i], x = m.indexOf(Math.max(...m)); return { km: +((k[2] - S0) / 1000).toFixed(0), ms: +k[0].toFixed(1), cpuMs: +k[1].toFixed(1), modul: md.nazwy[x], modulMs: +m[x].toFixed(1) }; }); if (raport.zacieciaObwodu.length) console.table(raport.zacieciaObwodu);
        const J = kl.filter((k) => k[9] && k[2] > S0 / 2), nad = Math.max(...J.map((k) => k[4])), dol = Math.min(...J.map((k) => k[4])), bok = Math.max(...J.map((k) => Math.abs(k[5]))); if (nad > 700 || dol < (args.okret === 'jacht-tn' ? -330 : 0) || bok > 400) zle(`obwód: oko poza skrajnią: nad osią ${dol.toFixed(0)}…${nad.toFixed(0)}, w bok ${bok.toFixed(0)}`);
        await js('window.__koniecNagrania = false; return 1');
      }
      if (SCENY.includes('jazda')) {
        await js("await h.tor.start(); if (h.tor.trasa().sRozjazdu) await h.tor.kierunek('zjazd'); h.ustaw({ pauza: false }); await h.runFrames(20); return 1"); await zrzut('01-start');
        await js(NAGRYWAJ);
        await js("h.ustaw({ klawisze: ['KeyW'] }); await h.runFrames(12); h.ustaw({ klawisze: [] }); return 1");
        const tJ = Date.now(); let nr = 2;
        const punkty = KADRY.filter((q) => !WYBRANE || WYBRANE.has(q[0])).concat(SERIE.map((q) => [`seria-${q[0]}`, q[0], q[1] || 6])).sort((a, b) => a[1] - b[1]);
        for (const [nazwa, n, ile] of punkty) { const w = await js(JEDZ_DO(n * K)); if (!w.trzyma) { zle(`${nazwa}: okręt spadł z platformy przed przęsłem ${n}`); break; } if (!ile) { await zrzut(`${String(nr++).padStart(2, '0')}-${nazwa}`); continue; }
          for (let i = 0; i < ile; i++) {      // jedna klatka gry między zdjęciami
            const q = await js(`const s0 = h.wnetrze.fiz.torStan.s; window.__stoi = false; h.ustaw({ pauza: false }); await new Promise((ok) => requestAnimationFrame(() => { h.ustaw({ pauza: true }); window.__stoi = true; ok(); })); await h.runFrames(2); const t = h.tor.stan(); return { ds: t.s - s0, v: t.v, ped: t.ped, okoS: h.tor.wnetrze().rozklad.oko.s }`);
            await screenshotPng(cdp, join(out, `${nazwa}-${i}.png`)); (raport.serie ??= {})[`${nazwa}-${i}`] = q; console.log(`${nazwa}-${i}`, `v ${Math.round(q.v)}  oko ${(q.okoS / K).toFixed(3)}  migawka ×${q.ped.migawka.toFixed(2)}  fov +${q.ped.fov.toFixed(1)}  cofnięcie ${Math.round(q.ped.cofniecie)}`);
          } }
        const w = await js(JEDZ_DO(1e12)); await zrzut(`${nr++}-puszczenie`);
        const kon = await js(`const S = h.wnetrze.fiz.torStan, g = h.stats().gracz; return { torS: S?.s, trzyma: S?.trzyma, v: g.v, z: g.z }`); raport.puszczenie = { ...kon, ...w };
        if (w.trzyma || Math.abs(kon.v - 500) > 20) zle('brak puszczenia przy Koronie: ' + JSON.stringify(raport.puszczenie));
        await js("window.__stoi = false; h.ustaw({ pauza: false, klawisze: ['KeyW'] }); return 1"); await sleep(2500);
        await js('window.__stoi = true; h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); await zrzut(`${nr++}-kanal-2s`);
        await js('window.__stoi = false; h.ustaw({ pauza: false }); return 1'); await sleep(5000);
        await js('window.__stoi = true; h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); await zrzut(`${nr++}-kanal-7s`);
        await js('window.__koniecNagrania = true; h.ustaw({ pauza: false, klawisze: [] }); return 1');
        raport.przejazdS = (Date.now() - tJ) / 1000;
        const klatki = await js('return window.__klatki'), moduly = await js('return window.__moduly');
        const odc = [158, ...ODCINKI_TORU.map((q) => q[0]), 1005];      // 158 — wyrzutnia w kanale miasta A; skrajnia oka obowiązuje dopiero za Bramą
        for (let i = 0; i < odc.length - 1; i++) {
          const q = klatki.filter((k) => k[9] && k[2] / K >= odc[i] && k[2] / K < odc[i + 1]); if (!q.length) continue;
          const gpu = q.map((k) => k[10]).filter((x) => x >= 0), nr = klatki.map((k, j) => (q.includes(k) ? j : -1)).filter((j) => j >= 0);
          const cz = moduly.nazwy.map((nazwa, m) => [nazwa, med(nr.map((j) => moduly.lista[j][m]))]).sort((a, b) => b[1] - a[1]).slice(0, 4); (raport.moduly ??= {})[`${odc[i]}-${odc[i + 1]}`] = cz;
          raport.odcinki[`${odc[i]}-${odc[i + 1]}`] = { klatek: q.length, klatkaMs: med(q.map((k) => k[0])), p95: med(q.map((k) => k[0]), .95), najdluzsza: med(q.map((k) => k[0]), 1), cpuMs: med(q.map((k) => k[1])), kartaMs: med(gpu), kartaP95: med(gpu, .95), trojkaty: Math.max(...q.map((k) => k[7])), rysunkiToru: Math.max(...q.map((k) => k[8])), okoNad: [Math.round(Math.min(...q.map((k) => k[4]))), Math.round(Math.max(...q.map((k) => k[4])))], okoBok: Math.round(Math.max(...q.map((k) => Math.abs(k[5])))) };
        }
        // najdłuższe klatki z miejscem i winnym: przęsło, czas klatki, praca procesora, najdroższy moduł
        raport.zaciecia = klatki.map((k, j) => ({ k, j })).filter((q) => q.k[0] > 25).sort((a, b) => b.k[0] - a.k[0]).slice(0, 12).map(({ k, j }) => { const m = moduly.lista[j], i = m.indexOf(Math.max(...m)); return { przeslo: +(k[2] / K).toFixed(1), v: Math.round(k[3]), ms: +k[0].toFixed(1), cpuMs: +k[1].toFixed(1), modul: moduly.nazwy[i], modulMs: +m[i].toFixed(1), klatka: j }; }); if (raport.zaciecia.length) console.table(raport.zaciecia);
        console.table(raport.odcinki); for (const [k, v] of Object.entries(raport.moduly)) console.log(k, v.map((x) => x.join(' ')).join(', '));
        const J = klatki.filter((k) => k[9] && k[2] / K > 162), nad = Math.max(...J.map((k) => k[4])), dol = Math.min(...J.map((k) => k[4])), bok = Math.max(...J.map((k) => Math.abs(k[5])));
        raport.oko = { nad, dol, bok }; if (nad > 700 || dol < (args.okret === 'jacht-tn' ? -330 : 0) || bok > 400) zle(`oko poza skrajnią: nad osią ${dol.toFixed(0)}…${nad.toFixed(0)}, w bok ${bok.toFixed(0)}`);
        for (const [k, q] of Object.entries(raport.kadry)) if (TUNEL.has(k.replace(/^\d+-/, '')) && (q.jasnosc.srednia < .16 || q.jasnosc.ciemne > .3)) zle(`${k}: ciemny kadr ${JSON.stringify(q.jasnosc)}`);
      }
      if (SCENY.includes('wstecz')) args.miejsca = [args.miejsca, WSTECZ].filter(Boolean).join(',');
      if (args.miejsca) { await js('window.__stoi = false; h.ustaw({ pauza: false, klawisze: [] }); return 1'); await naPostoju(args.miejsca); await js('await h.tor.przestaw(); await h.runFrames(12); return 1'); }
      if (SCENY.includes('f9') || SCENY.includes('alt')) {
        await js("h.ustaw({ pauza: false }); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F9' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'F9' })); await h.runFrames(40); return 1"); await sleep(1500);
        const w = await js('await h.runFrames(4); return h.tor.stan()'); raport.f9 = { stan: w.stan, s: w.s }; await zrzut('30-f9');
        if (w.stan !== 'czeka' || Math.abs(w.s - T.sStart) > 1) zle('F9 nie wraca na platformę: ' + JSON.stringify(raport.f9));
      }
      if (SCENY.includes('alt')) {
        await js(`await h.tor.jedz(); h.ustaw({ pauza: false }); return 1`); await js(JEDZ_DO(236 * K)); await js('window.__stoi = false; h.ustaw({ pauza: false }); return 1');
        const kl = (c, typ) => `window.dispatchEvent(new KeyboardEvent('${typ}', { code: '${c}' }));`, kan = "document.getElementById('gl')";
        const a = await js(`const c0 = h.stats().kamera; ${kl('AltLeft', 'keydown')} ${kl('AltLeft', 'keyup')} await h.runFrames(2); const c1 = h.stats().kamera; return { przed: [c0.az, c0.kat, c0.tryb], po: [c1.az, c1.kat, c1.tryb] }`); raport.alt = a; console.log('alt', JSON.stringify(a));
        if (a.po[2] !== 'wolna' || Math.abs(a.po[0] - a.przed[0]) > .3 || Math.abs(a.po[1] - a.przed[1]) > .5) zle('Alt skacze kadrem: ' + JSON.stringify(a));
        await js(`const e = (t, x, y) => ${kan}.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, button: 2, buttons: 2, pointerId: 1, bubbles: true })); ${kan}.setPointerCapture = () => {}; e('pointerdown', 900, 500); for (let i = 1; i <= 12; i++) { e('pointermove', 900 + i * 22, 500 + i * 6); await h.runFrames(1); } e('pointerup', 1164, 572); await h.runFrames(50); return 1`); await zrzut('31-alt-obrot');
        await js(`${kan}.dispatchEvent(new WheelEvent('wheel', { deltaY: -900, bubbles: true, cancelable: true })); await h.runFrames(60); return 1`); await zrzut('32-alt-kolko');
        await js(`${kl('AltLeft', 'keydown')} ${kl('AltLeft', 'keyup')} await h.runFrames(4); return 1`); await sleep(1500); await zrzut('33-alt-powrot');
      }
    }
  }
  const s = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, uwagi: s.uwagi }'); Object.assign(raport, { bledy: s.bledy, sync: s.sync });
  if (s.sync) zle(`pipeline'y w biegu: ${s.sync} ${JSON.stringify(s.nazwy)}`);
  for (const b of s.bledy) zle('błąd strony: ' + String(b).slice(0, 400));
} catch (e) { zle(String(e?.stack || e).slice(0, 2000)); try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* bez obrazu */ } }
for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 400));
writeFileSync(join(out, `raport${BEZ ? '-bez' : args.postoj ? '-postoj' : ''}.json`), JSON.stringify(raport, null, 1));
await zamknij();
console.log(kod ? 'BŁĄD' : 'OK', out);
process.exit(kod);
