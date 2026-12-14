// NOWA GRA (krok 3) — STAN MODUŁU WALKI NA STRONIE (czysty: bez three, DOM i okna; test `tests/walkaStrona.test.mjs`).
//
// Tryb (wieże / broń testowa), grupa w ręku, spust, cel wysłany do rdzenia, okręty dodane klawiszem F6. Rozkazy idą
// kanałem `F` (`F.celuj`, `F.ogien` — z najbliższą prośbą o kroki). Cel wysyłany tylko po zmianie (porównanie liczb —
// bez napisów na klatkę); obiekty celu stałe (kanał kopiuje je przy wysyłce).
// RESET świata (rozkaz reset — rdzeń buduje okręty i walkę od nowa): `poResecie` zapomina wysłany cel i dodane okręty, a spust
// i cel wysyła od nowa — inaczej wieże stały, trzymany LPM nie strzelał, a usuwanie ostatnio dodanego (F10) trafiało w cudze id.
import { GRUPY, NASTAWY_GRY, bronOkretu } from '../../okrety-szkielet/walka/bronie.js';

const KROK_KLUCZA = 2;   // [j.] cel różny o mniej niż tyle — bez nowego rozkazu

export function utworzStanWalki() {
  return {
    tryb: 'wieze', grupa: GRUPY.DZIALA, spust: false, mysz: { x: 0, y: 0, jest: false },
    cel: null, celRecznie: null,
    // ostatnio wysłany cel: rodzaj (0 brak / nic nie wysłano, 1 punkt, 2 okręt, −1 „wysłano brak”), okręt, liczby
    wyslany: { rodzaj: 0, okret: -1, x: NaN, y: NaN, z: NaN },
    celP: { punkt: [0, 0, 0] }, celO: { okret: -1, lokalny: [0, 0, 0] },
    punkt: { fizyka: [0, 0, 0], scena: [0, 0, 0], okret: null },
    dodane: [], nrKukly: 0, obraz: null, gotowy: false, czasDodania: [], kosztDodania: [],
    klatki: { ost: 0, n: 0, suma: 0, max: 0 },
    // nastawy zasięgu rdzenia (`walka/bronie.js`) — z przełączników w grze
    nastawy: NASTAWY_GRY
  };
}

/** Spust do rdzenia: wszystkie grupy puszczone, potem grupa w ręku, jeśli LPM trzymany (tryb wież). */
export function wyslijOgien(S, F, id) {
  if (id == null) return;
  F.ogien(id, 0, false);
  if (S.tryb === 'wieze' && S.spust) F.ogien(id, S.grupa, true);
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
