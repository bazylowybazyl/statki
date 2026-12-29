// NOWA GRA (krok 3) — STAN MODUŁU WALKI NA STRONIE (czysty: bez three, DOM i okna; test `tests/walkaStrona.test.mjs`).
//
// Tryb (wieże / broń testowa), grupa w ręku, spust, cel wysłany do rdzenia, okręty dodane klawiszem F6. Rozkazy idą
// kanałem `F` (`F.celuj`, `F.ogien` — z najbliższą prośbą o kroki). Cel wysyłany tylko po zmianie (porównanie liczb —
// bez napisów na klatkę); obiekty celu stałe (kanał kopiuje je przy wysyłce).
// RESET świata (rozkaz reset — rdzeń buduje okręty i walkę od nowa): `poResecie` zapomina wysłany cel i dodane okręty, a spust
// i cel wysyła od nowa — inaczej wieże stały, trzymany LPM nie strzelał, a usuwanie ostatnio dodanego (F10) trafiało w cudze id.
// KIEROWANIE OGNIEM (decyzja użytkownika 2026-12-14): grupa dział i bateria — AUTO albo RĘKA (1 / 2 przełączają; domyślnie
// działa AUTO, bateria RĘKA), LPM = spust grup w RĘCE; cele wskazane (tryb namierzania: Ctrl / C + LPM) — lista id
// z kolejnością (namiar T / Tab pierwszy); rakiety (3) — salwa w cele. Logika automatu i salwy — rdzeń (`walka/automat.js`);
// tu tylko stan strony i wysyłka rozkazów po zmianie.
import { GRUPY, NASTAWY_GRY, bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { AUTOMAT } from '../../okrety-szkielet/walka/automat.js';
import { wrogie } from '../../okrety-szkielet/ai/strony.js';

/** Grupy, które mają stan AUTO / RĘKA (rakiety — salwa klawiszem 3). */
export const GRUPY_AUTO = Object.freeze([GRUPY.DZIALA, GRUPY.BATERIA]);
/** Domyślny stan grup (decyzja sesji prowadzącej 12-14: Tempesty same, Yamato z ręki). */
export const AUTO_DOMYSLNIE = Object.freeze({ [GRUPY.DZIALA]: true, [GRUPY.BATERIA]: false });

const KROK_KLUCZA = 2;   // [j.] cel różny o mniej niż tyle — bez nowego rozkazu

export function utworzStanWalki() {
  return {
    tryb: 'wieze', grupa: GRUPY.DZIALA, spust: false, mysz: { x: 0, y: 0, jest: false },
    cel: null, celRecznie: null,
    // ostatnio wysłany cel: rodzaj (0 brak / nic nie wysłano, 1 punkt, 2 okręt, −1 „wysłano brak”), okręt, liczby
    wyslany: { rodzaj: 0, okret: -1, x: NaN, y: NaN, z: NaN },
    celP: { punkt: [0, 0, 0] }, celO: { okret: -1, lokalny: [0, 0, 0] }, celH: { okret: -1, lokalny: [0, 0, 0] },
    // hologram namierzonego celu: chwila wciśnięcia lewego przycisku nad nim [ms] (0 — nie), wskazana część wysłana do rdzenia
    holoOd: 0, menuOd: false, skup: { okret: null, wskazal: -1, rodzaj: 0, nr: 0, x: 0, y: 0, z: 0, od: 0 },
    punkt: { fizyka: [0, 0, 0], scena: [0, 0, 0], okret: null },
    dodane: [], nrKukly: 0, obraz: null, gotowy: false, czasDodania: [], kosztDodania: [],
    klatki: { ost: 0, n: 0, suma: 0, max: 0 },
    // nastawy zasięgu rdzenia (`walka/bronie.js`) — z przełączników w grze
    nastawy: NASTAWY_GRY,
    // kierowanie ogniem: grupy na automacie, cele wskazane (kliknięte), lista do rdzenia (namiar + wskazane), tryb
    // namierzania, ostatnio wysłane (maska, lista), komunikat przy celowniku
    auto: { ...AUTO_DOMYSLNIE }, wskazane: [], cele: { ids: new Int32Array(AUTOMAT.maksWskazanych), n: 0, namiar: -1 },
    namierzanie: false, klawiszeTrybu: new Set(), narzGrupa: null, wyslanaMaska: -1, wyslaneCele: [], salwaNr: 0, komunikat: { txt: '', do: 0, kolor: '' }
  };
}

/** Maska grup na automacie (bit g = grupa g) — tryb broni testowej (F7): automat wyłączony. */
export function maskaAuto(S) {
  if (S.tryb !== 'wieze' || S.narzGrupa) return 0;
  let m = 0;
  for (const g of GRUPY_AUTO) if (S.auto[g]) m |= 1 << g;
  return m;
}
/** Klawisz 1 / 2: grupa AUTO ↔ RĘKA. → nowy stan (true — AUTO). */
export function przelaczAuto(S, grupa) {
  if (!GRUPY_AUTO.includes(grupa)) return null;
  S.auto[grupa] = !S.auto[grupa];
  return S.auto[grupa];
}
/** Maska automatu do rdzenia, gdy się zmieniła (albo `wymus` — po resecie). */
export function wyslijAuto(S, F, id, wymus = false) {
  if (id == null) return false;
  const m = maskaAuto(S);
  if (!wymus && m === S.wyslanaMaska) return false;
  S.wyslanaMaska = m;
  F.autoGrup(id, m);
  return true;
}

/** Tryb namierzania: LPM na okręcie `okretId` — dodaj na koniec listy albo zdejmij (już wskazany). → 'dodany' | 'zdjety' | null. */
export function wskazLubZdejmij(S, okretId) {
  if (okretId == null || okretId < 0) return null;
  const i = S.wskazane.indexOf(okretId);
  if (i >= 0) { S.wskazane.splice(i, 1); return 'zdjety'; }
  if (S.wskazane.length >= AUTOMAT.maksWskazanych) S.wskazane.shift();
  S.wskazane.push(okretId);
  return 'dodany';
}

/**
 * Lista celów do rdzenia (obiekt trwały `S.cele`): namiar T / Tab pierwszy (gdy jest — strona podaje go tylko dla okrętu
 * WROGIEGO), potem wskazane w kolejności, bez powtórzeń. `wazny(id)` — okręt jest i działa (inaczej spada z listy
 * wskazanych: wrak, usunięty); `wZasiegu(id)` — w progu wskazania (inaczej POMIJANY w tej klatce, zostaje na liście).
 * Bez alokacji.
 */
export function zlozCele(S, namiarId, wazny, wZasiegu = () => true) {
  for (let i = S.wskazane.length - 1; i >= 0; i--) if (!wazny(S.wskazane[i])) S.wskazane.splice(i, 1);
  const C = S.cele;
  C.n = 0; C.namiar = namiarId != null && namiarId >= 0 && wazny(namiarId) && wZasiegu(namiarId) ? namiarId : -1;
  if (C.namiar >= 0) C.ids[C.n++] = C.namiar;
  for (let i = 0; i < S.wskazane.length && C.n < C.ids.length; i++) {
    const id = S.wskazane[i];
    if (id !== C.namiar && wZasiegu(id)) C.ids[C.n++] = id;
  }
  return C;
}
/**
 * Namiar T / Tab jako cel automatu i salwy (rozstrzygnięcie 12-14): okręt namiaru `ok` (lustro), jeśli należy do bieżącego
 * świata (`okrety` — po resecie stara encja wskazuje okręt sprzed resetu, a jego id ma już nowy okręt) i jest WROGI
 * graczowi; neutralny / sojusznik — namiar informacyjny (−1). → id albo −1.
 */
export function namiarJakoCel(ok, gracz, okrety) {
  if (!ok || !gracz || okrety.indexOf(ok) < 0) return -1;
  return wrogie(gracz.strona, ok.strona) ? ok.id : -1;
}

/** Lista celów do rdzenia, gdy się zmieniła (kopia — kanał wysyła ją z najbliższym krokiem). */
export function wyslijCele(S, F, id, wymus = false) {
  if (id == null) return false;
  const C = S.cele, W = S.wyslaneCele;
  let rowne = !wymus && W.length === C.n;
  for (let i = 0; rowne && i < C.n; i++) if (W[i] !== C.ids[i]) rowne = false;
  if (rowne) return false;
  W.length = 0;
  for (let i = 0; i < C.n; i++) W.push(C.ids[i]);
  F.celeWskazane(id, W.slice());
  return true;
}

/** Okręt po stronie gracza: hologram go pokaże, ale ognia nie skupi. */
export const swojOkret = (g, ok) => !!g && wrogie(g.strona, 'piraci') && wrogie(ok.strona, 'piraci');

/** Lewy przycisk nad hologramem celu: krócej niż tyle [ms] — klik wskazuje część, dłużej — ogień. */
export const KLIK_HOLOGRAMU_MS = 200;
/** [ms czasu gry, w pauzie stoi] tyle rdzeń ma na przyjęcie skupienia, zanim jego brak w migawce znaczy, że część padła. */
const PRZYJECIE_MS = 600;

/**
 * Skupienie ognia na części z hologramu celu → rdzeń, po zmianie. `H` — { ok (okręt na hologramie), skup: { jest, rodzaj, nr, p } } albo null,
 * `g` — okręt gracza (lustro), `teraz` [ms czasu gry]. Zmiana celu, zdjęcie wskazania i strata części kończą skupienie. Okręt, który nie jest wrogiem,
 * wchodzi przy tym na listę wskazanych, bo automat bije tylko w nią, i schodzi z niej razem ze skupieniem.
 * → 'nowe' | 'koniec' | 'padla' (rdzeń zgłosił, że części już nie ma) | null.
 */
export function pilnujSkupienia(S, F, g, H, teraz) {
  const K = S.skup, q = H?.skup, ok = g && q?.jest ? H.ok : null;
  const zdejmij = () => { if (K.wskazal >= 0) { const i = S.wskazane.indexOf(K.wskazal); if (i >= 0) S.wskazane.splice(i, 1); } K.wskazal = -1; K.okret = null; };
  if (!ok) {
    if (!K.okret) return null;
    zdejmij(); if (g) F.skupienie(g.id, -1);
    return 'koniec';
  }
  const p = q.p, tak = K.okret === ok && K.rodzaj === q.rodzaj && K.nr === q.nr && K.x === p[0] && K.y === p[1] && K.z === p[2];
  if (tak) {
    if (teraz - K.od < PRZYJECIE_MS || (g.walka?.skupCel ?? ok.id) === ok.id) return null;
    q.jest = false; zdejmij();
    return 'padla';
  }
  if (K.okret !== ok) zdejmij();
  K.okret = ok; K.rodzaj = q.rodzaj; K.nr = q.nr; K.x = p[0]; K.y = p[1]; K.z = p[2]; K.od = teraz;
  if (!wrogie(g.strona, ok.strona) && !S.wskazane.includes(ok.id)) { wskazLubZdejmij(S, ok.id); K.wskazal = ok.id; }
  F.skupienie(g.id, ok.id, q.rodzaj, q.nr, p);
  return 'nowe';
}

/** Komunikat po salwie rakiet (wynik rdzenia z migawki: cele −1 blokada, 0 brak, wyrzutnie). → tekst albo ''. */
export function komunikatSalwy(cele, wyrz) {
  if (cele === -2) return 'RAKIETY: BRAK SPRAWNYCH WYRZUTNI';
  if (cele === -3) return 'RAKIETY: BRAK AMUNICJI ALBO ENERGII';
  if (cele < 0) return 'RAKIETY ZABLOKOWANE (SKOK)';
  if (cele === 0) return 'RAKIETY: BRAK CELÓW W ZASIĘGU';
  if (wyrz === 0) return 'RAKIETY: PRZEŁADOWANIE';
  return `SALWA: ${wyrz} ${wyrz === 1 ? 'WYRZUTNIA' : wyrz < 5 ? 'WYRZUTNIE' : 'WYRZUTNI'} → ${cele} ${cele === 1 ? 'CEL' : 'CELE'}`;
}

/**
 * Spust do rdzenia: wszystkie grupy puszczone, potem — przy trzymanym LPM w trybie wież — wszystkie grupy w RĘCE (działa
 * i bateria nie na automacie; rakiety idą salwą klawiszem 3, nie spustem).
 */
export function wyslijOgien(S, F, id) {
  if (id == null) return;
  F.ogien(id, 0, false);
  if (S.tryb !== 'wieze' || !S.spust) return;
  // narzędzia (`__gra.walka.ustaw({ grupa })`): jedna grupa w ręku jak przed kierowaniem ogniem — automat wył.
  if (S.narzGrupa) { F.ogien(id, S.narzGrupa, true); return; }
  for (const g of GRUPY_AUTO) if (!S.auto[g]) F.ogien(id, g, true);
}

const zaokr = (v) => Math.round(v / KROK_KLUCZA);

/** Cel do rdzenia, gdy zmienił się o ≥ KROK_KLUCZA j. albo zmienił rodzaj / okręt. cel: null | celP | celO. Zwraca true, gdy wysłano. */
export function celuj(S, F, id, cel) {
  if (id == null) return false;
  const W = S.wyslany;
  const rodzaj = !cel ? -1 : cel.okret != null && cel.okret >= 0 && cel.lokalny ? 2 : 1;
  const v = rodzaj === 2 ? cel.lokalny : rodzaj === 1 ? cel.punkt : null;
  const okret = rodzaj === 2 ? cel.okret : -1;
  if (W.rodzaj === rodzaj && W.okret === okret && (rodzaj === -1 || (zaokr(v[0]) === W.x && zaokr(v[1]) === W.y && zaokr(v[2]) === W.z))) return false;
  W.rodzaj = rodzaj; W.okret = okret;
  if (v) { W.x = zaokr(v[0]); W.y = zaokr(v[1]); W.z = zaokr(v[2]); }
  S.cel = cel;
  F.celuj(id, cel);
  return true;
}

/** Po resecie świata w rdzeniu: zapomnij wysłany cel i dodane okręty, wyślij spust i cel od nowa. */
export function poResecie(S, F, id) {
  S.wyslany.rodzaj = 0; S.wyslany.okret = -1; S.wyslany.x = S.wyslany.y = S.wyslany.z = NaN;
  S.dodane.length = 0; S.nrKukly = 0;
  // cel na okręcie sprzed resetu (inne obiekty, te same id kukieł) — wysyłany od nowa przy najbliższej klatce
  if (S.celRecznie) celuj(S, F, id, S.celRecznie);
  wyslijOgien(S, F, id);
  // automat i cele od nowa (nowa `Walka` w rdzeniu — wszystko ręcznie); wskazane sprzed resetu to inne okręty
  S.wskazane.length = 0; S.cele.n = 0; S.cele.namiar = -1; S.skup.okret = null; S.skup.wskazal = -1; S.holoOd = 0;
  wyslijAuto(S, F, id, true); wyslijCele(S, F, id, true);
}

/**
 * Wieża wyznaczająca zasięg grupy (indeks albo −1 — grupa bez wież): najmniejszy zasięg PO mnożniku wśród broni ŻYWYCH
 * wież grupy („w zasięgu” = cała salwa doleci), bez żywych — wśród wszystkich. `wieze` — `wiezeModelu(d)`, `zyje` — tablica
 * żywotności (`ok.walka.zyje`) albo null (wszystkie żywe), `lot(B)` — lot broni po nastawach sceny (`fiz.walka.lot`).
 * Jedno źródło dla pól grupy `bron`, `zasieg`, `predkosc`, `czasLotu`. Czyste, bez alokacji.
 */
export function wiezaZasieguGrupy(wieze, zyje, grupa, lot) {
  let iz = -1, zz = Infinity, iw = -1, zw = Infinity;
  for (let i = 0; i < wieze.length; i++) {
    const w = wieze[i];
    if (w.grupa !== grupa) continue;
    const l = lot(bronOkretu(w.bron));
    if (!l) continue;
    if (l.zasieg < zw) { zw = l.zasieg; iw = i; }
    if ((!zyje || zyje[i]) && l.zasieg < zz) { zz = l.zasieg; iz = i; }
  }
  return iz >= 0 ? iz : iw;
}

/** Zasięg grupy [j. świata] po mnożniku (`wiezaZasieguGrupy`); 0 — grupa bez wież. */
export function zasiegGrupy(wieze, zyje, grupa, lot) {
  const i = wiezaZasieguGrupy(wieze, zyje, grupa, lot);
  return i >= 0 ? Math.round(lot(bronOkretu(wieze[i].bron)).zasieg) : 0;
}
