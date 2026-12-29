// ============================================================
// Demo WebGPU: OKRĘTY NA SZKIELECIE Z PŁYTAMI (strona dema/statki-szkielet.html, Vite).
//
// Decyzja użytkownika 2026-12-09: fizyka zniszczeń okrętów na SZKIELECIE z Blendera (graf belek), pancerz jako osobne
// PŁYTY zawieszone na szkielecie — gną się ze szkieletem, odrywają w całości i lecą jako złom („jak w BeamNG”).
// GRACZ: Atlas na szkielecie z płytami, lot jak w grze (W / S / A / D / Q / E / Shift — `krokLotu` z dema/miasto-lot/lot.js,
// napęd z tabeli gry). KUKŁY w rzędzie: Bellator, frachtowiec TN, Iron Skull (te, których pliki są — rejestr
// `src/okrety-szkielet/modele.js`). Każdy okręt na szkielecie z płytami, styk każdej pary (oba się gniotą).
//
// FIZYKA: `src/okrety-szkielet/scena.js` (moduł czysty — ten sam w Node): ciała silnika gry (sztywne ciało + obszar aktywny),
// styk okręt ↔ okręt (`fizyka/stykOkretow.js`), płyty (`plyty/`), broń w kukły, taran-bryła (sztywny Bellator z 12 pudeł
// o masie Atlasa, przyciski 150 / 300 / 600) w pierwszą kukłę. Krok 60 Hz z zegara klatek, obraz interpolowany.
// OBRAZ: własny WebGPURenderer (tylko demo), scena i światło z `dema/statki-3d/obraz/scena.js`, iskry
// z `dema/statki-3d/obraz/iskry.js`, post jak w grze (pass MSAA 4 → bloom gry → ACES gry → sRGB). Płyty i części
// w partiach po materiale (`obraz/partia.js`, jeden zestaw na okręt), szkielet liniami (`obraz/linie.js`), kamera
// `obraz/kamera.js` — za graczem z wygładzaniem (początek ramy ciała, nie surowe `body.pos`).
//
// Adres: ?panel=0 (bez panelu — zrzuty), ?dpr=, ?stezenia=0, ?widok=plyty|szkielet|oba, ?kamera=gra|swobodna,
//        ?taran=bryla|okret, ?gracz=<klucz rejestru>, ?siatka=pelna|srednia|rzadka, ?szkielet=pelny|rzadki (rzadki z Blendera).
// Hak narzędzi: window.__szkielet = { ready, error, stats(), krok(n), auto(bool), strzal(bron, punkt, kierunek),
//   taran(v, strona), tryb(t), reset(o), widok(v), runFrames(n), ustaw(o), pomiarStart(n), pomiarKoniec() }.
// ============================================================
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { utworzScene } from './statki-3d/obraz/scena.js';
import { IskryObraz } from './statki-3d/obraz/iskry.js';
import { iskryStyku, iskryBelki, iskryPlyty } from '../src/okrety-szkielet/obraz/iskryFizyka.js';
import { daneModelu, pudlaTaranu, ScenaSzkieletu, DT, prng } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, GRACZ, GRACZ_ZAPASOWY, KUKLY, plikiModelu, DYSZE_MODELI } from '../src/okrety-szkielet/modele.js';
import { DyszeObraz, DyszeOkretu } from './statki-szkielet/obraz/dysze3D.js';
import { rozstawDysz } from '../src/okrety-szkielet/obraz/rozstawDysz.js';
import { kwatNaMacierz, macierzNaKwat } from '../src/okrety-szkielet/plyty/mocowania.js';
import { BRONIE } from '../src/okrety-szkielet/plyty/bron.js';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { uniformyDrgan, ustawDrgania } from './statki-szkielet/obraz/drganiaTSL.js';
import { parsujGlb, partieProste } from '../src/okrety-szkielet/obraz/glb.js';
import { PartiePlyt, siatkiSztywne, CIEN_LOTU } from './statki-szkielet/obraz/partia.js';
import { LinieSzkieletu, materialLinii } from './statki-szkielet/obraz/linie.js';
import { BelkiBryly, materialBelek, teksturaWezlow } from './statki-szkielet/obraz/belki3D.js';
import { KameraDema } from './statki-szkielet/obraz/kamera.js';
import { FizykaZdalna } from '../src/okrety-szkielet/fizykaZdalna.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TARAN_GLB = '/assets/statki-szkielet/pancernik-tn/pancernik-tn-lod1.glb';
const KLATKI_POD_KURTYNA = 4;
/** Stała czasowa kamery za okrętem [s] — bez drgań ramy ciała w kadrze. */
const KAMERA_TAU = 0.1;
/** Naprawa trójkątów płyt w obrazie (`obraz/naprawaTrojkatow.js`, zgłoszenie 12-10); `?naprawa=0` — surowy GLB (A/B). */
const NAPRAWA_TROJKATOW = new URLSearchParams(location.search).get('naprawa') !== '0';
if (params.get('panel') === '0') document.body.classList.add('czysto');

const S = {
  bron: 'ciezka', strona: 'prawa', widok: params.get('widok') || 'plyty',
  tempo: 1, pauza: false, auto: true,
  klawisze: new Set(), mysz: { x: 0, y: 0, lewy: false, prawy: false, ost: 0 },
  akumulator: 0, ostatnia: 0, klatki: 0, czekajacy: [],
  fps: 0, fpsKlatki: 0, fpsCzas: 0, msKlatki: 0, msKlatkiSr: 0,
  odsloniete: false, pipelineSync: 0, pipelineSyncNazwy: [], pominieteRysunki: 0, bledy: [], uwagi: [],
  czasy: {}, ostatniStrzal: null, ostatniTaran: null,
  pomiar: null
};

const hak = window.__szkielet = { ready: false, error: null };
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 40) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('errors'); el.style.display = 'block';
  if (el.textContent.length < 6000) el.textContent += `${t}\n`;
  console.error(t);
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
const kurtyna = (t) => { $('kurtyna-tekst').textContent = t; };

async function pobierz(url, typ) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return typ === 'json' ? r.json() : r.arrayBuffer();
}
/** Plik istnieje (Vite: brak pliku = 404 albo strona HTML zamiast danych). */
async function jest(url) {
  try { const r = await fetch(url, { method: 'HEAD' }); return r.ok && !/text\/html/.test(r.headers.get('content-type') || ''); } catch { return false; }
}

/** Wspólne materiały linii szkieletu wszystkich okrętów i wariantów siatki. */
const MAT_LINII = { zwykly: null, nad: null };

/** Kierunek DO słońca sceny (bryły belek — Lambert); kopia z `utworzScene` po jej powstaniu. */
const KIERUNEK_SLONCA = new THREE.Vector3(0.4, -0.3, 0.86).normalize();
/** A/B pomiaru: bryły belek wyłączone (hak `brylyBelek(false)`). */
const BEZ_BRYL = { wl: false };
/** Widoczność belek (12-09): rysowane tylko połówki widoczne spod płyt (`obraz/widocznoscBelek.js`, liczone w workerze).
 *  `?belkiWszystkie=1` — wszystkie połówki jak dawniej (A/B: obraz ma być ten sam). */
const BELKI_WSZYSTKIE = params.get('belkiWszystkie') === '1';
let workerWid = null, nrWid = 0;
const czekaWid = new Map();
/** Widoczność belek szkieletu `sz` okrętu z danymi `d` — Promise wyniku workera (null przy `?belkiWszystkie=1`). */
function liczWidocznosc(d, sz) {
  if (BELKI_WSZYSTKIE) return Promise.resolve(null);
  if (!workerWid) {
    workerWid = new Worker(new URL('../src/okrety-szkielet/obraz/widocznoscBelek.worker.js', import.meta.url), { type: 'module' });
    workerWid.onmessage = (ev) => { const r = czekaWid.get(ev.data.id); if (r) { czekaWid.delete(ev.data.id); r(ev.data); } };
  }
  const id = ++nrWid, nOb = d.M.n, ukryte = new Uint8Array(nOb);
  for (let o = 0; o < nOb; o++) if (/^czesc__kratownica/.test(d.M.nazwa[o])) ukryte[o] = 1;
  const t = d.glb.trafienia, mp = d.mapa;
  workerWid.postMessage({ id, sz: { n: sz.n, pos: sz.pos, a: sz.a, b: sz.b, klasa: sz.klasa, przekroj: sz.przekroj }, com: d.com,
    traf: { pos: t.pos, triStart: t.triStart, tri: t.tri }, ukryte,
    mapa: { cell: mp.cell, x0: mp.x0, y0: mp.y0, W: mp.W, H: mp.H, top: mp.top, bot: mp.bot }, distWew: d.objetosc.distWew });
  return new Promise((ok) => czekaWid.set(id, ok));
}

/** Obraz jednego okrętu na szkielecie: partie płyt (własny bufor póz), linie szkieletu obu wariantów, interpolacja ramy. */
class ObrazOkretu {
  constructor(d, nazwa) {
    this.nazwa = nazwa; this.d = d;
    this.drg = uniformyDrgan();          // sprężystość: ugięcie kadłuba (płyty przypięte i bryły belek)
    this.partie = new PartiePlyt(d.glb.partie, new Float32Array(d.M.n * POZA_FLOAT), d.M.n, new Float32Array(d.M.n * LOT_FLOAT), this.drg,
      { typ: d.M.typ, naprawa: NAPRAWA_TROJKATOW });
    this.partie.grupa.name = `płyty: ${nazwa}`;
    // linie szkieletu na żądanie, po jednym zestawie na szkielet (pełna / rzadsze siatki, ze stężeniami i bez) —
    // wspólne materiały: nowy zestaw nie buduje pipeline'ów
    this.linie = new Map();
    this.linieDla({ sz: d.szS }); this.linieDla({ sz: d.szB });
    // belki fizyki jako bryły (widok „Płyty” i „Oba”): partia na szkielet, jeden materiał na okręt (tekstura węzłów
    // podmieniana przy zmianie szkieletu — ten sam graf i pipeline)
    this.matBelek = materialBelek(teksturaWezlow(1), KIERUNEK_SLONCA, this.drg);
    this.bryly = new Map();
    this.brylyDla({ sz: d.szS });
    this.prev = { o: [0, 0, 0], q: new Float64Array([1, 0, 0, 0]) };
    this.cur = { o: [0, 0, 0], q: new Float64Array([1, 0, 0, 0]) };
    this.rama = { pos: [0, 0, 0], R: new Float64Array(9), sh: [0, 0, 0] };   // rama obrazu (o, R; sh = 0)
    this.okret = null;
    this._qa = new Float64Array(4);
    this._zakres = [0, 0];
  }
  /** Podpięcie okrętu fizyki (nowy stan płyt pisze do bufora póz GPU). */
  podepnij(okret) {
    this.okret = okret;
    if (!okret) { this.partie.grupa.visible = false; return; }
    this.partie.grupa.visible = true;
    this.partie.atrPoz.array.set(okret.stan.poza); okret.stan.poza = this.partie.atrPoz.array;
    this.partie.wyslij(0, okret.stan.n);
    this.partie.atrLot.array.set(okret.stan.lot); okret.stan.lot = this.partie.atrLot.array;
    okret.stan.wezLotBrud(() => {}); this.partie.wyslijLot(null, 0, true);
    this.zapisz(); this.zapisz();
    for (const B of this.bryly.values()) B.resetWidocznosci();
    okret.liniaBrudna = true; okret.brylyBrudne = true;
  }
  zapisz() {
    const r = this.okret.model.ramaM, p = this.prev, c = this.cur;
    p.o[0] = c.o[0]; p.o[1] = c.o[1]; p.o[2] = c.o[2]; p.q.set(c.q);
    c.o[0] = r.o[0]; c.o[1] = r.o[1]; c.o[2] = r.o[2];
    macierzNaKwat(r.R, c.q, 0);
  }
  /** Rama obrazu w chwili alpha (czas obrazu = czasObrazu — lot płyt na karcie); zwraca liczbę wysłanych obiektów. */
  klatka(alpha, widok, czasObrazu) {
    const p = this.prev, c = this.cur, R = this.rama;
    for (let q = 0; q < 3; q++) R.pos[q] = p.o[q] + (c.o[q] - p.o[q]) * alpha;
    let d = 0; for (let q = 0; q < 4; q++) d += p.q[q] * c.q[q];
    const sg = d < 0 ? -1 : 1, qa = this._qa;
    for (let q = 0; q < 4; q++) qa[q] = p.q[q] + (sg * c.q[q] - p.q[q]) * alpha;
    const ql = Math.hypot(qa[0], qa[1], qa[2], qa[3]) || 1; for (let q = 0; q < 4; q++) qa[q] /= ql;
    kwatNaMacierz(qa, 0, R.R);
    this.partie.ustawRame(R);
    const ok = this.okret;
    // płyty w locie: karta liczy lot z rekordów (`partia.js`); wysyłka tylko rekordów zmienionych w krokach
    this.partie.ustawLot(czasObrazu, ok.stan.tBazy, R, ok.stan.kotwica);
    ustawDrgania(this.drg, ok.drgania, alpha);
    ok.stan.wezLotBrud(this._wyslijLot || (this._wyslijLot = (l, n, w) => { this._wyslaneLot = this.partie.wyslijLot(l, n, w); }));
    ok.stan.wezBrud(this._zakres);
    const n = this.partie.wyslij(this._zakres[0], this._zakres[1]) + (this._wyslaneLot || 0);
    this._wyslaneLot = 0;
    if (widok !== 'plyty' && ok.liniaBrudna) { this.linieDla(ok).aktualizuj(ok.X, ok.zerw, ok.plast, true); ok.liniaBrudna = false; }
    if (widok !== 'szkielet' && ok.brylyBrudne) { const B = this.brylyDla(ok); B.ustawWezly(ok.X, ok.czescWezla); B.aktualizujWidocznosc(ok); B.ustawStan(ok.zerw); ok.brylyBrudne = false; }
    return n;
  }
  brylyDla(ok) {
    let B = this.bryly.get(ok.sz);
    if (!B) {
      B = new BelkiBryly(ok.sz, this.matBelek);
      B.siatka.visible = false;
      // widoczność spod płyt — w tle; do wyniku wszystkie połówki
      liczWidocznosc(this.d, ok.sz).then((w) => {
        if (!w) return;
        if (w.blad) { zglos(`widoczność belek: ${w.blad}`); return; }
        B.ustawDaneWidocznosci(w); B.sterczace = w.sterczace; B.liczWid = w.licz;
        if (this.okret) this.okret.brylyBrudne = true;
      });
      this.partie.grupa.add(B.siatka);
      this.bryly.set(ok.sz, B);
    }
    return B;
  }
  linieDla(ok) {
    let L = this.linie.get(ok.sz);
    if (L) return L;
    L = new LinieSzkieletu(ok.sz, MAT_LINII.zwykly);
    L.siatkaNad = new THREE.LineSegments(L.siatka.geometry, MAT_LINII.nad); L.siatkaNad.name = 'szkielet (linie nad płytami)';
    L.siatkaNad.frustumCulled = false; L.siatkaNad.renderOrder = 20;
    L.siatka.matrixAutoUpdate = false; L.siatkaNad.matrixAutoUpdate = false;
    L.siatka.visible = false; L.siatkaNad.visible = false;
    this.partie.grupa.add(L.siatka, L.siatkaNad);
    this.linie.set(ok.sz, L);
    return L;
  }
  ustawWidok(widok) {
    const ok = this.okret;
    for (const L of this.linie.values()) { L.siatka.visible = false; L.siatkaNad.visible = false; }
    for (const s of this.partie.siatki) s.visible = widok !== 'szkielet';
    if (!ok) return;
    const L = this.linieDla(ok);
    L.siatka.visible = widok === 'szkielet';
    L.siatkaNad.visible = widok === 'oba';
    ok.liniaBrudna = true;
    for (const B of this.bryly.values()) B.siatka.visible = false;
    const B = this.brylyDla(ok);
    B.podepnijTeksture();
    B.siatka.visible = widok !== 'szkielet' && !BEZ_BRYL.wl;
    ok.brylyBrudne = true;
  }
}

async function main() {
  if (!('gpu' in navigator)) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('brak navigator.gpu'); return; }
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { kurtyna('Brak adaptera WebGPU.'); zglos('brak adaptera'); return; }
  const requiredLimits = {};
  for (const k of ['maxBufferSize', 'maxStorageBufferBindingSize', 'maxVertexAttributes']) if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];

  // ------------------------------------------------------------------------------------------------ dane i fizyka
  kurtyna('wczytuję okręty (szkielety, płyty, modele)…');
  const t0 = performance.now();
  const chciany = params.get('gracz') || GRACZ;
  const klucze = [...new Set([chciany, GRACZ_ZAPASOWY, ...KUKLY])].filter((k) => MODELE_SZKIELETU[k]);
  const dostepne = {};
  await Promise.all(klucze.map(async (k) => {
    const p = plikiModelu(k);
    const ok = (await Promise.all([jest(p.szkielet), jest(p.plyty), jest(p.glb)])).every(Boolean);
    if (ok) dostepne[k] = p; else S.uwagi.push(`brak plików modelu ${k} — pominięty`);
  }));
  const surowe = {};
  await Promise.all(Object.entries(dostepne).map(async ([k, p]) => {
    // rzadki szkielet z Blendera (`eksport/rzadki/`, przycisk „Szkielet”) — okręt bez tych plików zostaje przy pełnym
    const maRzadki = (await Promise.all([jest(p.rzadki.szkielet), jest(p.rzadki.plyty)])).every(Boolean);
    const [sj, pj, ab, sjR, pjR] = await Promise.all([pobierz(p.szkielet, 'json'), pobierz(p.plyty, 'json'), pobierz(p.glb),
      maRzadki ? pobierz(p.rzadki.szkielet, 'json') : null, maRzadki ? pobierz(p.rzadki.plyty, 'json') : null]);
    surowe[k] = { sj, pj, ab, rzadki: maRzadki ? { sj: sjR, pj: pjR } : null };
    if (!maRzadki) S.uwagi.push(`${k}: brak szkieletu rzadkiego — zostaje pełny`);
  }));
  const abTaran = await pobierz(TARAN_GLB);
  S.czasy.pobranieMs = Math.round(performance.now() - t0);
  kurtyna('szkielety, partie płyt, mapy wysokości…');
  const t1 = performance.now();
  const modele = {};
  for (const [k, r] of Object.entries(surowe)) {
    modele[k] = daneModelu(r.sj, r.pj, parsujGlb(r.ab), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: r.rzadki });
    if (modele[k].glb.brakujace.length) S.uwagi.push(`${k}: obiekty GLB spoza plyty.json: ${modele[k].glb.brakujace.length}`);
  }
  const graczKlucz = modele[chciany] ? chciany : (modele[GRACZ_ZAPASOWY] ? GRACZ_ZAPASOWY : null);
  const kukly = KUKLY.filter((k) => modele[k]);
  if (!kukly.length) throw new Error('brak danych żadnej kukły (Bellator)');
  const glbT = parsujGlb(abTaran);
  const opcjeSceny = { gracz: graczKlucz, kukly, pudlaT: pudlaTaranu(glbT), stezenia: params.get('stezenia') !== '0', siatka: params.get('siatka') || 'pelna',
    tryb: params.get('taran') === 'bryla' ? 'bryla' : 'okret', trybKukiel: params.get('kukly') === 'wraki' ? 'wraki' : 'dzialajace',
    stabilizatory: params.get('stabilizatory') === 'tabela' ? 'tabela' : 'mocne',
    // taran „wgryzanie” i masy z gry (12-10, decyzja sesji prowadzącej); ?zgniot=pchanie, ?masy=objetosc — dawne
    zgniot: params.get('zgniot') === 'pchanie' ? 'pchanie' : 'wgryzanie', masy: params.get('masy') === 'objetosc' ? 'objetosc' : 'gra',
    // szkielet: pełny (domyślnie) | rzadki z Blendera (12-10, `?szkielet=rzadki`; przycisk „Szkielet”)
    szkielet: params.get('szkielet') === 'rzadki' ? 'rzadki' : 'pelny' };
  const fiz = new ScenaSzkieletu(modele, opcjeSceny);
  // zderzenia odłamków z okrętami (`plyty/lotOdlamkow.js`); ?odlamki=0 — dawny lot bez zderzeń (A/B)
  fiz.zderzeniaOdlamkow = params.get('odlamki') !== '0';
  fiz.ustawSprezystosc(params.get('sprezystosc') !== '0');      // domyślnie wł. (12-10, decyzja: użytkownik ma ją zobaczyć od razu)
  // FIZYKA W WORKERZE (12-10; DOMYŚLNIE od 12-10 po sprawdzeniu wejścia, przycisków i pomiarze w takcie 240 Hz; ?fizyka=strona
  // albo przycisk — wątek strony, przełącznik przeładowuje stronę). `fiz` jest wtedy LUSTREM:
  // te same struktury, obraz czyta z nich jak dotąd, ale kroki liczy worker (`src/okrety-szkielet/fizyka.worker.js`), a strona
  // wkłada migawkę każdego kroku w lustro, gdy jej zegar dojdzie do jego chwili (`src/okrety-szkielet/fizykaZdalna.js`).
  // Ciężki krok spowalnia świat, nie obraz.
  const fizykaWorker = params.get('fizyka') !== 'strona';
  let zdalna = null;
  if (fizykaWorker) {
    const w = new Worker(new URL('../src/okrety-szkielet/fizyka.worker.js', import.meta.url), { type: 'module' });
    zdalna = new FizykaZdalna(w, fiz, { przedKrokiem: () => przedKrokiem(), poKroku: () => poKrokuObraz(), przedWynikiem: (n, m) => przedWynikiem(n, m), poWyniku: (n, wy) => poWyniku(n, wy), blad: (t) => zglos(t), swiatStoi: () => !S.auto || S.pauza },
      { wyprzedzenie: Math.max(1, Math.min(4, Number(params.get('wyprzedzenie')) || 2)) });
    const doWorkera = {};
    for (const [k, r] of Object.entries(surowe)) if (modele[k]) doWorkera[k] = { sj: r.sj, pj: r.pj, ab: r.ab, meta: { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: r.rzadki } };
    zdalna.init(doWorkera, opcjeSceny, { zderzeniaOdlamkow: fiz.zderzeniaOdlamkow, sprezystosc: !!fiz.sprezystosc });
  }
  if (params.get('cienLotu')) CIEN_LOTU.tryb.value = { wszystkie: 0, duze: 1, zadne: 2 }[params.get('cienLotu')] ?? 0;
  const partieT = partieProste(glbT);
  S.czasy.budowaMs = Math.round(performance.now() - t1);
  S.dane = Object.fromEntries(Object.entries(modele).map(([k, d]) => [k, { wezly: d.szS.n, belki: d.szS.a.length, stezenia: d.szS.stezenia, obiekty: d.M.n,
    trojkaty: d.glb.trojkaty, partie: d.glb.partie.length, masa: Math.round(d.masa), bezMocowania: d.M.bezMocowania.size }]));
  S.dane.gracz = graczKlucz; S.dane.kukly = kukly;

  // ------------------------------------------------------------------------------------------------ renderer
  kurtyna('WebGPU…');
  // ?gpuCzas=1 — znaczniki czasu karty (hak `gpuKlatki`; pomiar, nie do zwykłej gry)
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits, znacznikiCzasu: params.get('gpuCzas') === '1' });
  const dpr = Math.min(2, Math.max(0.5, Number(params.get('dpr')) || window.devicePixelRatio || 1));
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { kurtyna('WebGPURenderer przełączył się na WebGL2.'); zglos('nie WebGPU'); return; }
  renderer.backend.device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  {
    // osłona rysunku z pipeline'em w budowie (jak statki-3d / Core3D) i licznik pipeline'ów synchronicznych
    const backend = renderer.backend, draw = backend.draw;
    backend.draw = function (ro, info) {
      const dd = this.get(ro.pipeline);
      if (dd.pipeline === undefined && dd.error !== true) { S.pominieteRysunki++; return undefined; }
      return draw.call(this, ro, info);
    };
    const pu = backend.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, promises) {
        if (!promises && S.odsloniete) {
          S.pipelineSync++;
          if (S.pipelineSyncNazwy.length < 12) S.pipelineSyncNazwy.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
        }
        return orig.call(this, ro, promises);
      };
    }
  }

  const scena = utworzScene({ mapaCienia: 4096, az: 140, el: 34 });
  if (scena.kierunek) KIERUNEK_SLONCA.copy(scena.kierunek).normalize();
  scena.ustawDpr(dpr);
  scena.zbudujOtoczenie(renderer);
  scena.dopasujCien(0, 1150);                // kula cienia wokół gracza (Atlas ~1700 j. długości)
  const kam = new KameraDema();
  kam.ustawOkno(innerWidth, innerHeight);
  kam.ustawTryb(params.get('kamera') === 'swobodna' ? 'swobodna' : 'gra');
  kam.R = 2600;
  kam.dopasuj(1500, false);

  // świat obrazu: wszystko przesunięte o −fokus (gracz przy początku — w kuli cienia słońca)
  const swiat = new THREE.Group(); swiat.name = 'świat dema';
  scena.scena.add(swiat);
  MAT_LINII.zwykly = materialLinii(false); MAT_LINII.nad = materialLinii(true);
  const obrazy = fiz.okrety.map((ok) => new ObrazOkretu(ok.d, ok.d.nazwa || ok.d.klucz));
  for (const ob of obrazy) swiat.add(ob.partie.grupa);
  const podepnijWszystkie = () => { fiz.okrety.forEach((ok, i) => obrazy[i].podepnij(ok)); };
  podepnijWszystkie();
  const obrazGracza = () => (fiz.gracz ? obrazy[0] : null);
  // dysze pionowe i boczne gracza (lot 3D): rozstaw z rejestru albo z automatu, strugi efektu SIDE gry
  const dyszeObraz = new DyszeObraz(64);
  let dyszeGracza = null;
  const podepnijDysze = () => {
    const g = fiz.gracz;
    dyszeGracza = g ? new DyszeOkretu(g, DYSZE_MODELI[g.d.klucz] || rozstawDysz(g.d)) : null;
  };
  podepnijDysze();
  const taranObraz = siatkiSztywne(partieT, 'taran');
  taranObraz.grupa.visible = false;
  swiat.add(taranObraz.grupa);
  const iskry = new IskryObraz({ max: 12288, ziarno: 0x1f2e3d });
  iskry.ustawRame({ c: 1, s: 0, tx: 0, ty: 0 });
  swiat.add(iskry.siatka);
  swiat.add(dyszeObraz.siatka, dyszeObraz.tuleje);
  const losIskier = prng(0x15c2a);
  const prevT = { x: 0, y: 0, z: 0, yaw: 0 };

  // post
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena.scena, kam.kamera, { samples: 4 });
  const kolorSceny = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolorSceny, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const liniowo = max(kolorSceny.rgb.add(bloom.rgb), vec3(0.0));
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(liniowo)).add(ign.sub(0.5).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  // ------------------------------------------------------------------------------------------------ widok i tryb
  function ustawWidok() {
    for (const ob of obrazy) ob.ustawWidok(S.widok);
    for (const b of document.querySelectorAll('[data-widok]')) b.classList.toggle('wl', b.dataset.widok === S.widok);
    scena.odswiezCien();
  }

  // ------------------------------------------------------------------------------------------------ iskry
  // AGENT: 12-09 użytkownik: „w chwili uderzenia jest duża biała plama w miejscu styku (iskry z bloomem?) — przy 240 Hz
  // i dużym ekranie może oślepiać”. Przedtem: styk do 4 iskier na KAŻDY ślad (do ~380 na krok przy zgniocie Atlasa),
  // temperatura 4 (biel ponad progiem bloomu), bez limitu na krok. Teraz: BUDŻET iskier na krok fizyki (wspólny dla
  // styku, zerwanych belek i płyt), ślady styku próbkowane równo, iskry styku chłodniejsze (żółto-pomarańczowe).
  const ISKRY_NA_KROK = 36, ISKRY_STYKU_NA_KROK = 18;
  let budzetIskier = ISKRY_NA_KROK;
  const pula = iskry.pula;
  function iskra(x, y, z, vx, vy, vz, zycie, temp = 4) {
    if (budzetIskier <= 0) return;
    budzetIskier--;
    pula.dodaj(x, y, z, vx, vy, vz, fiz.czas, zycie, losIskier(), 0.7 + 0.7 * losIskier(), temp * (0.8 + 0.45 * losIskier()));
  }
  function snop(x, y, z, nx, ny, nz, n, v0, v1, baza) {
    for (let i = 0; i < n; i++) {
      let ux = losIskier() * 2 - 1, uy = losIskier() * 2 - 1, uz = losIskier() * 2 - 1;
      const dd = ux * nx + uy * ny + uz * nz;
      if (dd < 0) { ux -= 2 * dd * nx; uy -= 2 * dd * ny; uz -= 2 * dd * nz; }
      const l = Math.hypot(ux, uy, uz) || 1, v = v0 + (v1 - v0) * losIskier();
      ux = ux / l * 0.6 + nx * 0.55; uy = uy / l * 0.6 + ny * 0.55; uz = uz / l * 0.6 + nz * 0.55;
      iskra(x, y, z, baza[0] + ux * v, baza[1] + uy * v, baza[2] + uz * v, 0.3 + 1.2 * losIskier() * losIskier());
    }
  }
  // AGENT: 12-09 użytkownik: „iskry zawsze się rysują po ukosie albo do góry — powinny się rysować fizycznie, czyli
  // wjechałem od lewej, to lecą w lewo”. Kierunki z fizyki zdarzenia — `src/okrety-szkielet/obraz/iskryFizyka.js` (styk: na
  // zewnątrz uderzonego kadłuba z prędkością jego punktu, belka: rozjazd końców, płyta: odrzut względem kadłuba).
  const emitIskre = (x, y, z, vx, vy, vz, zycie, temp) => iskra(x, y, z, vx, vy, vz, zycie, temp);
  function iskryOkretu(ok) {
    const b = ok.model.bodies[0], v = b.vel;
    const zr = ok.zerwane;
    for (let i = 0; i < zr.length; i += 9) iskryBelki(zr[i], zr[i + 1], zr[i + 2], zr[i + 6], zr[i + 7], zr[i + 8], zr[i + 3], zr[i + 4], zr[i + 5], 3, losIskier, emitIskre);
    for (const z of ok.stan.zdarzenia) iskryPlyty(z.x, z.y, z.z, z.vx, z.vy, z.vz, v.x, v.y, v.z, b.pos.x, b.pos.y, 5, losIskier, emitIskre);
    // drobny odłamek rozbity o kadłub (12-09, życzenie użytkownika): krótki snop iskier od powierzchni, baza — prędkość kadłuba
    for (const z of ok.stan.rozbicia) snop(z.x, z.y, z.z, z.nx, z.ny, z.nz, 6, 25, 140, [z.hx, z.hy, z.hz]);
  }
  const iskryStykuOkretow = (st) => iskryStyku(st.slady, st.nSladow, ISKRY_STYKU_NA_KROK, losIskier, emitIskre);

  // ------------------------------------------------------------------------------------------------ krok fizyki
  function wejscieZKlawiszy() {
    const k = S.klawisze, w = fiz.wejscie;
    w.naprzod = k.has('KeyW'); w.wstecz = k.has('KeyS'); w.lewo = k.has('KeyA'); w.prawo = k.has('KeyD');
    w.gora = k.has('KeyR'); w.dol = k.has('KeyF');    // oś pionowa (lot 3D) — wybór użytkownika: „r góra f dół”
    w.bokL = k.has('KeyQ'); w.bokP = k.has('KeyE'); w.dopalacz = k.has('ShiftLeft') || k.has('ShiftRight');
  }
  function przedKrokiem() {
    const T = fiz.taran;
    prevT.x = T.pos[0]; prevT.y = T.pos[1]; prevT.z = T.pos[2]; prevT.yaw = T.yaw;
  }
  function krokFizyki() {
    przedKrokiem();
    wejscieZKlawiszy();
    const dt = fiz.krok();
    poKrokuObraz(dt);
    return dt;
  }
  // obraz kroku (lokalnego albo z migawki workera): iskry, dysze, zapis ram obrazu, pomiar
  function poKrokuObraz(dtLok) {
    const T = fiz.taran;
    const dt = dtLok ?? fiz.stat.fizMs;
    budzetIskier = ISKRY_NA_KROK;
    // styk pierwszy (budżet kroku), potem zerwania i oderwania
    if (dyszeGracza) dyszeGracza.steruj(fiz.sterDysz, DT, fiz.wejscie);
    for (const p of fiz.pary) iskryStykuOkretow(p.styk);
    if (T.aktywny) iskryStykuOkretow(fiz.cel.styk);
    fiz.okrety.forEach((ok, i) => { obrazy[i].zapisz(); iskryOkretu(ok); });
    if (S.pomiar) {
      const p = S.pomiar, st = fiz.stat;
      p.kroki++; p.fiz.push(dt); p.styk.push(st.stykMs); p.plyty.push(st.plytyMs); p.silnik.push(st.silnikMs);
    }
  }

  // ------------------------------------------------------------------------------------------------ akcje
  function reset() {
    if (zdalna) return zdalna.rozkaz('reset', { stezenia: S.stezenia, siatka: S.siatka, masy: S.masy, szkielet: S.szkielet });   // lustro: `przedWynikiem`
    fiz.reset({ stezenia: S.stezenia, siatka: S.siatka, masy: S.masy, szkielet: S.szkielet });
    poResecie();
    return true;
  }
  // wyniki rozkazów workera: reset lustra przed stanem po resecie, obraz po nim
  function przedWynikiem(nazwa, m) { if (nazwa === 'reset') fiz.reset(m.args[0]); }
  function poWyniku(nazwa, w) {
    if (nazwa === 'reset') poResecie();
    else if (nazwa === 'taranuj') poTaranie(w);
    else if (nazwa === 'strzelSwiat' || nazwa === 'strzelM') return;
    odswiezPanel();
  }
  function poResecie() {
    podepnijWszystkie(); podepnijDysze();
    taranObraz.grupa.visible = false;
    iskry.wyczysc();
    ustawWidok();
    S.ostatniStrzal = null; S.ostatniTaran = null;
    fokusGladki = null;
  }
  function taranuj(v, strona = S.strona) {
    if (zdalna) return zdalna.rozkaz('taranuj', v, strona);    // obraz: `poWyniku` → `poTaranie`
    return poTaranie(fiz.taranuj(v, strona));
  }
  function poTaranie(t) {
    if (!t) return null;
    if (t.tryb === 'okret') { const ob = obrazGracza(); if (ob) { ob.zapisz(); ob.zapisz(); } taranObraz.grupa.visible = false; fokusGladki = null; }
    else {
      const T = fiz.taran;
      prevT.x = T.pos[0]; prevT.y = T.pos[1]; prevT.z = T.pos[2]; prevT.yaw = T.yaw;
      taranObraz.grupa.visible = true;
    }
    scena.odswiezCien();
    S.ostatniTaran = t;
    return t;
  }
  function ustawTryb(t) {
    fiz.trybTaranu = t === 'bryla' ? 'bryla' : 'okret';
    zdalna?.rozkaz('tryb', fiz.trybTaranu);
    for (const b of document.querySelectorAll('[data-tryb]')) b.classList.toggle('wl', b.dataset.tryb === fiz.trybTaranu);
  }
  function poStrzale(w, bronId) {
    if (!w || !w.traf) return w ? { trafienie: false } : null;
    // wynik z workera: okręt jako indeks, liczba oderwanych płyt i hp z workera (lustro nie trzyma hp)
    const okS = typeof w.okret === 'number' ? fiz.okrety[w.okret] : w.okret;
    const bron = BRONIE[bronId], b0 = okS.model.bodies[0];
    const n = bron.wybuch > 0 ? 160 : bron.obrazenia > 100 ? 90 : 10;
    const vmax = bron.wybuch > 0 ? 420 : bron.obrazenia > 100 ? 320 : 180;
    snop(w.swiat[0], w.swiat[1], w.swiat[2], w.nSw[0], w.nSw[1], w.nSw[2], n, 40, vmax, [b0.vel.x, b0.vel.y, b0.vel.z]);
    const o = w.traf.o;
    S.ostatniStrzal = { bron: bronId, okret: okS.d.klucz, o, nazwa: o >= 0 ? okS.d.M.nazwa[o] : `belka ${w.traf.belka}`, pochloniete: +w.pochloniete.toFixed(1), reszta: +w.reszta.toFixed(1),
      oderwane: w.oderwaneN ?? w.oderwane.length, wezly: w.wezly, belkiZerwane: w.belkiZerwane || 0, hp: o >= 0 ? +(w.hp ?? okS.stan.hp[o]).toFixed(1) : null, ms: +w.ms.toFixed(3), msPromien: +w.msPromien.toFixed(3), msPrawo: +w.msPrawo.toFixed(3) };
    if (S.pomiar) S.pomiar.strzaly.push(w.ms);
    return S.ostatniStrzal;
  }
  function strzelEkran(bronId, px, py) {
    const pr = kam.promien(px, py);
    const o = [pr.o[0] + fokus[0], pr.o[1] + fokus[1], pr.o[2] + fokus[2]];
    const b = BRONIE[bronId];
    if (b.rozrzut > 0) { o[0] += (losIskier() - 0.5) * b.rozrzut * 2; o[1] += (losIskier() - 0.5) * b.rozrzut * 2; }
    if (zdalna) return zdalna.rozkaz('strzelSwiat', bronId, o[0], o[1], o[2], pr.d[0], pr.d[1], pr.d[2]).then((w) => poStrzale(w, bronId));
    return poStrzale(fiz.strzelSwiat(bronId, o[0], o[1], o[2], pr.d[0], pr.d[1], pr.d[2]), bronId);
  }

  // ------------------------------------------------------------------------------------------------ klatka
  const fokus = [0, 0, 0];
  const _kamFwd = new THREE.Vector3();
  // strzałki okrętów poza kadrem: element na okręt, pozycja przycięta do brzegu ekranu, grot w stronę okrętu
  const strzalki = [], zajete = [];
  const kontStrzalek = document.createElement('div');
  kontStrzalek.id = 'strzalki';
  document.body.appendChild(kontStrzalek);
  function strzalka(i, pokaz, ob, e, odl) {
    let el = strzalki[i];
    if (!pokaz) { if (el && el.style.display !== 'none') el.style.display = 'none'; return; }
    if (!el) {
      el = strzalki[i] = document.createElement('div');
      el.className = 'strzalka';
      el.innerHTML = '<span class="grot">➤</span><span class="opis"></span>';
      kontStrzalek.appendChild(el);
    }
    const cx = kam.szer / 2, cy = kam.wys / 2, dx = e[0] - cx, dy = e[1] - cy;
    const mx = cx - 70, my = cy - 60, k = Math.min(mx / Math.max(1e-6, Math.abs(dx)), my / Math.max(1e-6, Math.abs(dy)));
    const x = cx + dx * k;
    let y = cy + dy * k + 30;
    // etykiety okrętów w podobnym kierunku nie nachodzą na siebie: przesunięcie w dół o wiersz
    for (let q = 0; q < zajete.length; q += 2) if (Math.abs(zajete[q] - x) < 160 && Math.abs(zajete[q + 1] - y) < 18) { y = zajete[q + 1] + 18; q = -2; }
    zajete.push(x, y);
    el.style.display = '';
    el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    el.firstChild.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
    const t = `${ob.d.nazwa || ob.d.klucz}${odl != null ? ` · ${Math.round(odl).toLocaleString('pl-PL')} j.` : ''}`;
    if (el.lastChild.textContent !== t) el.lastChild.textContent = t;
  }
  let fokusGladki = null;
  let cienKlatki = 6;
  const fokusCienia = [0, 0, 0];
  const _e = [0, 0];
  function klatka(teraz) {
    const tK = performance.now();
    const dtK = S.ostatnia ? Math.min(0.1, (teraz - S.ostatnia) / 1000) : 0;
    S.ostatnia = teraz;
    let kroki = 0, tFiz = 0;
    if (S.auto && !S.pauza) {
      S.akumulator += dtK * S.tempo;
      // najwyżej 2 kroki na klatkę: przy zatkanej klatce czas gry zwalnia zamiast lawiny kroków (zacięcie)
      if (zdalna) {
        // worker: krok z kolejki, gdy zegar strony dojdzie do jego chwili; brak gotowego kroku = świat czeka (obraz nie)
        wejscieZKlawiszy();
        while (S.akumulator >= DT && kroki < 2 && zdalna.maKrok()) { const a = performance.now(); zdalna.krok(); tFiz += performance.now() - a; S.akumulator -= DT; kroki++; }
        zdalna.zamow(fiz.wejscie);
      } else while (S.akumulator >= DT && kroki < 2) { const a = performance.now(); krokFizyki(); tFiz += performance.now() - a; S.akumulator -= DT; kroki++; }
      if (S.akumulator > DT) S.akumulator = DT;
    }
    const alpha = S.auto && !S.pauza ? Math.min(1, S.akumulator / DT) : 1;
    const tO = performance.now();
    let wyslane = 0;
    const czasObrazu = fiz.czas - (1 - alpha) * DT;
    for (const ob of obrazy) wyslane += ob.klatka(alpha, S.widok, czasObrazu);
    // dysze gracza: rama obrazu (interpolowana jak płyty), kierunek kamery dla obrotu strug
    kam.kamera.getWorldDirection(_kamFwd);
    dyszeObraz.poczatek([_kamFwd.x, _kamFwd.y, _kamFwd.z]);
    if (dyszeGracza && obrazGracza()) dyszeObraz.dodaj(dyszeGracza, obrazGracza().rama);
    dyszeObraz.koniec();
    // kamera: za graczem (bez gracza — pierwsza kukła), z wygładzaniem (drgania ramy ciała nie trzęsą kadrem)
    const cel = (obrazGracza() || obrazy[fiz.okrety.indexOf(fiz.cel)]).rama.pos;
    if (!fokusGladki || !(S.auto && !S.pauza)) fokusGladki = [cel[0], cel[1], cel[2]];
    else {
      const k = 1 - Math.exp(-dtK / KAMERA_TAU);
      for (let q = 0; q < 3; q++) fokusGladki[q] += (cel[q] - fokusGladki[q]) * k;
    }
    fokus[0] = fokusGladki[0]; fokus[1] = fokusGladki[1]; fokus[2] = fokusGladki[2];
    swiat.position.set(-fokus[0], -fokus[1], -fokus[2]);
    const T = fiz.taran;
    if (T.aktywny) {
      const x = prevT.x + (T.pos[0] - prevT.x) * alpha, y = prevT.y + (T.pos[1] - prevT.y) * alpha, z = prevT.z + (T.pos[2] - prevT.z) * alpha;
      taranObraz.grupa.position.set(x, y, z);
      taranObraz.grupa.rotation.set(0, 0, prevT.yaw + (T.yaw - prevT.yaw) * alpha);
    }
    kam.cel.set(0, 0, 0);
    kam.aktualizuj(dtK);
    // rysunek tylko okrętów w kadrze (kula okrętu; okręt z płytami w locie albo z odłamami — zawsze: odłam odjeżdża od
    // środka ramy i znikał razem z kadłubem głównym poza kadrem). Okręt, którego środek jest poza ekranem, dostaje
    // strzałkę na brzegu z nazwą i odległością (12-09: „statki lubią wylecieć poza kadr i być niewidoczne”).
    const bg = fiz.gracz ? fiz.gracz.model.bodies[0].pos : null;
    zajete.length = 0;
    for (let i = 0; i < obrazy.length; i++) {
      const ob = obrazy[i];
      if (!ob.okret) continue;
      const r = ob.rama.pos, rp = (ob.d.promien + 40) * kam.zoom;
      kam.naEkran(r[0] - fokus[0], r[1] - fokus[1], r[2] - fokus[2], _e);
      const naEkranie = _e[0] > -rp && _e[0] < kam.szer + rp && _e[1] > -rp && _e[1] < kam.wys + rp;
      const wKadrze = ob.okret.stan.wolne.length > 0 || (ob.okret.zdalne?.ciala ?? ob.okret.model.bodies.length) > 1 || naEkranie;
      if (ob.partie.grupa.visible !== wKadrze) { ob.partie.grupa.visible = wKadrze; scena.odswiezCien(); }
      const srodekPoza = _e[0] < 0 || _e[0] > kam.szer || _e[1] < 0 || _e[1] > kam.wys;
      strzalka(i, srodekPoza && !(ob === obrazGracza()), ob, _e, bg ? Math.hypot(r[0] - bg.x, r[1] - bg.y, r[2] - bg.z) : null);
    }
    // cień: przerysowanie mapy w KAŻDEJ klatce, w której obraz się rusza (ruch gracza, kadr za graczem, odkształcenie,
    // taran). AGENT: zgłoszenie 12-10 „miganie” w locie — przy przerysowaniu tylko w klatkach z krokiem fizyki (60 Hz) mapa
    // była przez 3 z 4 klatek 240 Hz z poprzedniej pozy (płyty interpolowane, świat przesuwany za kamerą co klatkę):
    // cień i trądzik cienia przeskakiwały o v / 60 względem kadłuba. Koszt karty ~0,25 ms na przerysowanie (RAPORT, „Karta”).
    let ruchGracza = false;
    if (fiz.gracz) { const b = fiz.gracz.model.bodies[0], v = b.vel, w = fiz.wejscie; ruchGracza = w.naprzod || w.wstecz || w.lewo || w.prawo || w.bokL || w.bokP || w.gora || w.dol || Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) > 0.5 || Math.abs(b.angVel.z) > 1e-3; }
    const ruchKadru = Math.abs(fokus[0] - fokusCienia[0]) + Math.abs(fokus[1] - fokusCienia[1]) + Math.abs(fokus[2] - fokusCienia[2]) > 1e-3;
    if (wyslane > 0 || T.aktywny || ruchGracza || ruchKadru || cienKlatki > 0) { scena.odswiezCien(); if (cienKlatki > 0) cienKlatki--; fokusCienia[0] = fokus[0]; fokusCienia[1] = fokus[1]; fokusCienia[2] = fokus[2]; }
    iskry.aktualizuj(fiz.czas - (S.auto && !S.pauza ? (1 - alpha) * DT : 0));
    if (S.cienCoKlatke) scena.odswiezCien();     // pomiar karty (`gpuKlatki`): mapa cienia w każdej klatce
    const tR = performance.now();
    pipeline.render();
    const tE = performance.now();
    S.klatki++;
    S.rysunki = renderer.info.render.drawCalls;
    S.trojkatyKlatki = renderer.info.render.triangles;
    if (S.mysz.lewy && S.bron === 'lekka' && !S.pauza) {
      const odst = 1000 / BRONIE.lekka.kadencja;
      if (teraz - S.mysz.ost >= odst) { S.mysz.ost = teraz; strzelEkran('lekka', S.mysz.x, S.mysz.y); }
    }
    const msK = performance.now() - tK;
    S.msKlatki = msK; S.msKlatkiSr = S.msKlatkiSr * 0.95 + msK * 0.05;
    if (S.pomiar) {
      const p = S.pomiar; p.klatki.push(msK); p.kFiz.push(tFiz); p.kObraz.push(tR - tO); p.kRender.push(tE - tR);
      // klatki ponad 8 ms: z czego (fizyka, obraz, render, reszta; odstęp od poprzedniej klatki)
      if (msK > 8 && p.duze.length < 400) p.duze.push([+msK.toFixed(1), +tFiz.toFixed(1), +(tR - tO).toFixed(1), +(tE - tR).toFixed(1), +(msK - tFiz - (tE - tO)).toFixed(1), +(dtK * 1000).toFixed(1)]);
    }
    S.fpsKlatki++;
    // wysokość gracza i różnica do najbliższej kukły (z góry trudno ocenić, czy okręty są na tym samym poziomie)
    if (fiz.gracz && !(teraz - (S.wysCzas || 0) < 100)) {
      S.wysCzas = teraz;
      const bg = fiz.gracz.model.bodies[0];
      let best = null, d2 = Infinity;
      for (const k of fiz.kukly) { const b = k.model.bodies[0], q = (b.pos.x - bg.pos.x) ** 2 + (b.pos.y - bg.pos.y) ** 2; if (q < d2) { d2 = q; best = k; } }
      const zn = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(0)}`;
      const wys = bg.pos.z - (fiz.zStartu ?? bg.pos.z);
      const el = $('p-wys');
      if (el) el.textContent = `wysokość ${fiz.gracz.d.nazwa} ${zn(wys)} j. (pion ${zn(bg.vel.z)} j/s)` + (best ? ` · do ${best.d.nazwa}: ${zn(bg.pos.z - best.model.bodies[0].pos.z)} j.` : '');
    }
    if (teraz - S.fpsCzas >= 500) {
      if (fiz.kukly.map((ok) => ok.dzialajacy).join() !== S.stanKukiel) odswiezPanel();   // kukła rozbita → wrak (panel)
      S.fps = S.fpsKlatki * 1000 / Math.max(1, teraz - S.fpsCzas); S.fpsKlatki = 0; S.fpsCzas = teraz;
      let pl = 0, bel = 0; for (const ok of fiz.okrety) { pl += ok.stan.wolne.length; bel += ok.zerwLicz; }
      const g = fiz.gracz ? fiz.gracz.model.bodies[0].vel : null;
      $('p-stat').textContent = `${S.fps.toFixed(0)} kl/s · klatka ${S.msKlatkiSr.toFixed(2)} ms · fizyka${zdalna ? ' (worker)' : ''} ${fiz.stat.fizMs.toFixed(2)} ms · ${S.rysunki} rys.${g ? ` · ${fiz.gracz.d.nazwa} ${Math.hypot(g.x, g.y).toFixed(0)} j/s` : ''} · płyty w locie ${pl} · belki zerwane ${bel}`;
    }
    const cz = S.czekajacy;
    for (let i = cz.length - 1; i >= 0; i--) { if (--cz[i].n > 0) continue; const ok = cz[i].ok; cz.splice(i, 1); renderer.backend.device.queue.onSubmittedWorkDone().then(ok, ok); }
  }
  let bledyK = 0;
  function bezpiecznaKlatka(t) {
    try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) renderer.setAnimationLoop(null); }
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => { S.czekajacy.push({ n: Math.max(1, n | 0), ok: () => ok(true) }); });

  // ------------------------------------------------------------------------------------------------ panel i wejście
  const odswiezPanel = () => {
    for (const b of document.querySelectorAll('[data-bron]')) b.classList.toggle('wl', b.dataset.bron === S.bron);
    for (const b of document.querySelectorAll('[data-strona]')) b.classList.toggle('wl', b.dataset.strona === S.strona);
    for (const b of document.querySelectorAll('[data-stezenia]')) b.classList.toggle('wl', (b.dataset.stezenia === '1') === fiz.stezenia);
    for (const b of document.querySelectorAll('[data-kamera]')) b.classList.toggle('wl', b.dataset.kamera === kam.tryb);
    for (const b of document.querySelectorAll('[data-tempo]')) b.classList.toggle('wl', Number(b.dataset.tempo) === S.tempo);
    for (const b of document.querySelectorAll('[data-tryb]')) b.classList.toggle('wl', b.dataset.tryb === fiz.trybTaranu);
    for (const b of document.querySelectorAll('[data-siatka]')) b.classList.toggle('wl', b.dataset.siatka === fiz.siatka);
    for (const b of document.querySelectorAll('[data-szkielet]')) b.classList.toggle('wl', b.dataset.szkielet === fiz.szkielet);
    for (const b of document.querySelectorAll('[data-kukly]')) b.classList.toggle('wl', b.dataset.kukly === fiz.trybKukiel);
    for (const b of document.querySelectorAll('[data-sprezystosc]')) b.classList.toggle('wl', (b.dataset.sprezystosc === '1') === !!fiz.sprezystosc);
    for (const b of document.querySelectorAll('[data-stabilizatory]')) b.classList.toggle('wl', b.dataset.stabilizatory === fiz.trybStabilizatorow);
    for (const b of document.querySelectorAll('[data-zgniot]')) b.classList.toggle('wl', b.dataset.zgniot === fiz.trybZgniotu);
    for (const b of document.querySelectorAll('[data-masy]')) b.classList.toggle('wl', b.dataset.masy === fiz.masy);
    for (const b of document.querySelectorAll('[data-fizyka]')) b.classList.toggle('wl', (b.dataset.fizyka === 'worker') === !!zdalna);
    for (const b of document.querySelectorAll('[data-cienlotu]')) b.classList.toggle('wl', ({ wszystkie: 0, duze: 1, zadne: 2 })[b.dataset.cienlotu] === CIEN_LOTU.tryb.value);
    $('b-pauza').classList.toggle('wl', S.pauza);
    const g = $('p-gracz');
    // twardość z rejestru (`modele.js`) jako tekst — strojenie w rejestrze, nie suwakami
    const tw = (ok) => `${ok.d.nazwa} (twardość ${String(ok.d.twardosc ?? 1).replace('.', ',')})`;
    // stan kukieł: działa (stabilizatory) albo wrak (bezwładny) — także po samoczynnym rozbiciu
    const stanK = (ok) => `${tw(ok)} ${ok.dzialajacy ? `— działa, stabilizatory ${fiz.trybStabilizatorow === 'mocne' ? `mocne ×${String(ok.mnoznikStab).replace('.', ',')}` : 'z tabeli'}` : '— wrak'}`;
    if (g) g.textContent = fiz.gracz ? `${tw(fiz.gracz)} · kukły: ${fiz.kukly.map(stanK).join(', ')}` : 'brak danych gracza';
    S.stanKukiel = fiz.kukly.map((ok) => ok.dzialajacy).join();
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.bron) S.bron = b.dataset.bron;
    if (b.dataset.strona) S.strona = b.dataset.strona;
    if (b.dataset.tryb) ustawTryb(b.dataset.tryb);
    if (b.dataset.taran) taranuj(Number(b.dataset.taran));
    if (b.dataset.stezenia) { S.stezenia = b.dataset.stezenia === '1'; reset(); }
    if (b.dataset.siatka) { S.siatka = b.dataset.siatka; reset(); }
    if (b.dataset.szkielet) { S.szkielet = b.dataset.szkielet === 'rzadki' ? 'rzadki' : 'pelny'; reset(); }
    if (b.dataset.zgniot) { fiz.ustawZgniot(b.dataset.zgniot); zdalna?.rozkaz('zgniot', fiz.trybZgniotu); }
    if (b.dataset.masy) { S.masy = b.dataset.masy; fiz.masy = S.masy; reset(); }
    if (b.dataset.kukly) { fiz.ustawKukly(b.dataset.kukly); zdalna?.rozkaz('ustawKukly', b.dataset.kukly); }
    if (b.dataset.sprezystosc) { fiz.ustawSprezystosc(b.dataset.sprezystosc === '1'); zdalna?.rozkaz('ustawSprezystosc', b.dataset.sprezystosc === '1'); }
    if (b.dataset.stabilizatory) { fiz.trybStabilizatorow = b.dataset.stabilizatory === 'tabela' ? 'tabela' : 'mocne'; zdalna?.rozkaz('stabilizatory', fiz.trybStabilizatorow); }
    if (b.dataset.fizyka && (b.dataset.fizyka === 'worker') !== !!zdalna) {
      // przełącznik wątku fizyki — przeładowanie strony (stan fizyki zostaje tam, gdzie był liczony)
      const u = new URL(location.href);
      if (b.dataset.fizyka === 'worker') u.searchParams.delete('fizyka'); else u.searchParams.set('fizyka', 'strona');
      location.href = u.href;
      return;
    }
    if (b.dataset.cienlotu) { CIEN_LOTU.tryb.value = { wszystkie: 0, duze: 1, zadne: 2 }[b.dataset.cienlotu] ?? 0; scena.odswiezCien(); }
    if (b.dataset.widok) { S.widok = b.dataset.widok; ustawWidok(); }
    if (b.dataset.kamera) kam.ustawTryb(b.dataset.kamera);
    if (b.dataset.tempo) S.tempo = Number(b.dataset.tempo);
    if (b.id === 'b-pauza') S.pauza = !S.pauza;
    if (b.id === 'b-reset') reset();
    odswiezPanel();
    b.blur();
  });
  S.stezenia = fiz.stezenia; S.siatka = fiz.siatka; S.masy = fiz.masy; S.szkielet = fiz.szkielet;
  const kanwa = renderer.domElement;
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    kanwa.setPointerCapture(e.pointerId);
    S.mysz.x = e.clientX; S.mysz.y = e.clientY;
    if (e.button === 0) { S.mysz.lewy = true; S.mysz.ost = performance.now(); strzelEkran(S.bron, e.clientX, e.clientY); }
    if (e.button === 2 || e.button === 1) { S.mysz.prawy = true; S.mysz.przesuw = e.button === 1 || e.shiftKey || kam.tryb === 'gra'; }
  });
  kanwa.addEventListener('pointermove', (e) => {
    const dx = e.clientX - S.mysz.x, dy = e.clientY - S.mysz.y;
    S.mysz.x = e.clientX; S.mysz.y = e.clientY;
    if (S.mysz.prawy) { if (S.mysz.przesuw) kam.przesun(dx, dy); else kam.obroc(dx, dy); }
  });
  const pusc = (e) => { if (e.button === 0) S.mysz.lewy = false; if (e.button === 2 || e.button === 1) S.mysz.prawy = false; };
  kanwa.addEventListener('pointerup', pusc);
  kanwa.addEventListener('pointercancel', () => { S.mysz.lewy = false; S.mysz.prawy = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kam.zoomWPunkcie(Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    S.klawisze.add(e.code);
    if (e.code === 'Space' || e.code === 'Backspace') e.preventDefault();   // pauza / reset (nie przewijanie, nie klik przycisku, nie „wstecz”)
    if (e.repeat) return;
    if (e.code === 'Digit1') S.bron = 'lekka';
    else if (e.code === 'Digit2') S.bron = 'ciezka';
    else if (e.code === 'Digit3') S.bron = 'rakieta';
    else if (e.code === 'Backspace') reset();
    else if (e.code === 'KeyT') taranuj(300);
    else if (e.code === 'KeyB') ustawTryb(fiz.trybTaranu === 'okret' ? 'bryla' : 'okret');
    else if (e.code === 'KeyV') { S.widok = { plyty: 'szkielet', szkielet: 'oba', oba: 'plyty' }[S.widok]; ustawWidok(); }
    else if (e.code === 'KeyC') kam.ustawTryb(kam.tryb === 'gra' ? 'swobodna' : 'gra');
    else if (e.code === 'KeyG') kam.dopasuj(1500);
    else if (e.code === 'KeyH') document.body.classList.toggle('czysto');
    else if (e.code === 'Space') S.pauza = !S.pauza;
    odswiezPanel();
  });
  window.addEventListener('keyup', (e) => { S.klawisze.delete(e.code); if (e.code === 'Space') e.preventDefault(); });
  window.addEventListener('blur', () => S.klawisze.clear());
  window.addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); kam.ustawOkno(innerWidth, innerHeight); });

  // ------------------------------------------------------------------------------------------------ rozgrzewka
  kurtyna('kompilacja shaderów…');
  const tR0 = performance.now();
  kam.aktualizuj(0);
  // wszystko widoczne na czas kompilacji: płyty wszystkich okrętów, linie obu wariantów, taran, iskry
  const ukryte = [];
  for (const ob of obrazy) {
    if (!ob.partie.grupa.visible) { ukryte.push(ob.partie.grupa); ob.partie.grupa.visible = true; }
    for (const L of ob.linie.values()) for (const o of [L.siatka, L.siatkaNad]) { if (!o.visible) { ukryte.push(o); o.visible = true; } }
    ob.klatka(1, 'plyty', fiz.czas);
    const ok = ob.okret;
    { const B = ob.brylyDla(ok); B.podepnijTeksture(); B.ustawWezly(ok.X); B.ustawStan(ok.zerw); if (!B.siatka.visible) { ukryte.push(B.siatka); B.siatka.visible = true; } }
    for (const L of ob.linie.values()) L.aktualizuj(ok.X, new Uint8Array(L.sz.a.length), new Float32Array(L.sz.a.length), true);
  }
  if (!taranObraz.grupa.visible) { ukryte.push(taranObraz.grupa); taranObraz.grupa.visible = true; }
  dyszeObraz.doRozgrzewki(); ukryte.push(dyszeObraz.siatka, dyszeObraz.tuleje);
  scena.scena.updateMatrixWorld(true);
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  {
    const poprz = renderer.getRenderTarget();
    try { renderer.setRenderTarget(scenePass.renderTarget); await compileAsyncNaCelu(renderer, scena.scena, kam.kamera); }
    finally { renderer.setRenderTarget(poprz); }
  }
  renderer.setAnimationLoop(bezpiecznaKlatka);
  await czekajKlatek(KLATKI_POD_KURTYNA);
  for (const o of ukryte) o.visible = false;
  podepnijWszystkie();
  ustawWidok();
  await czekajKlatek(2);
  S.czasy.rozgrzewkaMs = Math.round(performance.now() - tR0);
  odswiezPanel();

  // ------------------------------------------------------------------------------------------------ hak narzędzi
  const sr = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  const kw = (a, q) => { if (!a.length) return 0; const b = Float64Array.from(a).sort(); return b[Math.min(b.length - 1, Math.floor(q * (b.length - 1)))]; };
  const opisOkretu = (ok) => {
    const b0 = ok.model.bodies[0];
    return { model: ok.d.klucz, czesci: zdalna ? ok.zdalne?.czesci ?? 1 : ok.model.czesci().length, aktywne: zdalna ? ok.zdalne?.aktywne ?? null : ok.model.aktywne(), belkiZerwane: ok.zerwLicz,
      predkosc: [b0.vel.x, b0.vel.y, b0.vel.z].map((v) => +v.toFixed(2)), obrot: [b0.angVel.x, b0.angVel.y, b0.angVel.z].map((v) => +(v * 180 / Math.PI).toFixed(3)),
      pozycja: [b0.pos.x, b0.pos.y].map((v) => +v.toFixed(1)), plyty: { wLocie: ok.stan.wolne.length, ...ok.stan.licz },
      dzialajacy: ok.dzialajacy, wrakPowod: ok.wrakPowod, ster: { ...ok.ster }, ugiecie: +ok.drgania.amplituda().toFixed(3) };
  };
  const ok_sz = (ob) => ob.okret.sz;
  Object.assign(hak, {
    stats() {
      const T = fiz.taran, st = fiz.stat;
      const c = opisOkretu(fiz.cel);
      return {
        bledy: S.bledy.slice(), uwagi: S.uwagi.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(),
        dysze: { ...dyszeObraz.stat }, naprawa: obrazy.map((ob) => ob.partie.naprawa), wysokosc: fiz.gracz ? +(fiz.gracz.model.bodies[0].pos.z - (fiz.zStartu ?? 0)).toFixed(1) : null,
        pominieteRysunki: S.pominieteRysunki, dane: S.dane, czasy: S.czasy,
        klatka: { rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, fps: Math.round(S.fps), ms: +S.msKlatkiSr.toFixed(3), numer: S.klatki },
        fizyka: {
          czas: +fiz.czas.toFixed(3), stezenia: fiz.stezenia, siatka: fiz.siatka, szkielet: fiz.szkielet, szkieletOkretow: fiz.okrety.map((o) => o.d.szkielet || 'pelny'), zgniot: fiz.trybZgniotu, masy: fiz.masy, sprezystosc: !!fiz.sprezystosc, wezly: fiz.okrety.map((o) => o.sz.n), belki: fiz.okrety.map((o) => o.sz.a.length), tryb: fiz.trybTaranu, krokMs: +st.fizMs.toFixed(3), krokMaxMs: +st.fizMax.toFixed(3),
          silnikMs: +st.silnikMs.toFixed(3), stykMs: +st.stykMs.toFixed(4), plytyMs: +st.plytyMs.toFixed(3), belkiMs: +st.belkiMs.toFixed(3), lotMs: +st.lotMs.toFixed(3),
          ...c, predkoscCelu: c.predkosc,
          gracz: fiz.gracz ? opisOkretu(fiz.gracz) : null, kukly: fiz.kukly.map(opisOkretu),
          ped: (zdalna ? fiz.zdalne?.ped ?? [0, 0, 0] : fiz.ped()).map((v) => Math.round(v)), watek: zdalna ? 'worker' : 'strona', zdalna: zdalna ? { ...zdalna.licz, wyprzedzenie: zdalna.wyprzedzenie, initMs: zdalna.msInit ?? null } : null,
          taran: T.aktywny ? { v: [T.v[0], T.v[1]].map((v) => +v.toFixed(1)), pos: [T.pos[0], T.pos[1]].map((v) => +v.toFixed(1)), ped: T.ped().map((v) => Math.round(v)) } : null,
          ostatniStrzal: S.ostatniStrzal, ostatniTaran: S.ostatniTaran,
          odlamki: { zderzenia: fiz.zderzeniaOdlamkow, ...fiz.bryly.licz, rozbite: fiz.okrety.map((o) => o.stan.licz.rozbite), odbicia: fiz.okrety.map((o) => o.stan.licz.odbiciaOkretow) }
        },
        widok: { tryb: kam.tryb, kat: kam.kat, az: kam.az, zoom: kam.zoom, widok: S.widok },
        belki3D: obrazy.map((ob) => { const B = ob.okret && ob.bryly.get(ob.okret.sz); return B ? { okret: ob.d.klucz, rysowane: B.geo.instanceCount, polowki: B.kol.length,
          trojkaty: B.geo.instanceCount * 12, widocznosc: !!B.wid, belki: ok_sz(ob).a.length, stezenia: ok_sz(ob).stezenia,
          stezeniaRysowane: (() => { const sz = ok_sz(ob); let n = 0; for (let e = 0; e < sz.a.length; e++) if (sz.klasa[e] === 4) n += (B.kol[2 * e] >= 0) + (B.kol[2 * e + 1] >= 0); return n; })(), dopisane: B.licz.dopisane, wysylki: B.licz.wysylkiListy, liczenieMs: B.liczWid ? Math.round(B.liczWid.ms) : null } : null; })
      };
    },
    krok(n = 1) {
      if (zdalna) { wejscieZKlawiszy(); return zdalna.krokiTeraz(n, fiz.wejscie); }
      for (let i = 0; i < n; i++) krokFizyki();
      return fiz.czas;
    },
    auto(v) { S.auto = !!v; S.akumulator = 0; return S.auto; },
    zgniot(t) { fiz.ustawZgniot(t); zdalna?.rozkaz('zgniot', fiz.trybZgniotu); odswiezPanel(); return fiz.trybZgniotu; },
    async reset(o = {}) { if (o.stezenia !== undefined) S.stezenia = !!o.stezenia; if (o.siatka) S.siatka = o.siatka; if (o.masy) S.masy = o.masy; if (o.szkielet) S.szkielet = o.szkielet; if (o.tryb) ustawTryb(o.tryb); await reset(); odswiezPanel(); return true; },
    taran(v, strona) { return taranuj(v, strona === 'lewa' && fiz.kukly.length > 1 ? 'prawa' : strona); },
    tryb(t) { ustawTryb(t); odswiezPanel(); return fiz.trybTaranu; },
    /** Strzał z punktu modelu pierwszej kukły (+X dziób, +Y lewa burta) w kierunku `kier` (model). */
    /** Strzał z punktu modelu okrętu (domyślnie pierwszej kukły; `klucz` — dowolny okręt sceny, także gracz). */
    strzal(bron, punkt, kier, klucz = null) {
      const ok = klucz ? fiz.okrety.find((o) => o.d.klucz === klucz) : fiz.cel;
      if (!ok) return null;
      const l = Math.hypot(kier[0], kier[1], kier[2]) || 1, dd = [kier[0] / l, kier[1] / l, kier[2] / l], com = ok.d.com;
      const a = [punkt[0] - com[0] - dd[0] * 600, punkt[1] - com[1] - dd[1] * 600, punkt[2] - com[2] - dd[2] * 600, dd[0], dd[1], dd[2]];
      if (zdalna) return zdalna.rozkaz('strzelM', bron, ...a, fiz.okrety.indexOf(ok)).then((w) => poStrzale(w, bron));
      return poStrzale(fiz.strzelM(bron, ...a, ok), bron);
    },
    strzalEkran(bron, px, py) { return strzelEkran(bron, px, py); },
    widok(v = {}) {
      if (v.tryb) kam.ustawTryb(v.tryb);
      if (Number.isFinite(v.kat)) kam.katCel = v.kat;
      if (Number.isFinite(v.az)) kam.azCel = v.az;
      if (Number.isFinite(v.zoom)) kam.zoomCel = v.zoom;
      if (v.cel) kam.przesCel.set(v.cel[0], v.cel[1], v.cel[2] || 0);
      if (v.widok) { S.widok = v.widok; ustawWidok(); }
      if (v.odRazu !== false) { kam.kat = kam.katCel; kam.az = kam.azCel; kam.zoom = kam.zoomCel; kam.przes.copy(kam.przesCel); }
      odswiezPanel();
      return { kat: kam.katCel, az: kam.azCel, zoom: kam.zoomCel };
    },
    ustaw(o = {}) {
      if (o.tempo) S.tempo = o.tempo; if (o.pauza !== undefined) S.pauza = !!o.pauza; if (o.bron) S.bron = o.bron;
      if (o.klawisze) { S.klawisze.clear(); for (const k of o.klawisze) S.klawisze.add(k); }
      odswiezPanel(); return true;
    },
    runFrames: async (n = 1) => { await czekajKlatek(n); if (zdalna) await zdalna.cisza(); return true; },
    /** Czas KARTY klatki (`?gpuCzas=1`): n klatek po jednej, znaczniki rozwiązane po każdej; cien — mapa cienia co klatkę. */
    async gpuKlatki(n = 30, o = {}) {
      if (!renderer.backend.trackTimestamp) return { blad: 'bez ?gpuCzas=1 (cecha timestamp-query)' };
      S.cienCoKlatke = !!o.cien;
      await czekajKlatek(2); await renderer.resolveTimestampsAsync('render');
      const ms = [], passy = {};
      for (let i = 0; i < n; i++) {
        await czekajKlatek(1);
        const t = await renderer.resolveTimestampsAsync('render');
        if (Number.isFinite(t) && t > 0) ms.push(t);
        // passy ostatniej klatki (uid = kontekst:f<klatka>) — rozbicie
        const pool = renderer.backend.timestampQueryPool?.render, f = pool?.frames?.at(-1);
        if (pool && f !== undefined) for (const [uid, d] of pool.timestamps) { const m = uid.match(/^(.*):f(\d+)$/); if (m && +m[2] === f) (passy[m[1]] ||= []).push(d); }
        pool?.timestamps?.clear?.();
      }
      S.cienCoKlatke = false;
      ms.sort((a, b) => a - b);
      const medP = Object.fromEntries(Object.entries(passy).map(([k, a]) => { a.sort((x, y) => x - y); return [k, +a[a.length >> 1].toFixed(3)]; }));
      return { n: ms.length, mediana: +ms[ms.length >> 1]?.toFixed(3), min: +ms[0]?.toFixed(3), maks: +ms[ms.length - 1]?.toFixed(3), rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, passy: medP };
    },
    /** Cień płyt w locie: 'wszystkie' (jak dotąd) | 'duze' | 'zadne'. */
    sprezystosc(wl = true) { const r = fiz.ustawSprezystosc(wl); odswiezPanel(); return r; },
    cienLotu(t = 'wszystkie') { CIEN_LOTU.tryb.value = { wszystkie: 0, duze: 1, zadne: 2 }[t] ?? 0; scena.odswiezCien(); odswiezPanel(); return t; },
    /** A/B kosztu: bryły belek wł. / wył. (zwraca trójkąty brył na okręt). */
    brylyBelek(wl = true) {
      BEZ_BRYL.wl = !wl;
      for (const ob of obrazy) for (const B of ob.bryly.values()) B.siatka.visible = false;
      ustawWidok();
      return obrazy.map((ob) => ({ okret: ob.d.klucz, trojkaty: ob.okret ? ob.brylyDla(ob.okret).trojkaty : 0 }));
    },
    pomiarStart(nazwa) { S.pomiar = { nazwa, duze: [], czas0: fiz.czas, t0: performance.now(), kroki: 0, fiz: [], styk: [], plyty: [], silnik: [], klatki: [], kFiz: [], kObraz: [], kRender: [], strzaly: [], sync0: S.pipelineSync }; return true; },
    pomiarKoniec() {
      const p = S.pomiar; S.pomiar = null;
      if (!p) return null;
      const opis = (a) => ({ sr: +sr(a).toFixed(4), p95: +kw(a, 0.95).toFixed(4), maks: +(a.length ? Math.max(...a) : 0).toFixed(4) });
      return { nazwa: p.nazwa, kroki: p.kroki, klatek: p.klatki.length, krokMs: opis(p.fiz), silnikMs: opis(p.silnik), stykMs: opis(p.styk), plytyMs: opis(p.plyty),
        krokiPonad4ms: p.fiz.filter((v) => v > 4).length,
        duze: p.duze, klatkiPonad417: p.klatki.filter((v) => v > 4.17).length, klatkiPonad8: p.klatki.filter((v) => v > 8).length, watek: zdalna ? 'worker' : 'strona',
        czasSwiata: +(fiz.czas - p.czas0).toFixed(3), sekund: +((performance.now() - p.t0) / 1000).toFixed(3),
        klatkaCpuMs: opis(p.klatki), klatkaFizykaMs: opis(p.kFiz), klatkaObrazMs: opis(p.kObraz), klatkaRenderMs: opis(p.kRender),
        strzalMs: opis(p.strzaly), pipelineSyncWTrakcie: S.pipelineSync - p.sync0 };
    },
    /** Rzut punktu modelu pierwszej kukły na piksel (kadry narzędzi). */
    naEkran(p) {
      const com = fiz.cel.d.com;
      const w = fiz.cel.model.zRamy(p[0] - com[0], p[1] - com[1], p[2] - com[2], [0, 0, 0]);
      return kam.naEkran(w[0] - fokus[0], w[1] - fokus[1], w[2] - fokus[2], [0, 0]);
    },
    wnetrze: { renderer, scena, kam, fiz, S, modele, obrazy, zdalna }
  });
  ustawTryb(fiz.trybTaranu);
  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  if (!hak.ready && !hak.error) hak.ready = true;
}

main().catch((e) => { kurtyna('Błąd startu — szczegóły na dole strony.'); zglos(`Start: ${e?.stack || e}`); });
