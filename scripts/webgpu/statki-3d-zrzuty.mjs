// Zrzuty headless dema GENERATORA STATKÓW 3D (dema/statki-3d.html). Własny serwer Vite na wolnym porcie 5493–5599
// (nigdy 5173 — tam gra użytkownika), jedna przeglądarka headless z WebGPU w takcie monitora, kadry z tabeli KADRY.
//
//   node scripts/webgpu/statki-3d-zrzuty.mjs [--wariant <nazwa>] [--out <katalog>] [--kadry izo,izo2,gora,wzor,rufa,row,burta,row2]
//        [--rozm 1600x900] [--ziarno <n>] [--widok '<json>'] [--kazdy '<json>'] [--czekaj 900]
//        [--klatki 24] [--ustal 3] [--gotowosc 120] [--query 'a=1&b=2'] [--port 5493] [--panel 1]
//
//   --wariant   katalog w dema/statki-3d/warianty/ (bez parametru — okręt docelowy z gen/)
//   --out       domyślnie .tmp/statki-3d/zrzuty/<wariant albo „okret”>
//   --kadry     lista z tabeli KADRY (domyślnie wszystkie); z --widok dochodzi kadr „wlasny”
//   --widok     dodatkowy kadr „wlasny” o dowolnych parametrach setView strony, np. '{"kat":50,"obrot":120,"dopasuj":true}'
//               albo '{"kat":35,"obrot":35,"cel":[120,0,44],"zoom":6,"warstwy":{"pancerz":false},"rozbior":0.6}';
//               @plik.json — z pliku. PowerShell 5.1 zjada cudzysłowy w argumencie — klucze bez cudzysłowów też przejdą
//               ({kat:50,obrot:120}); JSON ze spacjami podawaj z pliku.
//   --widoki    '<json>' albo @plik.json — WIELE kadrów własnych z nazwami: { "ukos": {…setView…}, "bok": {…} } — każdy
//               kadr robi się jak „wlasny”, plik <etap>-<nazwa>.png (nazwy z liter, cyfr, „-”, „_”, inne niż w KADRY)
//   --kazdy     parametry setView dokładane do KAŻDEGO kadru (np. '{"warstwy":{"pancerz":false}}' — cały zestaw bez pancerza)
//   --czekaj    limit czekania w kolejce na blokadę harnessu [s]
//   --klatki    klatki rAF po setView przed zrzutem (dojście kamery, ustalenie obrazu)
//   --ustal     ile razy powtórzyć zrzut (po 4 klatki), aż dwa kolejne będą identyczne; 0 — bez sprawdzania
//   --gotowosc  limit czekania na window.__statki3d.ready [s]
//   --panel     1 — strona Z panelem UI (domyślnie ?panel=0: sam obraz); do sprawdzenia, że panel nie zasłania okrętu
//   --etapy     '<json>' albo @plik.json — lista ETAPÓW przed kadrami (tryb fizyki strony, ?fizyka=1): każdy etap
//               { "nazwa": "krater", "akcje": [["traf", 320, 30, "yamato", {"kierunek": [-1, 0]}], ["kroki", 30]],
//                 (akcje haka: traf / tnij / kroki / reset / auto / sprawdz / taran / ster / okret / rama / tnijPrzekroj / pomiar /
//                 styk / klatki240 / zlom — losy zabitych komórek i miara „co zostaje” / maska — 1: kolory klas
//                 zamiast obrazu (bryły, złom, nietknięty pokład), 0: obraz)
//                 "kazdy": { …setView… } } wykonuje akcje haka __statki3d.fizyka (traf / tnij / kroki / reset / auto /
//               sprawdz — niezależne przeliczenie maski obrazu i póz wraków, fizyka/sprawdz.js —
//               narastająco, na jednym okręcie) albo wejście jak użytkownik przez CDP: ["widok", {…setView…}],
//               ["ruch", px, py], ["klik", px, py], ["klawisz", "KeyC", "c"] (piksele okna); potem robi WSZYSTKIE
//               --kadry jako <etap>-<kadr>.png (z „kazdy” etapu
//               dołożonym do parametrów kadru, np. {"warstwy":{"pancerz":false}}). Etap bez akcji = te same kadry
//               w innym widoku. Wyniki akcji i stan fizyki po etapie w raport.etapy.
//
// Wynik: <out>/<kadr>.png + <out>/raport.json (błędy i ostrzeżenia konsoli, stats() strony, bounds, czasy, statystyki
// obrazu każdego kadru). raport.json zawsze opisuje OSTATNI przebieg — także nieudany. Katalog wyjściowy też: przed
// pierwszym kadrem skrypt usuwa z niego pliki PNG kadrów (nazwy z tabeli KADRY i „wlasny”), więc stary kadr nie zostaje
// obok nowego raportu (lista w raport.usunieteStare). Inne pliki w katalogu zostają.
// Po zrzucie OBEJRZYJ pliki PNG — ocena z obrazu, nie z kodu.
//
// Strażnik zasady „0 pipeline'ów w klatce”: przebieg jest NIEUDANY (kod 1), gdy po kadrach stats().pipelineSync > 0
// (pipeline skompilowany synchronicznie w klatce po odsłonięciu strony — materiał albo siatka bez rozgrzewki) albo gdy
// stats().pominieteRysunki urosło między stanem po rozbiegu a końcem (rysunek pominięty przez osłonę — także na stałe,
// gdy three połknie błąd tworzenia pipeline'u i siatka po prostu zniknie). Nazwy w raporcie i w komunikacie.
//
// Kody wyjścia: 0 — dobrze; 1 — błąd konsoli, błąd strony, brak gotowości, pusty kadr, pipeline w klatce, pominięty
// rysunek; 2 — złe argumenty albo brak
// strony / wariantu (bez uruchamiania Chrome); 3 — użytkownik gra (bez uruchamiania Chrome); 4 — minął limit czekania
// na blokadę; 130 — przerwane sygnałem.
//
// JEDEN HARNESS NA MASZYNĘ: plik .tmp/statki-3d/zrzuty.lock (pid, czas, znak przebiegu, pid i profil Chrome). Blokada
// zajęta przez żywy przebieg — czekanie w kolejce (odpytywanie co 2 s do --czekaj); blokada po martwym procesie — przejęcie
// razem ze sprzątnięciem jego osieroconego Chrome (twarde zabicie node w Windows nie zamyka potomków). Zwalniana
// w sprzątaniu, na sygnałach i przy wyjściu procesu.
//
// Hak strony (BRIEF § 6): window.__statki3d = { ready, error, setView(v), runFrames(n) → Promise, stats() };
// wymiary okrętu do zbliżeń: __statki3d.bounds (pole albo funkcja) albo stats().bounds — bez nich L 612, W 377.
//
// Próba samej blokady (bez strony i Chrome): --proba-blokady <s> — bierze blokadę, trzyma <s> sekund, zwalnia.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';
import { decodePng } from './png.mjs';

const KOD = { OK: 0, BLAD: 1, UZYCIE: 2, GRA: 3, KOLEJKA: 4, PRZERWANE: 130 };
const PORT_OD = 5493, PORT_DO = 5599, PORT_GRY = 5173;
const STRONA = 'dema/statki-3d.html';
const BLOKADA = resolve(repo, '.tmp/statki-3d/zrzuty.lock');
const NAZWA_NARZEDZIA = 'statki-3d-zrzuty';

/**
 * KADRY. Układ z BRIEF § 4: okręt +X dziób, +Y lewa burta, +Z góra; `obrot` — kurs okrętu w stopniach przeciwnie do
 * zegara od +X świata; kamera „północ u góry” patrzy ku +Y świata, `kat` — pochylenie od pionu. Stąd: ściana pionowa jest
 * widoczna, gdy jej normalna po obrocie ma składową y < 0 — pawęż rufy (normalna −X okrętu) przy obrocie 0…180,
 * lewa burta (+Y okrętu) przy 90…270.
 *   dopasuj: true            — cały okręt w kadrze
 *   cel { x, y, z } + szer   — zbliżenie: x, y w ułamkach DŁUGOŚCI i SZEROKOŚCI rzutu od środka bounds (x −0,5 = rufa,
 *                              +0,5 = dziób, y +0,5 = lewa burta), z w j. (0 = oś dysz MAIN) albo nazwa poziomu
 *                              ze specyfikacji okrętu: 'poklad' (pokład pancerza), 'dno' (dno rowów), 'row' (połowa
 *                              głębokości rowu) — strona podaje poziomy w stats().poziomy;
 *                              szer — szerokość kadru w długościach okrętu → zoom = szerokość zrzutu / (szer · L)
 * Kąty wzor, rufa, burta różnią się od liczb z BRIEF § 7 (155 / 200 / 90): w układzie § 4 tamte dają lustro obrazu-wzoru,
 * pawęż odwróconą od kamery i burty widziane krawędzią — tu są kąty, przy których kadr pokazuje to, co ma w nazwie.
 */
const KADRY = {
  izo: { kat: 40, obrot: 35, dopasuj: true, opis: 'izometria, cały okręt: rufa z lewej z przodu, dziób w prawy górny róg' },
  izo2: { kat: 40, obrot: 215, dopasuj: true, opis: 'izometria z przeciwnej strony: dziób z lewej z przodu' },
  gora: { kat: 0, obrot: 0, dopasuj: true, opis: 'rzut z góry, dziób w prawo (porównanie ze sprite\'em)' },
  wzor: { kat: 62, obrot: 25, dopasuj: true, opis: 'ujęcie obrazu-wzoru: nisko, rufa z lewej z przodu, dysze widoczne' },
  rufa: { kat: 55, obrot: 55, cel: { x: -0.42, y: 0, z: 0 }, szer: 0.58, opis: 'zbliżenie bloku silników: pawęż i dysze MAIN ku kamerze' },
  row: { kat: 35, obrot: 35, cel: { x: 0.05, y: 0, z: 'poklad' }, szer: 0.42, opis: 'zbliżenie rowu osi na śródokręciu (dno, ściany, sieć)' },
  burta: { kat: 65, obrot: 180, cel: { x: 0, y: 0.5, z: 0 }, szer: 0.5, opis: 'zbliżenie lewej burty (burta wzorcowa sprite\'a), dziób w lewo' },
  // Przy obrocie 35 słońce (az 140) świeci w poprzek rowu od strony przeciwnej do kamery: oświetlony pas dna zasłania
  // bliższa płyta i rów jest cały w cieniu. Tu rów leży prawie wzdłuż światła — widać granicę cienia na dnie,
  // cienie rur i obejm oraz ścianę, która łapie słońce.
  row2: { kat: 35, obrot: 112, cel: { x: 0.05, y: 0, z: 'row' }, szer: 0.42, opis: 'rów osi ze słońcem w środku: granica cienia na dnie, cienie rur i obejm' }
};
/** Stan wysyłany z każdym kadrem — kadry nie zależą od kolejności ani od poprzedniego setView (słońce: BRIEF § 4). */
const STAN_BAZOWY = {
  warstwy: { rdzen: true, szkielet: true, systemy: true, pancerz: true, detal: true, emisja: true },
  rozbior: 0,
  slonce: { az: 140, el: 34 }
};
/**
 * Wymiary, gdy strona nie poda bounds: rzut 612 × 377 j., kadłub 0,12 L = 74 j. (kil −0,56 H, pokład pancerza nad nim
 * o H — BRIEF § 2). Poziomy, gdy strona nie poda stats().poziomy: pokład +32,56, dno rowów 40 j. niżej.
 */
const BOUNDS_DOMYSLNE = { min: [-306, -188.5, -41.44], max: [306, 188.5, 32.56] };
const POZIOMY_DOMYSLNE = { zKil: -41.44, zPoklad: 32.56, zDno: -7.44 };
const KLATKI_ROZBIEGU = 12;   // po gotowości, przed pierwszym kadrem (cień, PMREM, pierwsze wysyłki)
const KLATKI_USTALANIA = 4;   // między zrzutami porównywanymi w --ustal

class Blad extends Error {
  constructor(msg, kod = KOD.BLAD) { super(msg); this.kod = kod; }
}

// ---------------------------------------------------------------------------------------------------- argumenty
const args = parseArgs();
const liczba = (v, dom, nazwa, min = 0) => {
  if (v === undefined) return dom;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) throw new Blad(`--${nazwa}: oczekiwana liczba ≥ ${min}, jest „${v}”`, KOD.UZYCIE);
  return n;
};
function czytajJson(tekst, nazwa) {
  let s = String(tekst).trim();
  if (s.startsWith('@')) {
    try { s = readFileSync(resolve(s.slice(1)), 'utf8'); } catch (e) { throw new Blad(`--${nazwa}: nie mogę wczytać ${s.slice(1)} (${e.code || e.message})`, KOD.UZYCIE); }
  }
  let o;
  try { o = JSON.parse(s); } catch {
    // PowerShell 5.1 przekazuje '{"kat":50}' jako {kat:50} — klucze bez cudzysłowów
    try { o = JSON.parse(s.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":')); } catch (e) {
      throw new Blad(`--${nazwa}: to nie jest JSON (${e.message}) — dostałem: ${s.slice(0, 200)}`, KOD.UZYCIE);
    }
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Blad(`--${nazwa}: oczekiwany obiekt JSON`, KOD.UZYCIE);
  return o;
}
/** Składa parametry setView: późniejsze nadpisują wcześniejsze, `warstwy` i `slonce` łączone pole po polu. */
function zloz(...czesci) {
  const out = {};
  for (const c of czesci) {
    if (!c) continue;
    for (const [k, v] of Object.entries(c)) {
      out[k] = (k === 'warstwy' || k === 'slonce') && v && typeof v === 'object' ? { ...(out[k] || {}), ...v } : v;
    }
  }
  return out;
}

let cfg = null;
function czytajArgumenty() {
  if (args.pomoc || args.help) {
    const linie = readFileSync(new URL(import.meta.url), 'utf8').split(/\r?\n/);
    console.log(linie.slice(0, linie.findIndex((l) => !l.startsWith('//'))).map((l) => l.slice(3)).join('\n'));
    process.exit(0);
  }
  const wariant = args.wariant !== undefined ? String(args.wariant) : null;
  if (wariant !== null && !/^[A-Za-z0-9_-]+$/.test(wariant)) throw new Blad(`--wariant: nazwa katalogu z liter, cyfr, „-” i „_”, jest „${wariant}”`, KOD.UZYCIE);
  const rozm = /^(\d{3,5})x(\d{3,5})$/i.exec(String(args.rozm || '1600x900'));
  if (!rozm) throw new Blad(`--rozm: oczekiwane <szer>x<wys>, np. 1600x900, jest „${args.rozm}”`, KOD.UZYCIE);
  const W = Number(rozm[1]), H = Number(rozm[2]);
  if (W < 320 || H < 200 || W > 7680 || H > 4320) throw new Blad(`--rozm: poza zakresem 320x200 … 7680x4320`, KOD.UZYCIE);
  const wlasny = args.widok !== undefined ? czytajJson(args.widok, 'widok') : null;
  const kazdy = args.kazdy !== undefined ? czytajJson(args.kazdy, 'kazdy') : null;
  const wlasne = args.widoki !== undefined ? czytajJson(args.widoki, 'widoki') : null;
  if (wlasne) {
    for (const [n, v] of Object.entries(wlasne)) {
      if (!/^[A-Za-z0-9_-]+$/.test(n) || KADRY[n] || n === 'wlasny') throw new Blad(`--widoki: nazwa kadru „${n}” — litery, cyfry, „-”, „_”, inna niż w KADRY i „wlasny”`, KOD.UZYCIE);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Blad(`--widoki ${n}: oczekiwany obiekt setView`, KOD.UZYCIE);
    }
  }
  let kadry = args.kadry !== undefined ? String(args.kadry).split(',').map((s) => s.trim()).filter(Boolean) : (wlasne ? [] : Object.keys(KADRY));
  if (wlasne) for (const n of Object.keys(wlasne)) if (!kadry.includes(n)) kadry.push(n);
  const obce = kadry.filter((k) => !KADRY[k] && k !== 'wlasny' && !(wlasne && wlasne[k]));
  if (obce.length) throw new Blad(`--kadry: nieznane „${obce.join(', ')}”; są: ${Object.keys(KADRY).join(', ')}${wlasny ? ', wlasny' : ''}`, KOD.UZYCIE);
  if (kadry.includes('wlasny') && !wlasny) throw new Blad('--kadry wlasny wymaga --widok \'<json>\'', KOD.UZYCIE);
  if (wlasny && !kadry.includes('wlasny')) kadry.push('wlasny');
  kadry = [...new Set(kadry)];
  if (!kadry.length) throw new Blad('--kadry: pusta lista', KOD.UZYCIE);
  const port = liczba(args.port, PORT_OD, 'port', 1);
  if (port < PORT_OD || port > PORT_DO) throw new Blad(`--port: tylko ${PORT_OD}–${PORT_DO} (port ${PORT_GRY} to gra użytkownika)`, KOD.UZYCIE);
  const query = args.query !== undefined ? String(args.query).replace(/^[?&]+/, '') : '';
  let etapy = null;
  if (args.etapy !== undefined) {
    let s = String(args.etapy).trim();
    if (s.startsWith('@')) {
      try { s = readFileSync(resolve(s.slice(1)), 'utf8'); } catch (e) { throw new Blad(`--etapy: nie mogę wczytać ${s.slice(1)} (${e.code || e.message})`, KOD.UZYCIE); }
    }
    try { etapy = JSON.parse(s); } catch (e) { throw new Blad(`--etapy: to nie jest JSON (${e.message})`, KOD.UZYCIE); }
    if (!Array.isArray(etapy) || !etapy.length) throw new Blad('--etapy: oczekiwana niepusta tablica etapów', KOD.UZYCIE);
    const AKCJE = new Set(['traf', 'tnij', 'kroki', 'reset', 'auto', 'sprawdz', 'taran', 'ster', 'okret', 'rama', 'widok', 'ruch', 'klik', 'klawisz', 'tnijPrzekroj', 'pomiar', 'styk', 'klatki240', 'zlom', 'maska', 'nastawy', 'listaZlomu', 'oznacz', 'gpuCzas', 'sterta', 'chmura', 'kolejnosc']);
    for (const e of etapy) {
      if (!e || typeof e.nazwa !== 'string' || !/^[A-Za-z0-9_-]+$/.test(e.nazwa)) throw new Blad(`--etapy: etap bez nazwy z liter, cyfr, „-”, „_”: ${JSON.stringify(e).slice(0, 120)}`, KOD.UZYCIE);
      for (const a of e.akcje || []) {
        if (!Array.isArray(a) || !AKCJE.has(a[0])) throw new Blad(`--etapy ${e.nazwa}: akcja ${JSON.stringify(a)} — znane: ${[...AKCJE].join(', ')}`, KOD.UZYCIE);
      }
    }
    if (new Set(etapy.map((e) => e.nazwa)).size !== etapy.length) throw new Blad('--etapy: powtórzona nazwa etapu', KOD.UZYCIE);
  }
  return {
    wariant, W, H, wlasny, wlasne, kazdy, kadry, port, query, etapy,
    panel: String(args.panel ?? '0') === '1' || args.panel === true,
    ziarno: args.ziarno !== undefined ? String(args.ziarno) : null,
    out: resolve(repo, String(args.out || `.tmp/statki-3d/zrzuty/${wariant || 'okret'}`)),
    czekajS: liczba(args.czekaj, 900, 'czekaj'),
    gotowoscS: liczba(args.gotowosc, 120, 'gotowosc', 1),
    klatki: Math.round(liczba(args.klatki, 24, 'klatki', 1)),
    ustal: Math.round(liczba(args.ustal, 3, 'ustal')),
    probaBlokadyS: args['proba-blokady'] !== undefined ? liczba(args['proba-blokady'], 5, 'proba-blokady') : null
  };
}

// ---------------------------------------------------------------------------------------------------- procesy
const powershell = (cmd) => new Promise((ok) => {
  if (process.platform !== 'win32') { ok(''); return; }
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd],
    { maxBuffer: 16 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => ok(String(stdout || '')));
});
/** { name, cmd } procesu o danym pid albo null (brak procesu ALBO brak odpowiedzi PowerShella — patrz `odpowiedz`). */
async function procesInfo(pid) {
  const out = await powershell(`Get-CimInstance Win32_Process -Filter "ProcessId=${pid | 0}" | ForEach-Object { "$($_.Name)|$($_.CommandLine)" }`);
  const line = out.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
  if (!line) return null;
  const i = line.indexOf('|');
  return { name: line.slice(0, i).toLowerCase(), cmd: line.slice(i + 1) };
}
function pidZyje(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}
/** Chrome uruchomiony przez ten proces (startChrome nie oddaje procesu): pid i katalog profilu z wiersza poleceń. */
async function mojChrome() {
  const out = await powershell(`Get-CimInstance Win32_Process -Filter "ParentProcessId=${process.pid} AND Name='chrome.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.CommandLine)" }`);
  for (const line of out.split(/\r?\n/)) {
    const i = line.indexOf('|');
    if (i < 1) continue;
    const m = /--user-data-dir=([^"]*?webgpu-cdp-[\w-]+)/.exec(line.slice(i + 1));
    if (m) return { chromePid: Number(line.slice(0, i)), profil: m[1] };
  }
  return null;
}
const zLimitem = (obietnica, ms) => Promise.race([Promise.resolve(obietnica).catch(() => {}), sleep(ms)]);

// ---------------------------------------------------------------------------------------------------- blokada
const ZNAK = randomBytes(6).toString('hex');
let mamBlokade = false;
let przerwane = null;

function czytajBlokade() {
  try { return JSON.parse(readFileSync(BLOKADA, 'utf8')); } catch (e) { return e.code === 'ENOENT' ? null : { zepsuta: true }; }
}
const trescBlokady = (extra) => JSON.stringify({
  pid: process.pid, znak: ZNAK, czas: new Date().toISOString(), narzedzie: NAZWA_NARZEDZIA,
  out: cfg ? relative(repo, cfg.out).replace(/\\/g, '/') : null, wariant: cfg?.wariant || null, ...extra
}, null, 2);
function zwolnijBlokade() {
  // po znaku w pliku, nie po fladze: sygnał może przyjść między zapisem blokady a jej potwierdzeniem
  mamBlokade = false;
  try { if (czytajBlokade()?.znak === ZNAK) unlinkSync(BLOKADA); } catch { /* już jej nie ma */ }
}
/** Dopisuje do własnej blokady pid i profil Chrome — następny przebieg sprzątnie go, gdyby ten proces został zabity. */
function dopiszDoBlokady(extra) {
  if (!mamBlokade || !extra) return;
  try { if (czytajBlokade()?.znak === ZNAK) writeFileSync(BLOKADA, trescBlokady(extra)); } catch { /* blokada bez dopisku */ }
}
const sprawdzeniWlasciciele = new Map();   // „pid:znak” → czy to na pewno nasz harness (PowerShell raz na właściciela)
async function wlascicielMartwy(b) {
  if (b.zepsuta) {
    // pusty albo urwany plik: właśnie zapisywany przez inny przebieg (świeży) albo śmieć po awarii (stary)
    try { return Date.now() - statSync(BLOKADA).mtimeMs > 10000; } catch { return false; }
  }
  const pid = Number(b.pid);
  if (!Number.isInteger(pid) || pid <= 0) return true;
  if (pid === process.pid) return b.znak !== ZNAK;       // ten sam pid po dawnym procesie
  if (!pidZyje(pid)) return true;
  // pid żyje — ale Windows używa numerów ponownie: nasz właściciel to node z tym skryptem w wierszu poleceń.
  // Brak odpowiedzi PowerShella = nie wiem = traktuję jak żywy (dwa harnessy naraz są gorsze niż czekanie).
  const klucz = `${pid}:${b.znak}`;
  if (!sprawdzeniWlasciciele.has(klucz)) {
    const info = await procesInfo(pid);
    sprawdzeniWlasciciele.set(klucz, !info || info.cmd.includes(NAZWA_NARZEDZIA));
  }
  return !sprawdzeniWlasciciele.get(klucz);
}
/** Sierota po zabitym przebiegu: jego Chrome (rozpoznany po katalogu profilu z blokady) i profil w %TEMP%. */
async function sprzatnijPoMartwym(b) {
  const pid = Number(b.chromePid);
  const profil = typeof b.profil === 'string' ? b.profil : '';
  if (!Number.isInteger(pid) || pid <= 0 || !profil) return null;
  let zabity = false;
  if (pidZyje(pid)) {
    const info = await procesInfo(pid);
    if (info && info.name === 'chrome.exe' && info.cmd.includes(profil)) {
      await new Promise((ok) => execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 20000 }, () => ok()));
      zabity = true;
      await sleep(500);
    }
  }
  if (basename(profil).startsWith('webgpu-cdp-') && resolve(dirname(profil)).toLowerCase() === resolve(tmpdir()).toLowerCase()) {
    try { rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* zostaje w %TEMP% */ }
  }
  return zabity ? pid : null;
}
async function wezBlokade(limitS) {
  mkdirSync(dirname(BLOKADA), { recursive: true });
  const t0 = Date.now();
  let komunikat = 0, przejetaPo = null, sierota = null;
  for (;;) {
    if (przerwane) throw new Blad(`przerwane (${przerwane})`, KOD.PRZERWANE);
    try {
      writeFileSync(BLOKADA, trescBlokady(), { flag: 'wx' });
      // inny czekający mógł w tej samej chwili przejmować martwą blokadę i usunąć naszą świeżą — potwierdzenie po chwili
      await sleep(150);
      if (czytajBlokade()?.znak === ZNAK) {
        mamBlokade = true;
        return { czekanieMs: Date.now() - t0, przejetaPo, sierota };
      }
      continue;
    } catch (e) {
      if (e.code !== 'EEXIST') throw new Blad(`blokada ${BLOKADA}: ${e.message}`);
    }
    const b = czytajBlokade();
    if (b === null) continue;                              // zwolniona między próbami
    if (b.znak === ZNAK) {                                 // nasza — potwierdzenie wyżej trafiło na chwilowo nieczytelny plik
      mamBlokade = true;
      return { czekanieMs: Date.now() - t0, przejetaPo, sierota };
    }
    if (await wlascicielMartwy(b)) {
      sierota = (await sprzatnijPoMartwym(b)) ?? sierota;
      const teraz = czytajBlokade();
      if (teraz && (teraz.zepsuta ? b.zepsuta : teraz.znak === b.znak && teraz.pid === b.pid)) {
        try { unlinkSync(BLOKADA); } catch { /* ktoś był szybszy */ }
        przejetaPo = b.pid ?? 'zepsuta';
        console.log(`blokada po martwym przebiegu (pid ${przejetaPo}) — przejmuję${sierota ? `, zamknięty osierocony Chrome ${sierota}` : ''}`);
      }
      continue;
    }
    const minelo = (Date.now() - t0) / 1000;
    const kto = b.zepsuta ? 'plik blokady w trakcie zapisu' : `pid ${b.pid} (${b.out || '?'}, od ${b.czas || '?'})`;
    if (minelo >= limitS) throw new Blad(`blokada harnessu zajęta: ${kto} — minął limit czekania ${limitS} s`, KOD.KOLEJKA);
    if (Date.now() - komunikat > 30000) {
      komunikat = Date.now();
      console.log(`kolejka: harness zajęty — ${kto}, czekam ${Math.round(minelo)} / ${limitS} s`);
    }
    await sleep(2000);
  }
}

// ---------------------------------------------------------------------------------------------------- serwer, strona
function portWolny(port) {
  // oba adresy pętli zwrotnej: Vite słucha na „localhost”, a ten bywa ::1 albo 127.0.0.1
  const proba = (host) => new Promise((ok) => {
    const s = createNetServer();
    s.once('error', (e) => ok(e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT'));
    s.listen({ port, host, exclusive: true }, () => s.close(() => ok(true)));
  });
  return proba('127.0.0.1').then((a) => a && proba('::1'));
}
async function wolnyPort(od) {
  for (let p = od; p <= PORT_DO; p++) if (p !== PORT_GRY && await portWolny(p)) return p;
  for (let p = PORT_OD; p < od; p++) if (await portWolny(p)) return p;
  throw new Blad(`brak wolnego portu w zakresie ${PORT_OD}–${PORT_DO}`);
}

const HAK = 'window.__statki3d';
const CZYTAJ_GOTOWOSC = `(() => { const h = ${HAK}; return h ? JSON.stringify({ ready: !!h.ready, error: h.error ? String(h.error) : null }) : null; })()`;
const CZYTAJ_STAN = `(() => {
  const h = ${HAK};
  const tab = (v) => (v && typeof v.length === 'number' ? Array.from(v, Number) : null);
  let s = null, b = null, blad = null;
  try { s = typeof h.stats === 'function' ? h.stats() : null; } catch (e) { blad = 'stats(): ' + String((e && e.message) || e); }
  try { b = typeof h.bounds === 'function' ? h.bounds() : h.bounds; } catch (e) { b = null; }
  if (!b && s && s.bounds) b = s.bounds;
  const out = { stats: s, bounds: b ? { min: tab(b.min), max: tab(b.max) } : null, blad, error: h.error ? String(h.error) : null };
  try { return JSON.stringify(out); } catch (e) { return JSON.stringify({ stats: null, bounds: out.bounds, blad: 'stats() nie daje się zapisać jako JSON: ' + String(e.message), error: out.error }); }
})()`;

function boundsPoprawne(b) {
  const trojka = (v) => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every(Number.isFinite);
  return !!b && trojka(b.min) && trojka(b.max) && b.max[0] - b.min[0] > 1 && b.max[1] - b.min[1] > 1;
}
const r3 = (x) => Math.round(x * 1000) / 1000;
/** Wysokość celu kadru: liczba w j. albo nazwa poziomu ze specyfikacji okrętu. */
function poziomCelu(z, poziomy) {
  if (typeof z === 'number') return z;
  const p = poziomy || POZIOMY_DOMYSLNE;
  if (z === 'poklad') return p.zPoklad;
  if (z === 'dno') return p.zDno;
  if (z === 'row') return (p.zPoklad + p.zDno) / 2;
  throw new Blad(`KADRY: nieznany poziom celu „${z}”`, KOD.UZYCIE);
}
function poziomyPoprawne(p) {
  return !!p && [p.zKil, p.zPoklad, p.zDno].every(Number.isFinite) && p.zPoklad > p.zDno && p.zDno >= p.zKil;
}
/** Parametry setView kadru z tabeli (zbliżenia liczone z bounds okrętu, poziomów specyfikacji i szerokości zrzutu). */
function widokKadru(def, b, W, poziomy) {
  const v = { kat: def.kat, obrot: def.obrot };
  if (!def.cel) { v.dopasuj = true; return v; }
  const L = b.max[0] - b.min[0], S = b.max[1] - b.min[1];
  v.dopasuj = false;
  v.cel = [r3((b.min[0] + b.max[0]) / 2 + def.cel.x * L), r3((b.min[1] + b.max[1]) / 2 + def.cel.y * S), r3(poziomCelu(def.cel.z, poziomy))];
  v.zoom = r3(W / (def.szer * L));
  return v;
}
async function zrzut(cdp) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  return Buffer.from(data, 'base64');
}
const skrot = (buf) => createHash('sha1').update(buf).digest('hex');
/** Liczby z obrazu (wartości sRGB zrzutu): pusty kadr i przepalenia widać bez otwierania pliku. */
function statystykiObrazu(png) {
  try {
    const { width, height, data } = decodePng(png);
    const n = width * height, r0 = data[0], g0 = data[1], b0 = data[2];
    let suma = 0, jasne = 0, czarne = 0, jednolity = true;
    for (let i = 0; i < n * 4; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      suma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (r >= 250 && g >= 250 && b >= 250) jasne++;
      if (r <= 2 && g <= 2 && b <= 2) czarne++;
      if (jednolity && (r !== r0 || g !== g0 || b !== b0)) jednolity = false;
    }
    return { szer: width, wys: height, jasnosc: r3(suma / (n * 255)), przepalone: r3(jasne / n), czarne: r3(czarne / n), jednolity };
  } catch (e) {
    return { blad: String(e.message || e) };
  }
}
function zlicz(linie, limit = 60) {
  const m = new Map();
  for (const l of linie) m.set(l, (m.get(l) || 0) + 1);
  return [...m].slice(0, limit).map(([l, n]) => (n > 1 ? `${l}  (×${n})` : l));
}

// ---------------------------------------------------------------------------------------------------- przebieg
const raport = { narzedzie: `scripts/webgpu/${NAZWA_NARZEDZIA}.mjs`, start: new Date().toISOString(), ok: false, kod: null, blad: null,
  kadry: {}, bledy: [], ostrzezenia: [], czasy: {} };
const T0 = Date.now();
let viteStart = null, chromeStart = null, vite = null, chrome = null, logs = null;
let piszRaport = false;
const uwagi = [];   // ostrzeżenia narzędzia (nie konsoli strony)

async function sprzataj() {
  const c = chrome || (chromeStart ? await chromeStart.catch(() => null) : null);
  if (c) await zLimitem(c.close(), 15000);
  const v = vite || (viteStart ? await viteStart.catch(() => null) : null);
  if (v) await zLimitem(v.server.close(), 8000);
  zwolnijBlokade();
}
function zbierzLogi() {
  if (!logs) return;
  const POMIJANE = /\/favicon\.ico/;
  const wszystkie = logs.all();
  const bledy = logs.errors().filter((l) => !POMIJANE.test(l));
  const zbior = new Set(bledy);
  raport.bledy = zlicz(bledy);
  raport.liczbaBledow = bledy.length;
  raport.ostrzezenia = zlicz(wszystkie.filter((l) => /^\[(warning|warn|log:warning)\]/.test(l) && !zbior.has(l)));
  raport.wierszeKonsoli = wszystkie.length;
}
let konczenie = null;
function zakoncz(kod, blad) {
  if (!konczenie) konczenie = (async () => {
    try { zbierzLogi(); } catch { /* raport bez konsoli */ }
    if (blad) raport.blad = String(blad.message || blad);
    if (kod === KOD.OK && raport.liczbaBledow) { kod = KOD.BLAD; raport.blad = `błędy konsoli: ${raport.liczbaBledow}`; }
    raport.kod = kod;
    raport.ok = kod === KOD.OK;
    raport.uwagi = uwagi;
    raport.czasy.razemMs = Date.now() - T0;
    if (piszRaport && cfg) {
      try {
        mkdirSync(cfg.out, { recursive: true });
        writeFileSync(join(cfg.out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n');
      } catch (e) { console.error(`nie zapisałem raportu: ${e.message}`); }
    }
    await sprzataj();
    for (const u of uwagi) console.log(`uwaga: ${u}`);
    if (kod === KOD.OK) {
      console.log(`gotowe: ${Object.keys(raport.kadry).length} kadrów w ${relative(repo, cfg.out).replace(/\\/g, '/')} (${(raport.czasy.razemMs / 1000).toFixed(1)} s)${raport.ostrzezenia.length ? `, ostrzeżenia konsoli: ${raport.ostrzezenia.length}` : ''} — obejrzyj pliki PNG`);
    } else {
      console.error(kod === KOD.GRA || kod === KOD.KOLEJKA || kod === KOD.UZYCIE ? raport.blad : `NIEUDANE (kod ${kod}): ${raport.blad}`);
      for (const l of raport.bledy.slice(0, 12)) console.error(`  ${l}`);
      if (piszRaport && cfg) console.error(`raport: ${relative(repo, join(cfg.out, 'raport.json')).replace(/\\/g, '/')}`);
    }
    process.exit(kod);
  })();
  return konczenie;
}
for (const sygnal of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) {
  process.on(sygnal, () => { przerwane = sygnal; zakoncz(KOD.PRZERWANE, new Blad(`przerwane sygnałem ${sygnal}`)); });
}
process.on('exit', zwolnijBlokade);
process.on('uncaughtException', (e) => { console.error(e); zakoncz(KOD.BLAD, e); });
process.on('unhandledRejection', (e) => { console.error(e); zakoncz(KOD.BLAD, e instanceof Error ? e : new Error(String(e))); });

const stop = () => { if (przerwane) throw new Blad(`przerwane (${przerwane})`, KOD.PRZERWANE); };

// AGENT: wyjątek za zgodą użytkownika (2026-11-30, rozmowa o demie statków 3D): zrzuty tego dema wolno robić przy
// otwartym League of Legends (klient i mecz — uprzedzony o krótkich przycięciach). Inne gry (także HULLFALL) dalej
// wstrzymują zrzuty. Wyjątek dotyczy tylko tego skryptu — `gryUzytkownika()` dla pozostałych harnessów bez zmian.
const GRY_ZA_ZGODA = [/^League/i];

async function grajaLubDalej() {
  const gry = (await gryUzytkownika()).filter((nazwa) => !GRY_ZA_ZGODA.some((wz) => wz.test(String(nazwa))));
  if (gry.length) throw new Blad(`użytkownik gra — zrzuty wstrzymane (${gry.join(', ')})`, KOD.GRA);
}

async function czekajNaGotowosc(cdp, limitMs) {
  const t0 = Date.now();
  let wyjatekOd = 0;
  while (Date.now() - t0 < limitMs) {
    stop();
    let st = null;
    try { st = await evaluate(cdp, CZYTAJ_GOTOWOSC, 30000); } catch { /* strona się ładuje */ }
    if (st) {
      const s = JSON.parse(st);
      if (s.error) throw new Blad(`strona zgłosiła błąd: ${s.error}`);
      if (s.ready) return Date.now() - t0;
    }
    // wyjątek strony, po którym hak przez 10 s nie zgłasza ani ready, ani error — start padł, nie ma na co czekać
    if (logs.all().some((l) => l.startsWith('[exception]'))) {
      if (!wyjatekOd) wyjatekOd = Date.now();
      else if (Date.now() - wyjatekOd > 10000) throw new Blad(`wyjątek strony przed gotowością — ${HAK} nie zgłosił ready ani error`);
    }
    await sleep(250);
  }
  throw new Blad(`strona nie zgłosiła gotowości (${HAK}.ready) w ${Math.round(limitMs / 1000)} s`);
}

async function przebieg() {
  cfg = czytajArgumenty();

  if (cfg.probaBlokadyS !== null) {
    const bl = await wezBlokade(cfg.czekajS);
    console.log(`próba blokady: mam (czekanie ${(bl.czekanieMs / 1000).toFixed(1)} s${bl.przejetaPo ? `, przejęta po pid ${bl.przejetaPo}` : ''}), trzymam ${cfg.probaBlokadyS} s`);
    const koniec = Date.now() + cfg.probaBlokadyS * 1000;
    while (Date.now() < koniec) { stop(); await sleep(100); }
    zwolnijBlokade();
    console.log('próba blokady: zwolniona');
    process.exit(0);
  }

  piszRaport = true;
  Object.assign(raport, { wariant: cfg.wariant, ziarno: cfg.ziarno, rozmiar: [cfg.W, cfg.H], out: relative(repo, cfg.out).replace(/\\/g, '/'), listaKadrow: cfg.kadry });

  // brak strony / wariantu: bez Chrome — a Vite dla nieistniejącego .html podałby index.html GRY (zapas SPA)
  if (!existsSync(resolve(repo, STRONA))) throw new Blad(`brak strony ${STRONA} — demo jeszcze nie istnieje w tym drzewie`, KOD.UZYCIE);
  if (cfg.wariant && !existsSync(resolve(repo, `dema/statki-3d/warianty/${cfg.wariant}/index.js`))) {
    throw new Blad(`brak wariantu dema/statki-3d/warianty/${cfg.wariant}/index.js`, KOD.UZYCIE);
  }

  await grajaLubDalej();                     // szybkie wyjście przed kolejką
  stop();
  let t = Date.now();
  const bl = await wezBlokade(cfg.czekajS);
  raport.blokada = { czekanieS: r3(bl.czekanieMs / 1000), przejetaPoPid: bl.przejetaPo, zamknietyOsieroconyChrome: bl.sierota };
  raport.czasy.blokadaMs = Date.now() - t;
  await grajaLubDalej();                     // kolejka mogła trwać minuty
  raport.obce = await obceProcesy();
  if (raport.obce.length) {
    uwagi.push(`cudze harnessy / przeglądarki z portem debugowania w trakcie przebiegu: ${raport.obce.length}`);
    console.warn(`uwaga: cudze harnessy w trakcie przebiegu (${raport.obce.length}) — czasy w raporcie mogą być zawyżone`);
  }
  stop();

  t = Date.now();
  viteStart = wolnyPort(cfg.port).then((p) => startVite(p));
  vite = await viteStart;
  const port = Number(new URL(vite.base).port);
  if (port === PORT_GRY || port < PORT_OD || port > PORT_DO) throw new Blad(`Vite wstał na porcie ${port} — poza zakresem ${PORT_OD}–${PORT_DO}`);
  raport.czasy.viteMs = Date.now() - t;
  stop();

  t = Date.now();
  chromeStart = startChrome({ width: cfg.W, height: cfg.H, takt: true });
  chrome = await chromeStart;
  mojChrome().then(dopiszDoBlokady, () => {});   // w tle — nie wstrzymuje zrzutów
  logs = await attachLogs(chrome);
  raport.czasy.chromeMs = Date.now() - t;
  const { cdp } = chrome;
  const ev = (wyrazenie, limit = 120000) => evaluate(cdp, wyrazenie, limit);
  // wywołanie haka bez zwracania jego wyniku (setView może oddać obiekt three — CDP próbowałby go zapisać wartością)
  const wolaj = (wywolanie) => ev(`(async () => { await ${HAK}.${wywolanie}; return true; })()`);
  stop();

  const q = cfg.panel ? [] : ['panel=0'];
  if (cfg.wariant) q.push(`wariant=${encodeURIComponent(cfg.wariant)}`);
  if (cfg.ziarno !== null) q.push(`ziarno=${encodeURIComponent(cfg.ziarno)}`);
  if (cfg.query) q.push(cfg.query);
  const adres = `${vite.base}/${STRONA}${q.length ? `?${q.join('&')}` : ''}`;
  raport.adres = adres;
  console.log(`strona ${adres}  ${cfg.W}x${cfg.H}`);

  t = Date.now();
  const nav = await cdp.send('Page.navigate', { url: adres });
  if (nav.errorText) throw new Blad(`nawigacja: ${nav.errorText}`);
  raport.czasy.gotowoscMs = await czekajNaGotowosc(cdp, cfg.gotowoscS * 1000);
  await wolaj(`runFrames(${KLATKI_ROZBIEGU})`);
  const stan0 = JSON.parse(await ev(CZYTAJ_STAN));
  if (stan0.error) throw new Blad(`strona zgłosiła błąd: ${stan0.error}`);
  if (stan0.blad) uwagi.push(stan0.blad);
  raport.statsStart = stan0.stats;
  const zeStrony = boundsPoprawne(stan0.bounds);
  const bounds = zeStrony ? { min: stan0.bounds.min.slice(0, 3), max: stan0.bounds.max.slice(0, 3) } : BOUNDS_DOMYSLNE;
  raport.bounds = { ...bounds, zrodlo: zeStrony ? 'strona' : 'domyślne (hak nie podał bounds)' };
  if (!zeStrony) uwagi.push('hak nie podał bounds — zbliżenia liczone z L 612, W 377');
  const poziomyStrony = poziomyPoprawne(stan0.stats?.poziomy);
  const poziomy = poziomyStrony ? stan0.stats.poziomy : POZIOMY_DOMYSLNE;
  raport.poziomy = { ...poziomy, zrodlo: poziomyStrony ? 'strona' : 'domyślne (hak nie podał stats().poziomy)' };
  if (!poziomyStrony) uwagi.push('hak nie podał poziomów okrętu — cele zbliżeń z poziomów domyślnych (pokład +32,56, dno −7,44)');
  console.log(`gotowa po ${(raport.czasy.gotowoscMs / 1000).toFixed(1)} s; okręt ${r3(bounds.max[0] - bounds.min[0])} × ${r3(bounds.max[1] - bounds.min[1])} j. (${raport.bounds.zrodlo}); stats ${JSON.stringify(stan0.stats)}`);

  t = Date.now();
  mkdirSync(cfg.out, { recursive: true });
  // Katalog opisuje OSTATNI przebieg: stare PNG kadrów (także tych, których ten przebieg nie robi) znikają przed
  // pierwszym zrzutem — kadr sprzed poprawki nie zostaje obok nowego raportu.
  raport.usunieteStare = [];
  {
    const kadryNazwy = [...Object.keys(KADRY), 'wlasny', ...Object.keys(cfg.wlasne || {})];
    const znane = new Set(kadryNazwy.map((k) => `${k}.png`));
    for (const e of cfg.etapy || []) for (const k of kadryNazwy) znane.add(`${e.nazwa}-${k}.png`);
    for (const plik of readdirSync(cfg.out)) {
      if (!znane.has(plik)) continue;
      try { unlinkSync(join(cfg.out, plik)); raport.usunieteStare.push(plik); } catch (e) { uwagi.push(`nie usunąłem starego ${plik}: ${e.code || e.message}`); }
    }
  }
  // etapy (tryb fizyki): akcje haka, potem wszystkie kadry z przedrostkiem etapu; bez --etapy — jeden etap bez akcji
  const etapy = cfg.etapy || [{ nazwa: '', akcje: [], kazdy: null }];
  if (cfg.etapy) raport.etapy = {};
  for (const etap of etapy) {
    stop();
    if (cfg.etapy) {
      const wyniki = [];
      for (const [nazwaAkcji, ...argumenty] of etap.akcje || []) {
        // wejście jak użytkownik (CDP): widok, ruch myszy, klik, klawisz — sprawdza drogę zdarzeń strony, nie tylko hak
        if (nazwaAkcji === 'widok') {
          await wolaj(`setView(${JSON.stringify(argumenty[0] || {})})`);
          await wolaj('runFrames(6)');
          wyniki.push({ akcja: [nazwaAkcji, ...argumenty], wynik: true });
          continue;
        }
        if (nazwaAkcji === 'ruch' || nazwaAkcji === 'klik') {
          const [x, y] = argumenty;
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
          if (nazwaAkcji === 'klik') {
            await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
          }
          await wolaj('runFrames(2)');
          wyniki.push({ akcja: [nazwaAkcji, ...argumenty], wynik: JSON.parse(await ev(`JSON.stringify((${HAK}.fizyka && ${HAK}.fizyka.stan().ostatni) || null)`)) });
          continue;
        }
        if (nazwaAkcji === 'klawisz') {
          const [code, key] = argumenty;
          await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: key || code, windowsVirtualKeyCode: (key || code).toUpperCase().charCodeAt(0) });
          await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: key || code, windowsVirtualKeyCode: (key || code).toUpperCase().charCodeAt(0) });
          await wolaj('runFrames(2)');
          wyniki.push({ akcja: [nazwaAkcji, ...argumenty], wynik: JSON.parse(await ev(`JSON.stringify((${HAK}.fizyka && ${HAK}.fizyka.stan().ostatni) || null)`)) });
          continue;
        }
        const w = await ev(`(async () => { const f = ${HAK}.fizyka; if (!f) throw new Error('strona bez trybu fizyki (?fizyka=1)'); return JSON.stringify((await f.${nazwaAkcji}(...${JSON.stringify(argumenty)})) ?? null); })()`);
        wyniki.push({ akcja: [nazwaAkcji, ...argumenty], wynik: JSON.parse(w) });
      }
      const stanF = JSON.parse(await ev(`JSON.stringify(${HAK}.fizyka.stan())`));
      raport.etapy[etap.nazwa] = { akcje: wyniki, kazdy: etap.kazdy || null, fizyka: stanF };
      console.log(`etap ${etap.nazwa}: ${wyniki.map((w) => `${w.akcja[0]} → ${JSON.stringify(w.wynik)}`).join('; ') || 'bez akcji'}; ciała ${JSON.stringify(stanF.komorkiCial)}`);
    }
  for (const nazwa of cfg.kadry) {
    stop();
    const tk = Date.now();
    const def = KADRY[nazwa];
    const wlasnyNazwany = cfg.wlasne && cfg.wlasne[nazwa];
    const widok = nazwa === 'wlasny' || wlasnyNazwany
      ? zloz(STAN_BAZOWY, cfg.kazdy, etap.kazdy, wlasnyNazwany || cfg.wlasny)
      : zloz(STAN_BAZOWY, widokKadru(def, bounds, cfg.W, poziomy), cfg.kazdy, etap.kazdy);
    // kadr własny bez zoomu i bez „dopasuj” — cały okręt (poprzedni kadr mógł zostawić zbliżenie)
    if (widok.dopasuj === undefined && widok.zoom === undefined) widok.dopasuj = true;
    const nazwaPliku = etap.nazwa ? `${etap.nazwa}-${nazwa}` : nazwa;
    await wolaj(`setView(${JSON.stringify(widok)})`);
    await wolaj(`runFrames(${cfg.klatki})`);
    let png = await zrzut(cdp), s = skrot(png), rundy = 0, ustalony = cfg.ustal === 0 ? null : false;
    while (rundy < cfg.ustal && !ustalony) {
      rundy++;
      await wolaj(`runFrames(${KLATKI_USTALANIA})`);
      const png2 = await zrzut(cdp), s2 = skrot(png2);
      ustalony = s2 === s;
      png = png2; s = s2;
    }
    const plik = join(cfg.out, `${nazwaPliku}.png`);
    writeFileSync(plik, png);
    const obraz = statystykiObrazu(png);
    const blad = await ev(`${HAK}.error ? String(${HAK}.error) : null`);
    raport.kadry[nazwaPliku] = { plik: `${nazwaPliku}.png`, opis: def ? def.opis : wlasnyNazwany ? `kadr własny „${nazwa}” (--widoki)` : 'kadr własny (--widok)', etap: etap.nazwa || null, widok, klatki: cfg.klatki + rundy * KLATKI_USTALANIA,
      ustalony, obraz, bajty: png.length, ms: Date.now() - tk };
    console.log(`zrzut ${nazwaPliku.padEnd(6)} kat ${widok.kat ?? '—'} obrót ${widok.obrot ?? '—'} ${widok.dopasuj ? 'cały okręt' : `zoom ${widok.zoom ?? '—'}`}  jasność ${obraz.jasnosc ?? '?'} przepalone ${obraz.przepalone ?? '?'}${ustalony === false ? '  [obraz się nie ustalił]' : ''}  ${Date.now() - tk} ms`);
    if (blad) throw new Blad(`strona zgłosiła błąd po kadrze ${nazwa}: ${blad}`);
    if (obraz.jednolity) throw new Blad(`kadr ${nazwa} jest jednolity (pusty obraz) — ${plik}`);
    if (obraz.szer && (obraz.szer !== cfg.W || obraz.wys !== cfg.H)) uwagi.push(`kadr ${nazwa}: zrzut ${obraz.szer}x${obraz.wys} zamiast ${cfg.W}x${cfg.H}`);
    if (ustalony === false) uwagi.push(`kadr ${nazwaPliku}: obraz nie ustalił się w ${cfg.klatki + rundy * KLATKI_USTALANIA} klatkach (animacja albo kamera w ruchu)`);
  }
  }
  raport.czasy.kadryMs = Date.now() - t;

  const stan1 = JSON.parse(await ev(CZYTAJ_STAN));
  raport.stats = stan1.stats;
  if (stan1.error) throw new Blad(`strona zgłosiła błąd: ${stan1.error}`);
  const bledyStrony = stan1.stats?.bledy;
  if (Array.isArray(bledyStrony) ? bledyStrony.length : Number(bledyStrony) > 0) {
    throw new Blad(`stats().bledy strony: ${JSON.stringify(bledyStrony).slice(0, 600)}`);
  }
  // Strażnik „0 pipeline'ów w klatce”: pipeline skompilowany synchronicznie po odsłonięciu albo rysunek pominięty
  // przez osłonę między rozbiegiem a końcem = przebieg nieudany.
  const liczbaZe = (s, pole) => (Number.isFinite(Number(s?.[pole])) ? Number(s[pole]) : null);
  const sync = liczbaZe(stan1.stats, 'pipelineSync');
  const pom0 = liczbaZe(stan0.stats, 'pominieteRysunki'), pom1 = liczbaZe(stan1.stats, 'pominieteRysunki');
  const lista = (v) => (Array.isArray(v) && v.length ? v.slice(0, 12).join('; ') : 'strona nie podała nazw');
  raport.pipeline = {
    sync, syncNazwy: stan1.stats?.pipelineSyncNazwy ?? null,
    pominietePoRozbiegu: pom0, pominieteNaKoncu: pom1, pominieteNazwy: stan1.stats?.pominieteNazwy ?? null,
    pominieteStale: stan1.stats?.pominieteStale ?? null
  };
  if (sync === null || pom0 === null || pom1 === null) {
    uwagi.push('strona nie podaje stats().pipelineSync / pominieteRysunki — strażnik „0 pipeline\'ów w klatce” nie działał');
  } else {
    if (sync > 0) throw new Blad(`pipeline'y skompilowane w klatce po odsłonięciu strony: ${sync} (${lista(stan1.stats.pipelineSyncNazwy)}) — materiał albo siatka bez rozgrzewki`);
    if (pom1 > pom0) throw new Blad(`rysunki pominięte przez osłonę w trakcie kadrów: ${pom1 - pom0} (${lista(stan1.stats.pominieteNazwy)}) — pipeline nie był gotowy albo nie powstał`);
  }
}

przebieg().then(() => zakoncz(KOD.OK), (e) => {
  if (!(e instanceof Blad)) console.error(e);
  return zakoncz(e?.kod || KOD.BLAD, e);
});
