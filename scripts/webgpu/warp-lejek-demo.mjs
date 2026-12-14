// Zrzuty i pomiary dema „Warp — lejek ze śladem” (`dema/warp-lejek.html`, etap 1 — decyzja użytkownika 2026-12-14;
// docs/WARP-KILWATER-wdrozenie.md § 11). Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika),
// Chrome headless z WebGPU i --mute-audio (wspolne.mjs), jeden przebieg naraz.
//
//   node scripts/webgpu/warp-lejek-demo.mjs [--out .tmp/warp-lejek] [--rozm 1600x900] [--tryby start,arkusze,pary,ladowanie,szeroko,obrot,zaslanianie,przebieg,gpu]
//
// Tryby:
//  • start — strona wstaje, pierwszy skok (zrzut w locie), błędy, pipeline'y synchroniczne;
//  • arkusze — trzy sceny × trzy pozy kamery (zablokowana / od tyłu / z boku) w tej samej chwili skoku (pauza), lejek
//    (+ tafla tej samej klatki do porównania) → `arkusz-<scena>-*.png` (składa scripts/webgpu/warp-lejek-arkusz.py);
//  • pary — poza zablokowana: tafla / lejek w TEJ SAMEJ klatce (pauza, przełączenie obrazu) w kilku chwilach skoku;
//  • ladowanie — ładowanie i kop (bez zmian, na tafli) z trzech póz; szeroko — zakręt w szerokim kadrze (koniec 'wzor' i
//    'swiat'); obrot — obrót kamery między pozami (seria); wnetrze — kamera w ogonie lejka (ściany tylne);
//  • zaslanianie — wspólna głębia: wolna kamera za Ziemią patrzy przez kulę na lejek (planeta bliżej kamery go zasłania);
//  • przebieg — seria klatek jednego skoku z łukiem (narastanie, zakręt, osiadanie) w pozie zablokowanej i od tyłu;
//  • gpu — koszt GPU w locie: zamrożona klatka (pauza), bez kilwatera / tafla / lejek naprzemiennie (Core3D.gpuFrameMs),
//    5 rund, mediany i rozrzut; koszt = różnica do „bez” tej samej pozy; dwie pozy — zablokowana (z zewnątrz) i kamera
//    9 tys. j. za statkiem, prawie poziomo (w lejku / w obrysie bryły); warianty `--warianty brak,tafla,lejek,bryla`
//    (domyślnie bez / tafla / `--obraz`); odrzucony (kod 3), gdy w trakcie ruszy cudzy harness.
// Wynik: <out>/*.png, <out>/raport.json. Kod wyjścia 1: błąd strony / konsoli albo pipeline skompilowany w klatce.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/warp-lejek');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const tryby = String(args.tryby || 'start,arkusze,pary,zaslanianie,przebieg').split(',');
mkdirSync(out, { recursive: true });
for (const n of readdirSync(out)) if (/\.png$|^raport\.json$/.test(n)) rmSync(join(out, n), { force: true });

const HAK = 'window.__demo';
/** Obraz porównywany z taflą: 'lejek' (etap 1) albo 'bryla' (prototyp Gemini 3D) — `--obraz`. */
const NOWY = String(args.obraz || 'lejek');
/** Twardy limit przebiegu (domyślnie 12 min): zamyka Chrome i serwer, kod 2 — przebieg nie wisi bez końca. */
const LIMIT_MS = Number(args.limit || 720) * 1000;
/** Cudzy harness (`node scripts/webgpu/*` poza tym narzędziem albo headless Chrome z CDP, którego nie uruchomił ten
 *  proces) — pomiar GPU w jego trakcie jest odrzucany. */
function cudzyHarness() {
  try {
    const n = execSync(`powershell -NoProfile -Command "@(Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'scripts[/\\\\]webgpu[/\\\\]' -and $_.CommandLine -notmatch 'warp-lejek') -or ($_.Name -eq 'chrome.exe' -and $_.CommandLine -match '--headless' -and $_.CommandLine -match '--remote-debugging-port' -and $_.ParentProcessId -ne ${process.pid}) }).Count"`, { encoding: 'utf8', timeout: 30000 }).trim();
    return Number(n) > 0;
  } catch { return false; }
}
const raport = { czas: new Date().toISOString(), rozm: [W, H], tryby, zrzuty: [], chwile: {}, gpu: null };
let kod = 0;
const { server, base } = await startVite(5470 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const straznik = setTimeout(async () => {
  console.error(`LIMIT ${LIMIT_MS / 60000} min — przebieg przerwany`);
  raport.blad = `limit ${LIMIT_MS / 60000} min`;
  try { writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); } catch { /* zapis raportu nie blokuje zamknięcia */ }
  try { await chrome.close(); } catch { /* już zamknięty */ }
  try { await server.close(); } catch { /* już zamknięty */ }
  process.exit(2);
}, LIMIT_MS);
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${nazwa}.png`); };
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const stats = () => json(`${HAK}.stats()`);
const ustaw = (o) => json(`${HAK}.ustaw(${JSON.stringify(o)})`);

async function gotowosc(limit = 240000) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > limit) throw new Error(`strona nie wstała w ${limit / 1000} s`);
    await sleep(500);
  }
}

/** Czeka (czas rzeczywisty, klatki strony) aż warunek na stats() będzie prawdziwy; zwraca stats. */
async function czekaj(warunek, limitMs = 60000, opis = '') {
  const t0 = Date.now();
  for (;;) {
    const s = await stats();
    if (warunek(s)) return s;
    if (Date.now() - t0 > limitMs) throw new Error(`nie doczekano: ${opis} (stan ${s.skok.stan}, faza ${s.kilwater?.phase}, s ${s.skok.s}/${s.skok.dlugosc})`);
    await klatki(2);
  }
}

/** Chwile skoku (warunki na stats): nazwa → predykat. Wolne tempo przed chwilą, żeby trafić blisko. */
const CHWILE = {
  lot: (s) => s.skok.stan === 'lot' && s.kilwater?.phase === 'CRUISE' && s.lejek.dlugosc > 60,
  zakret: (s) => s.skok.stan === 'lot' && s.kilwater?.phase === 'CRUISE' && s.skok.s > s.skok.dlugosc * 0.55,
  daleko: (s) => s.skok.stan === 'lot' && s.kilwater?.phase === 'CRUISE' && s.skok.s > s.skok.dlugosc * 0.35,
  hamowanie: (s) => s.kilwater?.phase === 'BRAKE',
  osiadanie: (s) => s.kilwater?.phase === 'BRAKE' && s.skok.stan === 'slizg',
  ladowanie: (s) => s.skok.stan === 'ladowanie' && s.skok.t > 0.5,
  kop: (s) => s.skok.stan === 'lot' && s.skok.t > 0.08,
  wyjscie: (s) => s.kilwater?.phase === 'EXIT'
};

/** Skok sceny od nowa (pętla wył.), tempo, czekanie na chwilę, pauza. */
async function doChwili(scena, chwila, { tempo = 1, kamera = 'zablokowana', obraz = NOWY } = {}) {
  await ustaw({ pauza: false, petla: false, tempo, obraz, kamera, scena });
  await klatki(3);
  const s = await czekaj(CHWILE[chwila], 90000, `${scena}/${chwila}`);
  await ustaw({ pauza: true });
  await klatki(4);
  return s;
}

try {
  await cdp.send('Page.navigate', { url: `${base}/dema/warp-lejek.html` });
  raport.gotowoscMs = await gotowosc();
  await ev(`document.body.classList.add('clean')`);
  const s0 = await stats();
  raport.start = s0;
  console.log(`demo gotowe w ${raport.gotowoscMs} ms; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}`);

  for (const tr of tryby) {
    if (tr === 'start') {
      await ustaw({ scena: 'luk', petla: false, tempo: 1, obraz: NOWY, kamera: 'zablokowana' });
      const s = await czekaj(CHWILE.lot, 60000, 'lot');
      await zrzut('00-start-lot');
      raport.chwile.start = s;
    }
    if (tr === 'arkusze') {
      // trzy sceny × trzy pozy: ta sama chwila (pauza po dojściu), lejek i tafla tej samej klatki
      for (const scena of ['prosty', 'luk', 'przelot']) {
        const chwila = scena === 'luk' ? 'zakret' : scena === 'prosty' ? 'daleko' : 'lot';
        const s = await doChwili(scena, chwila, { tempo: 0.5 });
        raport.chwile[`arkusz-${scena}`] = { skok: s.skok, lejek: s.lejek, kilwater: s.kilwater };
        for (const kamera of ['zablokowana', 'tyl', 'bok']) {
          await ustaw({ kamera });
          // przejście kamery biegnie zegarem klatki (pauza zatrzymuje tylko grę)
          await sleep(1600); await klatki(6);
          await ustaw({ obraz: NOWY }); await klatki(4);
          await zrzut(`arkusz-${scena}-${kamera}-${NOWY}`);
          await ustaw({ obraz: 'tafla' }); await klatki(4);
          await zrzut(`arkusz-${scena}-${kamera}-tafla`);
        }
        await ustaw({ kamera: 'zablokowana', obraz: NOWY });
        await sleep(800);
      }
    }
    if (tr === 'pary') {
      // poza zablokowana: tafla / lejek w tej samej klatce, kilka chwil skoku z łukiem i prostego
      for (const [scena, chwila] of [['luk', 'lot'], ['luk', 'zakret'], ['luk', 'osiadanie'], ['prosty', 'lot'], ['przelot', 'lot']]) {
        const s = await doChwili(scena, chwila, { tempo: 0.5 });
        raport.chwile[`para-${scena}-${chwila}`] = { skok: s.skok, lejek: s.lejek, kilwater: s.kilwater };
        await ustaw({ obraz: 'tafla' }); await klatki(4);
        await zrzut(`para-${scena}-${chwila}-tafla`);
        await ustaw({ obraz: NOWY }); await klatki(4);
        await zrzut(`para-${scena}-${chwila}-${NOWY}`);
      }
    }
    if (tr === 'ogon') {
      // szerokość ogona bryły (wąski / średni / szeroki — prototyp) w tej samej klatce: dwie sceny × trzy pozy
      for (const [scena, chwila] of [['prosty', 'daleko'], ['luk', 'zakret']]) {
        const s = await doChwili(scena, chwila, { tempo: 0.5, obraz: 'bryla' });
        raport.chwile[`ogon-${scena}-${chwila}`] = { skok: s.skok, bryla: s.bryla };
        for (const kamera of ['zablokowana', 'tyl', 'bok']) {
          await ustaw({ kamera });
          await sleep(1600); await klatki(6);
          for (const ogon of ['waski', 'sredni', 'szeroki']) {
            await ustaw({ ogon }); await klatki(4);
            await zrzut(`ogon-${scena}-${kamera}-${ogon}`);
          }
        }
        await ustaw({ kamera: 'zablokowana', ogon: 'sredni' });
        await sleep(800);
      }
    }
    if (tr === 'ladowanie') {
      // ładowanie i kop (etap 1 — bez zmian, na tafli) z trzech póz: tempo 0,25, pauza w chwili
      for (const kamera of ['zablokowana', 'tyl', 'bok']) {
        for (const chwila of ['ladowanie', 'kop']) {
          await ustaw({ pauza: false, petla: false, tempo: 0.25, obraz: NOWY, kamera: 'zablokowana', scena: 'przelot' });
          await klatki(2);
          await ustaw({ kamera }); await sleep(chwila === 'ladowanie' ? 0 : 0);
          const s = await czekaj(CHWILE[chwila], 60000, chwila);
          await ustaw({ pauza: true }); await sleep(1500); await klatki(6);
          await zrzut(`ladowanie-${chwila}-${kamera}`);
          raport.chwile[`ladowanie-${chwila}-${kamera}`] = { skok: s.skok, kilwater: s.kilwater };
        }
      }
      await ustaw({ kamera: 'zablokowana' });
    }
    if (tr === 'wejscie') {
      // wejście i wyjście w 3D (bryła: wir ładowania, wiązka od środka kadłuba, wyjście ze zwiastunem) — cztery chwile
      // skoku z trzech póz, tempo 0,25, pauza w chwili; obraz `--obraz` (domyślnie lejek) i tafla tej samej klatki
      for (const kamera of ['zablokowana', 'tyl', 'bok']) {
        for (const chwila of ['ladowanie', 'kop', 'wyjscie', 'hamowanie']) {
          await ustaw({ pauza: false, petla: false, tempo: 0.25, obraz: NOWY, kamera: 'zablokowana', scena: 'przelot' });
          await klatki(2);
          await ustaw({ kamera });
          const s = await czekaj(CHWILE[chwila], 90000, chwila);
          await ustaw({ pauza: true }); await sleep(1500); await klatki(6);
          await zrzut(`wejscie-${chwila}-${kamera}-${NOWY}`);
          await ustaw({ obraz: 'tafla' }); await klatki(4);
          await zrzut(`wejscie-${chwila}-${kamera}-tafla`);
          await ustaw({ obraz: NOWY }); await klatki(2);
          raport.chwile[`wejscie-${chwila}-${kamera}`] = { skok: s.skok, kilwater: s.kilwater, bryla: s.bryla };
        }
      }
      await ustaw({ kamera: 'zablokowana' });
    }
    if (tr === 'szeroko') {
      // zakręt toru w szerokim kadrze (zoom 0,03 — ~50 tys. j. kadru w skoku): ślad wygięty wokół Ziemi; koniec 'wzor' i 'swiat'
      for (const koniec of ['wzor', 'swiat']) {
        await ustaw({ koniec });
        for (const chwila of ['zakret', 'hamowanie']) {
          const s = await doChwili('luk', chwila, { tempo: 0.5 });
          await ustaw({ zoom: 0.03 * H / 900 }); await sleep(300); await klatki(6);
          await ustaw({ obraz: 'tafla' }); await klatki(4);
          await zrzut(`szeroko-${koniec}-${chwila}-tafla`);
          await ustaw({ obraz: NOWY }); await klatki(4);
          await zrzut(`szeroko-${koniec}-${chwila}-${NOWY}`);
          raport.chwile[`szeroko-${koniec}-${chwila}`] = { skok: s.skok, lejek: s.lejek, kilwater: s.kilwater };
          await ustaw({ zoom: H / 9000 });
        }
      }
      await ustaw({ koniec: 'wzor' });
    }
    if (tr === 'obrot') {
      // obrót kamery między pozami w zamrożonej klatce zakrętu: zablokowana → od tyłu → z boku → zablokowana, co 0,2 s
      await doChwili('luk', 'zakret', { tempo: 0.5 });
      let i = 0;
      for (const kamera of ['tyl', 'bok', 'zablokowana']) {
        await ustaw({ kamera });
        for (let k = 0; k < 7; k++) { await zrzut(`obrot-${String(i++).padStart(2, '0')}-${kamera}`); await sleep(200); }
      }
    }
    if (tr === 'wnetrze') {
      // kamera w lejku: wolna kamera prawie poziomo wzdłuż kursu, cel 30 tys. j. za statkiem (w ogonie) — ściany tylne
      const s = await doChwili('prosty', 'daleko', { tempo: 0.5 });
      const h = { x: Math.cos(s.skok.kurs), y: -Math.sin(s.skok.kurs) };   // kurs sceny (gra: y w dół)
      const az = Math.atan2(-h.x, h.y) * 180 / Math.PI;
      for (const [nazwa, za, kat] of [['ogon', 30000, 89], ['blisko', 9000, 87]]) {
        await json(`${HAK}.kamera({ az: ${az}, kat: ${kat}, przes: [${-h.x * za}, ${-h.y * za}, 0] })`);
        await sleep(500); await klatki(8);
        const st = await stats();
        raport.chwile[`wnetrze-${nazwa}`] = { lejek: st.lejek };
        await zrzut(`wnetrze-${nazwa}-${NOWY}`);
        await ustaw({ obraz: 'tafla' }); await klatki(4);
        await zrzut(`wnetrze-${nazwa}-tafla`);
        await ustaw({ obraz: NOWY }); await klatki(4);
        console.log(`  wnętrze ${nazwa}: kamera w lejku ${st.lejek.wLejku}, ściany tylne ${st.lejek.tyl}`);
      }
      await ustaw({ kamera: 'zablokowana' });
    }
    if (tr === 'zaslanianie') {
      // łuk wokół Ziemi, po zakręcie: wolna kamera po drugiej stronie Ziemi (północ), nisko, patrzy na południe przez kulę
      const s = await doChwili('luk', 'zakret', { tempo: 0.5 });
      const kule = await json(`${HAK}.kule()`);
      const E = kule.find((k) => k.id === 'earth');
      // cel kamery względem statku: oko ~ 48 tys. j. za celem (zoom 0,02 przy H) — cel 12 tys. j. na północ od środka Ziemi
      const sx = s.skok.x, sy = -s.skok.y, Ex = E.x, Ey = -E.y;
      await ustaw({ zoom: 0.02 * H / 900 });
      await json(`${HAK}.kamera({ az: 180, kat: 84, przes: [${Ex - sx}, ${Ey + 12000 - sy}, 0] })`);
      await sleep(600); await klatki(6);
      await zrzut(`zaslanianie-${NOWY}`);
      await ustaw({ obraz: 'tafla' }); await klatki(4);
      await zrzut('zaslanianie-tafla');
      await ustaw({ obraz: NOWY, statek: false }); await klatki(4);
      await zrzut(`zaslanianie-${NOWY}-bez-statku`);
      await ustaw({ statek: true, kamera: 'zablokowana', zoom: H / 9000 });
      raport.chwile.zaslanianie = { skok: s.skok, lejek: s.lejek };
    }
    if (tr === 'przebieg') {
      // jeden skok z łukiem w tempie 0,5: zrzut co ~0,35 s czasu gry (narastanie, zakręt, wyjście, osiadanie)
      for (const kamera of ['zablokowana', 'tyl']) {
        await ustaw({ pauza: false, petla: false, tempo: 0.5, obraz: NOWY, kamera, scena: 'luk' });
        await sleep(1500);
        let i = 0;
        for (;;) {
          const s = await stats();
          if (s.skok.stan === 'hamulec' || s.skok.stan === 'postoj' || i > 60) break;
          await ustaw({ pauza: true }); await klatki(3);
          await zrzut(`przebieg-${kamera}-${String(i).padStart(2, '0')}`);
          raport.chwile[`przebieg-${kamera}-${i}`] = { stan: s.skok.stan, faza: s.kilwater?.phase, s: s.skok.s, v: s.skok.v, dl: s.lejek.dlugosc };
          await ustaw({ pauza: false });
          await sleep(700);
          i++;
        }
      }
    }
    if (tr === 'gpu') {
      // zamrożona klatka w locie (pauza): bez / tafla / lejek naprzemiennie, tylko nowe próbki zegara GPU; dwie pozy —
      // „zewnątrz” (zablokowana, łuk w locie: same ściany przednie) i „wnętrze” (wolna kamera w lejku 9 tys. j. za
      // statkiem, jak `wnetrze-blisko`: ściany tylne włączone); koszt = różnica do „bez” tej samej pozy
      const proba = async (obraz) => {
        await ustaw({ obraz }); await klatki(30); await sleep(400);
        const xs = [];
        for (let k = 0; k < 40; k++) { await klatki(4); xs.push((await stats()).klatka.gpuMs); }
        xs.sort((a, b) => a - b);
        return xs[xs.length >> 1];
      };
      const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
      const POZY = {
        zewnatrz: async () => doChwili('luk', 'lot', { tempo: 0.5 }),
        wnetrze: async () => {
          const s = await doChwili('prosty', 'daleko', { tempo: 0.5 });
          const h = { x: Math.cos(s.skok.kurs), y: -Math.sin(s.skok.kurs) };
          const az = Math.atan2(-h.x, h.y) * 180 / Math.PI;
          await json(`${HAK}.kamera({ az: ${az}, kat: 87, przes: [${-h.x * 9000}, ${-h.y * 9000}, 0] })`);
          await sleep(500); await klatki(8);
          return s;
        }
      };
      // warianty (`--warianty brak,tafla,lejek,bryla`; domyślnie bez / tafla / `--obraz`) — naprzemiennie w każdej rundzie
      const WAR = String(args.warianty || `brak,tafla,${NOWY}`).split(',').map((x) => x.trim()).filter(Boolean);
      const gpu = { rozm: [W, H], rundy: 5, warianty: WAR, pozy: {} };
      let cudzy = cudzyHarness();
      for (const [poza, ustawPoze] of Object.entries(POZY)) {
        if (cudzy) break;
        const s = await ustawPoze();
        const wyniki = Object.fromEntries(WAR.map((o) => [o, []]));
        for (let r = 0; r < gpu.rundy && !cudzy; r++) { for (const o of WAR) wyniki[o].push(await proba(o)); cudzy = cudzyHarness(); }
        const m = Object.fromEntries(WAR.map((o) => [o, med(wyniki[o])]));
        const rozrzut = Object.fromEntries(Object.entries(wyniki).map(([k, a]) => [k, [Math.min(...a), Math.max(...a)]]));
        const koszt = 'brak' in m ? Object.fromEntries(WAR.filter((o) => o !== 'brak').map((o) => [o, +(m[o] - m.brak).toFixed(3)])) : null;
        // stan obrazów w tej pozie: lejek (kamera w lejku, ściany tylne), bryła (kamera w obrysie)
        const stany = {};
        for (const o of WAR.filter((x) => x === 'lejek' || x === 'bryla')) {
          await ustaw({ obraz: o }); await klatki(6);
          const st = await stats();
          stany[o] = o === 'lejek' ? { wLejku: st.lejek.wLejku, tyl: st.lejek.tyl } : { wObrysie: st.bryla?.wObrysie, widoczna: st.bryla?.widoczna };
        }
        gpu.pozy[poza] = { chwila: { skok: s.skok }, stany, proby: wyniki, mediany: m, rozrzut, koszt };
        console.log(`GPU ${poza} (${W}×${H}; ${JSON.stringify(stany)}): ${WAR.map((o) => `${o} ${m[o]} ms [${rozrzut[o].join('–')}]${koszt && o !== 'brak' ? ` (+${koszt[o]})` : ''}`).join(', ')}`);
      }
      await ustaw({ obraz: NOWY, kamera: 'zablokowana' });
      if (cudzy) { raport.gpu = { odrzucony: 'cudzy harness w trakcie pomiaru' }; console.log('GPU: ODRZUCONY — cudzy harness w trakcie'); kod = 3; continue; }
      raport.gpu = gpu;
    }
  }
  const sk = await stats();
  raport.koniec = { pipelineSync: sk.pipelineSync, pipelineSyncNazwy: sk.pipelineSyncNazwy, bledy: sk.bledy };
  if (sk.pipelineSync > 0) { console.log(`PIPELINE'Y SYNC: ${sk.pipelineSync} — ${sk.pipelineSyncNazwy.join('; ')}`); kod = 1; }
  if (sk.bledy.length) { console.log(`BŁĘDY STRONY:\n  ${sk.bledy.join('\n  ')}`); kod = 1; }
} catch (e) {
  console.error(`BŁĄD: ${e?.stack || e}`);
  raport.blad = String(e?.stack || e);
  kod = 1;
} finally {
  raport.konsola = L.errors().slice(0, 40);
  if (raport.konsola.length) { console.log(`KONSOLA:\n  ${raport.konsola.slice(0, 10).join('\n  ')}`); kod = 1; }
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  clearTimeout(straznik);
  await chrome.close();
  await server.close();
}
process.exit(kod);
