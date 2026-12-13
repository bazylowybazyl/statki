// Zrzuty i pomiary NOWEJ GRY 3D (`gra.html`, krok 1 planu `docs/PLAN-nowa-gra-3d.md`, reguła `gra-3d`).
// Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU, bez dźwięku.
//
//   node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,kamera,wolna,taran,ostrzal,wysokosc,zoom,jedenSwiat,szkielet,pomiar,demo]
//
// Sceny: start (kamera zablokowana przy Ziemi z ringiem), wolna (wolna kamera), taran (okręt wgryziony w kukłę), ostrzal
// (kukła po ostrzale), wysokosc (gracz nad kukłą — zasłanianie; także z boku wolną kamerą), zoom (daleko / blisko),
// kamera (JEDNA kamera perspektywy: stuknięcie Alt prawdziwym klawiszem — zablokowana → wolna bez skoku pikseli, obrót,
// Alt — zrzut w trakcie powrotu i po nim, poza po powrocie = poza przed), jedenSwiat (jeden świat 3D: Atlas przed Ziemią, za kulą Ziemi, nad biegunem na z = R + 500 — w kamerze 40° i wolnej, widoczność
// liczona z różnicy pikseli kadru z graczem i bez w prostokącie jego rzutu; pozycje i skale ciał w obu kamerach i po
// wielokrotnym Alt), szkielet (Atlas i każda kukła z bliska: z góry i z boku, w obu kamerach — przebicia belek przez płyty),
// pomiar (klatki strony i krok fizyki workera: 3 s lotu z ciągiem w górę, potem 2 s serii lekkiej broni w frachtowiec), demo (dema/statki-szkielet.html — czy
// działa jak przed przeniesieniem fizyki: błędy, uwagi, cztery modele, pipeline'y).
// Krok 4 (interfejs, reguła `interfejs-gry`): kokpit (kokpit przy starcie + wycinek kopuły), radar (trzy kukły na tarczy
// w kopule, zasięg 10 km, i po N-UP), skan (impuls X: przed / w trakcie / po, liczba wykrytych), namiar (cel 400 j. wyżej
// niż gracz: kamera zablokowana i wolna — karta celu, pierścień przy celu; px znacznika = rzut celu; celownik w punkcie
// celowania kroku 3 — bez haka `walka.punktCelowania` go nie ma, z hakiem zastępczym narzędzia: px celownika = rzut punktu),
// krawedz (cel poza kadrem — grot przy krawędzi w obu stanach kamery), kokpitPomiar (czas klatki z kokpitem i bez), czujka
// (czujka niewpięta: PPM w stanie zablokowanym nic nie robi — kamera stoi, obraz czujki nie jest w grafie strony).
// Domyślny zestaw scen bez scen kroku 4 (dodaj: --sceny kokpit,radar,skan,namiar,krawedz,czujka,kokpitPomiar).
// Wynik: <out>/*.png, <out>/raport.json (katalog czyszczony z *.png i raportu na starcie; `scenyPrzebiegu`, ścieżki z --out). Kod wyjścia 1: błąd strony / konsoli, pipeline skompilowany w klatce po starcie.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/gra');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const sceny = String(args.sceny || 'start,kamera,wolna,taran,ostrzal,wysokosc,zoom,jedenSwiat,szkielet,pomiar,demo').split(',');
mkdirSync(out, { recursive: true });
// katalog z JEDNEGO przebiegu: stare zrzuty i raport tego katalogu precz (podkatalogi — np. inne rozdzielczości — zostają)
for (const n of readdirSync(out)) if (/\.png$|^raport\.json$/.test(n)) rmSync(join(out, n), { force: true });

const HAK = 'window.__gra';
// `scenyPrzebiegu` — sceny TEGO przebiegu (raport nie miesza się z wcześniejszymi zrzutami w tym samym katalogu)
const raport = { czas: new Date().toISOString(), rozm: [W, H], out: relative(repo, out).replace(/\\/g, '/'), scenyPrzebiegu: sceny.slice(), sceny: {}, bledyKonsoli: [], zrzuty: [] };
let kod = 0;
const { server, base } = await startVite(5560 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${nazwa}.png`); };
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const IF = `${HAK}.interfejs`;
/** Wycinek ostatniego zrzutu (prostokąt px) → osobny plik (kopuła kokpitu, okolica celu). */
const wycinek = (nazwaZrodla, nazwa, x0, y0, w, h) => {
  const a = readPng(join(out, `${nazwaZrodla}.png`));
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); w = Math.min(a.width - x0, Math.round(w)); h = Math.min(a.height - y0, Math.round(h));
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(a.data.subarray(((y0 + y) * a.width + x0) * 4, ((y0 + y) * a.width + x0 + w) * 4), y * w * 4);
  const f = join(out, `${nazwa}.png`); writePng(f, { width: w, height: h, data: d }); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  wycinek ${nazwa}.png`);
};
/** Gracz w miejscu względem kukły `klucz` (fizyka: dx, dy, dz), kurs na północ, bez prędkości. */
const graczPrzy = async (klucz, dx, dy, dz) => {
  const f = (await json(`${HAK}.stats()`)).fizyka;
  const k = f.kukly.find((x) => x.model === klucz);
  await json(`${HAK}.ustawGracza('-', ${k.pozycja[0] + dx}, ${k.pozycja[1] + dy}, ${k.pozycja[2] + dz})`);
  return k.pozycja;
};
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };

/** Stuknięcie Alt prawdziwym zdarzeniem klawiatury (CDP) — ścieżka gry: `utworzStukniecia` (przełącza przy puszczeniu). */
async function alt() {
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 0 });
}
const roznicaPikseli = (a, b, r = null, prog = 20) => {
  let n = 0, w = 0;
  const x0 = r ? Math.max(0, Math.floor(r.x0)) : 0, x1 = r ? Math.min(a.width - 1, Math.ceil(r.x1)) : a.width - 1;
  const y0 = r ? Math.max(0, Math.floor(r.y0)) : 0, y1 = r ? Math.min(a.height - 1, Math.ceil(r.y1)) : a.height - 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = (y * a.width + x) * 4; w++;
    if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > prog) n++;
  }
  return { pikseleRoznicy: n, pikseleProstokata: w };
};

async function gotowosc(hak, limit = 180000) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${hak}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > limit) throw new Error(`strona nie wstała w ${limit / 1000} s`);
    await sleep(500);
  }
}

try {
  if (sceny.some((s) => s !== 'demo')) {
    await cdp.send('Page.navigate', { url: `${base}/gra.html` });
    raport.gotowoscMs = await gotowosc(HAK);
    const s0 = await json(`${HAK}.stats()`);
    raport.start = s0;
    console.log(`gra gotowa w ${raport.gotowoscMs} ms; czasy ${JSON.stringify(s0.czasy)}; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}`);

    for (const sc of sceny) {
      if (sc === 'start') {
        await czekaj(1500);
        await zrzut('01-kamera40-ziemia-ring');
        raport.sceny.start = await json(`${HAK}.stats()`);
      } else if (sc === 'kamera') {
        // JEDNA kamera: zablokowana → (Alt) wolna bez skoku → obrót → (Alt) płynny powrót do tej samej pozy
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(300);
        const k0 = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01b-kamera-zablokowana');
        await alt(); await czekaj(300);
        const k1 = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01c-kamera-wolna-po-alt');
        const dSkok = roznicaPikseli(readPng(join(out, '01b-kamera-zablokowana.png')), readPng(join(out, '01c-kamera-wolna-po-alt.png')), { x0: 0, y0: 0, x1: W - 1, y1: H - 140 });
        const skokPozy = Math.hypot(k1.pozycja[0] - k0.pozycja[0], k1.pozycja[1] - k0.pozycja[1], k1.pozycja[2] - k0.pozycja[2]);
        await json(`${HAK}.kamera({ az: 55, kat: 70 })`); await czekaj(400);
        await zrzut('01d-kamera-wolna-obrot');
        await alt(); await czekaj(220);
        const kM = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01e-kamera-powrot-w-trakcie');
        await czekaj(900);
        const k2 = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01f-kamera-po-powrocie');
        const roznicaPowrotu = Math.hypot(k2.pozycja[0] - k0.pozycja[0], k2.pozycja[1] - k0.pozycja[1], k2.pozycja[2] - k0.pozycja[2]);
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.kamera = { start: k0, poAlt: k1, wTrakcie: kM, poPowrocie: k2, skokPozyPoAlt: skokPozy, pikseleSkokuPoAlt: dSkok, roznicaPozyPoPowrocie: roznicaPowrotu };
        const ok = k0.stan === 'zablokowana' && k1.stan === 'wolna' && skokPozy < 1e-6 && kM.stan === 'powrot' && k2.stan === 'zablokowana' && roznicaPowrotu < 1e-3;
        if (!ok) { console.log(`KAMERA: ${JSON.stringify({ k0: k0.stan, k1: k1.stan, skokPozy, kM: kM.stan, k2: k2.stan, roznicaPowrotu })}`); kod = 1; }
        console.log(`kamera: start ${k0.stan}, po Alt ${k1.stan} (skok pozy ${skokPozy.toExponential(1)} j., pikseli zmienionych ${dSkok.pikseleRoznicy}), w trakcie ${kM.stan}, po powrocie ${k2.stan} (różnica pozy ${roznicaPowrotu.toExponential(1)} j.); near ${k0.near} / far ${k0.far}`);
      } else if (sc === 'wolna') {
        // ku Ziemi (start leży po stronie Słońca — Ziemia na południowym wschodzie): okręty, ring i planeta w jednym kadrze
        await json(`${HAK}.kamera({ tryb: 'wolna', az: -160, kat: 70, zoom: 0.14 })`);
        await czekaj(800);
        await zrzut('02-wolna-kamera');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 70, kat: 80, zoom: 0.25 })`);
        await czekaj(600);
        await zrzut('02b-wolna-kamera-z-boku');
        await json(`${HAK}.kamera({ tryb: 'zablokowana' })`);
        raport.sceny.wolna = (await json(`${HAK}.stats()`)).kamera;
      } else if (sc === 'taran') {
        await json(`${HAK}.reset()`); await czekaj(400);
        raport.sceny.taranWynik = await json(`${HAK}.taran(300, 'prawa')`);
        await czekaj(700);
        await zrzut('03-taran-w-toku');
        await czekaj(1500);
        await zrzut('03b-taran-po');
        const st = await json(`${HAK}.stats()`);
        raport.sceny.taran = { kukly: st.fizyka.kukly, gracz: st.fizyka.gracz, krokMaxMs: st.fizyka.krokMaxMs };
      } else if (sc === 'ostrzal') {
        await json(`${HAK}.reset()`); await czekaj(400);
        const strzaly = [];
        for (const [b, dx, dy] of [['ciezka', 0, 0], ['ciezka', 120, 20], ['rakieta', -150, 0], ['ciezka', 260, -30], ['rakieta', 60, 40]]) {
          strzaly.push(await json(`${HAK}.strzal('${b}', { cel: 'bellator', dx: ${dx}, dy: ${dy}, kierunek: [0.15, 0.55, -0.82] })`));
          await klatki(6);
        }
        for (let i = 0; i < 12; i++) { strzaly.push(await json(`${HAK}.strzal('lekka', { cel: 'frachtowiec', dx: ${-200 + i * 35}, dy: 0, kierunek: [0, 0.6, -0.8] })`)); await klatki(2); }
        await czekaj(2500);
        await zrzut('04-kukly-po-ostrzale');
        // z bliska: wolna kamera nad pierwszą kukłą (cel kamery przesunięty od gracza do kukły)
        const g0 = (await json(`${HAK}.stats()`)).fizyka;
        const bp = g0.kukly[0].pozycja, gp = g0.gracz.pozycja;
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 15, kat: 50, zoom: 0.6, przes: [${bp[0] - gp[0]}, ${bp[1] - gp[1]}, ${bp[2] - gp[2]}] })`);
        await czekaj(500);
        await zrzut('04b-bellator-po-ostrzale-z-bliska');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`);
        raport.sceny.ostrzal = { strzaly, kukly: (await json(`${HAK}.stats()`)).fizyka.kukly };
      } else if (sc === 'wysokosc') {
        await json(`${HAK}.reset()`); await czekaj(400);
        raport.sceny.wysokoscTaran = await json(`${HAK}.taran(40, 'gora')`);
        await czekaj(300);
        const st = await json(`${HAK}.stats()`);
        await json(`${HAK}.kamera({ zoom: 0.4 })`); await czekaj(200);
        await zrzut('05-gracz-nad-kukla');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 84, zoom: 0.3 })`);
        await czekaj(500);
        await zrzut('05b-gracz-nad-kukla-z-boku');
        await json(`${HAK}.kamera({ tryb: 'zablokowana' })`);
        raport.sceny.wysokosc = { gracz: st.gracz, kukly: st.fizyka.kukly.map((k) => ({ model: k.model, pozycja: k.pozycja })) };
      } else if (sc === 'zoom') {
        await json(`${HAK}.reset()`); await czekaj(300);
        // migotanie głębi: w pauzie zoom × 1,002 między dwoma zrzutami — piksele okrętu, które się zmieniły (z-fighting
        // płyt i belek przełącza całe płaty; zwykła zmiana skali — tylko brzegi)
        await json(`${HAK}.ustaw({ pauza: true })`);
        const migotanie = {};
        for (const [nazwa, z] of [['daleko', 0.02], ['srednio', 0.19], ['blisko', 1.6]]) {
          await json(`${HAK}.kamera({ zoom: ${z} })`); await czekaj(400);
          await zrzut(`06-zoom-${nazwa}`);
          const r = await json(`${HAK}.rzutGracza()`), kk = (await json(`${HAK}.stats()`)).kamera;
          await json(`${HAK}.kamera({ zoom: ${z * 1.002} })`); await czekaj(300);
          const fB = join(out, '_zoom-b.png'); await screenshotPng(cdp, fB);
          const d = roznicaPikseli(readPng(join(out, `06-zoom-${nazwa}.png`)), readPng(fB), r, 40);
          rmSync(fB, { force: true });
          migotanie[nazwa] = { zoom: z, odleglosc: kk.odleglosc, near: kk.near, far: kk.far, rozdzielczoscGlebiPrzyOkrecie: +((kk.odleglosc ** 2) / (kk.near * 2 ** 24)).toExponential(2), ...d, ulamek: +(d.pikseleRoznicy / Math.max(1, d.pikseleProstokata)).toFixed(4) };
        }
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.zoom = { migotanie };
        console.log(`głębia: ${Object.entries(migotanie).map(([n, m]) => `${n} d ${Math.round(m.odleglosc)} near ${m.near} far ${m.far} krok ${m.rozdzielczoscGlebiPrzyOkrecie} j., zmiana px okrętu ${(m.ulamek * 100).toFixed(2)}%`).join('; ')}`);
        await json(`${HAK}.kamera({ zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(300);
      } else if (sc === 'jedenSwiat') {
        // JEDEN ŚWIAT 3D: te same pozycje ciał w obu kamerach, prawdziwe przesłanianie przez kulę Ziemi (obie kamery)
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`);
        const kule = await json(`${HAK}.kule()`), Z = kule.find((k) => k.id === 'earth'), R = Z.R;
        const miejsca = [
          { nazwa: 'przed', dx: 0, dy: -(R + 9000), z: 0, widoczny: true },
          { nazwa: 'za', dx: 0, dy: R + 3000, z: 0, widoczny: false },
          { nazwa: 'biegun', dx: 0, dy: 0, z: R + 500, widoczny: true }
        ];
        // kamera 40° (rzut równoległy) i wolna z tego samego kierunku (azymut 0, 40° od pionu) z daleka (oko za kulą)
        // jedna kamera perspektywy z daleka (oko poza kulą Ziemi): zablokowana (z południa, 40°) i wolna z innego kierunku
        const kamery = [{ nazwa: 'zablokowana', o: { tryb: 'zablokowana', zoom: 0.008 } }, { nazwa: 'wolna', o: { tryb: 'wolna', az: 20, kat: 50, zoom: 0.008 } }];
        const wyniki = [];
        const roznica = (a, b, r) => {
          let n = 0, w = 0;
          const x0 = Math.max(0, Math.floor(r.x0)), x1 = Math.min(a.width - 1, Math.ceil(r.x1)), y0 = Math.max(0, Math.floor(r.y0)), y1 = Math.min(a.height - 1, Math.ceil(r.y1));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const i = (y * a.width + x) * 4; w++;
            if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 20) n++;
          }
          return { pikseleRoznicy: n, pikseleProstokata: w };
        };
        const pozycjeA = {};
        for (const m of miejsca) {
          await json(`${HAK}.ustawGracza('earth', ${m.dx}, ${m.dy}, ${m.z}, ${Math.PI / 2})`);
          for (const k of kamery) {
            await json(`${HAK}.kamera(${JSON.stringify(k.o)})`);
            await czekaj(600);
            const plikA = `08-jeden-swiat-${m.nazwa}-${k.nazwa}`;
            await zrzut(plikA);
            const rzut = await json(`${HAK}.rzutGracza()`);
            await json(`${HAK}.pokazGracza(false)`); await czekaj(300);
            const fB = join(out, `_bez-gracza.png`); await screenshotPng(cdp, fB);
            await json(`${HAK}.pokazGracza(true)`); await czekaj(200);
            const d = roznica(readPng(join(out, `${plikA}.png`)), readPng(fB), rzut);
            rmSync(fB, { force: true });
            const widoczny = d.pikseleRoznicy >= Math.max(12, 0.01 * d.pikseleProstokata);
            const st = await json(`${HAK}.stats()`);
            wyniki.push({ miejsce: m.nazwa, kamera: k.nazwa, oczekiwany: m.widoczny, widoczny, ...d, rzut, gracz: st.gracz?.pozycja, wlot: st.wlot });
            if (widoczny !== m.widoczny) { console.log(`JEDEN ŚWIAT: ${m.nazwa} / ${k.nazwa} — widoczny ${widoczny}, oczekiwany ${m.widoczny} (${d.pikseleRoznicy} px różnicy)`); kod = 1; }
            pozycjeA[k.nazwa] = await json(`${HAK}.pozycjeCial()`);
          }
          // pozycje i skale ciał: te same w obu kamerach
          const a = pozycjeA.zablokowana, b = pozycjeA.wolna;
          for (let i = 0; i < a.length; i++) {
            const pa = a[i], pb = b[i];     // ta sama lista ciał (kolejność `window._entities`)
            if (!pb || Math.abs(pa.x - pb.x) > 1e-6 || Math.abs(pa.y - pb.y) > 1e-6 || Math.abs(pa.z - pb.z) > 1e-6 || Math.abs(pa.s - pb.s) > 1e-6 * Math.max(1, pa.s)) {
              console.log(`JEDEN ŚWIAT: ciało ${pa.id} różni się między kamerami ${JSON.stringify(pa)} ↔ ${JSON.stringify(pb)}`); kod = 1;
            }
          }
        }
        // wielokrotny Alt (przełącznik kamery) nie rusza świata: ciała i gracz te same
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(300);
        const przed = { ciala: await json(`${HAK}.pozycjeCial()`), gracz: (await json(`${HAK}.stats()`)).gracz.pozycja };
        for (let i = 0; i < 7; i++) { await alt(); await czekaj(120); }
        await alt(); await czekaj(900);
        const po = { ciala: await json(`${HAK}.pozycjeCial()`), gracz: (await json(`${HAK}.stats()`)).gracz.pozycja };
        const altStaly = JSON.stringify(przed) === JSON.stringify(po);
        if (!altStaly) { console.log('JEDEN ŚWIAT: Alt zmienił pozycje świata'); kod = 1; }
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.jedenSwiat = { R, wyniki, altStaly, ciala: pozycjeA.zablokowana };
        console.log(`jeden świat: ${wyniki.map((w) => `${w.miejsce}/${w.kamera}: ${w.widoczny ? 'widoczny' : 'zasłonięty'} (${w.pikseleRoznicy} px)`).join('; ')}; Alt bez zmian ${altStaly}`);
      } else if (sc === 'szkielet') {
        // Atlas i każda kukła z bliska (z góry i z boku, obie kamery): czy bryły belek przebijają poszycie (obraz = fizyka)
        await json(`${HAK}.reset()`); await czekaj(400);
        const st0 = (await json(`${HAK}.stats()`)).fizyka;
        const okr = [{ m: 'atlas', p: st0.gracz.pozycja, zoom: 0.55 }, ...st0.kukly.map((k) => ({ m: k.model, p: k.pozycja, zoom: 1.1 }))];
        const gp = st0.gracz.pozycja;
        for (const o of okr) {
          const przes = [o.p[0] - gp[0], o.p[1] - gp[1], o.p[2] - gp[2]];
          for (const [nazwa, kam] of [['gora', { tryb: 'wolna', az: 0, kat: 5, zoom: o.zoom }], ['bok', { tryb: 'wolna', az: 90, kat: 82, zoom: o.zoom }], ['40', { tryb: 'wolna', az: 0, kat: 40, zoom: o.zoom }]]) {
            await json(`${HAK}.kamera(${JSON.stringify({ ...kam, przes })})`); await czekaj(400);
            await zrzut(`10-szkielet-${o.m}-${nazwa}`);
          }
        }
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(200);
        raport.sceny.szkielet = { okrety: okr.map((o) => o.m), szkielet: (await json(`${HAK}.stats()`)).fizyka.szkielet, okrety3: (await json(`${HAK}.stats()`)).fizyka.okretySzkielet };
      } else if (sc === 'kokpit') {
        // KROK 4: kokpit przy starcie (kopuła z radarem, łuki SZKIELET / PŁYTY, prędkość, wysokość, linia kursu)
        await json(`${HAK}.reset()`); await czekaj(1200);
        await zrzut('11-kokpit-start');
        wycinek('11-kokpit-start', '11b-kokpit-kopula', W / 2 - 0.36 * H, H - 0.42 * H, 0.72 * H, 0.42 * H);
        raport.sceny.kokpit = await json(`${IF}.stan()`);
        if (!raport.sceny.kokpit?.kokpit?.widoczny) { console.log('KOKPIT: niewidoczny'); kod = 1; }
      } else if (sc === 'radar') {
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${IF}.zasiegRadaru(5000)`);
        await czekaj(3200);     // dwa obroty anteny (2,4 s) — ślady dojrzewają
        await zrzut('12-radar-trzy-kukly');
        wycinek('12-radar-trzy-kukly', '12b-radar-kopula', W / 2 - 0.36 * H, H - 0.42 * H, 0.72 * H, 0.42 * H);
        const st = await json(`${IF}.stan()`);
        raport.sceny.radar = st.radar;
        console.log(`radar: ${JSON.stringify(st.radar)}`);
        if (!st.radar || st.radar.slady < 3) { console.log('RADAR: mniej niż trzy ślady'); kod = 1; }
        await json(`${IF}.zasiegRadaru(20000)`);
      } else if (sc === 'skan') {
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${HAK}.kamera({ zoom: 0.12 })`); await czekaj(500);
        await zrzut('13a-skan-przed');
        await json(`${IF}.skan()`);
        await czekaj(150);
        await json(`${HAK}.ustaw({ pauza: true })`);     // fala stoi (zegar skanu = czas fizyki)
        await czekaj(200);
        await zrzut('13b-skan-w-trakcie');
        const wTrakcie = await json(`${IF}.stan()`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await czekaj(2600);
        await zrzut('13c-skan-po');
        const po = await json(`${IF}.stan()`);
        raport.sceny.skan = { wTrakcie: wTrakcie.skaner, po: po.skaner };
        console.log(`skan: w trakcie ${wTrakcie.skaner.wykryte.length}, po ${po.skaner.wykryte.length} (${po.skaner.wykryte.map((w) => w.klucz).join(', ')})`);
        if (po.skaner.wykryte.length !== 3) { console.log('SKAN: nie wykrył trzech kukieł'); kod = 1; }
        await json(`${HAK}.kamera({ zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'namiar') {
        // cel (Bellator) 400 j. WYŻEJ niż gracz: gracz 2200 j. na południe od niego i 400 j. niżej, pauza (poza stoi)
        await json(`${HAK}.reset()`); await czekaj(400);
        const pb = await graczPrzy('bellator', -300, -1500, -400);
        await czekaj(400);
        await json(`${HAK}.ustaw({ pauza: true })`);
        await json(`${IF}.namierz('bellator')`);
        const wyniki = [];
        // celownik: bez haka kroku 3 — brak; hak zastępczy narzędzia (punkt celowania = punkt sceny 300 j. nad dziobem
        // celu) — celownik w rzucie tego punktu
        const walkaMa = await json(`!!(${HAK}.walka && ${HAK}.walka.punktCelowania)`);
        await json(`${IF}.mysz(${Math.round(W * 0.62)}, ${Math.round(H * 0.38)})`); await czekaj(150);
        const bezHaka = walkaMa ? null : (await json(`${IF}.stan()`)).nakladka.celownik;
        if (bezHaka) { console.log('CELOWNIK: rysuje się bez haka kroku 3'); kod = 1; }
        const zastepczy = !walkaMa;
        if (zastepczy) {
          await json(`(() => { const g = ${HAK}, w = g.wnetrze, b = w.fiz.okrety.find((o) => o.d.klucz === 'bellator').model.bodies[0];
            g.walka = Object.assign(g.walka || {}, { punktCelowania: () => ({ scena: [w.u.X + b.pos.x + 300, w.u.Y + b.pos.y, b.pos.z + 300] }) }); return true; })()`);
        }
        for (const [nazwa, kam] of [['zablokowana', { tryb: 'zablokowana', zoom: 0.22 }], ['wolna', { tryb: 'wolna', az: -25, kat: 62, zoom: 0.22 }]]) {
          await json(`${HAK}.kamera(${JSON.stringify(kam)})`); await czekaj(500);
          const r = await json(`${IF}.rzut('bellator')`);
          await czekaj(150);
          await zrzut(`14-namiar-cel-wyzej-${nazwa}`);
          const st = await json(`${IF}.stan()`);
          const c = st.nakladka.celPx;
          const zgodny = !!c && Math.abs(c.x - r.x) < 0.5 && Math.abs(c.y - r.y) < 0.5;
          // celownik = rzut punktu celowania kamerą tej klatki (`rzutNaEkran`)
          const rp = await json(`(() => { const p = ${HAK}.walka.punktCelowania(); const c = ${HAK}.kameraKlatki(); const v = [p.scena[0] - c.position.x, p.scena[1] - c.position.y, p.scena[2] - c.position.z];
            const g = v[0] * c.przod[0] + v[1] * c.przod[1] + v[2] * c.przod[2], t = Math.tan(c.fov * Math.PI / 360);
            return { x: c.viewW / 2 + (v[0] * c.prawo[0] + v[1] * c.prawo[1] + v[2] * c.prawo[2]) / (g * t * c.aspect) * c.viewW / 2, y: c.viewH / 2 - (v[0] * c.gora[0] + v[1] * c.gora[1] + v[2] * c.gora[2]) / (g * t) * c.viewH / 2 }; })()`);
          const cp = st.nakladka.celownikPx;
          const celownikZgodny = !!st.nakladka.celownik && !!cp && Math.abs(cp.x - rp.x) < 0.5 && Math.abs(cp.y - rp.y) < 0.5;
          if (!celownikZgodny) { console.log(`CELOWNIK ${nazwa}: ${JSON.stringify(cp)} ≠ rzut punktu ${JSON.stringify(rp)}`); kod = 1; }
          wyniki.push({ kamera: nazwa, stan: st.kamera, rzutCelu: r, znacznik: c, zgodny, celownik: cp, rzutPunktu: rp, celownikZgodny, cel: st.namiar.cel, dz: st.okrety.find((o) => o.klucz === 'bellator').z - st.gracz.z });
          if (c && !c.krawedz) wycinek(`14-namiar-cel-wyzej-${nazwa}`, `14b-namiar-${nazwa}-przy-celu`, c.x - 240, c.y - 200, 480, 400);
          if (!zgodny) { console.log(`NAMIAR ${nazwa}: znacznik ${JSON.stringify(c)} ≠ rzut celu ${JSON.stringify(r)}`); kod = 1; }
        }
        if (zastepczy) await json(`(() => { delete ${HAK}.walka.punktCelowania; return true; })()`);
        raport.sceny.namiar = { bellator: pb, wyniki, celownikBezHaka: bezHaka, hakZastepczy: zastepczy };
        console.log(`namiar: ${wyniki.map((w) => `${w.kamera}: Δz ${Math.round(w.dz)}, znacznik ${w.zgodny ? '= rzut celu' : 'ROZJAZD'}, celownik ${w.celownikZgodny ? '= rzut punktu' : 'ROZJAZD'}`).join('; ')}; bez haka kroku 3 celownik: ${bezHaka === null ? 'hak jest' : bezHaka ? 'JEST (błąd)' : 'brak'}`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
      } else if (sc === 'krawedz') {
        // cel poza kadrem: blisko gracza (zoom 1,2), namiar na Iron Skull (kilka km dalej) — grot celu przy krawędzi,
        // a w wolnej kamerze — cel za kamerą (grot odwrócony)
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${IF}.namierz('iron-skull')`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 1.2 })`); await czekaj(500);
        await zrzut('15-cel-poza-kadrem-zablokowana');
        const st40 = await json(`${IF}.stan()`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 180, kat: 70, zoom: 0.5 })`); await czekaj(600);
        await zrzut('15b-cel-poza-kadrem-wolna');
        const stW = await json(`${IF}.stan()`);
        raport.sceny.krawedz = { zablokowana: st40.nakladka, wolna: stW.nakladka, cel: st40.namiar.cel };
        if (!st40.nakladka.celPx?.krawedz || !stW.nakladka.celPx?.krawedz) { console.log(`KRAWĘDŹ: brak grota (${JSON.stringify(st40.nakladka.celPx)} / ${JSON.stringify(stW.nakladka.celPx)})`); kod = 1; }
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        await json(`${IF}.namierz(null)`);
      } else if (sc === 'czujka') {
        // czujka niewpięta (obraz tylko pod kamerę ortho): PPM trzymany w stanie zablokowanym nic nie robi — kamera stoi
        // w pozie zablokowanej, bez błędów; moduł obrazu czujki nie jest w grafie strony (bez wpisów rozgrzewki i kroku)
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.08 })`); await czekaj(300);
        const k0 = await json(`${HAK}.kameraKlatki()`);
        await json(`${IF}.mysz(${Math.round(W * 0.5)}, ${Math.round(H * 0.15)})`);
        await json(`${IF}.ppm(true)`); await czekaj(1200);
        await zrzut('16-ppm-zablokowana');
        const k1 = await json(`${HAK}.kameraKlatki()`);
        const st = await json(`${IF}.stan()`);
        await json(`${IF}.ppm(false)`);
        const moduly = await json(`performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /czujniki3D|czujkaView|kontaktyTSL/.test(n))`);
        const kroki = await json(`(${HAK}.wnetrze.Core3D._fxSteps || ${HAK}.wnetrze.Core3D.fx?.steps || []).map((s) => s.name).filter((n) => /czujnik/.test(n))`);
        const ruch = Math.abs(k1.position.x - k0.position.x) + Math.abs(k1.position.y - k0.position.y) + Math.abs(k1.position.z - k0.position.z);
        raport.sceny.czujka = { stan: st.kamera, ruchKamery: ruch, modulyCzujki: moduly, krokiCzujki: kroki };
        console.log(`czujka (PPM, zablokowana): stan ${st.kamera}, ruch kamery ${ruch.toFixed(3)}, moduły obrazu czujki ${moduly.length}, kroki ${kroki.length}`);
        if (st.kamera !== 'zablokowana' || ruch > 1e-3 || moduly.length || kroki.length) { console.log('CZUJKA: PPM w stanie zablokowanym coś zmienia albo obraz czujki jest w grafie'); kod = 1; }
      } else if (sc === 'kokpitPomiar') {
        // czas klatki CPU z kokpitem i bez (te same 3 s stania przy kukłach, po kolei)
        await json(`${HAK}.reset()`); await czekaj(500);
        const mierz = async () => { const P = []; for (let i = 0; i < 12; i++) { await czekaj(250); const s = await json(`${HAK}.stats()`); const ii = await json(`${IF}.stan()`); P.push({ cpuMs: s.klatka.cpuMs, fps: s.klatka.fps, ...ii.pomiar }); } return P; };
        const sr = (P, k) => +(P.reduce((a, p) => a + (p[k] || 0), 0) / P.length).toFixed(3);
        const z = await mierz();
        await json(`${IF}.kokpit(false)`);
        const bez = await mierz();
        await json(`${IF}.kokpit(true)`);
        raport.sceny.kokpitPomiar = { z: { cpuMs: sr(z, 'cpuMs'), fps: sr(z, 'fps'), kokpitMs: sr(z, 'kokpitMs'), radarMs: sr(z, 'radarMs'), nakladkaMs: sr(z, 'nakladkaMs'), encjeMs: sr(z, 'encjeMs') },
          bez: { cpuMs: sr(bez, 'cpuMs'), fps: sr(bez, 'fps') } };
        console.log(`kokpit pomiar: ${JSON.stringify(raport.sceny.kokpitPomiar)}`);
      } else if (sc === 'pomiar') {
        // lot z ciągiem i w górę, potem ostrzał serią — średnie klatki strony i krok workera
        await json(`${HAK}.reset()`); await czekaj(300);
        const probki = [];
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'KeyR'] })`);
        for (let i = 0; i < 12; i++) { await czekaj(250); const s = await json(`${HAK}.stats()`); probki.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs, z: s.gracz?.z, v: s.gracz?.v }); }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await zrzut('07-lot-w-gore');
        // seria lekkiej broni (Tempest) w frachtowiec, 2 s — klatka i krok przy strzałach i odłamkach
        const probkiOgnia = [];
        for (let i = 0; i < 8; i++) {
          for (let k = 0; k < 3; k++) await json(`${HAK}.strzal('lekka', { cel: 'frachtowiec', dx: ${-180} + ${i * 45 + k * 12}, dy: 0, kierunek: [0, 0.6, -0.8] })`);
          await czekaj(250);
          const s = await json(`${HAK}.stats()`);
          probkiOgnia.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs });
        }
        await zrzut('07b-seria-w-frachtowiec');
        const sr = (P, k) => +(P.reduce((a, p) => a + (p[k] || 0), 0) / P.length).toFixed(3);
        const srednio = (P) => ({ fps: sr(P, 'fps'), cpuMs: sr(P, 'cpuMs'), gpuMs: sr(P, 'gpuMs'), krokMs: sr(P, 'krokMs') });
        raport.sceny.pomiar = { probki, probkiOgnia, srednio: srednio(probki), srednioOgien: srednio(probkiOgnia), krokMaxMs: (await json(`${HAK}.stats()`)).fizyka.krokMaxMs };
        console.log(`pomiar: lot ${JSON.stringify(raport.sceny.pomiar.srednio)}; ogień ${JSON.stringify(raport.sceny.pomiar.srednioOgien)}`);
      }
    }
    const sK = await json(`${HAK}.stats()`);
    raport.koniec = { pipelineSync: sK.pipelineSync, pipelineSyncNazwy: sK.pipelineSyncNazwy, bledy: sK.bledy, uwagi: sK.uwagi, klatka: sK.klatka, fizyka: { krokMs: sK.fizyka.krokMs, krokMaxMs: sK.fizyka.krokMaxMs, zdalna: sK.fizyka.zdalna } };
    if (sK.pipelineSync > 0) { console.log(`PIPELINE'Y SYNC: ${sK.pipelineSync} ${JSON.stringify(sK.pipelineSyncNazwy)}`); kod = 1; }
    if (sK.bledy.length) { console.log(`BŁĘDY STRONY: ${JSON.stringify(sK.bledy.slice(0, 8))}`); kod = 1; }
  }
  raport.bledyKonsoli = L.errors();
  if (raport.bledyKonsoli.length) { console.log(`BŁĘDY KONSOLI (${raport.bledyKonsoli.length}): ${raport.bledyKonsoli.slice(0, 8).join('\n')}`); kod = 1; }

  if (sceny.includes('demo')) {
    L.clear();
    await cdp.send('Page.navigate', { url: `${base}/dema/statki-szkielet.html?panel=0` });
    const ms = await gotowosc('window.__szkielet');
    await json('window.__szkielet.runFrames(30)');
    const s = await json('window.__szkielet.stats()');
    await zrzut('09-demo-szkieletu');
    raport.demo = { gotowoscMs: ms, bledy: s.bledy, uwagi: s.uwagi, pipelineSync: s.pipelineSync, modele: Object.keys(s.dane || {}).filter((k) => !['gracz', 'kukly'].includes(k)), watek: s.fizyka.watek, konsola: L.errors() };
    console.log(`demo: ${JSON.stringify(raport.demo)}`);
    if (s.bledy.length || s.uwagi.length || s.pipelineSync || raport.demo.modele.length !== 4 || raport.demo.konsola.length) kod = 1;
  }
} catch (e) {
  console.error(e);
  raport.wyjatek = String(e?.stack || e);
  raport.bledyKonsoli = L.errors();
  try { await zrzut('99-blad'); } catch { /* bez zrzutu */ }
  kod = 1;
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log(`raport: ${join(out, 'raport.json')} — kod ${kod}`);
process.exit(kod);
