// Zrzuty headless pokazu BUDYNKÓW MIASTA (dema/budynki-miasta.html): dzień i noc wskazanego modelu albo arkusza
// zestawu (wszystkie rodzaje we wspólnej skali). Własny serwer Vite na wolnym porcie 5610–5690 (nigdy 5173 — tam gra
// użytkownika), JEDNA przeglądarka headless z WebGPU w takcie monitora.
//
//   node scripts/webgpu/budynki-zrzuty.mjs --model <nazwa> [--out <katalog>] [--rozm 1600x1000] [--obrot <°>]
//        [--kadry dzien,noc] [--widok '<json setView>'] [--query 'lampyTest=1&wieza=30'] [--klatki 20] [--czekaj 600]
//   node scripts/webgpu/budynki-zrzuty.mjs --arkusz [<nazwa>] [--rozm 2400x1500] [--out …] [--kadry …] [--obrot …]
//   node scripts/webgpu/budynki-zrzuty.mjs --miasto [--zestaw neon|terra|mars|zlom] [--styl neon|ziemski|monument]
//        [--rozm 1600x1000] [--out …] [--kadry …]
//
//   --model   plik dema/budynki-miasta/modele/<nazwa>.glb (+ .json); bez — domyślny strony (bateria-01 albo proba)
//   --arkusz  bez wartości (albo „pelny”) — pełny arkusz, przegląd (strona ?arkusz=1, bez --model), --out
//             .tmp/budynki-miasta/arkusz; <nazwa> = cele | wieze | arkologie | kwartaly | nabrzeza | kompleksy | zespoly —
//             arkusz rodzaju
//             (?arkusz=<nazwa>, rząd na styl; cele — siatka styl × cel), --out .tmp/budynki-miasta/arkusz-<nazwa>;
//             domyślnie --rozm 2400x1500
//   --ccg     1 | 2 (z --miasto): PRÓBA wież z kupionego generatora — zespoły (1) i także kompleksy (2); dokłada kadry
//             ccg, ccg-noc (kwartał wież generatora z bliska); --out …/miasto-<zestaw>[-<styl>]-ccg<n>
//   --arkusz ccg — sześć wież generatora w rzędzie (01, 01p, 02…05), dzień i noc
//   --lz      1 (z --miasto): BUDOWLE ŁĄCZONE (umowa ccg-2, spis dema/budynki-miasta/lz/spis.json) zamiast kwartałów,
//             zespołów, kompleksów i arkologii; dokłada kadry lz, lz-noc (kwartały łączone najbliżej środka, kilka
//             oczek) i lz-mega, lz-mega-noc (megabudynek / centrum najbliżej środka z otoczeniem);
//             --out …/miasto-<zestaw>[-<styl>]-lz; nie razem z --ccg
//   --arkusz lz — wszystkie modele ze spisu lz (kwartały po 5 w rzędzie, duże budowle osobno), dzień i noc
//   --miasto  miasto z brył (strona ?miasto=1, krok 3a): kadry dzien, noc (środek miasta), nabrzeze (dzień, przy
//             brzegu), przeglad (dzień, kadr ~10 km — kilka dzielnic naraz, okno zabudowy 5,6 km), styk / styk-noc
//             (z bliska: ulica między dwoma sąsiednimi kompleksami jednej dzielnicy — kładki), srodmiescie (kapitol
//             z otoczeniem z bliska), potem seria trafień hakiem strony (otwarty teren, pod osłoną, 2 × emiter osłony) i kadry
//             po-trafieniach-noc, po-trafieniach-dzien (miejsce trafień); --out .tmp/budynki-miasta/miasto-<zestaw>
//             (styl inny niż neon — miasto-<zestaw>-<styl>); raport: instancje, rysunki i trójkąty w oknie na kadr,
//             wyniki trafień; --zestaw / --styl → ?zestaw= / ?styl=
//   --out     domyślnie .tmp/budynki-miasta/<model>
//   --kadry   lista z dzien, noc (domyślnie obie); kadr = cały budynek (arkusz — cały arkusz), kąt 40°, obrót --obrot
//             (domyślnie 30; w arkuszu każdy budynek obraca się wokół środka swojego rzutu)
//   --widok   pola setView dokładane do każdego kadru, np. {"zoom":6,"wieza":45,"lufa":10}; PowerShell 5.1 zjada
//             cudzysłowy — klucze bez cudzysłowów też przejdą ({zoom:6,wieza:45})
//   --query   dodatkowe parametry adresu strony
//   --czekaj  limit czekania [s], aż zniknie cudza przeglądarka headless z portem debugowania (jedna naraz)
//   --mimoGry zrzuty także wtedy, gdy użytkownik gra (bez kodu 3) — TYLKO na jego wyraźne słowo w rozmowie
//
// Wynik: <out>/<kadr>.png + <out>/raport.json (błędy i ostrzeżenia konsoli, stats() strony, statystyki obrazu).
// Przebieg NIEUDANY (kod 1): błąd konsoli albo strony (także walidacja WebGPU / WGSL), pusty kadr, pipeline
// skompilowany w klatce po odsłonięciu, rysunek pominięty przez osłonę w trakcie kadrów.
// Kody: 0 dobrze, 1 błąd, 2 złe argumenty, 3 użytkownik gra (bez Chrome), 4 minął limit czekania na cudzą przeglądarkę.
// Po zrzucie OBEJRZYJ pliki PNG.
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';
import { decodePng } from './png.mjs';

const KOD = { OK: 0, BLAD: 1, UZYCIE: 2, GRA: 3, KOLEJKA: 4 };
const PORT_OD = 5610, PORT_GRY = 5173;
const STRONA = 'dema/budynki-miasta.html';
const HAK = 'window.__budynki';
const KADRY = { dzien: { pora: 'dzien' }, noc: { pora: 'noc' } };
/** Kadry miasta: [nazwa, widok, czy po serii trafień]. */
const KADRY_MIASTA = Object.freeze({
  dzien: [{ pora: 'dzien', miejsce: 'srodek' }, false],
  noc: [{ pora: 'noc', miejsce: 'srodek' }, false],
  nabrzeze: [{ pora: 'dzien', miejsce: 'nabrzeze' }, false],
  przeglad: [{ pora: 'dzien', miejsce: 'przeglad' }, false],
  // z bliska (~1,3 km kadru przy 1600 px): styk dwóch sąsiednich kompleksów — kładki nad ulicą
  styk: [{ pora: 'dzien', miejsce: 'styk', zoom: 1.2 }, false],
  'styk-noc': [{ pora: 'noc', miejsce: 'styk', zoom: 1.2 }, false],
  // z bliska (~2,3 km kadru): kapitol z otoczeniem — co stoi przy celach w śródmieściu
  srodmiescie: [{ pora: 'dzien', miejsce: 'srodmiescie', zoom: 0.7 }, false],
  // próba ccg (tylko z --ccg): kwartał wież generatora najbliżej środka miasta, z bliska
  ccg: [{ pora: 'dzien', miejsce: 'ccg', zoom: 2.2 }, false],
  'ccg-noc': [{ pora: 'noc', miejsce: 'ccg', zoom: 2.2 }, false],
  // budowle łączone (tylko z --lz): kwartały najbliżej środka (~1 km kadru — kilka oczek), megabudynek / centrum
  // najbliżej środka z otoczeniem (~1,6 km kadru)
  lz: [{ pora: 'dzien', miejsce: 'lz', zoom: 1.6 }, false],
  'lz-noc': [{ pora: 'noc', miejsce: 'lz', zoom: 1.6 }, false],
  'lz-mega': [{ pora: 'dzien', miejsce: 'lz-mega', zoom: 1.0 }, false],
  'lz-mega-noc': [{ pora: 'noc', miejsce: 'lz-mega', zoom: 1.0 }, false],
  'po-trafieniach-noc': [{ pora: 'noc', miejsce: 'trafienia' }, true],
  'po-trafieniach-dzien': [{ pora: 'dzien', miejsce: 'trafienia' }, true]
});
const ZESTAWY = ['neon', 'terra', 'mars', 'zlom'];
const STYLE_MIASTA = ['neon', 'ziemski', 'monument'];
/** Arkusze strony poza pełnym (`?arkusz=<nazwa>`, dema/budynki-miasta.js `ARKUSZE`). */
const ARKUSZE = ['cele', 'wieze', 'arkologie', 'kwartaly', 'nabrzeza', 'kompleksy', 'zespoly', 'ccg', 'lz'];

class Blad extends Error { constructor(m, kod = KOD.BLAD) { super(m); this.kod = kod; } }

const args = parseArgs();
function czytajJson(s, nazwa) {
  s = String(s).trim();
  try { return JSON.parse(s); } catch { /* PowerShell */ }
  try { return JSON.parse(s.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":')); } catch (e) {
    throw new Blad(`--${nazwa}: to nie jest JSON (${e.message})`, KOD.UZYCIE);
  }
}
function konfiguracja() {
  if (args.pomoc || args.help) {
    const l = readFileSync(new URL(import.meta.url), 'utf8').split(/\r?\n/);
    console.log(l.slice(0, l.findIndex((x) => !x.startsWith('//'))).map((x) => x.slice(3)).join('\n'));
    process.exit(0);
  }
  const arkusz = args.arkusz !== undefined && !/^(0|false|nie)$/i.test(String(args.arkusz));
  let rodzajArkusza = null;     // 'pelny' albo nazwa z ARKUSZE
  if (arkusz) {
    const a = String(args.arkusz).toLowerCase();
    if (/^(1|true|tak|pelny)$/.test(a)) rodzajArkusza = 'pelny';
    else if (ARKUSZE.includes(a)) rodzajArkusza = a;
    else throw new Blad(`--arkusz: bez wartości (pełny) albo ${ARKUSZE.join(' | ')} — jest „${args.arkusz}”`, KOD.UZYCIE);
  }
  const miasto = args.miasto !== undefined && !/^(0|false|nie)$/i.test(String(args.miasto));
  if (miasto && (arkusz || args.model !== undefined)) throw new Blad('--miasto razem z --arkusz / --model', KOD.UZYCIE);
  const zestaw = String(args.zestaw || 'neon'), stylMiasta = String(args.styl || 'neon');
  if (!ZESTAWY.includes(zestaw)) throw new Blad(`--zestaw: ${ZESTAWY.join(' | ')}`, KOD.UZYCIE);
  if (!STYLE_MIASTA.includes(stylMiasta)) throw new Blad(`--styl: ${STYLE_MIASTA.join(' | ')}`, KOD.UZYCIE);
  if (!miasto && (args.zestaw !== undefined || args.styl !== undefined)) throw new Blad('--zestaw / --styl tylko z --miasto', KOD.UZYCIE);
  const model = args.model !== undefined ? String(args.model) : null;
  if (arkusz && model !== null) throw new Blad('--arkusz i --model naraz — arkusz pokazuje wszystkie modele', KOD.UZYCIE);
  if (model !== null && !/^[A-Za-z0-9_-]+$/.test(model)) throw new Blad(`--model: litery, cyfry, „-”, „_” — jest „${model}”`, KOD.UZYCIE);
  if (model && !existsSync(resolve(repo, `dema/budynki-miasta/modele/${model}.glb`))) throw new Blad(`brak pliku dema/budynki-miasta/modele/${model}.glb`, KOD.UZYCIE);
  const rozm = /^(\d{3,5})x(\d{3,5})$/i.exec(String(args.rozm || (arkusz ? '2400x1500' : '1600x1000')));
  if (!rozm) throw new Blad('--rozm: <szer>x<wys>', KOD.UZYCIE);
  const ZNANE = miasto ? KADRY_MIASTA : KADRY;
  const lz = args.lz !== undefined && !/^(0|false|nie)$/i.test(String(args.lz));
  if (lz && !miasto) throw new Blad('--lz tylko z --miasto (arkusz budowli łączonych: --arkusz lz)', KOD.UZYCIE);
  const domyslneKadry = Object.keys(ZNANE).filter((k) => !miasto
    || ((!k.startsWith('ccg') || (args.ccg !== undefined && Number(args.ccg) > 0)) && (!k.startsWith('lz') || lz)));
  const kadry = String(args.kadry || domyslneKadry.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
  const obce = kadry.filter((k) => !ZNANE[k]);
  if (obce.length || !kadry.length) throw new Blad(`--kadry: znane ${Object.keys(ZNANE).join(', ')}`, KOD.UZYCIE);
  const ccg = args.ccg !== undefined ? Number(args.ccg) | 0 : 0;
  if (ccg && !miasto) throw new Blad('--ccg tylko z --miasto', KOD.UZYCIE);
  if (ccg < 0 || ccg > 2) throw new Blad('--ccg: 0 | 1 | 2', KOD.UZYCIE);
  if (lz && ccg) throw new Blad('--lz razem z --ccg (strona pomija ccg przy lz)', KOD.UZYCIE);
  const outMiasta = `miasto-${zestaw}${stylMiasta !== 'neon' ? `-${stylMiasta}` : ''}${ccg ? `-ccg${ccg}` : ''}${lz ? '-lz' : ''}`;
  return {
    model, arkusz, rodzajArkusza, miasto, zestaw, stylMiasta, ccg, lz, W: Number(rozm[1]), H: Number(rozm[2]), kadry,
    obrot: args.obrot !== undefined ? Number(args.obrot) : 30,
    widok: args.widok !== undefined ? czytajJson(args.widok, 'widok') : {},
    query: args.query !== undefined ? String(args.query).replace(/^[?&]+/, '') : '',
    klatki: Math.max(1, Number(args.klatki || 20) | 0),
    czekajS: Number(args.czekaj || 600),
    out: resolve(repo, String(args.out || `.tmp/budynki-miasta/${miasto ? outMiasta : arkusz ? (rodzajArkusza === 'pelny' ? 'arkusz' : `arkusz-${rodzajArkusza}`) : model || 'domyslny'}`))
  };
}

function statystykiObrazu(png) {
  const { width, height, data } = decodePng(png);
  const n = width * height, r0 = data[0], g0 = data[1], b0 = data[2];
  let suma = 0, jasne = 0, jednolity = true;
  for (let i = 0; i < n * 4; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    suma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (r >= 250 && g >= 250 && b >= 250) jasne++;
    if (jednolity && (r !== r0 || g !== g0 || b !== b0)) jednolity = false;
  }
  return { szer: width, wys: height, jasnosc: +(suma / (n * 255)).toFixed(3), przepalone: +(jasne / n).toFixed(4), jednolity };
}

const raport = { narzedzie: 'scripts/webgpu/budynki-zrzuty.mjs', start: new Date().toISOString(), ok: false, kadry: {}, bledy: [], ostrzezenia: [] };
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
    const wszystkie = logs.all();
    const bledy = logs.errors().filter((l) => !/favicon\.ico/.test(l));
    raport.bledy = [...new Set(bledy)].slice(0, 60);
    raport.ostrzezenia = [...new Set(wszystkie.filter((l) => /^\[(warning|warn|log:warning)\]/.test(l)))].slice(0, 60);
    if (kod === KOD.OK && bledy.length) { kod = KOD.BLAD; blad = new Error(`błędy konsoli: ${bledy.length}`); }
  }
  raport.kod = kod; raport.ok = kod === KOD.OK;
  if (blad) raport.blad = String(blad.message || blad);
  if (cfg) {
    try { mkdirSync(cfg.out, { recursive: true }); writeFileSync(join(cfg.out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n'); } catch { /* bez raportu */ }
  }
  await sprzataj();
  if (kod === KOD.OK) console.log(`gotowe: ${Object.keys(raport.kadry).join(', ')} w ${relative(repo, cfg.out).replace(/\\/g, '/')}${raport.ostrzezenia.length ? ` (ostrzeżenia konsoli: ${raport.ostrzezenia.length})` : ''} — obejrzyj pliki PNG`);
  else {
    console.error(`NIEUDANE (kod ${kod}): ${raport.blad}`);
    for (const l of raport.bledy.slice(0, 12)) console.error(`  ${l}`);
  }
  process.exit(kod);
}
for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => zakoncz(130, new Error(`przerwane ${s}`)));
process.on('unhandledRejection', (e) => zakoncz(KOD.BLAD, e));

/** Jedna przeglądarka headless naraz: czekanie, aż zniknie cudza (Chrome z portem debugowania albo harness node). */
async function czekajNaCisze(limitS) {
  const t0 = Date.now();
  let komunikat = 0;
  for (;;) {
    const obce = (await obceProcesy()).filter((p) => /--remote-debugging-port=\d+/.test(p.cmd) || /--headless/.test(p.cmd) || /chrome/i.test(p.cmd) || /scripts[\\/]/.test(p.cmd));
    const przegladarki = obce.filter((p) => /remote-debugging-port/.test(p.cmd));
    if (!przegladarki.length) return { czekanieS: Math.round((Date.now() - t0) / 1000), harnessyNode: obce.length - przegladarki.length };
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
  raport.cisza = await czekajNaCisze(cfg.czekajS);
  mkdirSync(resolve(repo, '.tmp/budynki-miasta'), { recursive: true });
  blokada = resolve(repo, '.tmp/budynki-miasta/zrzuty.lock');
  try { writeFileSync(blokada, JSON.stringify({ pid: process.pid, czas: new Date().toISOString() }), { flag: 'wx' }); } catch (e) {
    blokada = null;
    throw new Blad(`blokada .tmp/budynki-miasta/zrzuty.lock zajęta (inny przebieg tego narzędzia albo pozostałość — usuń plik, gdy żaden nie działa)`, KOD.KOLEJKA);
  }

  vite = await startVite(PORT_OD);
  const port = Number(new URL(vite.base).port);
  if (port === PORT_GRY) throw new Blad('Vite wstał na porcie gry');
  chrome = await startChrome({ width: cfg.W, height: cfg.H, takt: true });
  logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);
  const wolaj = (w) => ev(`(async () => { await ${HAK}.${w}; return true; })()`);

  const q = ['panel=0'];
  if (cfg.arkusz) q.push(`arkusz=${cfg.rodzajArkusza === 'pelny' ? '1' : cfg.rodzajArkusza}`);
  if (cfg.miasto) q.push('miasto=1', `zestaw=${cfg.zestaw}`, `styl=${cfg.stylMiasta}`);
  if (cfg.ccg) q.push(`ccg=${cfg.ccg}`);
  if (cfg.lz) q.push('lz=1');
  if (cfg.model) q.push(`model=${encodeURIComponent(cfg.model)}`);
  if (cfg.query) q.push(cfg.query);
  const adres = `${vite.base}/${STRONA}?${q.join('&')}`;
  raport.adres = adres;
  console.log(`strona ${adres}  ${cfg.W}x${cfg.H}`);
  const nav = await cdp.send('Page.navigate', { url: adres });
  if (nav.errorText) throw new Blad(`nawigacja: ${nav.errorText}`);
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await ev(`(() => { const h = ${HAK}; return h ? JSON.stringify({ ready: !!h.ready, error: h.error ? String(h.error) : null }) : null; })()`, 30000); } catch { /* ładuje się */ }
    if (s) {
      const o = JSON.parse(s);
      if (o.error) throw new Blad(`strona zgłosiła błąd: ${o.error}`);
      if (o.ready) break;
    }
    // arkusz: dziesiątki plików GLB (pełny — do ~150) i kompilacja przy jednym materiale
    const limitS = cfg.arkusz ? (cfg.rodzajArkusza === 'pelny' ? 480 : 240) : cfg.miasto ? 300 : 120;
    if (Date.now() - t0 > limitS * 1000) throw new Blad(`strona nie zgłosiła gotowości w ${limitS} s`);
    await sleep(250);
  }
  raport.gotowoscMs = Date.now() - t0;
  await wolaj('runFrames(10)');
  const stan0 = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
  raport.statsStart = stan0;
  if (!cfg.model && !cfg.arkusz && !cfg.miasto && args.out === undefined) cfg.out = resolve(repo, `.tmp/budynki-miasta/${stan0.model}`);
  mkdirSync(cfg.out, { recursive: true });

  let poSerii = false;
  for (const nazwa of cfg.kadry) {
    if (cfg.miasto && KADRY_MIASTA[nazwa][1] && !poSerii) {
      poSerii = true;
      raport.trafienia = JSON.parse(await ev(`JSON.stringify(${HAK}.serieTrafien())`));
      for (const t of raport.trafienia) console.log(`trafienie (${t.x}, ${t.y}): ${t.absorbed ? 'pochłonięte przez osłonę' : `cele zniszczone [${t.cele.destroyed}] uszkodzone [${t.cele.damaged}], klocki zniszczone ${t.klocki.zniszczone}, uszkodzone ${t.klocki.uszkodzone}`}${t.pod_oslona >= 0 ? ` (pod osłoną #${t.pod_oslona})` : ''}`);
    }
    const widok = cfg.miasto ? { dopasuj: true, ...KADRY_MIASTA[nazwa][0], ...cfg.widok } : { obrot: cfg.obrot, dopasuj: true, ...KADRY[nazwa], ...cfg.widok };
    await wolaj(`setView(${JSON.stringify(widok)})`);
    await wolaj(`runFrames(${cfg.klatki})`);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const png = Buffer.from(data, 'base64');
    writeFileSync(join(cfg.out, `${nazwa}.png`), png);
    const obraz = statystykiObrazu(png);
    raport.kadry[nazwa] = { plik: `${nazwa}.png`, widok, obraz };
    if (cfg.miasto) {
      const st = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
      const o = st.miasto.okno;
      raport.kadry[nazwa].miasto = { ccg: st.miasto.ccg, lz: st.miasto.lz, instancje: o.instancje, trojkatyWOknie: o.trojkaty, siatkiZInstancjami: o.siatkiZInstancjami, lampy: o.lampy, rysunki: st.klatka.rysunki, trojkatyKlatki: st.klatka.trojkaty, renderCpuMs: st.klatka.renderCpuMs, okno: [o.x, o.y], stany: st.miasto.stany, obrona: st.miasto.obrona };
      console.log(`  okno (${o.x}, ${o.y}): instancje ${o.instancje}, trójkąty ${o.trojkaty}, siatki ${o.siatkiZInstancjami}, rysunki ${st.klatka.rysunki}, lampy ${o.lampy}`);
    }
    console.log(`zrzut ${nazwa}: jasność ${obraz.jasnosc} przepalone ${obraz.przepalone}`);
    if (obraz.jednolity) throw new Blad(`kadr ${nazwa} jednolity (pusty obraz)`);
    const blad = await ev(`${HAK}.error ? String(${HAK}.error) : null`);
    if (blad) throw new Blad(`strona zgłosiła błąd po kadrze ${nazwa}: ${blad}`);
  }
  const stan1 = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
  raport.stats = stan1;
  if (stan1.bledy?.length) throw new Blad(`stats().bledy: ${JSON.stringify(stan1.bledy).slice(0, 600)}`);
  if (stan1.pipelineSync > 0) throw new Blad(`pipeline'y skompilowane w klatce: ${stan1.pipelineSync} (${stan1.pipelineSyncNazwy.join('; ')})`);
  if (stan1.pominieteRysunki > stan0.pominieteRysunki) throw new Blad(`rysunki pominięte w trakcie kadrów: ${stan1.pominieteRysunki - stan0.pominieteRysunki} (${stan1.pominieteNazwy.join('; ')})`);
}

przebieg().then(() => zakoncz(KOD.OK), (e) => { if (!(e instanceof Blad)) console.error(e); return zakoncz(e?.kod || KOD.BLAD, e); });
