// Zrzuty headless pokazu PROPÓW MIASTA (dema/propy-miasta.html): podwórko osiedla w dzień i w nocy, rzut izometryczny,
// poziom ulicy i zbliżenia. Własny serwer Vite od portu 5630 (nigdy 5173 — tam gra użytkownika), JEDNA przeglądarka
// headless z WebGPU w takcie monitora, 1920 × 1080.
//
//   node scripts/webgpu/propy-zrzuty.mjs [--ziarno <n>] [--pora dzien|noc] [--kam x,y,z,tx,ty,tz] [--fov <°>]
//        [--out <katalog>] [--rozm 1920x1080] [--klatki 20] [--czekaj 600] [--mimoGry]
//
//   bez --kam   zestaw: dzien-izo, noc-izo, dzien-ulica, noc-ulica, {dzien,noc}-bliska-{fontanna,plac-zabaw,wejscie,transport},
//               dzien-izo-ziarno2 (ziarno + 1); --pora zawęża zestaw do jednej pory
//   --kam       jeden kadr „kam-<pora>” z podanej kamery (układ Blendera), dla każdej pory z --pora (domyślnie obu)
//   --ziarno    układ podwórka (domyślnie 1)
//   --out       domyślnie .tmp/propy-miasta
//
// Wynik: <out>/<kadr>.png, <out>/stats.json (stats() strony: instancje per prop, trójkąty, rysunki, lampy, uwagi),
// <out>/raport.json (błędy i ostrzeżenia konsoli, statystyki obrazu). NIEUDANE (kod 1): błąd konsoli albo strony (także
// walidacja WebGPU / WGSL), pusty kadr, pipeline skompilowany w klatce po odsłonięciu.
// Kody: 0 dobrze, 1 błąd, 2 złe argumenty, 3 użytkownik gra, 4 cudza przeglądarka headless dalej działa.
// Po zrzucie OBEJRZYJ pliki PNG.
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';
import { decodePng } from './png.mjs';

const KOD = { OK: 0, BLAD: 1, UZYCIE: 2, GRA: 3, KOLEJKA: 4 };
const PORT_OD = 5630, PORT_GRY = 5173;
const STRONA = 'dema/propy-miasta.html';
const HAK = 'window.__propy';

class Blad extends Error { constructor(m, kod = KOD.BLAD) { super(m); this.kod = kod; } }
const args = parseArgs();

function konfiguracja() {
  if (args.pomoc || args.help) {
    const l = readFileSync(new URL(import.meta.url), 'utf8').split(/\r?\n/);
    console.log(l.slice(0, l.findIndex((x) => !x.startsWith('//'))).map((x) => x.slice(3)).join('\n'));
    process.exit(0);
  }
  const ziarno = args.ziarno !== undefined ? Number(args.ziarno) : 1;
  if (!Number.isInteger(ziarno) || ziarno < 0) throw new Blad('--ziarno: liczba całkowita ≥ 0', KOD.UZYCIE);
  const pory = args.pora !== undefined ? [String(args.pora)] : ['dzien', 'noc'];
  if (!pory.every((p) => p === 'dzien' || p === 'noc')) throw new Blad('--pora: dzien | noc', KOD.UZYCIE);
  let kam = null;
  if (args.kam !== undefined) {
    kam = String(args.kam).split(',').map(Number);
    if (kam.length !== 6 || !kam.every(Number.isFinite)) throw new Blad('--kam: x,y,z,tx,ty,tz', KOD.UZYCIE);
  }
  const fov = args.fov !== undefined ? Number(args.fov) : null;
  const rozm = /^(\d{3,5})x(\d{3,5})$/i.exec(String(args.rozm || '1920x1080'));
  if (!rozm) throw new Blad('--rozm: <szer>x<wys>', KOD.UZYCIE);
  const kadry = [];
  if (kam) {
    for (const pora of pory) kadry.push([`kam-${pora}`, { pora, kam, ...(fov ? { fov } : {}) }]);
  } else {
    for (const pora of pory) kadry.push([`${pora}-izo`, { pora, widok: 'izo' }]);
    for (const pora of pory) kadry.push([`${pora}-ulica`, { pora, widok: 'ulica' }]);
    for (const pora of pory) for (const b of ['fontanna', 'plac-zabaw', 'wejscie', 'transport']) kadry.push([`${pora}-bliska-${b}`, { pora, blisko: b }]);
    if (pory.includes('dzien')) kadry.push(['dzien-izo-ziarno2', { pora: 'dzien', widok: 'izo', ziarno: ziarno + 1 }]);
  }
  return {
    ziarno, kadry, fov, W: Number(rozm[1]), H: Number(rozm[2]),
    klatki: Math.max(1, Number(args.klatki || 20) | 0), czekajS: Number(args.czekaj || 600),
    out: resolve(repo, String(args.out || '.tmp/propy-miasta'))
  };
}

function statystykiObrazu(png) {
  const { width, height, data } = decodePng(png);
  const n = width * height, r0 = data[0], g0 = data[1], b0 = data[2];
  let suma = 0, jasne = 0, magenta = 0, jednolity = true;
  for (let i = 0; i < n * 4; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    suma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (r >= 250 && g >= 250 && b >= 250) jasne++;
    if (r > 200 && b > 200 && g < 60) magenta++;
    if (jednolity && (r !== r0 || g !== g0 || b !== b0)) jednolity = false;
  }
  return { szer: width, wys: height, jasnosc: +(suma / (n * 255)).toFixed(3), przepalone: +(jasne / n).toFixed(4), magenta: +(magenta / n).toFixed(4), jednolity };
}

const raport = { narzedzie: 'scripts/webgpu/propy-zrzuty.mjs', start: new Date().toISOString(), ok: false, kadry: {}, bledy: [], ostrzezenia: [] };
let cfg = null, vite = null, chrome = null, logs = null, blokada = null;

async function sprzataj() {
  if (chrome) { try { await Promise.race([chrome.close(), sleep(15000)]); } catch { /* zamknięta */ } chrome = null; }
  if (vite) { try { await Promise.race([vite.server.close(), sleep(8000)]); } catch { /* zamknięty */ } vite = null; }
  if (blokada) { try { unlinkSync(blokada); } catch { /* nie ma */ } blokada = null; }
}
let konczy = false;
async function zakoncz(kod, blad) {
  if (konczy) return;
  konczy = true;
  if (logs) {
    const bledy = logs.errors().filter((l) => !/favicon\.ico/.test(l));
    raport.bledy = [...new Set(bledy)].slice(0, 60);
    raport.ostrzezenia = [...new Set(logs.all().filter((l) => /^\[(warning|warn|log:warning)\]/.test(l)))].slice(0, 60);
    if (kod === KOD.OK && bledy.length) { kod = KOD.BLAD; blad = new Error(`błędy konsoli: ${bledy.length}`); }
  }
  raport.kod = kod; raport.ok = kod === KOD.OK;
  if (blad) raport.blad = String(blad.message || blad);
  if (cfg) {
    try { mkdirSync(cfg.out, { recursive: true }); writeFileSync(join(cfg.out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n'); } catch { /* bez raportu */ }
  }
  await sprzataj();
  if (kod === KOD.OK) console.log(`gotowe: ${Object.keys(raport.kadry).length} kadrów w ${relative(repo, cfg.out).replace(/\\/g, '/')}${raport.ostrzezenia.length ? ` (ostrzeżenia konsoli: ${raport.ostrzezenia.length})` : ''} — obejrzyj pliki PNG`);
  else {
    console.error(`NIEUDANE (kod ${kod}): ${raport.blad}`);
    for (const l of raport.bledy.slice(0, 12)) console.error(`  ${l}`);
  }
  process.exit(kod);
}
for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => zakoncz(130, new Error(`przerwane ${s}`)));
process.on('unhandledRejection', (e) => zakoncz(KOD.BLAD, e));

/** Jedna przeglądarka headless naraz: czekanie, aż zniknie cudza (Chrome z portem debugowania). */
async function czekajNaCisze(limitS) {
  const t0 = Date.now();
  let komunikat = 0;
  for (;;) {
    const przegladarki = (await obceProcesy()).filter((p) => /--remote-debugging-port=\d+/.test(p.cmd));
    if (!przegladarki.length) return Math.round((Date.now() - t0) / 1000);
    if ((Date.now() - t0) / 1000 > limitS) throw new Blad(`cudza przeglądarka headless dalej działa po ${limitS} s: ${przegladarki.map((p) => p.pid).join(', ')}`, KOD.KOLEJKA);
    if (Date.now() - komunikat > 30000) { komunikat = Date.now(); console.log(`czekam: cudza przeglądarka z portem debugowania (${przegladarki.map((p) => p.pid).join(', ')})`); }
    await sleep(3000);
  }
}

async function przebieg() {
  cfg = konfiguracja();
  if (!existsSync(resolve(repo, STRONA))) throw new Blad(`brak strony ${STRONA}`, KOD.UZYCIE);
  const gry = args.mimoGry ? [] : await gryUzytkownika();
  if (gry.length) throw new Blad(`użytkownik gra — zrzuty wstrzymane (${gry.join(', ')})`, KOD.GRA);
  raport.czekanieS = await czekajNaCisze(cfg.czekajS);
  mkdirSync(cfg.out, { recursive: true });
  blokada = resolve(cfg.out, 'zrzuty.lock');
  try { writeFileSync(blokada, JSON.stringify({ pid: process.pid, czas: new Date().toISOString() }), { flag: 'wx' }); } catch {
    blokada = null;
    throw new Blad(`blokada ${relative(repo, cfg.out)}/zrzuty.lock zajęta (inny przebieg albo pozostałość — usuń plik, gdy żaden nie działa)`, KOD.KOLEJKA);
  }

  vite = await startVite(PORT_OD);
  if (Number(new URL(vite.base).port) === PORT_GRY) throw new Blad('Vite wstał na porcie gry');
  chrome = await startChrome({ width: cfg.W, height: cfg.H, takt: true });
  logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);

  const adres = `${vite.base}/${STRONA}?czysto=1&ziarno=${cfg.ziarno}${cfg.fov ? `&fov=${cfg.fov}` : ''}`;
  raport.adres = adres;
  console.log(`strona ${adres}  ${cfg.W}x${cfg.H}`);
  const nav = await cdp.send('Page.navigate', { url: adres });
  if (nav.errorText) throw new Blad(`nawigacja: ${nav.errorText}`);
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await ev(`(() => { const h = ${HAK}; if (!h) return null; return JSON.stringify({ bledy: h.stats().bledy || [], gotowe: !!h.wnetrze }); })()`, 30000); } catch { /* ładuje się */ }
    if (s) {
      const o = JSON.parse(s);
      if (o.bledy.length) throw new Blad(`strona zgłosiła błąd: ${o.bledy[0]}`);
      if (o.gotowe) break;
    }
    if (Date.now() - t0 > 120000) throw new Blad('strona nie zgłosiła gotowości w 120 s');
    await sleep(250);
  }
  raport.gotowoscMs = Date.now() - t0;
  await ev(`(async () => { await ${HAK}.klatki(10); return true; })()`);
  const stan0 = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
  raport.statsStart = stan0;

  for (const [nazwa, widok] of cfg.kadry) {
    await ev(`(async () => { ${HAK}.ustawWidok(${JSON.stringify(widok)}); await ${HAK}.klatki(${cfg.klatki}); return true; })()`);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const png = Buffer.from(data, 'base64');
    writeFileSync(join(cfg.out, `${nazwa}.png`), png);
    const obraz = statystykiObrazu(png);
    const st = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
    raport.kadry[nazwa] = { plik: `${nazwa}.png`, widok, obraz, kamera: st.kamera, rysunki: st.klatka.rysunki, trojkaty: st.klatka.trojkaty, renderCpuMs: st.klatka.renderCpuMs, scianyWidoczne: st.scianyWidoczne };
    console.log(`zrzut ${nazwa}: jasność ${obraz.jasnosc}, przepalone ${obraz.przepalone}, magenta ${obraz.magenta}, rysunki ${st.klatka.rysunki}`);
    if (obraz.jednolity) throw new Blad(`kadr ${nazwa} jednolity (pusty obraz)`);
    if (st.bledy.length) throw new Blad(`strona zgłosiła błąd po kadrze ${nazwa}: ${st.bledy[0]}`);
  }
  const stan1 = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
  raport.stats = stan1;
  writeFileSync(join(cfg.out, 'stats.json'), JSON.stringify({ start: stan0, koniec: stan1 }, null, 2) + '\n');
  if (stan1.pipelineSync > 0) throw new Blad(`pipeline'y skompilowane w klatce: ${stan1.pipelineSync} (${stan1.pipelineSyncNazwy.join('; ')})`);
}

przebieg().then(() => zakoncz(KOD.OK), (e) => { if (!(e instanceof Blad)) console.error(e); return zakoncz(e?.kod || KOD.BLAD, e); });
