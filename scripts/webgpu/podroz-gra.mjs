// PODRÓŻ MIĘDZY UKŁADAMI W PRAWDZIWEJ GRZE (etap 1A strefy międzygwiezdnej, 2026-11-24; reguła `strefa-w-grze`,
// docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”, „Sprawdzenie całości”). Na tryb renderu (domyślnie oba po
// kolei: worker, off) świeża przeglądarka i serwer Vite:
//   1. Słońce (`?uklad=sol`), „Nowa gra” (bez kampanii), Atlas w punkcie skoku NE (róg świata) — znaczniki w HUD-zie,
//      CIC i na radarze, podgląd mapy gwiezdnej (P3, klawisz mapy), „WYZNACZ KURS” do Alfa Centauri;
//   2. wylot rogiem (P1, bez przeładowania — znacznik strony przeżywa) → tryb strefy, lot autopilotem do celu trasy;
//   3. F5 w strefie: statek strefy przesunięty hakiem, zapis z `beforeunload` (jak F5 gracza) → strona bez `?uklad=`
//      (układ z zapisu) → „Wczytaj” → tryb strefy od startu w miejscu sprzed F5 (położenie, paliwo, zegar);
//   4. przylot do innego układu (P2b): punkt skoku Alfa Centauri → skok → przeładowanie `?uklad=alfa-centauri&
//      wczytaj=1&przejscie=arrive` → przejście wznowione z sessionStorage (`ZoneDev.stats().resumedFrom`, rekord
//      zdjęty), Atlas w rogu wejścia, kurs na gwiazdę, pełny bak, układ odwiedzony;
//   5. F5 w układzie: Atlas przesunięty, zapis z `beforeunload` → strona bez `?uklad=` → „Wczytaj” → ten sam układ
//      i miejsce sprzed F5;
//   6. powrót do strefy (P1) i do układu strony bez przeładowania (P2a);
//   7. zapis w strefie, strona INNEGO układu (`?uklad=sol`) → „Wczytaj” → `reloadIntoVoid` (`?strefa=1&wczytaj=1`)
//      → tryb strefy w tym samym miejscu;
//   8. strona pustki wprost (`?strefa=1`) z zapisem w strefie — „Wczytaj”, tryb strefy;
//  8b. strona pustki z `?strefaObraz=0` (ZoneView.usable false) — obraz zastępczy nakładki 2D, strefa nie czarna (zrzut).
// Przy wylocie (krok 2) zakrycie ma schodzić dopiero przy gotowym obrazie strefy (`hold` czeka na ZoneView.ready).
// ETAP 2 — bitwa w strefie (`--bitwa 0` pomija; reguła `strefa-w-grze`, „Etap 2”):
//   9. przechwycenie na stronie pustki (`ZoneDev.encounter(null, 'pirate')`, bez przeładowania) → tryb bitwy, Atlas w
//      miejscu bitwy z pędem, fala piratów z warpa 8–14 km (uzbrojeni), wezwanie wsparcia w bitwie;
//  10. F5 w bitwie: zapis z początku spotkania → spotkanie od początku (ten sam skład, 0 zniszczonych);
//  11. zwycięstwo (`ZoneDev.killEnemies` — zwykła ścieżka śmierci, kolejne fale), łup wiązką do ładowni i ogniwa paliwa
//      strefy, skok z pola (P5) → tryb strefy w miejscu bitwy, banda GONE, świat bitwy pusty;
//  12. ucieczka: atak gracza na inną bandę, skok zablokowany < 30 km, zestrzelenie, odskok (`fleeEnemies`), skok → banda
//      ze stratami (`losses`) i przerwą w pościgu;
//  13. przechwycenie na stronie UKŁADU: zapis `battle`, przeładowanie `?strefa=1&wczytaj=1&przejscie=intercept`,
//      przejście wznowione z sessionStorage, bitwa z tą bandą.
// Warunki: 0 błędów konsoli strony i workera, 0 pipeline'ów synchronicznych (dziennik workera `[render.worker]
// pipeline sync`, `__harness.pipes` strony) — liczone NA STRONĘ: przed każdą nawigacją i przeładowaniem przejścia
// wynik strony (błędy, nazwy pipeline'ów) idzie do `strony[]` raportu. W trybie `off` cztery pipeline'y PMREM
// (`ZNANE_SYNC_OFF`, istniejące — `shipModels3DGame.js`, decyzja 2026-11-24: zostają) są na liście `syncZnane` strony
// i nie psują wyniku. Zrzuty: <out>/<tag>/<tryb>__<krok>.png, wynik: <out>/<tag>/wynik.json.
// Kroki gry tylko przez `__harness.step()` (zegar harnessu). Strażnik ciszy: start, gdy żaden inny harness
// (`node scripts/….mjs`, Chrome z portem debugowania) nie działa przez `--cisza` s (domyślnie 20; 0 — bez czekania).
//
// GRA UŻYTKOWNIKA (decyzja 2026-11-24): mecz LoL (`League of Legends.exe`) albo `rs2client.exe`, Forza Horizon 6 (`forzahorizon6.exe`) — przebieg nie rusza,
// a w trakcie (sprawdzenie co 15 s) jest przerywany (kod 4); sam klient LoL nie blokuje. Domyślnie limit klatek gry 60
// (`?limitKlatek=60`, `--limit 0` — bez) i Chrome z taktem monitora (`HULLFALL_HARNESS_TAKT=1`); zegar harnessu
// (`__harness.step`) omija limit.
//
// LIMITY CZASU (2026-11-24 — przebieg wisiał godzinę na stronie, która przestała odpowiadać na CDP przy zerowym
// procesorze): każde wołanie CDP ma limit po stronie node (`Runtime.evaluate` z `timeout` pilnuje tylko renderer —
// zawieszony renderer nie odpowiada wcale), każdy krok — `--limitKroku` s (domyślnie 90; wczytanie strony 240), cały
// przebieg jednego trybu — `--limitPrzebiegu` min (domyślnie 24 — z bitwą). Po limicie: zrzut (jeśli strona odpowie), stan
// `ZoneDev.stats()`, raport częściowy z nazwą kroku, zamknięcie Chrome i kod wyjścia 1 — maszyna wolna dla innych.
//
//   node scripts/webgpu/podroz-gra.mjs [--tryby worker,off] [--tag nazwa] [--out .tmp/podroz] [--port 5491]
//        [--cel alfa-centauri] [--cisza 20] [--limit 60] [--limitKroku 90] [--limitPrzebiegu 24] [--bitwa 1] [--f5 reload|navigate]
//        [--tylkoStrony 1]
// Krok 0: strony układu bez domu `--cel` i pustki (Słońce z `--stronySol 1` — zajmuje kilka GB pamięci, trasa i tak
// je wczytuje) startują z nową grą bez błędów konsoli — przed trasą; `--tylkoStrony 1` — sam ten krok (szybkie
// sprawdzenie przed zgłoszeniem do scalenia). Nastawy obciążenia (2026-11-25): `?limitKlatek=30`, okno 1280 × 720.
// GRANICA UKŁADU (2026-11-25): wyloty przez przelot granicy (Enter = TRAVEL TO kursem; `ZoneDev.toBoundary` +
// `crossBoundary`), przyloty przez wlot do okręgu układu w strefie (`ZoneDev.toJumpPoint(id, róg, true)`), granica
// zamknięta — fregata zwiadu poza okrętem (ściana, komunikat, odwołanie, otwarcie po powrocie).
// Kroki F5 (3, 5, 8, 10) idą przez `Page.reload` (klawisz F5 gracza, bez nowego wpisu historii; `--f5 navigate` — dawna
// nawigacja); po każdym przeładowaniu z gry (P2b, „Wczytaj” → reloadIntoVoid, przechwycenie na stronie układu) długość
// historii karty ma zostać ta sama — strażnik `location.replace` (bfcache: stara strona z workerem i urządzeniem GPU).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';
import { decodePng } from './png.mjs';

const args = parseArgs();
const modes = String(args.tryby || 'worker,off').split(',').map((s) => s.trim()).filter(Boolean);
const tag = String(args.tag || 'podroz');
const out = resolve(repo, args.out || '.tmp/podroz', tag);
const TARGET = String(args.cel || 'alfa-centauri');
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
// dziennik kolejki rozgrzewki workera (`[render.worker] rozgrzewka (…)`) wymienia grupy po nazwie — „dysze SIDE (WebGPU)”
// pasowało do wzorca błędów WebGPU z `wspolne.mjs`, choć to zwykły log
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys|\[render\.worker\] rozgrzewka \(/;
const CISZA = Number(args.cisza ?? 20);
const LIMIT = Number(args.limit ?? 30);
const STEP_LIMIT = Math.max(10, Number(args.limitKroku ?? 90)) * 1000;
const LOAD_LIMIT = Math.max(STEP_LIMIT, 240000);
const RUN_LIMIT = Math.max(1, Number(args.limitPrzebiegu ?? 24)) * 60000;
// Przejście, które włącza scenę strefy, trzyma `hold`, póki obraz strefy (1B) nie jest gotowy — w trybie off obrazy tła
// wgrywa kolejka „w wolnej chwili” (do ~14 s po starcie strony); limit kontrolera 20 s = 1200 kroków harnessu
const TR_FRAMES = 1500;
/** Kroki bitwy w strefie (etap 2): `--bitwa 0` — sam przebieg 1A. */
const BITWA = Number(args.bitwa ?? 1) !== 0;
/** `--tylkoStrony 1` — sam krok 0 (trzy strony startują bez błędów: Słońce, układ bez domu, pustka), bez trasy. */
const ONLY_PAGES = Number(args.tylkoStrony ?? 0) !== 0;
/**
 * `--czasy 1` — sam POMIAR przylotu z przeładowaniem (zgłoszenie użytkownika 2026-11-25: „wlot do układu pokazuje main
 * menu, potem ładowanie strasznie długie”): start na `--czasyStart` (alfa-centauri), przylot do układu proceduralnego
 * `--czasyCel` (hf-0004) i do Słońca; oś czasu od `location.replace` starej strony (znaczniki `window.__pageT`, kroki
 * `__startSteps`, nawigacja), zrzuty pierwszych klatek nowego dokumentu, dziennik przygotowania workera →
 * `.tmp/strefa/ladowanie-przylotu.md` (+ `czasy.json` w katalogu wyniku).
 */
const CZASY = Number(args.czasy ?? 0) !== 0;
/**
 * `--skala 1` — SKALA EKRANU STREFY (zgłoszenie 2026-11-27: „na mapie gwiezdnej wszystko za małe, przybliżenie
 * zablokowane”; jednostka ekranu `src/render/zoneScreen.js`): strona pustki, nowa gra (tryb strefy), Atlas przy
 * widocznej flocie, trzy zoomy (cała mapa, lot, najbliżej) — zrzuty `<tryb>__skala-<W>x<H>-<zoom>.png`, rozmiary w px
 * z liczb gry (gwiazda, Atlas, fregata, promień granicy, najmniejszy napis) i kliknięcia (wybór układu na mapie,
 * „WYZNACZ KURS”) przez CDP. `--okno 5120x1440` — rozmiar okna (domyślnie 1280 × 720).
 */
const SKALA = Number(args.skala ?? 0) !== 0;
/**
 * `--kontakt 1` — SPOTKANIA FLOT (rozmowa z flotą; słowa użytkownika 2026-12-01: „najpierw dolatujemy do floty i możemy
 * z nimi gadać”; reguła `strefa-w-grze`, § „Spotkania flot”): strona pustki, nowa gra, banda dopada Atlasa → panel
 * rozmowy (czas strefy stoi), okup (kredyty, banda odpuszcza), konwój (wieści — klik myszą w wybór), patrol (zgłoszenie),
 * Esc w rozmowie (odlot, nie menu), F5 w rozmowie (banda dopada od nowa), ucieczka, „Walcz” klawiszem 1 → bitwa.
 * Zrzuty `<tryb>__kontakt-*.png`. `--kontaktZrzut 1` — sam panel bandy (zrzut w oknie `--okno`) i koniec.
 */
const KONTAKT = Number(args.kontakt ?? 0) !== 0;
const KONTAKT_ZRZUT = Number(args.kontaktZrzut ?? 0) !== 0;
const OKNO = (() => { const m = /^(\d+)x(\d+)$/.exec(String(args.okno || '1280x720')); return m ? { w: +m[1], h: +m[2] } : { w: 1280, h: 720 }; })();
const CZASY_START = String(args.czasyStart || 'alfa-centauri');
const CZASY_PROC = String(args.czasyCel || 'hf-0004');
const czasyMd = { started: false };
/**
 * `--czasyProfil 1` (z `--czasy 1`): profil CPU WORKERA RENDERU przez cały przylot (Profiler CDP, próbka 500 µs, od
 * podpięcia workera nowej strony do końca przejścia) → `<tryb>__czasy-<cel>.cpuprofile` i podział czasu wątku: praca
 * kontra bezczynność, praca wg modułu gry (najgłębsza ramka spod `/src/` w stosie: pas, planety generatora, rozgrzewka,
 * ring…), co 1 s — pytanie „wątek stoi czy jest zajęty” (budowa pasa w workerze 19–20 s, na stronie 3 s).
 */
const CZASY_PROFIL = CZASY && Number(args.czasyProfil ?? 0) !== 0;
const WK_PROF = { arm: false, sid: null, cdp: null, id: 8000000, started: false };
function wkProfSend(method, params = {}) {
  const c = WK_PROF.cdp;
  if (!c || !WK_PROF.sid) return Promise.reject(new Error('brak sesji workera renderu'));
  const id = ++WK_PROF.id;
  c.ws.send(JSON.stringify({ id, method, params, sessionId: WK_PROF.sid }));
  return new Promise((ok, reject) => c.pending.set(id, { ok, reject }));
}
/** Kategoria ramki: moduł gry spod `/src/` (ścieżka względna), `three`, reszta — po nazwie. */
function wkProfCat(cf) {
  const u = String(cf.url || '');
  const m = /\/src\/([^?#]+)/.exec(u);
  if (!m) return null;
  const p = m[1];
  if (p.startsWith('3d/asteroids/') || p.startsWith('game/asteroid') || p.startsWith('game/beltWorld')) return 'pas';
  if (p.startsWith('3d/planetGen') || p.startsWith('3d/planetGenGame')) return 'planety generatora';
  if (p.startsWith('3d/haloRing/') || p.startsWith('game/haloRing')) return 'ring';
  if (p.startsWith('3d/rozgrzewka')) return 'rozgrzewka (kolejka)';
  if (p.startsWith('3d/planet3d')) return 'planety (ręczne)';
  if (p.startsWith('3d/sector/') || p.startsWith('3d/zoneFx/')) return 'strefa';
  if (p.startsWith('render/render.worker')) return 'worker (init, wiadomości)';
  if (p.startsWith('3d/core3d')) return 'core3d';
  return `inne: ${p.split('/').slice(0, 2).join('/')}`;
}
/** Podział profilu: praca / bezczynność, praca wg kategorii (cała i w oknach 1 s). */
function wkProfSummary(profile) {
  const byId = new Map();
  for (const n of profile.nodes) byId.set(n.id, n);
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const catOf = new Map();
  const cat = (id) => {
    if (catOf.has(id)) return catOf.get(id);
    const n = byId.get(id);
    const fn = n.callFrame.functionName;
    let c;
    if (fn === '(idle)') c = '(bezczynność)';
    else if (fn === '(garbage collector)') c = '(GC)';
    else if (fn === '(program)') c = '(program)';
    else if (fn === '(root)') c = '(bezczynność)';
    else {
      c = null;
      for (let k = id; k !== undefined && c === null; k = parent.get(k)) c = wkProfCat(byId.get(k).callFrame);
      if (c === null) c = 'poza grą (three, przeglądarka)';
    }
    catOf.set(id, c);
    return c;
  };
  const tot = {};
  const sec = [];
  let t = 0;
  for (let i = 0; i < profile.samples.length; i++) {
    const dt = (profile.timeDeltas[i] || 0) / 1000;
    t += dt;
    const c = cat(profile.samples[i]);
    tot[c] = (tot[c] || 0) + dt;
    const s = Math.floor(t / 1000);
    const row = sec[s] || (sec[s] = {});
    row[c] = (row[c] || 0) + dt;
  }
  const r = (v) => Math.round(v);
  const total = Object.values(tot).reduce((a, b) => a + b, 0);
  const idle = tot['(bezczynność)'] || 0;
  return {
    ms: r(total), idle: r(idle), busy: r(total - idle),
    cat: Object.fromEntries(Object.entries(tot).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, r(v)])),
    perSec: sec.map((row) => { const o = {}; for (const [k, v] of Object.entries(row || {})) if (v >= 20) o[k] = r(v); return o; })
  };
}
const CZASY_NAZWY = Object.freeze({
  stara: 'przeładowanie z gry (stara strona: location.replace)', nowy: 'nowy dokument (początek nawigacji)',
  responseEnd: 'odpowiedź serwera (responseEnd)', naglowek: 'skrypt w <head>', domInteractive: 'DOM sparsowany (domInteractive)',
  dcl: 'DOMContentLoaded', modul: 'moduł gry ruszył (graf importów wczytany i wykonany)', modulKoniec: 'koniec ciała modułu gry',
  load: 'zdarzenie load', wczytanie: 'loadGameFromSave', ekonomia: 'ekonomia z zapisu gotowa (worker ruchu)',
  startGame: 'startGame', zapis: 'zapis gracza i strefy zastosowany', krok_audio: 'dźwięk, modele broni',
  krok_menuZjechalo: 'czekanie na zjazd menu', krok_npcFlota: 'NPC, flota', krok_cienPol: 'cień pól pasa',
  krok_pas: 'pas (bank skał w workerze)', krok_wydobycie: 'wydobycie (platforma, fizyka skał)', krok_nea: 'przelot NEA',
  krok_komety: 'komety (+ klatka po pasie)', krok_npcStep: 'wstępna symulacja NPC',
  krok_planety: 'planety (tryb off)', krok_obrazStrefyInit: 'obraz strefy: init', krok_flush: 'rozgrzewka strony (tryb off)',
  krok_workerScena: 'worker: scena gotowa (prepare)', krok_workerKlatkaZero: 'worker: klatka zero, passy, stacje (prepare)',
  krok_fade: 'tło menu: najazd ≥ 2,2 s + wygaszenie', krok_petla: 'pętla gry ruszyła', krok_pierwszaKlatka: 'pierwsza klatka gry',
  krok_koniecLadowania: 'ekran ładowania schowany', przejscie_hold: 'przejście wznowione (hold)', przejscie_in: 'faza in',
  przejscie_settle: 'faza settle', przejscie_done: 'koniec przejścia', ekranPrzylotuZdjety: 'ekran ładowania przylotu zdjęty'
});
/** Oś czasu przylotu: znaczniki [ms od location.replace starej strony], posortowane, z odcinkami. */
function czasyOs(rec) {
  const T = rec.T || {};
  const base = Number.isFinite(T.stara) ? T.stara : 0;
  const ev = [];
  const put = (k, v) => { if (Number.isFinite(v)) ev.push({ k, t: Math.round(v - base) }); };
  put('stara', base);
  put('nowy', 0);
  for (const k of ['responseEnd', 'domInteractive', 'dcl', 'load']) put(k, rec.nav?.[k]);
  for (const [k, v] of Object.entries(T)) if (k !== 'stara') put(k, v);
  ev.sort((a, b) => a.t - b.t);
  for (let i = 0; i < ev.length; i++) ev[i].d = i ? ev[i].t - ev[i - 1].t : 0;
  return ev;
}
function czasyMarkdown(mode, list) {
  const out = [`## Tryb ${mode}`, ''];
  for (const rec of list) {
    out.push(`### Przylot z przeładowaniem: ${rec.label} (\`${rec.target}\`)`, '', '| ms od przeładowania | odcinek [ms] | zdarzenie |', '|---:|---:|---|');
    for (const e of czasyOs(rec)) out.push(`| ${e.t} | ${e.d} | ${CZASY_NAZWY[e.k] || e.k} |`);
    if (rec.worker?.length) { out.push('', 'Worker renderu (dziennik):', ''); for (const l of rec.worker) out.push(`- \`${String(l).slice(0, 220)}\``); }
    if (rec.prof && !rec.prof.blad) {
      const p = rec.prof;
      out.push('', `Profil CPU workera renderu (od podpięcia do końca przejścia): ${p.ms} ms, praca ${p.busy} ms, bezczynność ${p.idle} ms`, '',
        '| kategoria | ms |', '|---|---:|', ...Object.entries(p.cat).map(([k, v]) => `| ${k} | ${v} |`), '',
        'Co 1 s (ms pracy wg kategorii, bez bezczynności; ≥ 20 ms):', '');
      p.perSec.forEach((row, i) => { const busy = Object.entries(row).filter(([k]) => k !== '(bezczynność)'); out.push(`- ${i} s: bezczynność ${row['(bezczynność)'] || 0} · ${busy.map(([k, v]) => `${k} ${v}`).join(', ')}`); });
    }
    if (rec.beltPage) { const b = rec.beltPage, s = b.steps || {}, r = (v) => Math.round(v || 0); out.push('', `Pas strony (tryb off): bank skał ${b.bakeMs} ms, budowa ${b.initMs - b.bakeMs} ms, rozgrzewka ${b.gpuMs - b.initMs} ms; bank: przygotowanie ${r(s.prepMs)}, kompilacja CPU ${r(s.compileCpuMs)} / czekanie ${r(s.compileWaitMs)}, rysunki ${r(s.procCpuMs)}, odczyt czekanie ${r(s.readWaitMs)}, mapy ${r(s.parseMs)}, normalne i maski ${r(s.finishCpuMs)} ms`); }
    if (rec.pos) out.push('', `Atlas przy przygotowaniu sceny: ${JSON.stringify(rec.pos.prep)} (${rec.pos.sunDist} j. od gwiazdy), z zapisu: ${JSON.stringify(rec.pos.save)} (${rec.pos.saveSunDist} j.)`);
    if (rec.res) out.push('', `Zasoby dokumentu: ${rec.res.n}, moduły JS przed startem modułu gry: ${rec.res.js} (${rec.res.jsKB} KB), ostatni do ${rec.res.jsEnd} ms od początku dokumentu`);
    if (rec.zrzuty?.length) out.push('', `Zrzuty pierwszych klatek nowego dokumentu: ${rec.zrzuty.map((z) => `\`${z.plik}\` (${z.stan})`).join(', ')}`);
    out.push('');
  }
  return out.join('\n');
}
/** Strony kroku 0: Słońce (dom), układ bez domu (cel trasy), strona pustki. */
const START_PAGES = Object.freeze([
  ...(Number(args.stronySol ?? 0) ? [['&uklad=sol', 'start: Słońce']] : []),
  [`&uklad=${String(args.cel || 'alfa-centauri')}`, 'start: układ bez domu'], ['&strefa=1', 'start: pustka (?strefa=1)']]);
/**
 * Kroki „F5”: `reload` (domyślnie) — `Page.reload` jak klawisz F5 gracza, bez nowego wpisu historii; `navigate` — dawne
 * zachowanie (nawigacja do adresu: nowy wpis historii, stara strona może zostać w bfcache razem z workerem renderu
 * i urządzeniem GPU — wzór `przeladowania-gra.mjs`). Nawigacje, które w grze są zmianą adresu, zostają nawigacjami.
 */
const F5 = String(args.f5 || 'reload');
let abortCurrent = null;   // przerwanie bieżącego trybu (limit, mecz) — odrzuca czekające wołania CDP
if (process.env.HULLFALL_HARNESS_TAKT === undefined) process.env.HULLFALL_HARNESS_TAKT = '1';

// ── mecz użytkownika (League of Legends.exe, rs2client.exe, forzahorizon6.exe) — przebieg nie rusza albo przerywa się ─────────────
function meczTrwa() {
  return new Promise((ok) => execFile('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }, (err, stdout) => {
    ok(/League of Legends\.exe|rs2client\.exe|forzahorizon6\.exe/i.test(String(stdout || '')));
  }));
}
let meczPrzerwal = false;
/** Zawieszony Chrome (zamknięcie nie wraca): zabicie drzewa Chrome — potomków tego procesu. */
function killMyChrome() {
  const cmd = `Get-CimInstance Win32_Process -Filter "ParentProcessId=${process.pid} AND Name='chrome.exe'" | ForEach-Object { $_.ProcessId }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 20000 }, (err, stdout) => {
    const pids = String(stdout || '').split(/\s+/).map((x) => Number(x)).filter((x) => x > 0);
    if (!pids.length) { ok(0); return; }
    execFile('taskkill', ['/T', '/F', ...pids.flatMap((pid) => ['/PID', String(pid)])], { windowsHide: true, timeout: 20000 }, () => ok(pids.length));
  }));
}
let biezacaStrona = null;

// ── strażnik ciszy (reguła wspólna sesji strefy, 2026-11-24) ───────────────────────────────────────────────────
// (1) maszyna ZAJĘTA tylko wtedy, gdy działa cudzy Chrome / Electron z `--remote-debugging-port` (nie potomek tego
// procesu) — czekamy do jego końca; (2) cudzy harness, który tylko czeka (`node scripts/webgpu/….mjs` bez własnego
// Chrome), ma pierwszeństwo wyłącznie, gdy jest STARSZY od tego procesu (czas startu), i najwyżej przez 60 s;
// (3) mecz użytkownika — osobny strażnik (wyżej), przed wszystkim.
function procesy() {
  const cmd = `Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.Name)|$(if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToString('o') } else { '' })|$($_.CommandLine)" }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => {
    const all = [];
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const p = line.split('|');
      if (p.length < 5) continue;
      all.push({ pid: Number(p[0]), ppid: Number(p[1]), name: p[2].toLowerCase(), start: Date.parse(p[3]) || 0, c: p.slice(4).join('|') });
    }
    ok(all);
  }));
}
async function obceProcesy() {
  const all = await procesy();
  const parent = new Map(all.map((p) => [p.pid, p.ppid]));
  const ancestorOf = (pid, anc) => { for (let i = 0; i < 6 && pid; i++) { if (pid === anc) return true; pid = parent.get(pid); } return false; };
  const me = all.find((p) => p.pid === process.pid);
  const myStart = me?.start || Date.now();
  const chromes = all.filter((p) => p.name !== 'node.exe' && /--remote-debugging-port=\d+/.test(p.c) && !ancestorOf(p.pid, process.pid));
  const harnesses = all.filter((p) => p.name === 'node.exe' && p.pid !== process.pid && !ancestorOf(p.pid, process.pid)
    && /scripts[\\/]webgpu[\\/][^"'\s]*\.mjs/i.test(p.c));
  // harness z własnym Chrome to „zajęte” (Chrome wyżej); czekający bez Chrome — pierwszeństwo tylko starszy
  const waitingOlder = harnesses.filter((h) => !chromes.some((c) => ancestorOf(c.pid, h.pid)) && h.start > 0 && h.start < myStart);
  return {
    busy: chromes.map((p) => ({ pid: p.pid, cmd: p.c.slice(0, 160) })),
    older: waitingOlder.map((p) => ({ pid: p.pid, cmd: p.c.slice(0, 160) }))
  };
}
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  let quietFrom = Date.now();
  let olderSince = 0;
  for (;;) {
    const { busy, older } = await obceProcesy();
    if (busy.length) {
      console.log(`cisza: zajęte — cudzy Chrome (${busy.length}): ${busy.slice(0, 2).map((o) => o.cmd.slice(0, 100)).join(' | ')}`);
      if (Date.now() - t0 > 1800 * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: true };
      await sleep(15000);
      quietFrom = Date.now();
      continue;
    }
    if (older.length) {
      if (!olderSince) olderSince = Date.now();
      if (Date.now() - olderSince < 60000) {
        console.log(`cisza: starszy czekający harness ma pierwszeństwo (do 60 s): ${older[0].cmd.slice(0, 100)}`);
        await sleep(5000);
        quietFrom = Date.now();
        continue;
      }
    }
    if (Date.now() - quietFrom >= CISZA * 1000 || (olderSince && Date.now() - olderSince >= 60000)) {
      return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false, pierwszenstwo_s: olderSince ? Math.round((Date.now() - olderSince) / 1000) : 0 };
    }
    await sleep(5000);
  }
}

async function openPage(port) {
  const { server, base } = await startVite(port);
  // 1280 × 720 — limit obciążenia karty (użytkownik gra; decyzja sesji prowadzącej 2026-11-25)
  const chrome = await startChrome({ width: OKNO.w, height: OKNO.h });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const workerLogs = [];
  let msgId = 900000;
  cdp.on((msg) => {
    if (msg.method === 'Target.attachedToTarget') {
      const sessionId = msg.params.sessionId;
      for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId }));
      // `--czasyProfil`: worker renderu nowej strony — profil CPU od podpięcia
      if (msg.params.targetInfo?.type === 'worker' && /render\.worker/.test(msg.params.targetInfo.url || '')) {
        WK_PROF.sid = sessionId;
        WK_PROF.cdp = cdp;
        WK_PROF.started = false;
        if (WK_PROF.arm) {
          WK_PROF.started = true;
          for (const [method, params] of [['Profiler.enable', {}], ['Profiler.setSamplingInterval', { interval: 500 }], ['Profiler.start', {}]]) {
            cdp.ws.send(JSON.stringify({ id: ++msgId, method, params, sessionId }));
          }
        }
      }
    }
    if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') {
      workerLogs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 4000));
    }
    if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') {
      workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 4000));
    }
  });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  return { server, base, chrome, cdp, logs, workerLogs };
}

const READY = '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene && window.PlayerSave && window.ZoneDev)';
const MENU = 'document.readyState === "complete" && (!window.__menuBackdrop || !!window.__menuBackdrop.ready || !!window.RenderWorkerHost)';
// gra ruszyła: kurtyna zjechała i harness liczy klatki pętli gry (w trybie strefy `__frameId` stoi — świat zamrożony)
// (klatki menu się nie liczą: `__frameId` rośnie w klatkach świata, `ZoneDev.frames` — w klatkach pętli gry w strefie)
const RUNNING = "document.getElementById('loading')?.classList.contains('hidden') && !!window.ZoneMode && ((window.__frameId || 0) > 30 || (window.ZoneDev.frames || 0) > 30)";
const SYNC_PAGE = '(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()';
// pipeline'y synchroniczne trybu `off` znane sprzed strefy (PMREM modeli statków w `shipModels3DGame.js`) — każda
// nazwa najwyżej raz na stronę; reszta (i powtórki) psuje wynik
const ZNANE_SYNC_OFF = ['MeshBasicMaterial:PMREM.Background @ Mesh', 'MeshBasicNodeMaterial @ Mesh', 'NodeMaterial:PMREM_blur @ Mesh', 'NodeMaterial:PMREM_ggx @ Mesh'];

const report = { args, cel: TARGET, tryby: [], cisza: null };
let failed = false;
if (await meczTrwa()) { console.error('trwa mecz użytkownika (League of Legends.exe / rs2client.exe / forzahorizon6.exe) — koniec bez przebiegu'); process.exit(4); }
const straznikMeczu = setInterval(async () => {
  if (meczPrzerwal || !(await meczTrwa())) return;
  meczPrzerwal = true;
  console.error('ruszył mecz użytkownika — przerywam przebieg');
  abortCurrent?.(new Error('mecz użytkownika'));
}, 15000);
straznikMeczu.unref?.();
report.cisza = await czekajNaCisze();
console.log('cisza:', JSON.stringify(report.cisza));
if (report.cisza.zajete) { console.error('maszyna zajęta przez inne harnessy — koniec bez przebiegu'); process.exit(3); }

for (const [mi, mode] of modes.entries()) {
  if (meczPrzerwal) break;
  const query = (mode === 'off' ? '&renderWorker=0' : '&renderWorker=1') + (LIMIT > 0 ? `&limitKlatek=${LIMIT}` : '');
  const r = { tryb: mode, kroki: [], zrzuty: [], bledy: [], strony: [] };
  const t0 = Date.now();
  const page = await openPage(Number(args.port || 5491) + mi);
  biezacaStrona = page;
  const { cdp, logs, workerLogs } = page;
  // limity: przerwanie trybu (limit kroku / przebiegu, mecz) odrzuca każde czekające wołanie
  let abortRej = null;
  const abortP = new Promise((_, rej) => { abortRej = rej; });
  abortP.catch(() => {});
  abortCurrent = (err) => abortRej(err);
  const race = (p, ms, what) => {
    let t = null;
    const lim = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`limit ${Math.round(ms / 1000)} s: ${what}`)), ms); });
    return Promise.race([p, lim, abortP]).finally(() => clearTimeout(t));
  };
  let stepName = 'start';
  let stepTimer = null;
  const krok = (name, ms = STEP_LIMIT) => {
    stepName = name;
    clearTimeout(stepTimer);
    stepTimer = setTimeout(() => abortRej(new Error(`limit kroku ${Math.round(ms / 1000)} s: ${name}`)), ms);
    console.log(`  … ${name}`);
  };
  const runTimer = setTimeout(() => abortRej(new Error(`limit przebiegu ${Math.round(RUN_LIMIT / 60000)} min (krok: ${stepName})`)), RUN_LIMIT);
  const ev = (e, t = 120000) => race(evaluate(cdp, e, t), t + 5000, e.slice(0, 70));
  const waitFor = async (_cdp, expr, timeoutMs = 120000, stepMs = 250) => {
    const tw = Date.now();
    while (Date.now() - tw < timeoutMs) {
      try { if (await race(evaluate(cdp, expr, 30000), 35000, expr.slice(0, 60))) return true; } catch (e) { if (/limit|mecz/.test(String(e?.message))) throw e; }
      await race(sleep(stepMs), stepMs + 5000, 'sen');
    }
    return false;
  };
  const shot = async (name) => {
    const { data } = await race(cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }), 15000, `zrzut ${name}`);
    const f = join(out, `${mode}__${name}.png`);
    writeFileSync(f, Buffer.from(data, 'base64'));
    r.zrzuty.push(f);
  };
  const step = (n) => ev(`window.__harness.step(${n | 0}).then(() => true)`);
  const stats = () => ev('window.ZoneDev.stats()');
  const check = (name, ok, info = null) => {
    r.kroki.push({ krok: name, ok: !!ok, info });
    console.log(`  ${ok ? 'OK ' : 'ŹLE'} ${name}${info ? ` — ${JSON.stringify(info).slice(0, 400)}` : ''}`);
    if (!ok) failed = true;
  };
  const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
  const pageErrs = () => logs.errors().filter((l) => !IGNORE.test(l));
  const workerErrs = () => workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]'));
  // ── wynik NA STRONĘ (przegląd 1A, 7): pipeline'y strony giną z dokumentem, dziennik workera zerujemy na stronę —
  // przed każdą nawigacją i przeładowaniem przejścia wynik bieżącej strony idzie do `r.strony`
  const workerLogAll = [];
  let pageErrMark = 0;
  let pageLabel = null;
  const hardRace = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`limit ${Math.round(ms / 1000)} s`)), ms))]);
  const collectPage = async (why) => {
    if (!pageLabel) return;
    const pe = pageErrs();
    const rec = { strona: pageLabel, koniec: why, bledy: [...pe.slice(pageErrMark), ...workerErrs()].slice(0, 16), syncWorker: syncWorker(), syncStrona: [], syncZnane: [] };
    pageErrMark = pe.length;
    let names = [];
    // bez `race` (przerwanie trybu odrzuca je od razu) — własny limit, strona po błędzie mogła przestać odpowiadać
    try { names = await hardRace(evaluate(cdp, SYNC_PAGE, 15000), 20000) || []; } catch (e) { rec.syncStronaBlad = String(e?.message || e); }
    const known = mode === 'off' ? new Set(ZNANE_SYNC_OFF) : new Set();
    for (const n of names) {
      if (known.has(n)) { known.delete(n); rec.syncZnane.push(n); } else rec.syncStrona.push(n);
    }
    r.strony.push(rec);
    workerLogAll.push(`── ${pageLabel} (${why}) ──`, ...workerLogs);
    workerLogs.length = 0;
    pageLabel = null;
    console.log(`  [strona] ${rec.strona}: błędy ${rec.bledy.length}, sync worker ${rec.syncWorker.length}, strona ${rec.syncStrona.length}${rec.syncZnane.length ? ` (+${rec.syncZnane.length} znane PMREM)` : ''}`);
  };
  const navigate = async (q, label) => {
    await collectPage(`nawigacja → ${q || '(bez ?uklad=)'}`);
    // znacznik strony: przeżywa przejście bez przeładowania, ginie przy przeładowaniu
    await race(cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1${q}${query}` }), 30000, 'Page.navigate');
    pageLabel = label || q || '(bez ?uklad=)';
    if (!await waitFor(cdp, READY, 240000, 400)) throw new Error(`strona ${q} nie wstała`);
    await waitFor(cdp, MENU, 240000, 500);
  };
  /** F5 strony (`--f5 reload`: `Page.reload`; `navigate`: nawigacja do `navQ` jak dawniej) — wynik strony przed przeładowaniem. */
  const f5 = async (navQ, label) => {
    if (F5 === 'navigate') return navigate(navQ, label);
    await collectPage('F5 (Page.reload)');
    await ev('(() => { window.__przedF5 = true; return true; })()');
    await race(cdp.send('Page.reload', { ignoreCache: false }), 30000, 'Page.reload');
    pageLabel = label;
    if (!await waitFor(cdp, `!window.__przedF5 && ${READY}`, 240000, 400)) throw new Error(`F5 (${label}): strona nie wstała`);
    await waitFor(cdp, MENU, 240000, 500);
  };
  /** Strażnik `location.replace`: długość historii karty przed przeładowaniem z gry (porównanie po nowej stronie). */
  const historyLen = () => ev('history.length');
  /** Kąt rogu `c` wokół gwiazdy (dawne punkty skoku — granica układu pod tym samym kątem). */
  const cornerTh = (c) => Math.atan2([-1, -1, 1, 1][c], [1, -1, -1, 1][c]);
  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  /** Parametry bieżącego przejścia (rodzaj, kąt θ, kurs) albo null. */
  const trParams = () => ev('(() => { const t = window.ZoneMode.transition; return t ? { kind: t.kind, phase: t.phase, angle: t.params.angle ?? null, heading: t.params.heading ?? null } : null; })()');
  /**
   * GRANICA UKŁADU (bez klawisza): Atlas `inside` j. przed granicą pod kątem rogu `corner`, prędkość `v` j/s na zewnątrz
   * — kroki do startu wylotu (przekroczenie okręgu). Zwraca { ok, tr }.
   */
  const crossOut = async (corner, inside = 300, v = 600) => {
    await ev(`window.ZoneDev.toBoundary(${corner}, ${inside})`);
    await step(2);
    await ev(`window.ZoneDev.crossBoundary(${v})`);
    const ok = await runUntil('(() => { const t = window.ZoneMode.transition; return !!t && t.kind === "depart"; })()', 900, 1);
    return { ok, tr: await trParams() };
  };
  /** Statek strefy staje (autopilot zdjęty) i przeskakuje o (dx, dy) ly — położenie, które musi przeżyć F5. */
  const zoneNudge = (dx, dy) => ev(`(() => { const sh = window.ZoneDev.state().ship; sh.vx = 0; sh.vy = 0; sh.speed = 0; sh.drive = 0;
    window.ZoneMode.state.autopilot = null; sh.x += ${dx}; sh.y += ${dy}; return true; })()`);
  const readSave = () => ev('(() => { const g = JSON.parse(localStorage.getItem("game") || "null"); return g && { systemId: g.systemId, kind: g.zone?.location?.kind, corner: g.zone?.location?.corner, zx: g.zone?.location?.x, zy: g.zone?.location?.y, fuel: g.zone?.fuel, clock: g.zone?.clock, x: g.player?.x, y: g.player?.y }; })()');
  const zoneDist = (a, b) => Math.hypot(a.ship.x - b.ship.x, a.ship.y - b.ship.y);
  const waitRunning = async (what) => {
    if (!await waitFor(cdp, RUNNING, 300000, 400)) throw new Error(`${what}: gra nie ruszyła`);
    await ev('window.__harness.hold(true)');
    await step(30);
  };
  const loadFromMenu = async () => {
    await ev('(() => { document.getElementById("btn-load-game").click(); return true; })()');
    await waitRunning('Wczytaj');
  };
  const runUntil = async (expr, maxFrames, chunk = 30) => {
    for (let n = 0; n < maxFrames; n += chunk) {
      if (await ev(expr)) return true;
      await step(chunk);
    }
    return !!(await ev(expr));
  };
  try {
    if (SKALA) {
      krok('skala: strona pustki, nowa gra', LOAD_LIMIT);
      await navigate('&strefa=1', `skala ${OKNO.w}x${OKNO.h}: pustka`);
      await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
      await sleep(700);
      await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
      await waitRunning('skala: nowa gra');
      if (!await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 3000)) throw new Error('skala: tryb strefy nie ruszył');
      // Atlas 0,25 ly od najbliższej widocznej floty (fregata w kadrze lotu i z bliska), bez ruchu
      const near = await ev(`(() => { const st = window.ZoneMode.state, v = window.ZoneDev.view(); const sh = st.ship;
        let best = -1, bd = Infinity;
        for (let i = 0; i < st.fleets.fleets.length; i++) { const f = st.fleets.fleets[i]; const d = (f.x - sh.x) ** 2 + (f.y - sh.y) ** 2; if (d < bd) { bd = d; best = i; } }
        const f = st.fleets.fleets[best];
        sh.x = f.x + 0.25; sh.y = f.y + 0.05; sh.vx = 0; sh.vy = 0; sh.speed = 0; sh.drive = 0; st.autopilot = null;
        window.ZoneMode.cam.init = false;
        return { fleet: f.name, kind: f.kind, d: Math.sqrt(bd) }; })()`);
      await step(30);
      r.skala = { okno: OKNO, flota: near, zoomy: [] };
      const ZS = `await import('/src/render/zoneScreen.js')`;
      const measure = async (name) => ev(`(async () => { const Z = ${ZS}; const zm = window.ZoneMode, v = window.ZoneDev.view();
        const u = zm.unit, zoom = v ? v.zoom : zm.cam.view, zl = zoom / u, ts = Z.zoneTextScale(zm.viewH);
        const r1 = (x) => Math.round(x * 10) / 10;
        return { zoom: ${JSON.stringify(name)}, unit: u, pxPerLy: r1(zoom), pxPerLyLogical: r1(zl), textScale: Math.round(ts * 100) / 100,
          gwiazda: r1(Z.zoneStarSize(zl) * u), atlas: r1(24 * Z.zoneShipScale(zl) * u), fregata: r1(7 * Z.zoneShipScale(zl) * u),
          granica: r1(0.6 * zoom), napisMin: r1(10 * ts), kadrLy: r1(zm.viewH / zoom) }; })()`, 30000);
      const setZoom = async (name) => {
        if (name === 'mapa') {
          await ev(`(() => { const zm = window.ZoneMode; if (!zm.map.open) zm.toggleMap(); zm.cam.zoom = zm.cam.zoomTarget = zm.fitZoom(); return true; })()`);
        } else {
          await ev(`(() => { const zm = window.ZoneMode; if (zm.map.open) zm.toggleMap(); zm.cam.free = false;
            for (let i = 0; i < 60; i++) zm.zoomBy(${name === 'blisko' ? 1.3 : 1});
            if (${JSON.stringify(name)} === 'lot') zm.cam.zoomTarget = 190 * zm.unit;
            zm.cam.zoom = zm.cam.zoomTarget; return true; })()`);
        }
        await step(45);
      };
      for (const name of ['mapa', 'lot', 'blisko']) {
        krok(`skala: zoom ${name}`, LOAD_LIMIT);
        await setZoom(name);
        await shot(`skala-${OKNO.w}x${OKNO.h}-${name}`);
        const m = await measure(name);
        r.skala.zoomy.push(m);
        check(`skala ${OKNO.w}x${OKNO.h}: ${name} — rozmiary z liczb gry`, m.unit > 0 && m.gwiazda > 0, m);
      }
      // KLIKNIĘCIA (px CSS przez CDP): mapa otwarta, przybliżenie × 3 całości — układ znany najbliżej środka kadru
      krok('skala: kliknięcia', LOAD_LIMIT);
      await ev(`(() => { const zm = window.ZoneMode; if (!zm.map.open) zm.toggleMap(); zm.cam.zoom = zm.cam.zoomTarget = zm.fitZoom() * 3; zm.map.selected = -1; return true; })()`);
      await step(30);
      const tgt = await ev(`(() => { const zm = window.ZoneMode, st = zm.state, v = window.ZoneDev.view(); const S = st.sector.systems;
        let best = -1, bd = Infinity;
        for (let i = 0; i < S.length; i++) { if (st.exploration.level[i] < 1 || i === zm.pageIndex) continue; const d = (S[i].x - v.camX) ** 2 + (S[i].y - v.camY) ** 2; if (d < bd) { bd = d; best = i; } }
        return best < 0 ? null : { i: best, id: S[best].id, x: (S[best].x - v.camX) * v.zoom + zm.viewW / 2, y: (S[best].y - v.camY) * v.zoom + zm.viewH / 2 }; })()`);
      const under = (x, y) => ev(`(() => { const e = document.elementFromPoint(${x}, ${y}); if (!e) return null;
        const cs = getComputedStyle(e); return { tag: e.tagName, id: e.id || '', cls: String(e.className || '').slice(0, 60), op: cs.opacity, pe: cs.pointerEvents }; })()`);
      const click = async (x, y) => {
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
          await race(cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }), 10000, 'klik');
        }
        await step(6);
      };
      let picked = false;
      let routed = false;
      if (tgt) {
        // klik 8 px logicznych obok gwiazdy (promień trafienia 16 px logicznych × jednostka)
        const u = await ev('window.ZoneMode.unit');
        await click(Math.round(tgt.x + 8 * u), Math.round(tgt.y));
        picked = (await ev('window.ZoneMode.map.selected')) === tgt.i;
        await step(10);
        await shot(`skala-${OKNO.w}x${OKNO.h}-karta`);
        const rr = await ev('window.ZoneDev.overlayRoute()');
        let pod = null;
        if (rr && rr.on) {
          const bx = Math.round(rr.x + rr.w / 2);
          const by = Math.round(rr.y + rr.h / 2);
          pod = { uklad: await under(Math.round(tgt.x), Math.round(tgt.y)), przycisk: await under(bx, by) };
          await ev(`(() => { window.__skalaKlik = []; addEventListener('mousedown', (e) => window.__skalaKlik.push({ cel: e.target.id || e.target.tagName, x: e.clientX, y: e.clientY, b: e.button, hit: window.ZoneDev.overlayRoute() }), { capture: true, once: true }); return true; })()`);
          await click(bx, by);
          pod.zdarzenie = await ev('window.__skalaKlik');
          routed = (await ev('window.ZoneDev.stats().route')) === tgt.id;
        }
        r.skala.klik = { cel: tgt, przycisk: rr, wybrany: picked, kurs: routed, pod };
      }
      check(`skala ${OKNO.w}x${OKNO.h}: klik w układ wybiera go`, picked, r.skala.klik || null);
      check(`skala ${OKNO.w}x${OKNO.h}: klik w „WYZNACZ KURS” wyznacza kurs`, routed, r.skala.klik?.przycisk || null);
      writeFileSync(join(out, `${mode}__skala-${OKNO.w}x${OKNO.h}.json`), JSON.stringify(r.skala, null, 1));
    } else if (KONTAKT) {
      // SPOTKANIA FLOT: rozmowy w prawdziwej grze (strona pustki, nowa gra)
      const cs = () => ev('window.ZoneDev.contactState()');
      const key = async (code, k) => {
        for (const type of ['keyDown', 'keyUp']) await race(cdp.send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: k.length === 1 ? k.toUpperCase().charCodeAt(0) : k === 'Escape' ? 27 : k === 'Enter' ? 13 : 0 }), 10000, `klawisz ${code}`);
        await step(4);
      };
      const click = async (x, y) => {
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
          await race(cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }), 10000, 'klik');
        }
        await step(4);
      };
      const newVoidGame = async (label) => {
        await navigate('&strefa=1', label);
        await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
        await sleep(700);
        await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
        await waitRunning(label);
        if (!await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 3000)) throw new Error(`${label}: tryb strefy nie ruszył`);
      };
      krok('kontakt: strona pustki, nowa gra', LOAD_LIMIT);
      await newVoidGame(`kontakt ${OKNO.w}x${OKNO.h}: pustka`);
      await ev('(() => { window.DevEconomy.addCredits(20000); return true; })()');
      // K1. Banda dopada Atlasa → rozmowa (warunki), czas strefy stoi
      krok('kontakt: banda dopada Atlasa — rozmowa');
      const c1 = await ev('window.ZoneDev.contact(null, "pirate", "pirate")');
      await step(10);
      const clk0 = (await stats()).clock;
      await step(60);
      const clk1 = (await stats()).clock;
      await shot(`kontakt-banda-warunki-${OKNO.w}x${OKNO.h}`);
      const c1b = await cs();
      check('banda dopada Atlasa: rozmowa (Walcz / Zapłać / Uciekaj), panel z prostokątami wyborów, czas strefy stoi',
        !!c1 && c1.demands && c1b.choices.map((x) => x.id).join() === 'fight,pay,flee' && c1b.hits.length === 3 && clk1 === clk0,
        { name: c1?.name, classes: c1?.classes, lines: c1?.lines, choices: c1b?.choices, hits: c1b?.hits?.length, clock: [clk0, clk1] });
      if (!KONTAKT_ZRZUT) {
        // K2. Okup klawiszem 2 → kredyty, odpowiedź, Enter — odlot, czas rusza
        krok('kontakt: okup');
        const cr0 = c1b.credits;
        await key('Digit2', '2');
        const c2 = await cs();
        await shot('kontakt-banda-okup');
        const f2 = await ev(`(() => { const st = window.ZoneDev.state(); const f = st.fleets.fleets.find((x) => x.id === ${JSON.stringify(c1b.fleetId)}); return { mode: f.mode, cd: f.playerCooldown - st.fleets.t }; })()`);
        await key('Enter', 'Enter');
        const c2b = await cs();
        await step(30);
        const clk2 = (await stats()).clock;
        check('okup (klawisz 2): kredyty − okup, banda wraca do kryjówki z przerwą 300 s w pościgu, Enter zamyka rozmowę, czas rusza',
          c2 && c2.credits === cr0 - c1b.ransom && c2.choices.map((x) => x.id).join() === 'leave' && f2.mode === 4 && Math.abs(f2.cd - 300) < 1
          && c2b === null && clk2 > clk1,
          { ransom: c1b.ransom, credits: [cr0, c2?.credits], f2, lines: c2?.lines });
        // K3. Konwój: klik myszą w „Zapytaj o wieści”, potem Esc — odlot bez menu
        krok('kontakt: konwój — wieści (mysz), Esc');
        const c3 = await ev('window.ZoneDev.contact(null, "player", "trade")');
        await step(6);
        const c3h = (await cs()).hits;
        await click(Math.round(c3h[0].x + c3h[0].w / 2), Math.round(c3h[0].y + c3h[0].h / 2));
        const c3b = await cs();
        await shot('kontakt-konwoj-wiesci');
        const marks3 = await ev('window.ZoneDev.state().contactMarks.length');
        await key('Escape', 'Escape');
        const menu3 = await ev('(() => { const m = document.getElementById("main-menu"); return !!m && !m.classList.contains("hidden"); })()');
        const c3c = await cs();
        check('konwój: klik w „Zapytaj o wieści” — odpowiedź (informacja albo nic nowego), Esc odlatuje, menu się nie otwiera',
          !!c3 && c3.kind === 'trade' && c3b && c3b.choices.map((x) => x.id).join() === 'leave' && c3c === null && !menu3,
          { name: c3?.name, lines: c3b?.lines, marks: marks3, menu: menu3 });
        // K4. Patrol: zgłoszenie
        krok('kontakt: patrol — zgłoszenie');
        const c4 = await ev('window.ZoneDev.contact(null, "player", "patrol")');
        const r4 = await ev('window.ZoneDev.choose("report")');
        await step(4);
        await shot('kontakt-patrol-zgloszenie');
        await ev('window.ZoneDev.choose("leave")');
        check('patrol: „Zgłoś się” — informacja o piratach (banda albo kryjówka, znacznik) albo nic', !!c4 && c4.kind === 'patrol' && r4?.action === 'reply',
          { name: c4?.name, info: r4?.info, lines: r4?.contact?.lines });
        // K5. F5 w rozmowie z bandą, która dopadła → po wczytaniu banda dopada od nowa
        krok('kontakt: F5 w rozmowie', LOAD_LIMIT);
        // floty postawione obok we wcześniejszych krokach (konwój, patrol — patrol rozbiłby bandę, zanim ta dopadnie
        // Atlasa) odsunięte o 40 ly
        await ev(`(() => { const st = window.ZoneDev.state(); for (const g of st.fleets.fleets) if ((g.x - st.ship.x) ** 2 + (g.y - st.ship.y) ** 2 < 9) { g.x += 40; g.y += 40; } return true; })()`);
        const c5 = await ev('window.ZoneDev.contact(null, "pirate", "pirate", 0.1)');
        await step(4);
        const fleet5 = (id) => ev(`(() => { const st = window.ZoneDev.state(); const f = st.fleets.fleets.find((x) => x.id === ${JSON.stringify(id)}); return f ? { mode: f.mode, target: f.target, d: Math.round(Math.hypot(f.x - st.ship.x, f.y - st.ship.y) * 1000) / 1000 } : null; })()`);
        await f5('&strefa=1', 'kontakt: F5 w rozmowie');
        const saved5 = await ev(`(() => { const g = JSON.parse(localStorage.getItem("game") || "null"); const f = g?.zone?.fleets?.fleets?.find((x) => x.id === ${JSON.stringify(c5?.fleetId)}); return f ? { mode: f.mode, target: f.target, playerCooldown: f.playerCooldown, loc: g.zone.location?.kind } : null; })()`);
        await loadFromMenu();
        const ok5 = await runUntil('!!window.ZoneDev.contactState()', 600, 10);
        const c5b = await cs();
        check('F5 w rozmowie z bandą: zapis bez rozmowy (banda w pościgu) — po wczytaniu banda dopada od nowa i rozmowa wraca',
          !!c5 && ok5 && c5b?.fleetId === c5.fleetId && c5b.demands, { przed: c5?.fleetId, po: c5b?.fleetId, zapis: saved5, flotaPo: c5 ? await fleet5(c5.fleetId) : null });
        // K6. Ucieczka (nurt): reguła jawna, wynik z hasza floty — udana: odpowiedź; nieudana: bitwa
        krok('kontakt: ucieczka');
        if (!c5b) await ev('window.ZoneDev.contact(null, "pirate", "pirate")');
        const c6 = await cs();
        const fuel6 = c6.fuel;
        const r6 = await ev('window.ZoneDev.choose("flee")');
        const fled = r6?.action === 'reply';
        if (fled) await ev('window.ZoneDev.choose("leave")');
        await step(4);
        const fuel6b = (await stats()).ship.fuel;
        check(`ucieczka (szansa ${Math.round((c6.escape?.chance || 0) * 100)}%): paliwo −10, wynik ${fled ? 'udana — banda zostaje w tyle' : 'nieudana — bitwa'}`,
          r6 && (fled || r6.action === 'battle') && Math.abs(fuel6 - 10 - fuel6b) < 0.5, { r6: r6 && { action: r6.action, escapeFailed: r6.escapeFailed }, fuel: [fuel6, fuel6b] });
        // K7. „Walcz” klawiszem 1 (banda dopada) → bitwa; po nieudanej ucieczce bitwa już trwa
        krok('kontakt: Walcz → bitwa', LOAD_LIMIT);
        if (fled) {
          await step(30);
          await ev('window.ZoneDev.contact(null, "pirate", "pirate")');
          await step(4);
          await key('Digit1', '1');
        }
        const ok7 = await runUntil('window.ZoneDev.mode === "battle" && !window.ZoneDev.stats().transition', TR_FRAMES);
        const b7 = await ev('window.ZoneDev.battle()');
        await step(60);
        await shot('kontakt-bitwa-z-rozmowy');
        check('„Walcz” (klawisz 1) / nieudana ucieczka → przejście intercept → tryb bitwy z tą bandą', ok7 && b7.active, { fleetId: b7.fleetId, total: b7.total });
      }
    } else if (CZASY) {
      // POMIAR przylotu z przeładowaniem: dokumenty PRZYLOTU ruszają z zegarem RZECZYWISTYM harnessu (domyślnie stoi do
      // kroków — wczytanie i przejście szłyby w czasie wirtualnym); strona startowa — zwykłe kroki narzędzia
      let realClockOn = false;
      krok('czasy: start na stronie układu bez domu', LOAD_LIMIT);
      await navigate(`&uklad=${CZASY_START}`, `czasy: start (${CZASY_START})`);
      await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
      await sleep(700);
      await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
      await waitRunning('czasy: nowa gra');
      r.czasy = [];
      for (const [target, label] of [[CZASY_PROC, 'układ proceduralny'], ['sol', 'Słońce']]) {
        krok(`czasy: przylot z przeładowaniem — ${label} (${target})`, LOAD_LIMIT);
        const xo = await crossOut(0);
        // pierwszy wylot na stronie = pierwsze włączenie obrazu strefy: `hold` czeka na jego gotowość (wypiek, rozgrzewka)
        const okz = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', 12000);
        // start przejścia bywa przeoczony przy dłuższym `hold` (obraz strefy) — liczy się, że strefa jest osiągnięta
        if (!okz) throw new Error(`czasy: wylot nie doszedł do strefy (${target}): ${JSON.stringify({ xo, okz })}`);
        await zoneNudge(0, 0);
        await step(10);
        await collectPage(`czasy: przeładowanie do ${target}`);
        if (!realClockOn) {
          realClockOn = true;
          await race(cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: 'if (window.__harness) window.__harness.clock.mode = "real";' }), 10000, 'zegar rzeczywisty');
        }
        await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(target)}, 1, true)`);
        // stara strona: kroki do `hold` przylotu (zapis, location.replace) — bez czekania na wynik
        const wl0 = workerLogs.length;
        WK_PROF.arm = CZASY_PROFIL;
        await ev('(() => { window.__harness.step(1200); return true; })()');
        pageLabel = `czasy: ${label} (${target})`;
        // pierwsze klatki NOWEGO dokumentu (co widać, zanim moduł gry ruszy) — zrzuty co ~150 ms
        const zrzuty = [];
        const tw = Date.now();
        while (Date.now() - tw < 120000) {
          let s = null;
          try { s = await race(evaluate(cdp, '({ q: location.search, rs: document.readyState, mod: !!(window.__pageT && window.__pageT.modul), zak: document.documentElement.classList.contains("hf-wczytaj"), menu: !!(document.getElementById("main-menu") && !document.getElementById("main-menu").classList.contains("hidden") && getComputedStyle(document.getElementById("main-menu")).display !== "none") })', 3000), 4000, 'stan'); } catch { s = null; }
          if (s && s.q.includes(`uklad=${target}`)) {
            if (zrzuty.length < 3) {
              try {
                const png = await race(cdp.send('Page.captureScreenshot', { format: 'png' }), 8000, 'zrzut');
                const plik = join(out, `${mode}__czasy-${target}-${zrzuty.length}.png`);
                writeFileSync(plik, Buffer.from(png.data, 'base64'));
                zrzuty.push({ plik, menu: !!s.menu, stan: `${s.rs}${s.mod ? ', moduł' : ''}${s.zak ? ', zakrycie' : ''}${s.menu ? ', MENU WIDAĆ' : ''}` });
              } catch { /* zrzut nieudany */ }
            }
            if (s.mod) break;
          }
          await sleep(150);
        }
        if (!await waitFor(cdp, `window.CURRENT_SYSTEM_ID === ${JSON.stringify(target)} && ${READY}`, 240000, 300)) throw new Error(`czasy: strona ${target} nie wstała`);
        const done = await waitFor(cdp, '!!(window.__pageT && (window.__pageT.przejscie_done || window.__pageT.przejscie_abort))', 120000, 300);
        const tim = await ev(`(() => { const n = performance.getEntriesByType('navigation')[0]; const ab = window.__asteroidBelt; return { T: window.__pageT || null, steps: window.__startSteps || null, pos: window.__startPrepPos || null,
          // pas strony (tryb off — bank skał i rozgrzewka na stronie; worker — pasa strony nie ma)
          beltPage: ab && ab.bank && ab.bank.bakeMs ? { bakeMs: Math.round(ab.bank.bakeMs), initMs: Math.round(ab.initMs || 0), gpuMs: Math.round(ab.gpuMs || 0), steps: ab.bank.bakeSteps || null } : null,
          nav: n ? { responseEnd: Math.round(n.responseEnd), domInteractive: Math.round(n.domInteractive), dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) } : null,
          // zasoby dokumentu: moduły JS (dev Vite — każdy moduł osobnym żądaniem) i koniec ostatniego przed startem modułu gry
          res: (() => { const e = performance.getEntriesByType('resource'); const js = e.filter((x) => /\\.(m?js|ts)(\\?|$)/.test(x.name) && x.startTime < ((window.__pageT && window.__pageT.modul) || Infinity));
            return { n: e.length, js: js.length, jsEnd: js.length ? Math.round(Math.max(...js.map((x) => x.responseEnd))) : null, jsKB: Math.round(js.reduce((s, x) => s + (x.decodedBodySize || 0), 0) / 1024) }; })() }; })()`);
        const worker = workerLogs.slice(wl0).filter((l) => /przygotowanie|wypiek|bank|niebo|planet|mgławic|pas:|zajętość|rozgrzewka \(/i.test(l)).slice(0, 40);
        let prof = null;
        if (CZASY_PROFIL && WK_PROF.started) {
          WK_PROF.arm = false;
          try {
            const { profile } = await race(wkProfSend('Profiler.stop'), 60000, 'profil workera');
            writeFileSync(join(out, `${mode}__czasy-${target}.cpuprofile`), JSON.stringify(profile));
            prof = wkProfSummary(profile);
          } catch (e) { prof = { blad: String(e?.message || e) }; }
          WK_PROF.started = false;
        }
        const rec = { target, label, done, ...tim, worker, zrzuty, prof };
        r.czasy.push(rec);
        const os = czasyOs(rec);
        const last = os[os.length - 1];
        check(`czasy: przylot do ${target} — przejście do końca, oś czasu zebrana (${last ? `${last.t} ms` : '?'})`, done && !!tim.T, { zrzuty: zrzuty.map((z) => z.stan), koniec: last, res: tim.res });
        check(`czasy: przylot do ${target} — menu główne nie widać na zrzutach nowego dokumentu (${zrzuty.length})`, zrzuty.length > 0 && zrzuty.every((z) => !z.menu), zrzuty.map((z) => z.stan));
        await waitRunning(`czasy: ${target}`);
      }
      writeFileSync(join(out, `${mode}__czasy.json`), JSON.stringify(r.czasy, null, 1));
      try {
        mkdirSync(resolve(repo, '.tmp/strefa'), { recursive: true });
        const f = resolve(repo, '.tmp/strefa/ladowanie-przylotu.md');
        const body = `${czasyMarkdown(mode, r.czasy)}\n`;
        if (!czasyMd.started) { czasyMd.started = true; writeFileSync(f, `# Ładowanie przylotu z przeładowaniem — pomiar (${tag})\n\n${body}`); }
        else writeFileSync(f, readFileSync(f, 'utf8') + body);
      } catch (e) { console.warn('czasy: zapis .md', e?.message || e); }
    } else {
    // 0. Trzy strony startują bez błędów (decyzja sesji prowadzącej 2026-11-25: błąd TDZ wywracał start stron bez domu)
    // — przed dłuższą trasą: nowa gra na każdej, kilkadziesiąt klatek, 0 błędów konsoli strony i workera
    krok('0. trzy strony: Słońce, układ bez domu, pustka — start bez błędów', LOAD_LIMIT);
    for (const [q, label] of START_PAGES) {
      await navigate(q, label);
      await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
      await sleep(700);
      await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
      await waitRunning(label);
      await step(60);
      const s0p = await stats();
      const n0 = r.strony.length;
      await collectPage(`koniec kroku 0 (${label})`);
      const rec = r.strony[n0];
      check(`${label}: strona wstaje, nowa gra rusza, 0 błędów konsoli`, !!rec && rec.bledy.length === 0 && !!s0p && !!s0p.mode,
        { bledy: rec?.bledy, mode: s0p?.mode, page: s0p?.page, voidPage: s0p?.voidPage });
    }
    trasa: {
    if (ONLY_PAGES) break trasa;
    // 1. Słońce, nowa gra
    krok('1. Słońce: wczytanie strony i nowa gra', LOAD_LIMIT);
    await navigate('&uklad=sol', 'Słońce (nowa gra, P3, P1, lot)');
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(700);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
    await waitRunning('nowa gra');
    r.trybRenderu = await ev('window.RenderWorkerHost ? "worker" : "off"');
    await ev('(() => { window.setFogOfWar?.(false); window.__podrozStrona = "sol-1"; return true; })()');
    const s0 = await stats();
    check('start w Słońcu: tryb układu, stan strefy z rozbiegiem flot', s0 && s0.mode === 'system' && s0.page === 'sol' && s0.fleetsT >= 89, s0);
    // STRAŻ GRANICZNA bez `?blokada=1` (moduł `borderGuard.js`): spokój, granica otwarta — nic nie zmienia w przejściach
    const g1 = await ev('window.ZoneDev.guard ? window.ZoneDev.guard() : null');
    check('straż graniczna w nowej grze bez ?blokada=1: spokój (calm), bez blokady', !!g1 && !g1.blockade && g1.state === 'calm',
      g1 && { blockade: g1.blockade, state: g1.state, reason: g1.reason, buoys: g1.buoys, patrols: g1.patrols, fleet: g1.fleet });
    // GRANICA UKŁADU (decyzja użytkownika 2026-11-25): Atlas 20 km przed granicą pod kątem rogu NE — łuk granicy z
    // podpisem w świecie, znacznik na radarze
    krok('1. granica układu NE, CIC, mapa gwiezdna i kurs');
    const atB = await ev('window.ZoneDev.toBoundary(0, 20000)');
    await step(40);
    await ev('window.__harness.scene.uploadsIdle && 1');
    await shot('01-granica-ukladu-NE');
    const marks = await ev(`(() => ({
      boundary: window.ZoneDev.stats().boundary, near: window.ZoneDev.boundaryMarks().near.on, mode: window.ZoneDev.mode,
      radar: (window.radarFeed?.targets || []).slice(0, window.radarFeed?.count || 0).filter((t) => t.cls === 'JP').map((t) => t.name)
    }))()`);
    check('granica układu NE: Atlas 20 km przed granicą, tryb układu (bez wylotu), znacznik granicy',
      !!marks.boundary && Math.abs(marks.boundary.R - marks.boundary.dist - 20000) < 100 && marks.near && marks.mode === 'system', { atB, marks });
    // CIC z okręgiem granicy
    await ev(`(() => { const C = window.CICDisplay; C.open(); C.setView({ zoom: 0.00006, panX: window.SUN.x - window.ship.pos.x, panY: window.SUN.y - window.ship.pos.y }); return true; })()`);
    await step(20);
    await shot('02-cic-granica-ukladu');
    await ev('(() => { window.CICDisplay.close(); return true; })()');
    // P3: podgląd mapy gwiezdnej, wybór celu, WYZNACZ KURS
    await ev('window.ZoneDev.map()');
    // przejście mapOpen = PIERWSZE włączenie strefy na stronie: `hold` czeka na obraz strefy (zapasowy wypiek przy
    // braku plików tła / złym stemplu — sekundy); zakrycie schodzi (`in`) dopiero przy gotowym obrazie
    await runUntil('(() => { const t = window.ZoneDev.stats().transition; return !!t && (t.phase === "in" || t.phase === "settle"); })()', TR_FRAMES, 2);
    const sMapIn = await stats();
    check('podgląd mapy (pierwsze włączenie strefy): zakrycie schodzi przy gotowym obrazie (hold czeka na ZoneView.ready)',
      !!sMapIn.transition && (sMapIn.zoneReady || !sMapIn.zoneGpu),
      { transition: sMapIn.transition, zoneGpu: sMapIn.zoneGpu, zoneReady: sMapIn.zoneReady, image: sMapIn.zoneImage && { mode: sMapIn.zoneImage.mode, texturesReady: sMapIn.zoneImage.texturesReady, warmDone: sMapIn.zoneImage.warmDone, bakes: sMapIn.zoneImage.bakes, proxy: sMapIn.zoneImage.proxy } });
    await step(2);
    await shot('02b-mapa-pierwsze-klatki');
    await runUntil('window.ZoneDev.stats().map === true && !window.ZoneDev.stats().transition', TR_FRAMES, 10);
    await step(10);
    const sMap = await stats();
    check('P3: mapa gwiezdna z układu (świat liczy się dalej)', sMap.map === true && sMap.mode === 'system', sMap);
    if (r.trybRenderu === 'off') {
      // podgląd zakrywa świat: render świata pominięty (jak przy CIC), strefę rysuje sam renderZone (ZoneView.blit)
      await ev('(() => { const C = window.Core3D; const o = C.render; let n = 0; C.render = function (...a) { n++; return o.apply(this, a); }; window.__podrozRenders = () => { C.render = o; return n; }; return true; })()');
      const f0 = await ev('window.__frameId || 0');
      await step(10);
      const nRend = await ev('window.__podrozRenders()');
      const f1 = await ev('window.__frameId || 0');
      check('P3 w trybie off: przy otwartej mapie świat bez renderu 3D (Core3D.render 0 razy w 10 klatkach), świat liczy się dalej', nRend === 0 && f1 > f0, { nRend, klatki: f1 - f0 });
    }
    await ev(`(() => { window.ZoneDev.select(${JSON.stringify(TARGET)}); return window.ZoneMode.plotRoute(); })()`);
    await step(20);
    await shot('03-mapa-gwiezdna-kurs');
    await ev('window.ZoneDev.map()');
    await runUntil('window.ZoneDev.stats().map === false && !window.ZoneDev.stats().transition', TR_FRAMES, 10);
    await step(10);
    const sRoute = await stats();
    check('P3: mapa zamknięta, kurs wyznaczony', sRoute.map === false && sRoute.route === TARGET, sRoute);
    const tt = await ev(`(() => { const m = window.ZoneDev.boundaryMarks().route; const s = window.travelSnapAt?.(m.x, m.y, 1000); return { on: m.on, theta: m.theta, kind: s?.kind || null }; })()`);
    check('kurs: punkt granicy na kursie do celu (znacznik, cel TRAVEL TO rodzaju „boundary”)', tt.on && tt.kind === 'boundary', tt);
    await step(10);
    await shot('04-uklad-kurs-granica');
    // P3 z CIC (efekty etapu 3): mapa układu kurczy się do gwiazdy układu w `out` otwarcia i rośnie z niej w `in`
    // zamknięcia (skala i krycie z osi czasu zoneFxLook) — po 3 zrzuty każdej z tych faz; CIC znika dopiero pod zakryciem
    const phaseShots = async (kind, phase, tag) => {
      // najpierw początek fazy (zamknięcie zaczyna od `out` i `hold`), potem klatki przy u 0,25 / 0,5 / 0,8
      await runUntil(`(() => { const t = window.ZoneDev.stats().transition; return !t || t.kind !== ${JSON.stringify(kind)} || t.phase === ${JSON.stringify(phase)}; })()`, TR_FRAMES, 1);
      for (const [k, at] of [[1, 0.25], [2, 0.5], [3, 0.8]]) {
        await runUntil(`(() => { const t = window.ZoneDev.stats().transition; return !t || t.kind !== ${JSON.stringify(kind)} || t.phase !== ${JSON.stringify(phase)} || t.u >= ${at}; })()`, 240, 1);
        const t = (await stats()).transition;
        if (!t || t.kind !== kind || t.phase !== phase) break;
        await shot(`${tag}-${k}`);
      }
    };
    await ev('window.ZoneDev.mapFromCic()');
    const sCic0 = await stats();
    await phaseShots('mapOpen', 'out', '04b-cic-do-mapy');
    await runUntil('window.ZoneDev.stats().map === true && !window.ZoneDev.stats().transition', TR_FRAMES, 10);
    const sCic1 = await stats();
    await ev('window.ZoneDev.mapToCic()');
    await phaseShots('mapClose', 'in', '04c-mapa-do-cic');
    await runUntil('window.ZoneDev.stats().map === false && !window.ZoneDev.stats().transition', TR_FRAMES, 10);
    const sCic2 = await stats();
    check('P3 z CIC: przy efektach CIC zostaje do hold otwarcia (kurczy się w out), mapa gwiezdna otwarta; zamknięcie (Tab) wraca do CIC',
      sCic0.transition?.kind === 'mapOpen' && sCic0.cic === sCic0.fxOn && sCic1.map === true && sCic1.cic === false && sCic2.map === false && sCic2.cic === true,
      { start: { transition: sCic0.transition, cic: sCic0.cic, fxOn: sCic0.fxOn }, otwarta: { map: sCic1.map, cic: sCic1.cic }, zamknieta: { map: sCic2.map, cic: sCic2.cic } });
    await ev('(() => { window.CICDisplay.close(); return true; })()');
    await step(10);

    // 2. Wylot P1 (bez przeładowania) przez granicę: Enter z trasą = TRAVEL TO 10 km za granicę na kursie — przekroczenie
    // rusza wylot bez klawisza skoku
    krok('2. wylot przez granicę (Enter: TRAVEL TO kursem) i lot w strefie');
    await ev(`window.ZoneDev.toBoundary(${tt.theta}, 60000)`);
    await step(10);
    await ev('window.runGameAction("nav.jump")');
    const tStart = await ev('({ active: !!window.travelNav?.active, label: window.travelNav?.label || "" })');
    const okTr = await runUntil('(() => { const t = window.ZoneMode.transition; return window.ZoneDev.mode === "zone" || (!!t && t.kind === "depart"); })()', 6000, 10);
    const trDep = await trParams();
    const dep = okTr && (trDep?.kind === 'depart' || (await ev('window.ZoneDev.mode')) === 'zone') ? null : 'brak wylotu po TRAVEL TO kursem';
    // zakrycie schodzi (faza `in`) dopiero przy gotowym obrazie strefy: `hold` czeka na ZoneView.ready (także zapasowy
    // wypiek przy pierwszym włączeniu strefy — brak plików tła / zły stempel)
    await runUntil('(() => { const t = window.ZoneDev.stats().transition; return !!t && (t.phase === "in" || t.phase === "settle"); })()', TR_FRAMES, 2);
    const sIn = await stats();
    check('wylot: zakrycie schodzi przy gotowym obrazie strefy (hold czeka na ZoneView.ready)', !!sIn.transition && (sIn.zoneReady || !sIn.zoneGpu),
      { transition: sIn.transition, zoneGpu: sIn.zoneGpu, zoneReady: sIn.zoneReady, image: sIn.zoneImage && { mode: sIn.zoneImage.mode, texturesReady: sIn.zoneImage.texturesReady, warmDone: sIn.zoneImage.warmDone, bakes: sIn.zoneImage.bakes } });
    await step(2);
    await shot('05a-strefa-pierwsze-klatki');
    const okDep = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', TR_FRAMES);
    const sZone = await stats();
    check('P1: wylot przez granicę (Enter: TRAVEL TO kursem) bez przeładowania → tryb strefy, kąt kursu',
      dep === null && okDep && await ev('window.__podrozStrona === "sol-1"') && tStart.active && (!trDep || angDiff(trDep.angle, tt.theta) < 0.05),
      { dep, tStart, trDep, kurs: tt.theta, sZone });
    await shot('05-strefa-po-wylocie');
    // lot: autopilot do punktu skoku celu trasy
    const before = await stats();
    await ev('window.ZoneMode.autopilotToRoute()');
    await step(600);
    const after = await stats();
    const flown = Math.hypot(after.ship.x - before.ship.x, after.ship.y - before.ship.y);
    check('lot w strefie: autopilot, paliwo, zegar', flown > 0.5 && after.ship.fuel < before.ship.fuel && after.clock > before.clock + 9, { flown, fuel: [before.ship.fuel, after.ship.fuel] });
    await shot('06-strefa-lot');
    // statek staje: autopilot celuje W okrąg układu celu (granica układu) — dalszy lot przeciąłby ją i przylot z
    // przeładowaniem ruszyłby sam w trakcie zrzutów i sondy
    await zoneNudge(0, 0);
    // obraz GPU strefy (etap 1B): moduł z init i gotowy — obraz zastępczy nakładki gaśnie sam; etykiety nakładki
    // na gwiazdach i flotach obrazu przy każdym zoomie (zrzuty: bliski, lot, daleki, mapa)
    const img = await stats();
    check('obraz GPU strefy (1B): ZoneView z init, gotowy — obraz zastępczy nakładki zgaszony', img.zoneGpu && img.zoneReady,
      { zoneView: img.zoneView, zoneGpu: img.zoneGpu, zoneReady: img.zoneReady });
    for (const [z, tag] of [[420, '06b-strefa-zoom-bliski'], [60, '06c-strefa-zoom-daleki'], [190, null]]) {
      await ev(`(() => { window.ZoneMode.cam.zoomTarget = ${z}; return true; })()`);
      await step(90);
      if (tag) await shot(tag);
    }
    await ev('window.ZoneDev.map()');
    await step(30);
    await shot('07-strefa-mapa');
    await ev('window.ZoneDev.map()');
    await step(10);

    // 2b. Sonda podpisów flot (zgłoszenie z gry 2026-11-25: podpisy „Konwój …” i kółka drżą): konwój w locie przy
    // statku strefy, zoom 400, 60 klatek — podpis nakładki (fillText) = położenie floty w widoku obrazu tej klatki
    // (`view.fleetX`, kamera widoku), kroki równe; `stary` — skok, jaki dałoby położenie z samego kroku 10 Hz (`f.x`)
    krok('2b. sonda podpisów flot');
    const probeSetup = await ev(`(() => {
      const st = window.ZoneDev.state(); const fl = st.fleets.fleets; const S = st.sector.systems;
      // konwój w drodze z dala od band piratów (przechwycenie przeładowałoby stronę układu) i od okręgów układów (wlot)
      const far = (x, y) => {
        for (const p of fl) if (p.kind === 'pirate' && p.mode !== 0 && p.mode !== 6 && Math.hypot(p.x - x, p.y - y) < 2.5) return false;
        for (const s of S) if (Math.hypot(s.x - x, s.y - y) < 1.2) return false;
        return true;
      };
      let idx = -1, best = -1;
      for (let i = 0; i < fl.length; i++) { const f = fl[i]; if (f.kind !== 'trade' || f.mode !== 1 || !far(f.x - 0.3, f.y)) continue; const sp = Math.hypot(f.vx, f.vy); if (sp > best) { best = sp; idx = i; } }
      if (idx < 0 || !window.ZoneDev.view()) return null;
      // bandy bez pościgu za graczem na czas sondy (60 s czasu flot)
      for (const p of fl) if (p.kind === 'pirate') p.playerCooldown = Math.max(p.playerCooldown || 0, st.fleets.t + 60);
      st.encounters.length = 0;
      const f = fl[idx], sh = st.ship;
      window.ZoneMode.state.autopilot = null;
      sh.x = f.x - 0.3; sh.y = f.y; sh.vx = 0; sh.vy = 0; sh.speed = 0; sh.drive = 0;
      const cam = window.ZoneMode.cam; cam.zoomTarget = 400; cam.zoom = 400; cam.init = false;
      window.__sondaPodpisu = { idx, name: f.name, hunt: f.name + ' — pościg', last: null };
      if (!window.__sondaHak) {
        window.__sondaHak = true;
        for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
          if (!C) continue;
          const orig = C.prototype.fillText;
          C.prototype.fillText = function (t, x, y, m) { const s = window.__sondaPodpisu; if (s && (t === s.name || t === s.hunt)) s.last = { x, y }; return m === undefined ? orig.call(this, t, x, y) : orig.call(this, t, x, y, m); };
        }
      }
      return { idx, name: f.name, speed: +best.toFixed(3) };
    })()`);
    const probe = [];
    if (probeSetup) {
      await step(40);
      for (let k = 0; k < 60; k++) {
        // strona przeładowana (przejście) — sonda przerwana, bez wywrócenia przebiegu
        if (!await ev('(() => { if (!window.__sondaPodpisu) return false; window.__sondaPodpisu.last = null; return true; })()')) break;
        await step(1);
        probe.push(await ev(`(() => { const s = window.__sondaPodpisu, v = window.ZoneDev.view(), f = window.ZoneDev.state().fleets.fleets[s.idx];
          return { l: s.last, ex: (v.fleetX[s.idx] - v.camX) * v.zoom + v.viewW / 2, ey: (v.fleetY[s.idx] - v.camY) * v.zoom + v.viewH / 2,
            kx: (f.x - v.camX) * v.zoom + v.viewW / 2 }; })()`));
      }
      await ev('(() => { window.__sondaPodpisu = null; return true; })()');
    }
    const pl = probe.filter((p) => p.l);
    const secondDiff = (xs) => { let m = 0; for (let k = 2; k < xs.length; k++) m = Math.max(m, Math.abs(xs[k] - 2 * xs[k - 1] + xs[k - 2])); return m; };
    const offX = pl.length ? Math.max(...pl.map((p) => Math.abs(p.l.x - p.ex))) : Infinity;
    const offY = pl.length ? Math.max(...pl.map((p) => p.ey - p.l.y)) - Math.min(...pl.map((p) => p.ey - p.l.y)) : Infinity;
    const jerk = secondDiff(pl.map((p) => p.l.x));
    const jerkOld = secondDiff(pl.map((p) => p.kx));
    const moved = pl.length > 1 ? pl[pl.length - 1].l.x - pl[0].l.x : 0;
    check('sonda podpisów flot: podpis konwoju = położenie floty w widoku obrazu klatki (x, stały odstęp nad okręgiem), ruch równy — bez schodków kroku 10 Hz',
      !!probeSetup && pl.length >= 55 && offX < 0.01 && offY < 0.01 && jerk < 0.5 && Math.abs(moved) > 1,
      { probeSetup, klatki: pl.length, odchylenieX: +offX.toFixed(4), rozrzutY: +offY.toFixed(4), skokPodpisu: +jerk.toFixed(3), skokStary: +jerkOld.toFixed(3), ruchPx: +moved.toFixed(1) });

    // 3. F5 w strefie
    krok('3. F5 w strefie', LOAD_LIMIT);
    // statek staje (inaczej po wczytaniu leci dalej i porównanie zależy od liczby klatek) i przeskakuje hakiem w nowe
    // miejsce — po F5 ma być TAM (położenie sprzed F5), nie w miejscu z autozapisu ani z wylotu
    await zoneNudge(0.37, -0.23);
    await step(10);
    const liveZ = await stats();
    // F5 jak u gracza: zapis robi `beforeunload` strony (bez PlayerSave.write); `Page.reload` — bez nowego wpisu historii
    await f5('', 'układ z zapisu (F5 w strefie, przylot P2b)');
    const savedZ = await readSave();
    const pageZ = await ev('({ uklad: window.CURRENT_SYSTEM_ID, wczytaj: !document.getElementById("btn-load-game").disabled })');
    await loadFromMenu();
    const sZ = await stats();
    const dZ = zoneDist(sZ, liveZ);
    check('F5 w strefie: zapis z beforeunload, strona układu z zapisu, tryb strefy od startu, miejsce sprzed F5 (statek przesunięty)',
      savedZ?.kind === 'zone' && pageZ.uklad === savedZ.systemId && pageZ.wczytaj && sZ.mode === 'zone'
      && dZ < 0.05 && Math.abs(sZ.ship.fuel - liveZ.ship.fuel) < 0.5 && sZ.clock >= liveZ.clock - 0.5,
      { live: { ship: liveZ.ship, clock: liveZ.clock }, savedZ, pageZ, ship: sZ.ship, clock: sZ.clock, dZ });
    await shot('08-strefa-po-F5');

    // 4. Przylot P2b do innego układu (przeładowanie)
    krok('4. przylot P2b z przeładowaniem', LOAD_LIMIT);
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 1)`);
    await step(20);
    const sJ = await stats();
    check(`granica ${TARGET} przy statku strefy (okrąg, kąt NW), bez przylotu na postoju`, sJ.jump && sJ.jump.id === TARGET && sJ.mode === 'zone' && !sJ.transition, sJ.jump);
    // strona przeładuje się sama w `hold` przejścia — wynik strony przed skokiem; długość historii (location.replace)
    const hl4 = await historyLen();
    await collectPage('przeładowanie P2b (hold przejścia)');
    // wlot do okręgu w ruchu do środka — przylot bez klawisza
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 1, true)`);
    const arr = null;
    // kroki harnessu bez czekania na wynik — w `hold` przejścia strona się przeładowuje
    await ev('(() => { window.__harness.step(1200); return true; })()');
    pageLabel = `${TARGET} po P2b (F5 w układzie)`;
    // przejście fade → hold → zapis i przeładowanie strony
    if (!await waitFor(cdp, `window.CURRENT_SYSTEM_ID === ${JSON.stringify(TARGET)} && ${READY}`, 240000, 400)) throw new Error('przylot: strona celu nie wstała');
    await waitRunning('przylot P2b');
    await step(60);
    // efekty przejść (etap 3): faza `in` przylotu trwa 2,5 s + `settle` 0,5 s — czekamy na koniec przejścia
    await runUntil('!window.ZoneDev.stats().transition', 600, 10);
    const sA = await stats();
    const posA = await ev(`(() => { const s = window.ship, S = window.SUN; const toSun = Math.atan2(S.y - s.pos.y, S.x - s.pos.x);
      let ss = 'brak sessionStorage'; try { ss = sessionStorage.getItem('hullfall.przejscie'); } catch { /* bez */ }
      return { x: Math.round(s.pos.x - S.x), y: Math.round(s.pos.y - S.y), kurs: +Math.atan2(Math.sin(s.angle - toSun), Math.cos(s.angle - toSun)).toFixed(3),
        lvl: window.ZoneMode.state.exploration.level[window.ZoneMode.sector.indexOf.get(${JSON.stringify(TARGET)})], url: location.search, ss }; })()`);
    // przejście wznowione z rekordu sessionStorage (nie sam fade nowej strony): `resumedFrom`, rekord i `przejscie=` zdjęte
    const res = sA.resumedFrom;
    const hl4b = await historyLen();
    check(`P2b: wlot do okręgu ${TARGET} → przylot z przeładowaniem bez klawisza (location.replace — historia karty bez nowego wpisu) — przejście wznowione z sessionStorage, granica pod kątem NW, kurs na gwiazdę, pełny bak, odwiedzony`,
      arr === null && sA.mode === 'system' && sA.page === TARGET && posA.x < 0 && posA.y < 0 && Math.abs(posA.kurs) < 0.6 && sA.ship.fuel >= 99.9 && posA.lvl === 3 && !sA.transition
      && res?.kind === 'arrive' && res.systemId === TARGET && Number.isFinite(res.angle) && angDiff(res.angle, cornerTh(1)) < 0.05 && posA.ss === null && !/przejscie|wczytaj/.test(posA.url)
      && hl4b === hl4,
      { sA: { ...sA, log: undefined }, posA, historia: [hl4, hl4b] });
    await shot('09-przylot-nowy-uklad');

    // 5. F5 w układzie
    krok('5. F5 w układzie', LOAD_LIMIT);
    // Atlas przesunięty i kilka klatek gry (miejsce zapisu śledzi `trackPlayerSaveSpot`); zapis z `beforeunload`
    await ev('(() => { const s = window.ship; s.pos.x += 4000; s.pos.y -= 2500; s.vel.x = 0; s.vel.y = 0; return true; })()');
    await step(10);
    const liveS = await ev('({ x: window.ship.pos.x, y: window.ship.pos.y })');
    await f5('', `${TARGET} z zapisu (P1, P2a)`);
    const savedS = await readSave();
    await loadFromMenu();
    const posS = await ev('({ uklad: window.CURRENT_SYSTEM_ID, x: window.ship.pos.x, y: window.ship.pos.y, mode: window.ZoneDev.mode })');
    check('F5 w układzie: zapis z beforeunload, ten sam układ i miejsce sprzed F5 (Atlas przesunięty)',
      savedS?.kind === 'system' && posS.uklad === TARGET && posS.mode === 'system' && Math.abs(posS.x - liveS.x) < 60 && Math.abs(posS.y - liveS.y) < 60,
      { liveS, savedS, posS });

    // 6. Powrót do strefy i do układu strony bez przeładowania (P2a)
    krok('6. wylot P1 i powrót P2a');
    await ev('window.__podrozStrona = "cel-1"');
    // granica ZAMKNIĘTA: fregata zwiadu poza okrętem → miękka ściana z komunikatem i odwołanie; po powrocie — otwarta
    await ev('window.ZoneDev.toBoundary(2, 3000)');
    await step(10);
    const scout = await ev('(() => { const b = window.ScoutBay; if (!b || !b.available?.()) return null; b.launch(); return b.phase; })()');
    if (scout) {
      await step(30);
      await ev('window.ZoneDev.crossBoundary(600)');
      await step(240);
      const wall = await ev(`(() => { const s = window.ZoneDev.stats(); return { mode: s.mode, tr: s.transition, b: s.boundary, msg: window.ZoneMode._msgText, scout: window.ScoutBay.phase }; })()`);
      check('granica zamknięta (fregata zwiadu poza okrętem): ściana — Atlas na okręgu, bez wylotu, komunikat i odwołanie fregaty',
        wall.mode === 'system' && !wall.tr && wall.b && wall.b.dist <= wall.b.R + 2 && /JEDNOSTKI WRACAJĄ/.test(wall.msg || '') && wall.scout !== 'flight', wall);
      const home = await runUntil('window.ScoutBay.phase === "stowed"', 9000, 30);
      check('granica: fregata wróciła na pokład (odwołanie z granicy)', home, { scout: await ev('window.ScoutBay.phase') });
    } else {
      // bez fregaty zwiadu (strona bez niej) — granica zamknięta BLOKADĄ MASY: piracka fregata 8 km od Atlasa przy
      // granicy pod kątem SE (wezwanie tunelem warpa), przekroczenie → ściana z komunikatem; wylot dalej — pod kątem SW
      const atSE = await ev('window.ZoneDev.toBoundary(3, 3000)');
      await step(10);
      const call = await ev(`(() => { const s = window.ship, S = window.SUN; const a = Math.atan2(s.pos.y - S.y, s.pos.x - S.x);
        const r = window.callInSupport?.('frigate_laser', { mode: 'pirate', spawnPos: { x: s.pos.x - Math.cos(a) * 8000, y: s.pos.y - Math.sin(a) * 8000 } });
        return r ? { planned: !!r.planned, eta: r.eta ?? null } : null; })()`);
      const near = await runUntil(`(() => { const s = window.ship; return (window.npcs || []).some((n) => n && !n.dead && n.isPirate && Math.hypot((n.x ?? n.pos?.x) - s.pos.x, (n.y ?? n.pos?.y) - s.pos.y) < 12000); })()`, 3600, 30);
      // Atlas 400 j. przed granicą (wróg dalej w zasięgu blokady), pchnięcie na zewnątrz powtarzane — aż ściana odpowie
      await ev('window.ZoneDev.toBoundary(3, 400)');
      await step(2);
      for (let k = 0; k < 12; k++) {
        await ev('window.ZoneDev.crossBoundary(600)');
        await step(30);
        if (await ev('/BLOKADA MASY/.test(window.ZoneMode._msgText || "") || !!window.ZoneMode.transition')) break;
      }
      await step(30);
      const wall = await ev(`(() => { const s = window.ZoneDev.stats(); return { mode: s.mode, tr: s.transition, b: s.boundary, msg: window.ZoneMode._msgText }; })()`);
      check('granica zamknięta (blokada masy — piracka fregata w 8 km): ściana — Atlas na okręgu, bez wylotu, komunikat „BLOKADA MASY”',
        !!call && near && wall.mode === 'system' && !wall.tr && wall.b && wall.b.dist <= wall.b.R + 2 && /ZAMKNIĘTA — BLOKADA MASY/.test(wall.msg || ''),
        { scout, atSE, call, near, wall });
    }
    const g6 = await ev('window.ZoneDev.guard ? window.ZoneDev.guard() : null');
    const x2 = await crossOut(2);
    const ok2 = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', TR_FRAMES);
    check('P1: wylot z celu przelotem przez granicę pod kątem SW (bez klawisza; straż w spokoju, bez blokady)',
      x2.ok && ok2 && angDiff(x2.tr?.angle, cornerTh(2)) < 0.02 && !!g6 && !g6.blockade && g6.state === 'calm',
      { x2, straz: g6 && { blockade: g6.blockade, state: g6.state }, s: await stats() });
    await ev(`window.ZoneDev.toJumpPoint(${JSON.stringify(TARGET)}, 2, true)`);
    const ok3 = await runUntil('window.ZoneDev.mode === "system" && !window.ZoneDev.stats().transition', TR_FRAMES);
    const s3 = await stats();
    check('P2a: wlot do okręgu → powrót do układu strony bez przeładowania i bez klawisza (Atlas za granicą pod kątem SW)',
      ok3 && await ev('window.__podrozStrona === "cel-1"') && Number.isFinite(s3.entryAngle) && angDiff(s3.entryAngle, cornerTh(2)) < 0.05
      && s3.boundary && s3.boundary.dist < s3.boundary.R && angDiff(s3.boundary.theta, cornerTh(2)) < 0.05, s3);
    await step(30);
    await shot('10-powrot-do-ukladu-strony');

    // 7. Zapis w strefie, „Wczytaj” na stronie INNEGO układu → przeładowanie w stronę pustki (`reloadIntoVoid`)
    krok('7. Wczytaj zapisu w strefie na stronie innego układu (reloadIntoVoid)', LOAD_LIMIT);
    const x7 = await crossOut(2);
    const dep7 = x7.ok ? null : 'brak wylotu';
    const ok7 = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', TR_FRAMES);
    await zoneNudge(-0.21, 0.17);
    await step(10);
    const live7 = await stats();
    await navigate('&uklad=sol', 'Słońce z zapisem w strefie z innego układu');
    const page7 = await ev('({ uklad: window.CURRENT_SYSTEM_ID, voidPage: !!window.VOID_PAGE, wczytaj: !document.getElementById("btn-load-game").disabled })');
    const saved7 = await readSave();
    const hl7 = await historyLen();
    await collectPage('Wczytaj → reloadIntoVoid');
    await ev('(() => { document.getElementById("btn-load-game").click(); return true; })()');
    pageLabel = 'pustka po reloadIntoVoid';
    if (!await waitFor(cdp, `window.VOID_PAGE === true && ${READY}`, 240000, 400)) throw new Error('reloadIntoVoid: strona pustki nie wstała');
    await waitRunning('reloadIntoVoid');
    const s7 = await stats();
    const url7 = await ev('location.search');
    const hl7b = await historyLen();
    const d7 = zoneDist(s7, live7);
    check('Wczytaj na stronie Słońca (zapis w strefie z celu) → przeładowanie w stronę pustki (?strefa=1, location.replace — historia bez nowego wpisu), tryb strefy, miejsce sprzed F5',
      dep7 === null && ok7 && page7.uklad === 'sol' && !page7.voidPage && page7.wczytaj && saved7?.kind === 'zone' && saved7.systemId === TARGET
      && s7.mode === 'zone' && s7.voidPage && d7 < 0.05 && /strefa=1/.test(url7) && !/uklad=|wczytaj/.test(url7) && hl7b === hl7,
      { page7, saved7, live: live7.ship, ship: s7.ship, d7, url7, historia: [hl7, hl7b] });
    await shot('11-pustka-po-reloadIntoVoid');

    // 8. Strona pustki wprost z zapisem w strefie
    krok('8. F5 na stronie pustki z zapisem w strefie', LOAD_LIMIT);
    await zoneNudge(0.11, 0.09);
    await step(10);
    const live8 = await stats();
    await f5('&strefa=1', 'pustka: F5 w strefie (?strefa=1)');
    const pageV = await ev('({ uklad: window.CURRENT_SYSTEM_ID, voidPage: window.VOID_PAGE, wczytaj: !document.getElementById("btn-load-game").disabled })');
    await loadFromMenu();
    const sV = await stats();
    const dV = zoneDist(sV, live8);
    check('strona pustki: zapis w strefie wczytany, tryb strefy, miejsce sprzed F5', pageV.voidPage && pageV.wczytaj && sV.mode === 'zone' && sV.voidPage && dV < 0.05,
      { pageV, live: live8.ship, ship: sV.ship, dV });
    await shot('12-strona-pustki');

    // 8b. Obraz strefy wyłączony (`?strefaObraz=0`, ZoneView.usable false): obraz zastępczy nakładki 2D, strefa nie czarna.
    // Z bitwą — między krokiem 12 a 13 (F5 w bitwie przeładowuje stronę pustki, która ma mieć obraz GPU).
    const step8b = async () => {
      krok('8b. strona pustki z ?strefaObraz=0', LOAD_LIMIT);
      await navigate('&strefa=1&strefaObraz=0', 'pustka bez obrazu GPU (?strefaObraz=0)');
      await loadFromMenu();
      await step(30);
      const s8b = await stats();
      const png8b = await race(cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }), 15000, 'zrzut 8b');
      writeFileSync(join(out, `${mode}__12b-pustka-bez-obrazu-gpu.png`), Buffer.from(png8b.data, 'base64'));
      const img8b = decodePng(Buffer.from(png8b.data, 'base64'));
      // czarna strefa = piksele (0, 0, 0); obraz zastępczy ma tło #03050b, mgławice i gwiazdy
      let black = 0, lit = 0;
      const px = img8b.width * img8b.height;
      for (let i = 0; i < px; i++) {
        const r = img8b.data[i * 4], g = img8b.data[i * 4 + 1], b = img8b.data[i * 4 + 2];
        if (r === 0 && g === 0 && b === 0) black++;
        if (r + g + b > 120) lit++;
      }
      check('?strefaObraz=0: tryb strefy, obraz GPU niezdatny (usable false) — obraz zastępczy nakładki, strefa nie czarna',
        s8b.mode === 'zone' && s8b.zoneView && !s8b.zoneGpu && s8b.zoneReady && black / px < 0.2 && lit / px > 0.001,
        { zoneView: s8b.zoneView, zoneGpu: s8b.zoneGpu, zoneReady: s8b.zoneReady, czarne: +(black / px).toFixed(3), jasne: +(lit / px).toFixed(4), canvasOpacity: s8b.canvasOpacity });
    };
    if (!BITWA) await step8b();

    // ── ETAP 2: bitwa w strefie (strona pustki: przechwycenie bez przeładowania; strona układu — z przeładowaniem) ──
    if (BITWA) {
      const battle = () => ev('window.ZoneDev.battle()');
      const fleetOf = (id) => ev(`(() => { const f = window.ZoneDev.state().fleets.fleets.find((x) => x.id === ${JSON.stringify(id)}); return f ? { id: f.id, mode: f.mode, losses: f.losses, playerCooldown: f.playerCooldown, t: window.ZoneDev.state().fleets.t } : null; })()`);
      const cargoSum = () => ev('(() => { let n = 0; const c = window.PlayerSave.player().cargo; for (const k in c) n += Number(c[k]) || 0; return n; })()');
      // fale wroga: kroki, aż na polu stoi `min` okrętów (wezwania warpa: zwiastun, rozdarcie, wyrzut)
      const waitEnemies = async (min = 1, maxFrames = 1800) => runUntil(`(() => { const b = window.ZoneDev.battle(); return b.alive >= ${min} && b.pending === 0; })()`, maxFrames, 30);
      // zestrzelenia (zwykła ścieżka śmierci) do końca składu — kolejne fale dochodzą z warpa
      const killAll = async (maxFrames = 7200) => {
        for (let n = 0; n < maxFrames; n += 30) {
          const b = await battle();
          if (b.cleared) return b;
          if (b.alive > 0) await ev('window.ZoneDev.killEnemies()');
          await step(30);
        }
        return battle();
      };

      // 9. Przechwycenie na stronie pustki (bez przeładowania) → bitwa
      krok('9. przechwycenie na stronie pustki → bitwa');
      await ev('window.__podrozStrona = "pustka-9"');
      const z9 = await stats();
      // spotkania flot: banda dopada Atlasa → rozmowa → „Walcz” (walka dopiero z rozmowy)
      const c9 = await ev('window.ZoneDev.contact(null, "pirate", "pirate")');
      const fid9 = c9 && (await ev('window.ZoneDev.choose("fight")'))?.action === 'battle' ? c9.fleetId : null;
      const ok9 = await runUntil('window.ZoneDev.mode === "battle" && !window.ZoneDev.stats().transition', TR_FRAMES);
      const b9 = await battle();
      const site9 = b9.site;
      check('P4 na stronie pustki: przechwycenie → tryb bitwy bez przeładowania, Atlas w miejscu bitwy z pędem wzdłuż kursu ze strefy',
        !!fid9 && ok9 && await ev('window.__podrozStrona === "pustka-9"') && b9.active && b9.fleetId === fid9 && b9.total > 0
        && Math.hypot(b9.atlas.x - site9.x, b9.atlas.y - site9.y) < 20000 && b9.atlas.v > 50 && b9.hasSave,
        { fid9, b9, zoneHeading: z9 && (await ev('window.ZoneDev.state().ship.heading')) });
      const okE = await waitEnemies(1);
      const b9b = await battle();
      check('fala wroga z warpa w szyku 8–14 km od Atlasa (wezwania tunelem, uzbrojenie piratów)', okE && b9b.alive >= 1 && b9b.nearestKm > 3 && b9b.nearestKm < 20,
        { alive: b9b.alive, total: b9b.total, spawned: b9b.spawned, waves: b9b.waves, nearestKm: b9b.nearestKm, failed: b9b.failed });
      const armed = await ev(`(() => { const list = window.npcs || []; const e = list.find((n) => n && !n.dead && n.__zoneBattle); if (!e) return null; const w = e.weapons || {}; let n = 0; for (const k in w) n += Array.isArray(w[k]) ? w[k].length : 0; return { pirate: !!e.isPirate, weapons: n, type: e.type }; })()`);
      check('okręty wroga: piraci z bronią (equipNpcWeapons)', armed && armed.pirate && armed.weapons > 0, armed);
      await step(30);
      await shot('13-bitwa-fala');
      // wezwanie wsparcia w bitwie jak w układzie bez domu (od punktu skoku pustki) — sprawdzenie, bez przeróbek
      const call9 = await ev(`(() => { const s = window.ship; const r = window.callInSupport('frigate_laser', { mode: 'friendly', spawnPos: { x: s.pos.x - Math.cos(s.angle) * 3000, y: s.pos.y - Math.sin(s.angle) * 3000 } }); return r ? { planned: !!r.planned, eta: r.eta, from: r.from } : null; })()`);
      const okCall = await runUntil('(window.npcs || []).some((n) => n && !n.dead && !n.__zoneBattle && !n.isPirate && n.supportData)', 1800, 30);
      check('wezwanie wsparcia w bitwie (układ bez domu — od punktu skoku strony pustki)', !!call9 && okCall, { call9 });

      // 10. F5 w bitwie: zapis z początku spotkania → spotkanie od początku
      krok('10. F5 w bitwie', LOAD_LIMIT);
      await ev('window.ZoneDev.killEnemies(1)');
      await step(30);
      const b10a = await battle();
      await f5('&strefa=1', 'pustka: F5 w bitwie (zwycięstwo, ucieczka)');
      const saved10 = await readSave();
      await loadFromMenu();
      await step(30);
      const b10 = await battle();
      check('F5 w bitwie: zapis z początku spotkania (położenie battle), po wczytaniu spotkanie od początku — ten sam skład, Atlas w miejscu bitwy',
        saved10?.kind === 'battle' && b10.mode === 'battle' && b10.active && b10.fleetId === b10a.fleetId && b10.total === b10a.total
        && b10.destroyed === 0 && Math.hypot(b10.atlas.x - b10.site.x, b10.atlas.y - b10.site.y) < 20000,
        { saved10, before: { destroyed: b10a.destroyed, total: b10a.total }, after: { destroyed: b10.destroyed, total: b10.total, fleetId: b10.fleetId } });

      // 11. Zwycięstwo: cały skład zniszczony (fale), łup do ładowni i paliwa strefy, skok z pola, banda GONE
      krok('11. zwycięstwo, łup, skok z pola', 240000);
      await waitEnemies(1);
      const fuel0 = (await stats()).ship.fuel;
      // paliwo strefy poniżej pełnego baku — ogniwa z łupu mają co dolać
      await ev('(() => { window.ZoneDev.state().ship.fuel = 50; return true; })()');
      const cargo0 = await cargoSum();
      const b11 = await killAll();
      await step(60);
      const loot11 = (await battle()).loot;
      check('zwycięstwo: cały skład bandy zniszczony (kolejne fale z warpa), kontenery-łup na polu', b11.cleared && b11.victory && b11.destroyed === b11.total && loot11 > 0,
        { destroyed: b11.destroyed, total: b11.total, waves: b11.waves, failed: b11.failed, loot: loot11 });
      await shot('14-bitwa-zwyciestwo-lup');
      await ev('window.ZoneDev.pullLoot()');
      await runUntil('window.ZoneDev.battle().loot === 0', 900, 30);
      const b11b = await battle();
      const cargo1 = await cargoSum();
      const fuel1 = (await stats()).ship.fuel;
      check('łup: towary w ładowni, ogniwa paliwa strefy +10 paliwa (bez ładowni)', cargo1 > cargo0 && b11b.fuelCells > 0 && fuel1 >= Math.min(100, 50 + 10 * b11b.fuelCells) - 0.5,
        { cargo: [cargo0, cargo1], fuelCells: b11b.fuelCells, fuel: [fuel0, fuel1], loot: b11b.loot });
      const pos11 = b11b.battle;
      const dis11 = await ev('window.ZoneDev.disengage()');
      const ok11 = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', TR_FRAMES);
      const z11 = await stats();
      const f11 = await fleetOf(b11.fleetId);
      const w11 = await battle();
      check('P5 po zwycięstwie: skok z pola → tryb strefy w miejscu bitwy, banda rozbita (GONE), świat bitwy sprzątnięty',
        dis11 === null && ok11 && z11.mode === 'zone' && f11?.mode === 6 && Math.hypot(z11.ship.x - pos11.x, z11.ship.y - pos11.y) < 0.6
        && !w11.active && w11.npcs === 0 && w11.wrecks === 0 && w11.bullets === 0 && w11.loot === 0,
        { dis11, f11, ship: z11.ship, at: { x: pos11.x, y: pos11.y }, world: { npcs: w11.npcs, wrecks: w11.wrecks, bullets: w11.bullets, loot: w11.loot } });
      await shot('15-strefa-po-zwyciestwie');

      // 12. Ucieczka: atak gracza na inną bandę, jedno zestrzelenie, odskok > 30 km, skok z pola → straty bandy
      krok('12. ucieczka z pola', 240000);
      await step(30);
      // spotkania flot: gracz zagaduje bandę → „Atakuj” (banda, która goni, stawia warunki — wtedy „Walcz”)
      const c12 = await ev('window.ZoneDev.contact(null, "player", "pirate")');
      const r12 = c12 ? await ev(`window.ZoneDev.choose(${c12.demands ? '"fight"' : '"attack"'})`) : null;
      const fid12 = r12?.action === 'battle' ? c12.fleetId : null;
      await runUntil('window.ZoneDev.mode === "battle" && !window.ZoneDev.stats().transition', TR_FRAMES);
      await waitEnemies(2);
      const blocked = await ev('window.ZoneDev.disengage()');
      await ev('window.ZoneDev.killEnemies(1)');
      await step(60);
      const b12 = await battle();
      await ev('window.ZoneDev.fleeEnemies(60000)');
      await step(10);
      const pos12 = (await battle()).battle;
      const dis12 = await ev('window.ZoneDev.disengage()');
      const ok12 = await runUntil('window.ZoneDev.mode === "zone" && !window.ZoneDev.stats().transition', TR_FRAMES);
      const z12 = await stats();
      const f12 = await fleetOf(fid12);
      check('P5 ucieczka: skok zablokowany przy wrogu < 30 km, po odskoku dostępny; banda zostaje ze stratami i przerwą w pościgu',
        !!fid12 && /30 KM/.test(String(blocked)) && b12.destroyed === 1 && dis12 === null && ok12 && z12.mode === 'zone'
        && f12 && f12.mode !== 6 && f12.losses === 1 && f12.playerCooldown > f12.t && Math.hypot(z12.ship.x - pos12.x, z12.ship.y - pos12.y) < 0.6,
        { fid12, blocked, destroyed: b12.destroyed, dis12, f12 });

      await step8b();

      // 13. Przechwycenie na stronie UKŁADU (z przeładowaniem do pustki)
      krok('13. przechwycenie na stronie układu (przeładowanie)', LOAD_LIMIT);
      await navigate('', 'układ z zapisu w strefie (przechwycenie z przeładowaniem)');
      const page13 = await ev('({ uklad: window.CURRENT_SYSTEM_ID, voidPage: !!window.VOID_PAGE })');
      await loadFromMenu();
      const s13a = await stats();
      const hl13 = await historyLen();
      await collectPage('przeładowanie przechwycenia (hold)');
      const fid13 = await ev('window.ZoneDev.encounter(null, "pirate")');
      await ev('(() => { window.__harness.step(240); return true; })()');
      pageLabel = 'pustka po przechwyceniu z układu';
      if (!await waitFor(cdp, `window.VOID_PAGE === true && ${READY}`, 240000, 400)) throw new Error('przechwycenie: strona pustki nie wstała');
      await waitRunning('przechwycenie P4 z przeładowaniem');
      await step(60);
      // efekty przejść (etap 3): `in` 2,5 s + `settle` 5 s przechwycenia — czekamy na koniec przejścia
      await runUntil('!window.ZoneDev.stats().transition', 900, 10);
      const s13 = await stats();
      const b13 = await battle();
      const url13 = await ev('location.search');
      const hl13b = await historyLen();
      check('P4 na stronie układu: zapis battle, przeładowanie do pustki (location.replace — historia bez nowego wpisu), przejście wznowione z sessionStorage, bitwa z tą bandą',
        !page13.voidPage && s13a.mode === 'zone' && !!fid13 && s13.voidPage && s13.mode === 'battle' && b13.active && b13.fleetId === fid13
        && s13.resumedFrom?.kind === 'intercept' && !s13.transition && !/przejscie|wczytaj/.test(url13) && hl13b === hl13,
        { page13, fid13, resumedFrom: s13.resumedFrom, b13: { active: b13.active, fleetId: b13.fleetId, total: b13.total }, url13, historia: [hl13, hl13b] });
      await waitEnemies(1);
      await shot('16-bitwa-po-przeladowaniu');
    }

    }
    }
    krok('koniec: wynik ostatniej strony');
    await collectPage('koniec przebiegu');
  } catch (e) {
    r.blad = String(e?.stack || e);
    r.krok = stepName;
    failed = true;
    // stan i zrzut, jeśli strona jeszcze odpowiada (osobne limity — zawieszony renderer nie odpowie)
    try { r.stanPrzyBledzie = await race(evaluate(cdp, 'window.ZoneDev?.stats?.() || null', 8000), 10000, 'stan'); } catch (e2) { r.stanPrzyBledzie = `brak odpowiedzi strony (${e2?.message || e2})`; }
    try { await race(cdp.send('Page.captureScreenshot', { format: 'png' }).then(({ data }) => { const f = join(out, `${mode}__blad.png`); writeFileSync(f, Buffer.from(data, 'base64')); r.zrzuty.push(f); }), 12000, 'zrzut błędu'); } catch { /* bez zrzutu */ }
  } finally {
    clearTimeout(stepTimer);
    clearTimeout(runTimer);
    abortCurrent = null;
    r.s = Math.round((Date.now() - t0) / 1000);
    // strona bieżąca po błędzie (wynik zebrany, jeśli jeszcze odpowiada) i suma po stronach
    try { await collectPage(r.blad ? 'błąd przebiegu' : 'koniec przebiegu'); } catch { /* strona nie odpowiada */ }
    r.bledy = r.strony.flatMap((p) => p.bledy.map((l) => `${p.strona}: ${l}`)).slice(0, 24);
    r.syncWorker = r.strony.flatMap((p) => p.syncWorker.map((n) => `${p.strona}: ${n}`));
    r.syncStrona = r.strony.flatMap((p) => p.syncStrona.map((n) => `${p.strona}: ${n}`));
    r.syncZnane = r.strony.flatMap((p) => p.syncZnane.map((n) => `${p.strona}: ${n}`));
    if (r.bledy.length || r.syncWorker.length || r.syncStrona.length) failed = true;
    writeFileSync(join(out, `${mode}.worker.log`), [...workerLogAll, ...workerLogs].join('\n'));
    writeFileSync(join(out, `${mode}.strona.log`), page.logs.all().join('\n'));
    report.tryby.push(r);
    const ok = r.kroki.filter((k) => k.ok).length;
    console.log(`${mode} (${r.trybRenderu || '?'}, ${r.s} s): kroki ${ok}/${r.kroki.length} | sync worker ${r.syncWorker?.length ?? "-"} strona ${r.syncStrona?.length ?? "-"} (znane ${r.syncZnane?.length ?? 0}) | błędy ${r.bledy.length}${r.blad ? ` | BŁĄD ${r.blad.slice(0, 300)}` : ''}`);
    for (const l of r.bledy.slice(0, 8)) console.log('   !', l.slice(0, 300));
    for (const l of (r.syncWorker || []).slice(0, 6)) console.log('   sync:', l.slice(0, 200));
    writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 1));
    const hard = (ms) => new Promise((ok) => setTimeout(ok, ms));
    let closed = false;
    try { closed = await Promise.race([page.chrome.close().then(() => true), hard(15000).then(() => false)]); } catch { /* zamknięta */ }
    if (!closed) await killMyChrome();
    try { await Promise.race([page.server.close(), hard(10000)]); } catch { /* serwer zamknięty */ }
  }
}
clearInterval(straznikMeczu);
if (meczPrzerwal) { report.przerwane = 'mecz użytkownika'; writeFileSync(join(out, 'wynik.json'), JSON.stringify(report, null, 1)); console.error('PRZERWANE — mecz użytkownika'); process.exit(4); }
console.log(`${failed ? 'SĄ PROBLEMY' : 'OK'} — ${join(out, 'wynik.json')}`);
// zawieszony Chrome mógł zostawić otwarte gniazda — wyjście bez czekania na pętlę zdarzeń
process.exit(failed ? 1 : 0);
