// NOWA GRA — USZKODZENIA KADŁUBA GRACZA DLA HOLOGRAMU KOKPITU (moduł czysty rdzenia: bez three, DOM i okna).
//
// Gra ma jedną liczbę KADŁUB (zapas nośności — `ocenKadlub` w `wnetrznosci.js`): okręt ginie po utracie ~20% wytrzymałości
// szkieletu albo 2/3 poszycia. Hologram (`src/3d/hologram/`) pokazuje GDZIE: ten sam wzór liczony osobno w siatce stref
// (długość × szerokość kadłuba). Zużycie strefy 1 = tu nośności już nie ma, więc czerwony odcinek znaczy to samo co spadek
// liczby — także wtedy, gdy płyty jeszcze siedzą na miejscu.
//
// HP płyt i belek żyje tylko w rdzeniu (worker), dlatego rdzeń liczy strefy i dosyła w paczce migawki (`migawka.js`) BAJTY
// okrętu gracza: [`STREF` × zużycie strefy 0…255][obiekt modelu × ubytek HP samej płyty 0…255]. Najwyżej raz na `ODSTEP`
// czasu fizyki i tylko po zmianie; po resecie okręt jest nowym obiektem, więc bajty idą od nowa. Reszta danych hologramu
// (oderwane płyty, zerwane belki, odcięte części, rdzeń, silniki, pole) jest w lustrze strony i bez tego.
import { hpBelki } from '../plyty/bronBelki.js';
import { WNETRZNOSCI, obiektWKadlubie } from './wnetrznosci.js';
import { odslonieteRdzenie } from '../walka/czesci.js';

/** Siatka stref: wzdłuż kadłuba × w poprzek (prawa burta, środek, lewa burta — rama M: +Y to lewa). */
export const SIATKA_STREF = Object.freeze({ nx: 9, ny: 3 });
export const STREF = SIATKA_STREF.nx * SIATKA_STREF.ny;
/** [s czasu fizyki] najmniejszy odstęp przeliczeń — hologram i tak dochodzi do nowej wartości płynnie. */
const ODSTEP = 0.08;

const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);
const bajt = (v) => ogr(Math.round(v * 255), 0, 255);

/** Podział kadłuba: numer strefy każdego obiektu i belki (z jego środka w ramie modelu). */
class PodzialStref {
  constructor(d, sz, P0) {
    const { nx, ny } = SIATKA_STREF, ob = d.obrys, M = d.M, m = sz.a.length;
    this.x0 = ob.x0; this.y0 = ob.y0;
    this.dx = (ob.x1 - ob.x0) / nx; this.dy = (ob.y1 - ob.y0) / ny;
    const nr = (x, y) => ogr(Math.floor((y - ob.y0) / this.dy), 0, ny - 1) * nx + ogr(Math.floor((x - ob.x0) / this.dx), 0, nx - 1);
    this.strefaPlyty = new Uint8Array(M.n);
    for (let o = 0; o < M.n; o++) this.strefaPlyty[o] = nr(M.srodek[o * 3], M.srodek[o * 3 + 1]);
    this.strefaBelki = new Uint8Array(m);
    for (let e = 0; e < m; e++) {
      const a = sz.a[e] * 3, b = sz.b[e] * 3;
      this.strefaBelki[e] = nr((P0[a] + P0[b]) * 0.5, (P0[a + 1] + P0[b + 1]) * 0.5);
    }
  }
}

/** Rdzeń: zużycie nośności w strefach z prawdziwego HP belek i płyt okrętu. */
export class StrefyKadluba extends PodzialStref {
  /** ok — okręt sceny (`OkretSzkieletu`) z silnikiem belek (nie lustro strony). */
  constructor(ok) {
    super(ok.d, ok.sz, ok.model.P0);
    const sz = ok.sz, M = ok.stan.M, m = sz.a.length, tw = ok.d.twardosc || 1;
    this.hpBelki = new Float32Array(m);
    this.sumaBelek = new Float64Array(STREF); this.sumaPlyt = new Float64Array(STREF);
    for (let e = 0; e < m; e++) {
      this.hpBelki[e] = sz.niewid && sz.niewid[e] ? 0 : hpBelki(sz, e, tw);
      this.sumaBelek[this.strefaBelki[e]] += this.hpBelki[e];
    }
    for (let o = 0; o < M.n; o++) if (M.typ[o] === 0) this.sumaPlyt[this.strefaPlyty[o]] += ok.stan.hpMax[o];
    this.ubytekBelek = new Float64Array(STREF); this.ubytekPlyt = new Float64Array(STREF);
    this.zuzycie = new Float32Array(STREF);        // 0 — cała, 1 — bez nośności
  }

  /** Zużycie stref z bieżącego stanu okrętu (te same składniki co `ocenKadlub`). */
  przelicz(ok) {
    const { ubytekBelek: B, ubytekPlyt: P, zuzycie: Z } = this, st = ok.stan, M = st.M, hpB = ok.hpBelek, zerw = ok.zerw, a = ok.sz.a;
    const podzielony = ok.model.bodies.length > 1;
    B.fill(0); P.fill(0);
    for (let e = 0; e < this.hpBelki.length; e++) {
      const hp = this.hpBelki[e];
      if (!hp) continue;
      if (zerw[e] || (podzielony && ok.model.indeksCiala(a[e]) !== 0)) B[this.strefaBelki[e]] += hp;
      else if (hpB && Number.isFinite(hpB[e])) B[this.strefaBelki[e]] += Math.max(0, hp - hpB[e]);
    }
    for (let o = 0; o < st.n; o++) {
      if (M.typ[o] !== 0) continue;
      const stracona = st.stan[o] !== 0 || (podzielony && !obiektWKadlubie(ok, o));
      P[this.strefaPlyty[o]] += stracona ? st.hpMax[o] : st.hpMax[o] - st.hp[o];
    }
    for (let s = 0; s < STREF; s++) {
      const b = this.sumaBelek[s] > 0 ? B[s] / this.sumaBelek[s] / WNETRZNOSCI.utrataSzkieletu : 0;
      const p = this.sumaPlyt[s] > 0 ? P[s] / this.sumaPlyt[s] / WNETRZNOSCI.utrataPoszycia : 0;
      Z[s] = Math.min(1, b + p);
    }
    return Z;
  }
}

/** Bieżący stan okrętu → bajty `U.bajty`; true, gdy coś się zmieniło. */
function spakuj(ok, U) {
  const B = U.bajty, Z = U.strefy.przelicz(ok), st = ok.stan, typ = st.M.typ;
  let zm = false;
  for (let s = 0; s < STREF; s++) { const v = bajt(Z[s]); if (B[s] !== v) { B[s] = v; zm = true; } }
  for (let o = 0; o < st.n; o++) {
    const v = typ[o] !== 0 && (!U.podglad || st.stan[o] === 2) ? 0 : st.stan[o] !== 0 ? 255 : bajt(1 - st.hp[o] / st.hpMax[o]);
    if (B[STREF + o] !== v) { B[STREF + o] = v; zm = true; }
  }
  if (U.podglad) { const v = odslonieteRdzenie(ok); if (B[STREF + st.n] !== v) { B[STREF + st.n] = v; zm = true; } }
  return zm;
}

/**
 * Rdzeń: bajty uszkodzeń okrętu gracza do paczki migawki albo null (nic nowego). `pelna` — wyślij niezależnie od zmian.
 * AGENT: stan (podział, ostatnie bajty) siedzi na scenie, nie na okręcie — dodatkowe pole tylko u gracza dałoby okrętom dwa
 * kształty obiektu w gorących pętlach rdzenia.
 */
export function zbierzUszkodzenia(sc, pelna = false) {
  const ok = sc.gracz;
  if (!ok) return null;
  let U = sc._uszkodzenia;
  if (!U || U.ok !== ok) U = sc._uszkodzenia = { ok, strefy: new StrefyKadluba(ok), bajty: new Uint8Array(STREF + ok.stan.n), t: 0, wyslane: false, podglad: false };
  return zbierz(sc, ok, U, pelna);
}

/**
 * Rdzeń: to samo dla okrętu na hologramie celu (`sc.podglad`), z ubytkiem HP także wież, silników i reszty osprzętu, a na końcu bajt
 * `odslonieteRdzenie` — które komory reaktora widać przez rozbite poszycie.
 */
export function zbierzPodglad(sc, ok, pelna = false) {
  let U = sc._podglad;
  if (!U || U.ok !== ok) U = sc._podglad = { ok, strefy: new StrefyKadluba(ok), bajty: new Uint8Array(STREF + ok.stan.n + 1), t: 0, wyslane: false, podglad: true };
  return zbierz(sc, ok, U, pelna);
}

function zbierz(sc, ok, U, pelna) {
  const minelo = sc.czas - U.t;
  if (U.wyslane && !pelna && minelo > 0 && minelo < ODSTEP) return null;
  U.t = sc.czas;
  if (!spakuj(ok, U) && U.wyslane && !pelna) return null;
  U.wyslane = true;
  return U.bajty.slice();                        // kopia: bufor paczki przechodzi na stronę (`transfer`)
}

/** Strona: bajty z rdzenia rozłożone na płyty (wagi) — zużycie w środku płyty płynnie między strefami. */
export class StrefyObrazu extends PodzialStref {
  constructor(d, sz, P0) {
    super(d, sz, P0);
    const { nx, ny } = SIATKA_STREF, M = d.M, maBelki = new Uint8Array(STREF);
    for (let e = 0; e < sz.a.length; e++) if (!(sz.niewid && sz.niewid[e])) maBelki[this.strefaBelki[e]] = 1;
    this.zuzycie = new Float32Array(STREF);
    this.sasiad = new Uint8Array(M.n * 4); this.waga = new Float32Array(M.n * 4);
    const s = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let o = 0; o < M.n; o++) {
      const u = ogr((M.srodek[o * 3] - this.x0) / this.dx - 0.5, 0, nx - 1), v = ogr((M.srodek[o * 3 + 1] - this.y0) / this.dy - 0.5, 0, ny - 1);
      const i = Math.min(nx - 2, Math.floor(u)), j = Math.min(ny - 2, Math.floor(v)), fu = u - i, fv = v - j;
      s[0] = j * nx + i; s[1] = s[0] + 1; s[2] = s[0] + nx; s[3] = s[2] + 1;
      w[0] = (1 - fu) * (1 - fv); w[1] = fu * (1 - fv); w[2] = (1 - fu) * fv; w[3] = fu * fv;
      let suma = 0;
      for (let k = 0; k < 4; k++) { if (!maBelki[s[k]]) w[k] = 0; suma += w[k]; }      // strefa bez kadłuba (za burtą dziobu) nie rozjaśnia
      for (let k = 0; k < 4; k++) { this.sasiad[o * 4 + k] = s[k]; this.waga[o * 4 + k] = suma > 0 ? w[k] / suma : 0; }
    }
  }

  /** Zużycie stref z bajtów migawki (null — okręt cały). */
  wczytaj(bajty) { for (let s = 0; s < STREF; s++) this.zuzycie[s] = bajty ? bajty[s] / 255 : 0; }

  /** Zużycie w miejscu płyty o (dwuliniowo między strefami). */
  wPlycie(o) {
    const k = o * 4, s = this.sasiad, w = this.waga, Z = this.zuzycie;
    return Z[s[k]] * w[k] + Z[s[k + 1]] * w[k + 1] + Z[s[k + 2]] * w[k + 2] + Z[s[k + 3]] * w[k + 3];
  }
}
