// Zrzuty headless pokazu GRUNTU I DRÓG MIASTA (dema/drogi-miasta.html): kadry centrum, węzła autostrady i skrzyżowania
// w dzień i w nocy. Własny serwer Vite na wolnym porcie 5610–5690 (nigdy 5173 — tam gra użytkownika), JEDNA przeglądarka
// headless z WebGPU w takcie monitora (wzór: scripts/webgpu/budynki-zrzuty.mjs).
//
//   node scripts/webgpu/drogi-zrzuty.mjs [--out .tmp/drogi-miasta/zrzuty] [--rozm 1600x1000]
//        [--kadry centrum-dzien,centrum-noc,wezel-dzien,wezel-noc,skrzyzowanie-dzien,skrzyzowanie-noc]
//        [--query 'styl=ziemski&r=11'] [--widok '{"zoom":3}'] [--klatki 12] [--czekaj 600] [--mimoGry]
//   node scripts/webgpu/drogi-zrzuty.mjs --razem [--kadry …] [--query 'lz=1']   strona dema/miasto-razem.html (grunt
//        i drogi + osiedla wg planu): kadry centrum, arteria, wezel, nabrzeze, skrzyzowanie — dzień i noc
//        (domyślnie bez skrzyżowania); --out .tmp/drogi-miasta/razem
//   node scripts/webgpu/drogi-zrzuty.mjs --poziomy [--kadry …]   plansza poziomów zabudowy (`?plansza=2`): wszystkie
//        poziomy dzień / noc i kolumny poziomów 1–4 (p1…p4); --out .tmp/drogi-miasta/poziomy
//   node scripts/webgpu/drogi-zrzuty.mjs --plansza [--kadry …]   plansza kształtów strony złożonej (`?plansza=1`):
//        cała plansza dzień / noc, łuk ronda, koło, wycinek pierścienia, klin; --out .tmp/drogi-miasta/plansza
//   Strona złożona idzie BEZ Bellatora (`?statek=0` — kamera na kadr); `--statek 1` — z lotem (kadr przenosi okręt,
//        kamera za nim, zoom kadru lotu).
//   --miejsca zabawa,plac,ogrod [--zoomMiejsc 5] [--pochylenieMiejsc 40] [--nrMiejsca 0]   po kadrach: zbliżenie na
//        miejsce wypełnień (`src/game/cityPlan/wypelnienia.js`) danego rodzaju — największe z 25 najbliższych środka
//        ostatniego kadru (`--nrMiejsca k` — k-te z kolei), dzień i noc → miejsce-<rodzaj>-<pora>.png
//
// Wynik: <out>/<kadr>.png + <out>/raport.json (błędy konsoli, stats() strony: czasy budowy planu i gruntu, trójkąty,
// rysunki na kadr). NIEUDANE (kod 1): błąd konsoli albo strony, pusty kadr, pipeline skompilowany w klatce po
// odsłonięciu. Kody: 0 dobrze, 1 błąd, 2 złe argumenty, 3 użytkownik gra (bez Chrome), 4 cudza przeglądarka headless.
// Po zrzucie OBEJRZYJ pliki PNG.
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';
import { decodePng } from './png.mjs';

const KOD = { OK: 0, BLAD: 1, UZYCIE: 2, GRA: 3, KOLEJKA: 4 };
let STRONA = 'dema/drogi-miasta.html';
const HAK = 'window.__drogi';
const KADRY = {
  'centrum-dzien': { kadr: 'centrum', pora: 'dzien' },
  'centrum-noc': { kadr: 'centrum', pora: 'noc' },
  'wezel-dzien': { kadr: 'wezel', pora: 'dzien' },
  'wezel-noc': { kadr: 'wezel', pora: 'noc' },
  'skrzyzowanie-dzien': { kadr: 'skrzyzowanie', pora: 'dzien' },
  'skrzyzowanie-noc': { kadr: 'skrzyzowanie', pora: 'noc' },
  'arteria-dzien': { kadr: 'arteria', pora: 'dzien' },
  'arteria-noc': { kadr: 'arteria', pora: 'noc' },
  'nabrzeze-dzien': { kadr: 'nabrzeze', pora: 'dzien' },
  'nabrzeze-noc': { kadr: 'nabrzeze', pora: 'noc' },
  'rondo-dzien': { kadr: 'rondo', pora: 'dzien' },
  'rondo-noc': { kadr: 'rondo', pora: 'noc' },
  'plansza-dzien': { kadr: 'plansza', pora: 'dzien' },
  'plansza-noc': { kadr: 'plansza', pora: 'noc' },
  'luk-dzien': { kadr: 'luk', pora: 'dzien' },
  'kolo-dzien': { kadr: 'kolo', pora: 'dzien' },
  'wycinek-dzien': { kadr: 'wycinek', pora: 'dzien' },
  'klin-dzien': { kadr: 'klin', pora: 'dzien' },
  'poziom1-dzien': { kadr: 'poziom1', pora: 'dzien' },
  'poziom1-noc': { kadr: 'poziom1', pora: 'noc' },
  'poziom2-dzien': { kadr: 'poziom2', pora: 'dzien' },
  'poziom3-dzien': { kadr: 'poziom3', pora: 'dzien' },
  'poziom2-noc': { kadr: 'poziom2', pora: 'noc' },
  'poziom3-noc': { kadr: 'poziom3', pora: 'noc' },
  'poziomy-dzien': { kadr: 'poziomy', pora: 'dzien' },
  'poziomy-noc': { kadr: 'poziomy', pora: 'noc' },
  // lasy (strona złożona): skraj lasu przy autostradzie wylotowej, krawędź miasta z lasem, największy park planu
  'las-dzien': { kadr: 'las', pora: 'dzien' },
  'las-noc': { kadr: 'las', pora: 'noc' },
  'skraj-dzien': { kadr: 'skraj', pora: 'dzien' },
  'park-dzien': { kadr: 'park', pora: 'dzien' },
  'park-noc': { kadr: 'park', pora: 'noc' },
  'p1-dzien': { kadr: 'p1', pora: 'dzien' },
  'p2-dzien': { kadr: 'p2', pora: 'dzien' },
  'p3-dzien': { kadr: 'p3', pora: 'dzien' },
  'p4-dzien': { kadr: 'p4', pora: 'dzien' }
};
const KADRY_DROG = ['centrum-dzien', 'centrum-noc', 'wezel-dzien', 'wezel-noc', 'skrzyzowanie-dzien', 'skrzyzowanie-noc'];
const KADRY_PLANSZY = ['plansza-dzien', 'plansza-noc', 'luk-dzien', 'kolo-dzien', 'wycinek-dzien', 'klin-dzien'];
const KADRY_POZIOMOW = ['poziomy-dzien', 'poziomy-noc', 'p1-dzien', 'p2-dzien', 'p3-dzien', 'p4-dzien'];
const KADRY_RAZEM = ['centrum-dzien', 'centrum-noc', 'arteria-dzien', 'arteria-noc', 'wezel-dzien', 'wezel-noc', 'nabrzeze-dzien', 'nabrzeze-noc', 'rondo-dzien', 'rondo-noc'];
class Blad extends Error { constructor(m, kod = KOD.BLAD) { super(m); this.kod = kod; } }
const args = parseArgs();
const czytajJson = (s) => { s = String(s).trim(); try { return JSON.parse(s); } catch { return JSON.parse(s.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":')); } };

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

const raport = { narzedzie: 'scripts/webgpu/drogi-zrzuty.mjs', start: new Date().toISOString(), ok: false, kadry: {}, bledy: [] };
let vite = null, chrome = null, logs = null, blokada = null, out = null;
async function zakoncz(kod, blad) {
  if (logs) {
    const bledy = logs.errors().filter((l) => !/favicon\.ico/.test(l));
    raport.bledy = [...new Set(bledy)].slice(0, 60);
    if (kod === KOD.OK && bledy.length) { kod = KOD.BLAD; blad = new Error(`błędy konsoli: ${bledy.length}`); }
  }
  raport.kod = kod; raport.ok = kod === KOD.OK;
  if (blad) raport.blad = String(blad.message || blad);
  if (out) { try { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n'); } catch { /* bez raportu */ } }
  if (chrome) { try { await Promise.race([chrome.close(), sleep(15000)]); } catch { /* */ } }
  if (vite) { try { await Promise.race([vite.server.close(), sleep(8000)]); } catch { /* */ } }
  if (blokada) { try { unlinkSync(blokada); } catch { /* */ } }
  if (kod === KOD.OK) console.log(`gotowe: ${Object.keys(raport.kadry).join(', ')} w ${relative(repo, out).replace(/\\/g, '/')} — obejrzyj pliki PNG`);
  else { console.error(`NIEUDANE (kod ${kod}): ${raport.blad}`); for (const l of raport.bledy.slice(0, 12)) console.error(`  ${l}`); }
  process.exit(kod);
}
process.on('unhandledRejection', (e) => zakoncz(KOD.BLAD, e));

async function przebieg() {
  const rozm = /^(\d{3,5})x(\d{3,5})$/i.exec(String(args.rozm || '1600x1000'));
  if (!rozm) throw new Blad('--rozm: <szer>x<wys>', KOD.UZYCIE);
  const poziomy = args.poziomy !== undefined && !/^(0|false|nie)$/i.test(String(args.poziomy));
  const plansza = poziomy || (args.plansza !== undefined && !/^(0|false|nie)$/i.test(String(args.plansza)));
  const razem = plansza || (args.razem !== undefined && !/^(0|false|nie)$/i.test(String(args.razem)));
  if (razem) STRONA = 'dema/miasto-razem.html';
  const kadry = String(args.kadry || (poziomy ? KADRY_POZIOMOW : plansza ? KADRY_PLANSZY : razem ? KADRY_RAZEM : KADRY_DROG).join(',')).split(',').map((s) => s.trim()).filter(Boolean);
  if (kadry.some((k) => !KADRY[k])) throw new Blad(`--kadry: znane ${Object.keys(KADRY).join(', ')}`, KOD.UZYCIE);
  out = resolve(repo, String(args.out || (poziomy ? '.tmp/drogi-miasta/poziomy' : plansza ? '.tmp/drogi-miasta/plansza' : razem ? '.tmp/drogi-miasta/razem' : '.tmp/drogi-miasta/zrzuty')));
  const widokDod = args.widok !== undefined ? czytajJson(args.widok) : {};
  const gry = args.mimoGry ? [] : await gryUzytkownika();
  if (gry.length) throw new Blad(`użytkownik gra — zrzuty wstrzymane (${gry.join(', ')})`, KOD.GRA);
  const t0c = Date.now();
  for (;;) {
    const obce = (await obceProcesy()).filter((p) => /remote-debugging-port/.test(p.cmd));
    if (!obce.length) break;
    if ((Date.now() - t0c) / 1000 > Number(args.czekaj || 600)) throw new Blad('cudza przeglądarka headless dalej działa', KOD.KOLEJKA);
    await sleep(3000);
  }
  mkdirSync(resolve(repo, '.tmp/drogi-miasta'), { recursive: true });
  blokada = resolve(repo, '.tmp/drogi-miasta/zrzuty.lock');
  try { writeFileSync(blokada, String(process.pid), { flag: 'wx' }); } catch { blokada = null; throw new Blad('blokada .tmp/drogi-miasta/zrzuty.lock zajęta', KOD.KOLEJKA); }

  vite = await startVite(5610);
  if (Number(new URL(vite.base).port) === 5173) throw new Blad('Vite wstał na porcie gry');
  chrome = await startChrome({ width: Number(rozm[1]), height: Number(rozm[2]), takt: true });
  logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);
  const wolaj = (w) => ev(`(async () => { await ${HAK}.${w}; return true; })()`);
  const q = ['panel=0'];
  if (plansza) q.push(poziomy ? 'plansza=2' : 'plansza=1');
  // strona złożona domyślnie z lotem Bellatorem (kamera za okrętem) — kadry gruntu i zabudowy bez okrętu; `--statek 1` — z nim
  if (razem && !/^(1|true|tak)$/i.test(String(args.statek ?? '0'))) q.push('statek=0');
  if (args.query) q.push(String(args.query).replace(/^[?&]+/, ''));
  const adres = `${vite.base}/${STRONA}?${q.join('&')}`;
  raport.adres = adres;
  console.log(`strona ${adres}`);
  const nav = await cdp.send('Page.navigate', { url: adres });
  if (nav.errorText) throw new Blad(`nawigacja: ${nav.errorText}`);
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await ev(`(() => { const h = ${HAK}; return h ? JSON.stringify({ ready: !!h.ready, error: h.error ? String(h.error) : null }) : null; })()`, 30000); } catch { /* ładuje się */ }
    if (s) { const o = JSON.parse(s); if (o.error) throw new Blad(`strona zgłosiła błąd: ${o.error}`); if (o.ready) break; }
    if (Date.now() - t0 > 420000) throw new Blad('strona nie zgłosiła gotowości w 420 s');
    await sleep(250);
  }
  raport.gotowoscMs = Date.now() - t0;
  await wolaj('runFrames(6)');
  raport.statsStart = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
  const s0 = raport.statsStart;
  console.log(`plan ${s0.czasy.planMs} ms, grunt ${s0.czasy.gruntMs} ms, osiedla ${s0.czasy.osiedlaMs ?? 0} ms, rozgrzewka ${s0.czasy.rozgrzewkaMs} ms, od startu ${s0.czasy.odStartuMs} ms, siatki ${s0.siatki}, trójkąty gruntu ${s0.trojkatySiatek}`);
  if (s0.osiedla) console.log(`osiedla: pozycje ${s0.osiedla.pozycje}, partie ${s0.osiedla.partie}, lz ${JSON.stringify(s0.osiedla.lz?.tekstury ?? null)}`);
  if (s0.uwagi?.length) console.log(`uwagi strony: ${s0.uwagi.slice(0, 6).join(' | ')}`);
  mkdirSync(out, { recursive: true });
  // `--zoomy 0.3,0.8,1.6` — każdy kadr przy każdym zoomie [px/m] → <kadr>-z<zoom>.png (seria lasów, pasma szczegółu)
  const zoomy = args.zoomy ? String(args.zoomy).split(',').map(Number).filter((v) => v > 0) : [null];
  for (const [kadrN, zoomK] of kadry.flatMap((k) => zoomy.map((zz) => [k, zz]))) {
    const nazwa = zoomK ? `${kadrN}-z${zoomK}` : kadrN;
    const widok = { ...KADRY[kadrN], ...widokDod, ...(zoomK ? { zoom: zoomK } : {}) };
    await wolaj(`setView(${JSON.stringify(widok)})`);
    await wolaj(`runFrames(${Math.max(2, Number(args.klatki || 12) | 0)})`);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const png = Buffer.from(data, 'base64');
    writeFileSync(join(out, `${nazwa}.png`), png);
    const obraz = statystykiObrazu(png);
    const st = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
    const la = st.lasy ? { pasmo: st.lasy.pasmo, zoom: st.lasy.zoom, f: st.lasy.fq, instancje: st.lasy.instancje, trojkaty: st.lasy.trojkaty, rysunki: st.lasy.rysunki, komorki: st.lasy.komorki, czasy: st.lasy.czasy } : null;
    // styl Terra Nova (`?zabudowa=tn`): budowle w kadrze i w cieniu (poziomy na egzemplarz), pamięć geometrii
    const tn = st.terraNova ? { trojkaty: st.terraNova.obraz.trojkaty, rysunki: st.terraNova.obraz.rysunki, instancje: st.terraNova.obraz.instancje, egzemplarze: st.terraNova.obraz.egzemplarze, geometriaMb: st.terraNova.obraz.geometriaTnMb } : null;
    raport.kadry[nazwa] = { plik: `${nazwa}.png`, widok, obraz, klatka: st.klatka, gpu: st.gpu ?? null, osiedla: st.osiedla?.okno ?? null, lasy: la, ...(tn ? { terraNova: tn } : {}) };
    console.log(`zrzut ${nazwa}: jasność ${obraz.jasnosc}, rysunki ${st.klatka.rysunki}, trójkąty ${st.klatka.trojkaty}, CPU renderu ${st.klatka.renderCpuMs} ms${st.gpu?.renderMs ? `, GPU ${st.gpu.renderMs.p50} ms` : ''}${st.osiedla ? `, instancje ${st.osiedla.okno.instancje}` : ''}${la ? `, lasy ${la.pasmo} f ${la.f}: ${la.instancje} drzew, ${la.trojkaty} tr., ${la.rysunki} rys., komórki ${la.komorki.gotowe}/${la.komorki.wOknie}` : ''}`);
    if (obraz.jednolity) throw new Blad(`kadr ${nazwa} jednolity (pusty obraz)`);
  }
  // MIEJSCA WYPEŁNIEŃ: zbliżenie na plac zabaw / plac / ogród najbliżej środka ostatniego kadru, dzień i noc
  if (args.miejsca) {
    const wszystkie = JSON.parse(await ev(`JSON.stringify(${HAK}.miejscaWypelnien ? ${HAK}.miejscaWypelnien() : [])`));
    const sr = JSON.parse(await ev(`JSON.stringify(${HAK}.stats().widok)`));
    const zoom = Number(args.zoomMiejsc || 5), poch = Number(args.pochylenieMiejsc || 40), nr = Math.max(0, Number(args.nrMiejsca || 0) | 0);
    raport.miejsca = {};
    for (const rodzaj of String(args.miejsca).split(',').map((s) => s.trim()).filter(Boolean)) {
      const lista = wszystkie.filter((m) => m.rodzaj === rodzaj).sort((a, b) => Math.hypot(a.x - sr.x, a.y - sr.y) - Math.hypot(b.x - sr.x, b.y - sr.y));
      // domyślnie największe z 25 najbliższych (pełne miejsce w kadrze); `--nrMiejsca k` — k-te z kolei
      const m = args.nrMiejsca !== undefined ? lista[Math.min(nr, lista.length - 1)] : lista.slice(0, 25).reduce((a, q) => (q.r > a.r ? q : a), lista[0]);
      if (!m) { console.log(`miejsce ${rodzaj}: brak w układzie`); continue; }
      for (const pora of ['dzien', 'noc']) {
        const nazwa = `miejsce-${rodzaj}-${pora}`;
        const widok = { x: m.x, y: m.y, zoom, pochylenie: poch, pora };
        await wolaj(`setView(${JSON.stringify(widok)})`);
        await wolaj(`runFrames(${Math.max(2, Number(args.klatki || 12) | 0)})`);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        const png = Buffer.from(data, 'base64');
        writeFileSync(join(out, `${nazwa}.png`), png);
        const st1 = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
        raport.kadry[nazwa] = { plik: `${nazwa}.png`, widok, miejsce: m, obraz: statystykiObrazu(png), klatka: st1.klatka, wypelnienia: st1.wypelnienia?.propy ?? null };
        console.log(`zrzut ${nazwa}: (${Math.round(m.x)}, ${Math.round(m.y)}) r ${m.r}, propy w oknie ${st1.wypelnienia?.propy?.instancje ?? '—'}, trójkąty ${st1.klatka.trojkaty}`);
      }
    }
  }
  const st = JSON.parse(await ev(`JSON.stringify(${HAK}.stats())`));
  raport.stats = st;
  if (st.bledy?.length) throw new Blad(`stats().bledy: ${JSON.stringify(st.bledy).slice(0, 600)}`);
  if (st.pipelineSync > 0) throw new Blad(`pipeline'y skompilowane w klatce: ${st.pipelineSync} (${st.pipelineSyncNazwy.join('; ')})`);
}

przebieg().then(() => zakoncz(KOD.OK), (e) => { if (!(e instanceof Blad)) console.error(e); return zakoncz(e?.kod || KOD.BLAD, e); });
