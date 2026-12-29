// ============================================================
// NOWA GRA — STAN PASA WALKI (moduł czysty: bez three, DOM i okna): dane gry → obiekt, który rysuje `pas.js`.
//
// Jeden obiekt trwały (`utworzStanPasa`), wypełniany ~30 razy na sekundę (`wypelnijStanPasa`) z: encji gracza (`encje.js`),
// napędu (`stanNapedu`), walki (`walka.grupy()`, superbronie, bomby), hangaru i skanera. Napisy powstają tylko przy zmianie
// wartości, więc rytm pasa nie zaśmieca pamięci.
//
// BROŃ 1–8: 1–3 to grupy wież (działa, bateria, rakiety), 4 i 8 — superbronie (tylko na okrętach, które je mają), 5–7 — bomby.
// Miejsce bez broni zostaje pustym ogniwem taśmy: klawisz znaczy zawsze to samo.
// ============================================================
import { PION } from '../../okrety-szkielet/lot.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { POWER_ON, powerSequenceProgress, powerStateOf } from '../../game/shipPower.js';
import { ENGINE_IGNITION, ENGINE_OFF, ENGINE_RUNNING, ENGINE_SHUTDOWN, engineStateOf } from '../../game/engineIgnition.js';
import { fizykaNaGre, kursNawigacyjny } from '../uklad.js';
import { naTekst } from './liczby.js';

/** v_max w zwykłym locie [m/s] (podziałka prędkości; `KAMERA_GRY.maxSpeed`). */
export const V_MAX_LOTU = 700;

/** Stan napędu po adapterze (obiekt trwały). */
export const utworzStanNapedu = () => ({ jest: false, tryb: 'bojowy', warpState: 'idle', vMax: V_MAX_LOTU, zimna: false, cel: null, _cel: { x: 0, y: 0, label: '' }, _g: [0, 0] });

/**
 * Migawka napędu (`naped.stan()`; null — brak modułu) → `out`. Kształt migawki: `src/okrety-szkielet/naped/automat.js`, `migawka()`
 * (`{ tryb: 'bojowy' | 'warp' | 'hiper', warp: { state, charge, chargeTime, speed, cruise }, hiper: { speed, vmax, vcap }, podroz: { cel } }`).
 * `u` — układ (`ctx.u`): punkt celu podróży z układu fizyki na układ gry (radar).
 */
export function stanNapedu(st, u, out = utworzStanNapedu()) {
  out.jest = !!st; out.tryb = 'bojowy'; out.warpState = 'idle'; out.vMax = V_MAX_LOTU; out.zimna = false; out.cel = null;
  if (!st) return out;
  const tryb = st.tryb === 'warp' || st.tryb === 'hiper' ? st.tryb : 'bojowy', w = st.warp, h = st.hiper;
  out.tryb = tryb; out.warpState = w && typeof w === 'object' && typeof w.state === 'string' ? w.state : 'idle';
  if (tryb === 'hiper' && h) out.vMax = Math.max(Number(h.vmax) || 0, Number(h.vcap) || 0, Number(h.speed) || 0) || V_MAX_LOTU;
  else if (tryb === 'warp' && w) out.vMax = Math.max(Number(w.cruise) || 0, Number(w.speed) || 0) || V_MAX_LOTU;
  // broń gracza jest zablokowana w rdzeniu w ładowaniu skoku, w skoku i w hipercruise — celownik „zimny”
  out.zimna = tryb !== 'bojowy' || out.warpState === 'charging';
  const c = st.podroz?.cel;
  if (c && Number.isFinite(c.x) && Number.isFinite(c.y) && u) {
    fizykaNaGre(u, c.x, c.y, out._g); out._cel.x = out._g[0]; out._cel.y = out._g[1];
    if (out._cel.label !== c.nazwa) out._cel.label = c.nazwa || '';
    out.cel = out._cel;
  }
  return out;
}

/** Klawisze broni w kolejności taśmy. */
export const KLAWISZE_BRONI = Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8']);
const GRUPA_KLAWISZA = Object.freeze([1, 2, 3]);
const NAZWA_GRUPY = Object.freeze({ 1: 'Działa', 2: 'Bateria główna', 3: 'Rakiety' });
/** Bomby stoją na taśmie od piątego miejsca (klawisze 5, 6, 7). */
const PIERWSZA_BOMBA = 4;

/** Systemy na prawym krańcu pasa: klawisz, nazwa, akcja gry (`AKCJE_GRY`). */
export const SYSTEMY_PASA = Object.freeze([
  { k: 'X', nazwa: 'Skan', id: 'skan', akcja: 'interfejs.skan' },
  { k: 'Z', nazwa: 'Myśliwce', id: 'mysliwce', akcja: 'mysliwce.z' },
  { k: 'V', nazwa: 'Tarcze', id: 'tarcze', akcja: 'tarcze.postawa' },
  { k: 'O', nazwa: 'Hipercruise', id: 'hiper', akcja: 'naped.hiper' },
  { k: '9', nazwa: 'Warp', id: 'warp', akcja: 'naped.warp' },
  { k: 'M', nazwa: 'Mapa', id: 'mapa', akcja: 'mapa.otworz' },
  { k: 'G', nazwa: 'Wezwania', id: 'wezwania', akcja: 'wezwania.otworz' }
]);
/** Akcja gry pod klawiszem broni. */
export const AKCJA_BRONI = Object.freeze(['bron.lekka', 'bron.ciezka', 'bron.rakieta', 'walka.hexlance', 'bomba.atom', 'bomba.plazma', 'bomba.supernova', 'walka.gungnir']);

const nowaBron = (i) => ({
  k: KLAWISZE_BRONI[i], klucz: `bron:${i + 1}`, jest: false, nazwa: '', krotko: '', tryb: 'celownik', napis: '', zywe: 0, wszystkie: 0, licznik: '',
  gotowosc: 1, laduje: 0, cykl: 1, sekundy: '', zasieg: NaN, wRece: false, martwa: false, brak: '', koszt: 0, _sn: -1, _salwa: '', _bron: undefined, _n: -1, _s: -1, _nap: ''
});

export function utworzStanPasa() {
  return {
    czas: 0,
    /** Osiem miejsc taśmy: rekord broni albo null (pusto). */
    bronie: new Array(8).fill(null), _bronie: Array.from({ length: 8 }, (_, i) => nowaBron(i)),
    /** Broń, którą strzela lewy przycisk (celownik): lista trwała i jej największy zasięg [j.]. */
    wRece: [], zasiegReki: NaN,
    /** Akumulator okrętu 0…1 (NaN — okręt nie ma broni na energię albo gra jej nie liczy), napis i czy jakaś broń czeka na energię. */
    energia: NaN, energiaTxt: '', maloEnergii: false,
    tryb: 'Lot bojowy', zniszczony: false, miejsce: '', uwaga: false, uwagi: [],
    predkosc: '0', jednostka: 'm/s', predkoscUlamek: 0, hamuje: false, wysNazwa: 'Wysokość', wys: '0 m', pion: '0 m/s', kurs: '0°',
    tarcza: 1, tarczaMax: 1, tarczaPct: '100%', tarczaHp: '', kadlub: 1, kadlubPct: '100%', pd: '', pdUbytek: false,
    ile: ['0', '0', '0'], zasiegRadaru: '', komunikaty: [], podroz: '', podrozUlamek: 0,
    systemy: Object.fromEntries(SYSTEMY_PASA.map((s) => [s.id, { wl: false, postep: 1, napis: '' }])),
    /** Zmienia się, gdy inne miejsca taśmy są puste (nowy okręt) — pas układa się od nowa. */
    uklad: '',
    /** Otwarte wezwania: z pasa zostaje wieżyczka z radarem. */
    samaWieza: false,
    _c: { v: NaN, vj: '', wys: NaN, pion: NaN, kurs: NaN, tar: NaN, hp: NaN, kad: NaN, pd: -1, ile: [-1, -1, -1], zas: NaN, uw: '', en: -1 }
  };
}

const PCT = Array.from({ length: 101 }, (_, i) => `${i}%`);
export const procentTekst = (v) => PCT[Math.max(0, Math.min(100, Math.round(v * 100)))];
const napisTrybu = (b) => (b.tryb === 'auto' ? 'AUTO' : b.tryb === 'reka' ? 'RĘKA' : b.tryb === 'salwa' ? 'SALWA' : 'GOTOWA');

/** Pola wspólne każdej broni: liczba luf, sekundy przeładowania, napis stanu. `s` — sekundy do gotowości, `wrak` — okręt zniszczony, nic już nie strzela. */
function domknij(b, zywe, wszystkie, s, cykl, wrak) {
  b.martwa = wrak || (!zywe && wszystkie > 0); if (b.martwa) { b.gotowosc = 0; b.wRece = false; s = 0; if (wrak) zywe = 0; }
  b.jest = true; b.zywe = zywe; b.wszystkie = wszystkie; b.laduje = s; b.cykl = cykl;
  const n = zywe * 1000 + wszystkie; if (n !== b._n) { b._n = n; b.licznik = wszystkie ? `${zywe}/${wszystkie}` : ''; }
  // przy broni, która ładuje się krócej niż 1,5 s, sekundy tylko by migały
  const q = s > 1.5 || (s > 0 && cykl > 2 && b.tryb !== 'auto' && b.tryb !== 'reka') ? Math.ceil(s) : 0;
  if (q !== b._s) { b._s = q; b.sekundy = q ? String(q) : ''; }
  b.napis = b.martwa ? 'BRAK' : napisTrybu(b);
}

/** Broń sprawna, ale bez zapasu: 'moc' — akumulator nie starcza na strzał (kafel pokazuje, ile z niego już jest), 'puste' — wyrzutnie bez rakiet. */
function zapas(b, brak, Z) {
  b.brak = b.martwa ? '' : brak; if (!b.brak) return;
  b.napis = brak === 'puste' ? 'PUSTE' : 'BRAK MOCY'; b.gotowosc = brak === 'puste' ? 0 : Math.min(0.99, Z.energia / Math.max(1, b.koszt));
}

/** Nazwa broni na celownik: bez rodzaju („Hydra Launcher” → „Hydra”) i bez rangi („Bateria Główna Klasy YAMATO” → „Yamato”). */
export const krotkaNazwa = (n) => n.replace(/ (Autocannon|Cannon|Launcher|Turret).*$/i, '').replace(/^Bateria Główna Klasy (.)(.*)$/i, (_, a, r) => a + r.toLowerCase());

const slowoSalwy = (n) => (n === 1 ? 'salwa' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'salwy' : 'salw');
/** `Z` — energia i amunicja okrętu (`walka/zasoby.js`) albo null, gdy gra ich nie liczy. */
function grupaWiez(b, g, okret, wrak, Z) {
  if (b._bron !== g.bron || b._okret !== okret) {
    b._bron = g.bron; b._okret = okret;
    const B = g.bron ? bronOkretu(g.bron) : null;
    b._cykl = B ? B.przeladowanie : 1; b.koszt = B?.energia || 0; b.krotko = B ? krotkaNazwa(B.nazwa) : ''; b.nazwa = NAZWA_GRUPY[g.grupa];
  }
  b.tryb = g.grupa === 3 ? 'salwa' : g.auto ? 'auto' : 'reka'; b.wRece = !!g.wRece; b.zasieg = g.zasieg > 0 ? g.zasieg : NaN;
  const s = g.zywe > 0 ? g.przeladowanieS : 0, cykl = Math.max(b._cykl, s);
  // działa strzelają na przemian: pasek pokazuje, ile luf jest gotowych, a wolna broń — ile zostało do salwy
  const cel = !g.zywe ? 0 : cykl < 2 ? g.gotowe / g.zywe : g.gotowe === g.zywe ? 1 : 1 - s / cykl;
  b.gotowosc = cykl < 2 ? b.gotowosc + (cel - b.gotowosc) * 0.35 : cel;
  if (b.gotowosc > 0.97 && cel === 1) b.gotowosc = 1;
  domknij(b, g.zywe, g.wieze, s, cykl, wrak);
  // pełne salwy całej grupy, nie pojedynczych wyrzutni: tyle razy można jeszcze nacisnąć klawisz
  const salwy = Z && g.salwyMaks > 0 ? Math.ceil(g.salwy / Math.max(1, g.zywe)) : -1;
  zapas(b, salwy === 0 ? 'puste' : Z && g.brakEnergii ? 'moc' : '', Z);
  // sprawne wyrzutnie widać po kreskach, więc przy rakietach z limitem obok nich stoi liczba salw, także w trakcie przeładowania
  if (salwy >= 0) { if (salwy !== b._sn) { b._sn = salwy; b._salwa = `${salwy} ${slowoSalwy(salwy)}`; } b.licznik = b._salwa; } else if (b._sn >= 0) b._sn = b._n = -1;
}

/** Superbroń albo bomba: { nazwa, sekundy (do gotowości), cykl, zasieg, wybrana, koszt [MJ] }. */
function pojedyncza(b, r, wrak, Z) {
  b.nazwa = b.krotko = r.nazwa; b.tryb = 'celownik'; b.wRece = !!r.wybrana; b.zasieg = r.zasieg;
  b.gotowosc = r.sekundy > 0 ? Math.max(0, 1 - r.sekundy / r.cykl) : 1;
  domknij(b, 1, 0, r.sekundy, r.cykl, wrak); b.koszt = r.koszt || 0;
  zapas(b, Z && r.sekundy <= 0 && b.koszt > Z.energia ? 'moc' : '', Z);
}

/**
 * we = { gracz (encja interfejsu), okret (okręt lustra), grupy (`walka.grupy()`), obrona (`walka.obrona()`), superbron ({ czwarta, osma — wpisy `pojedyncza`, celuje — wybrana, czeka na lewy przycisk }),
 *   bomby (trzy wpisy albo null), zasoby (energia i amunicja okrętu z lustra albo null — gra ich nie liczy), naped (`stanNapedu`), napedStan (migawka automatu), atmosfera, miejsce, dopalacz, stabilizacja, powrot,
 *   kamera, cele (liczba wskazanych), namierzanie, postawa (tarcze w postawie bojowej), maszyny (napis hangaru albo ''), skan (0…1 postęp fali, −1 — nie ma), mapa, wezwania (ekran otwarty) }.
 */
export function wypelnijStanPasa(st, we) {
  const g = we.gracz, c = st._c, ok = we.okret, N = we.naped, A = we.atmosfera, wrak = st.zniszczony = !!g?.zniszczony, Z = we.zasoby || null;
  // ---- broń
  let uklad = '', bierze = !!Z && Z.rezerwa > 0; st.maloEnergii = false;      // rezerwa: lasery obrony punktowej
  st.wRece.length = 0; st.zasiegReki = NaN;
  for (let i = 0; i < 8; i++) {
    const b = st._bronie[i]; b.jest = false; b.wRece = false;
    if (i < 3) { const q = grupa(we.grupy, GRUPA_KLAWISZA[i]); if (q && q.wieze > 0) grupaWiez(b, q, ok, wrak, Z); } else {
      const r = i === 3 ? we.superbron?.czwarta : i === 7 ? we.superbron?.osma : we.bomby?.[i - PIERWSZA_BOMBA];
      if (r) pojedyncza(b, r, wrak, Z);
    }
    if (b.jest) { if (Z && b.koszt > 0) bierze = true; if (b.brak === 'moc') st.maloEnergii = true; }
    st.bronie[i] = b.jest ? b : null; uklad += b.jest ? '1' : '0';
    // wybrana superbroń przejmuje lewy przycisk: wieże w ręce wtedy nie strzelają
    if (i < 3 && we.superbron?.celuje) b.wRece = false;
    if (b.jest && b.wRece) { st.wRece.push(b); if (b.zasieg > 0 && !(st.zasiegReki >= b.zasieg)) st.zasiegReki = b.zasieg; }
  }
  st.uklad = uklad;
  st.energia = bierze && !wrak && Z.maks > 0 ? Math.max(0, Math.min(1, Z.energia / Z.maks)) : NaN;
  if (st.energia >= 0) { const q = Math.round(st.energia * 100); if (q !== c.en) { c.en = q; st.energiaTxt = `Energia ${PCT[q]}`; } }

  // ---- lot
  const hiper = we.napedStan?.hiper?.reczny3D ? we.napedStan.hiper : null;
  const vx = A?.vx ?? g?.vx ?? 0, vy = A?.vy ?? g?.vy ?? 0, vz = A?.vz ?? g?.vz ?? 0;
  const v = hiper?.speed ?? A?.predkosc ?? Math.sqrt(vx * vx + vy * vy + vz * vz), duza = v >= 20000, vq = duza ? Math.round(v / 1000) : Math.round(v);
  if (vq !== c.v || duza !== c.duza) { c.v = vq; c.duza = duza; st.predkosc = naTekst(vq); st.jednostka = duza ? 'km/s' : 'm/s'; }
  st.predkoscUlamek = Math.min(1, v / Math.max(1, N ? N.vMax : V_MAX_LOTU));
  // bez planety pod okrętem wysokość liczy się od płaszczyzny ringu i orbit (dawne wejścia bez pola: od poziomu walki)
  const nadPlaneta = Number.isFinite(hiper?.h);
  st.wysNazwa = A || nadPlaneta ? 'Wysokość' : 'Od poziomu ringu';
  const w = Math.round(nadPlaneta ? hiper.h : A?.gaz ? A.h : A?.nad ?? we.nadRingiem ?? g?.wys ?? 0), daleko = Math.abs(w) >= 100000, wq = daleko ? Math.round(w / 1000) : w;
  if (wq !== c.wys || daleko !== c.daleko) { c.wys = wq; c.daleko = daleko; st.wys = `${naTekst(wq)} ${daleko ? 'km' : 'm'}`; }
  // obok długiej wysokości („−4 771 km”) pion traci jednostkę, bo zachodziłby na kurs
  const p = Math.round(nadPlaneta ? hiper.vPion : vz), ciasno = st.wys.length > 7, km = !!hiper && Math.abs(p) >= 10000;
  if (p !== c.pion || ciasno !== c.ciasno || km !== c.pionKm) {
    c.pion = p; c.ciasno = ciasno; c.pionKm = km;
    const q = naTekst(Math.abs(km ? Math.round(p / 1000) : p));
    st.pion = `${p > 0 ? '+' : p < 0 ? '−' : ''}${q}${km ? ' km/s' : ciasno && q.length > 3 ? '' : ' m/s'}`;
  }
  st.pionUlamek = Math.min(1, Math.abs(p) / PION.maks);
  const k = Math.round(kursNawigacyjny(A?.kurs ?? g?.kurs ?? 0)) % 360; if (k !== c.kurs) { c.kurs = k; st.kurs = `${k}°`; }
  tryb(st, we, N, g);

  // ---- okręt
  const tMax = g?.tarczaMax || 0, tar = tMax > 0 ? Math.max(0, Math.min(1, (g.tarcza || 0) / tMax)) : 0, kad = g ? Math.max(0, Math.min(1, (g.hp || 0) / Math.max(1, g.maxHp || 100))) : 0;
  st.tarcza = tar; st.tarczaMax = tMax; st.kadlub = g?.zniszczony ? 0 : kad; 
  const tq = Math.round(tar * 100), kq = Math.round(st.kadlub * 100), hp = Math.round((g?.tarcza || 0) / 10) * 10;
  if (tq !== c.tar) { c.tar = tq; st.tarczaPct = PCT[tq]; }
  if (kq !== c.kad) { c.kad = kq; st.kadlubPct = PCT[kq]; }
  if (hp !== c.hp) { c.hp = hp; st.tarczaHp = naTekst(hp); }
  const O = we.obrona, pd = O && O.wieze ? O.zywe * 10000 + O.wieze * 10 + (O.aktywna ? 1 : 0) : -1;
  if (pd !== c.pd) { c.pd = pd; st.pd = pd < 0 ? '' : O.aktywna ? `${O.zywe}/${O.wieze}` : 'wyłączona'; st.pdUbytek = pd >= 0 && (!O.aktywna || O.zywe < O.wieze); }

  // ---- systemy
  const y = st.systemy, S = we.napedStan;
  y.skan.wl = we.skan >= 0; y.skan.postep = we.skan >= 0 ? we.skan : 1;
  y.mysliwce.wl = !!we.maszyny; y.mysliwce.napis = we.maszyny || '';
  y.tarcze.wl = !!we.postawa;
  y.hiper.wl = N?.tryb === 'hiper';
  y.warp.wl = N?.tryb === 'warp' || N?.warpState === 'charging'; y.warp.postep = N?.warpState === 'charging' ? postepLadowania(S?.warp) : 1;
  y.mapa.wl = !!we.mapa; y.wezwania.wl = st.samaWieza = !!we.wezwania;
  return st;
}

const grupa = (G, nr) => { if (G) for (let i = 0; i < G.length; i++) if (G[i].grupa === nr) return G[i]; return null; };
const postepLadowania = (w) => (w && w.chargeTime > 0 ? Math.max(0, Math.min(1, w.charge / w.chargeTime)) : 1);

/** Jednym słowem, co okręt robi, i lista rzeczy, które wymagają uwagi. */
function tryb(st, we, N, g) {
  const moc = powerStateOf(g), sil = engineStateOf(g);
  st.hamuje = !!we.hamulec;
  st.tryb = g?.zniszczony ? 'Okręt zniszczony' : moc !== POWER_ON ? 'Bez zasilania' : N?.warpState === 'charging' ? 'Ładowanie warpa' : N?.tryb === 'warp' ? 'Warp' : N?.tryb === 'hiper' ? 'Hipercruise'
    : we.powrot ? 'Powrót na poziom ringu' : we.dopalacz && sil === ENGINE_RUNNING ? 'Dopalacz' : 'Lot bojowy';
  st.miejsce = we.miejsce || '';
  const U = st.uwagi; U.length = 0;
  if (!g) return;
  if (g.zniszczony) { U.push('F9 — okręty od nowa'); return; }
  if (moc !== POWER_ON) U.push(moc === 0 ? 'Zasilanie wyłączone, włącz: −' : `${moc === 1 ? 'Rozruch' : 'Gaszenie'} zasilania ${procentTekst(powerSequenceProgress(g) || 0)}`);
  else if (sil !== ENGINE_RUNNING) U.push(sil === ENGINE_OFF ? 'Silniki wyłączone, włącz: 0' : sil === ENGINE_IGNITION ? 'Zapłon silników' : sil === ENGINE_SHUTDOWN ? 'Gaszenie silników' : '');
  if (we.limitV) U.push(we.limitV === 300 ? 'STOCZNIA 300 m/s' : `STOCZNIA ${we.limitV} m/s`);
  const rd = Math.round((g.rdzen ?? 1) * 100); if (rd < 100) U.push(`Rdzeń ${PCT[Math.max(0, rd)]}`);
  if (g.silniki > 0 && g.silnikiZywe < g.silniki) U.push(`Silniki ${g.silnikiZywe}/${g.silniki}`);
  if (g.czesci > 1) U.push(`Okręt w ${g.czesci} częściach`);
  if (we.stabilizacja === false) U.push('Stabilizacja wyłączona, włącz: L');
  if (we.kamera === 'wolna') U.push('Kamera wolna, powrót: Alt'); else if (we.kamera === 'dowodzenie') U.push('Widok skośny, powrót: Alt');
  if (we.namierzanie) U.push(`Wskazujesz cele: ${we.cele}`); else if (we.cele > 1) U.push(`Wskazane cele: ${we.cele}`);
}

/** Liczby na listwie wieżyczki: okręty każdej strony na radarze i zasięg. */
export function listwaRadaru(st, wrog, swoj, neutralny, zasieg, orientacja) {
  const c = st._c.ile;
  if (c[0] !== wrog) { c[0] = wrog; st.ile[0] = String(wrog); }
  if (c[1] !== swoj) { c[1] = swoj; st.ile[1] = String(swoj); }
  if (c[2] !== neutralny) { c[2] = neutralny; st.ile[2] = String(neutralny); }
  const k = zasieg * 10 + orientacja.length; if (st._c.zas !== k || st._c.ori !== orientacja) { st._c.zas = k; st._c.ori = orientacja; st.zasiegRadaru = `${orientacja ? `${orientacja}, ` : ''}zasięg ${Math.round(zasieg / 1000)} km`; }
}

/** Komunikat automatu napędu słowami gracza: „TRAVEL TO: Mars” → „Podróż: Mars”, „WARP: skok kursem 40 tys. j.” → „Warp: skok kursem 40 km”. */
export const komunikatNapedu = (t) => t.replace(/^TRAVEL TO:/, 'Podróż:').replace(/^WARP:/, 'Warp:').replace(/^HIPERCRUISE:/, 'Hipercruise:').replace(/ tys\. j\./g, ' km');

/** Komunikat nad taśmą: te same słowa odświeżają wpis zamiast dokładać drugi. ton: 'zle' | 'dobre' | ''. */
export function dodajKomunikat(st, txt, ton = '', czas = 5) {
  const L = st.komunikaty, i = L.findIndex((q) => q.txt === txt);
  const q = i >= 0 ? L.splice(i, 1)[0] : { txt, ton: '', do: 0 };
  q.ton = ton; q.do = st.czas + czas; L.unshift(q);
  if (L.length > 6) L.length = 6;
}
export function wygasKomunikaty(st) { const L = st.komunikaty; for (let i = L.length - 1; i >= 0; i--) if (L[i].do <= st.czas) L.splice(i, 1); }
