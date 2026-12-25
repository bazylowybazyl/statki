// ============================================================
// STRAŻ PROWADZENIA (moduł czysty): dok R01 i stacja kolei prowadzą okręt po osiach (wzdłuż, w bok, w górę, trzy kąty), każdą do swojego celu.
// Okręt prowadzony nie zderza się ze ścianami, więc zanim oś ruszy, straż pyta pole (`pozy.js`), czy kadłub zmieści się na całej drodze, na której zdąży
// się rozpędzić i wyhamować. Oś, która weszłaby w ścianę, hamuje i czeka, a pozostałe jadą: okręt najpierw odlatuje znad muru, a dopiero potem schodzi w dół
// i skręca. Dzięki temu w żadnej chwili nie ma go w bryle i rezygnacja zawsze oddaje stery w wolnym miejscu.
//
// Osie idą w kolejności ważności: wcześniejsza ma pierwszeństwo, a następna liczy się z miejsca, w które ta wcześniejsza zdąży wjechać.
//
// OBJAZD. Między dźwigami portu i pod szyną kolei takie ruszanie „co się da” potrafi utknąć. Okręt staje wtedy i straż szuka drogi po kolei: prosto w górę albo
// w dół na inną wysokość, stamtąd wzdłuż i w bok na miejsce zbiórki (przed bramą, przed jarzmami), z obrotem przed tym lotem albo po nim, i tam na wysokość celu. Każdy odcinek rusza jedną oś, więc okręt leci
// dokładnie tam, gdzie pole powiedziało „wolno”. Kto wjechał w kieszeń bez wyjścia, wraca po własnym śladzie do miejsca, z którego zaczął, i szuka jeszcze raz stamtąd.
// ============================================================
import { dojedz } from '../naped/kolejkaToru.js';
import { macierzToru, punktNaTorze } from '../naped/torPrzechyl.js';

/** `luz` [m] do ściany w drodze, `ciasno` — tyle wystarczy na objeździe, gdy szerszej drogi nie ma; `daleko` [m] — większego prześwitu nie mierzy dokładnie; `co` [m] — odstęp miejsc w śladzie; `zapas` [m] i `kat` [rad] ponad drogę hamowania, `czas` [s] zwłoki; `staje` — po tylu sekundach bez ruchu szuka objazdu, najwyżej `objazdow` razy; `poz` — tyle pytań o kadłub w kroku szukania. */
export const STRAZ = Object.freeze({ luz: 30, ciasno: 12, daleko: 150, co: 20, zapas: 14, kat: 0.03, czas: 0.35, staje: 0.8, objazdow: 3, poz: 50,
  /** wysokości objazdu [m] od miejsca, w którym okręt utknął, od najbliższej */
  pietra: Object.freeze([0, 260, -260, 520, -520, 800, -800, 1100, -1100, 1500, -1500, 2000, 2600, 3200]) });
const S = STRAZ, OSI = 6, ODCINKOW = 6, SLAD = 64;

export class StrazScian {
  constructor() {
    this.Z = new Float64Array(12); this.p = [0, 0, 0]; this.cel = { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 };
    this.prob = {}; this.sama = {}; this.miedzy = {}; this.pozniej = {};
    // objazd: 0 — nie trwa, 1 — szuka, 2 — leci, 3 — wraca po śladzie; `T` — miejsca po kolei (po sześć osi), zaczyna się od dzisiejszego; `slad` — skąd okręt przyjechał, co `co` metrów
    this.T = new Float64Array(OSI * (ODCINKOW + 1)); this.objazd = 0; this.nrObj = 0; this.kand = 0; this.odc = 0; this.luzObj = 0; this.slad = new Float64Array(OSI * SLAD);
    this.od();
  }
  /** Nowe prowadzenie. */
  od() { this.stoi = 0; this.czekaja = 0; this.dno = null; this.wolne = -1; this.nr = 0; this.objazd = 0; this.nrObj = 0; this.ileSladu = 0; this.cofniety = false; }

  /** Prześwit kadłuba, gdy początek modelu stoi w pozie z `naCel(p, cel)`. */
  _przeswit(sc, c, p, naCel, dosc) {
    const g = sc.gracz, q = this.cel, Z = this.Z, com = g.d.com, sh = g.model.ramaM.sh; naCel(p, q); const o = punktNaTorze(q, com[0] - sh[0], com[1] - sh[1], com[2] - sh[2], this.p), R = macierzToru(q);
    Z[0] = q.x + o[0]; Z[1] = q.y + o[1]; Z[2] = q.z + o[2]; for (let i = 0; i < 9; i++) Z[3 + i] = R[i];
    return sc.ring.pozy.przeswit(g, c, Z, dosc);
  }

  /**
   * Czy kadłub przejdzie prostą od miejsca `od` do `doo` (wszystkie osie naraz) z prześwitem co najmniej `L`. Prześwit zmienia się najwyżej o tyle metrów, o ile
   * przesunie się okręt, więc między próbkami oddalonymi o `w + L − 14` nie spada poniżej 7 m: jarzmo węższe niż droga hamowania też się nie prześlizgnie.
   */
  _wolna(sc, c, od, doo, osie, naCel, L, teraz, r) {
    const q = this.miedzy; let D = 0; for (const [x, , , , , , kat] of osie) { const e = Math.abs(doo[x] - od[x]); D += kat ? e * r : e; }
    if (D < 0.5) return true;
    for (let s = Math.max(6, teraz + L - 14); ;) {
      const u = D > s ? s / D : 1; for (const [x] of osie) q[x] = od[x] + (doo[x] - od[x]) * u;
      const w = this._przeswit(sc, c, q, naCel, Math.min(S.daleko, Math.max(L, D - s + 14 - L) + 1)); if (w < L) return false; if (u === 1) return true; s += Math.max(6, w + L - 14);
    }
  }

  /** Które osie mogą teraz jechać: bity w `this.wolne`. */
  _ocen(sc, c, p, osie, naCel, r) {
    let droga = S.luz; this.wolne = -1;
    for (const [, v, , , a, , kat] of osie) { const u = Math.abs(p[v]), d = u * u / (2 * a) + u * S.czas; droga += kat ? d * r : d + S.zapas; }
    const teraz = this._przeswit(sc, c, p, naCel, droga < 390 ? droga : S.daleko); if (teraz >= droga) return;      // daleko od ścian wszystkie osie jadą bez dalszych pytań
    // Przy samej ścianie okręt może się ruszać, byle nie bliżej niej niż na początku; raz zdobyty luz zostaje. Kto przy hamowaniu kilku osi naraz podjechał bliżej, może tylko odjeżdżać.
    this.dno = Math.min(S.luz, Math.max(this.dno ?? teraz, teraz)); const P = this.prob, A = this.sama, L = Math.min(this.dno - 1, teraz); let inne = 0;
    // `P` — gdzie okręt na pewno się znajdzie: każda oś ma rozpęd, którego nie zgasi od razu, choćby od teraz tylko hamowała
    for (const [x, v, , , a, , kat] of osie) { A[x] = p[x]; const e = p[v] * Math.abs(p[v]) / (2 * a); P[x] = p[x] + e; inne += Math.abs(e) * (kat ? r : 1); }
    for (let i = 0; i < osie.length; i++) {
      const [x, v, cel, , a, blisko, kat] = osie[i]; if (!(Math.abs(cel - p[x]) > blisko)) continue;
      // dokąd oś dojedzie, zanim wyhamuje (lecąca od celu najpierw tylko hamuje)
      const zn = Math.sign(cel - p[x]), u = p[v] * zn, d = Math.min(Math.abs(cel - p[x]), u * u / (2 * a) + u * S.czas + (kat ? S.kat : S.zapas)), hamuje = P[x], moje = Math.abs(hamuje - p[x]) * (kat ? r : 1);
      if (u >= 0) P[x] = p[x] + zn * d;
      // Trzy drogi, bo osie hamują różnie długo: ta oś sama, wszystkie razem i ta oś na końcu, gdy pozostałe już dojechały. Okręt nie może ściąć rogu.
      A[x] = P[x]; let jedz = this._wolna(sc, c, p, A, osie, naCel, L, teraz, r); A[x] = p[x];
      if (jedz && inne - moje > 1) {
        jedz = this._wolna(sc, c, p, P, osie, naCel, L, teraz, r);
        if (jedz) { const B = this.pozniej; for (const [y] of osie) B[y] = P[y]; B[x] = p[x]; const w = this._przeswit(sc, c, B, naCel, S.daleko); jedz = w >= L && this._wolna(sc, c, B, P, osie, naCel, L, w, r); }
      }
      if (jedz) inne += Math.abs(P[x] - p[x]) * (kat ? r : 1) - moje; else { this.wolne &= ~(1 << i); P[x] = hamuje; }
    }
  }

  /** Szukanie objazdu po kawałku, okręt stoi. `Q` — miejsce zbiórki na pierwszych trzech osiach. → false, gdy żadna droga nie jest wolna. */
  _szukaj(sc, c, p, osie, naCel, r, Q) {
    const T = this.T, A = this.sama, B = this.pozniej, licz = sc.ring.pozy.licz, koniec = licz.poz + S.poz;
    if (this.kand < 0) { this.kand = 0; this.odc = 0; this.luzObj = Math.max(4, Math.min(S.luz, this._przeswit(sc, c, p, naCel, S.luz + 1) - 1)); for (let i = 0; i < OSI; i++) T[i] = p[osie[i][0]]; }
    while (licz.poz < koniec) {
      const pietro = this.kand >> 2; if (pietro >= S.pietra.length) { if (this.luzObj <= S.ciasno) return false; this.kand = 0; this.luzObj = S.ciasno; continue; }
      if (this.odc === 0) {      // miejsca tej próby: inna wysokość, obrót tutaj albo dopiero na zbiórce, najpierw wzdłuż albo najpierw w bok, na końcu wysokość celu
        const z = T[2] + S.pietra[pietro], a = this.kand & 1, b = 1 - a, obrot = this.kand & 2 ? 2 : 5;
        for (let k = 1; k <= ODCINKOW; k++) { const o = k * OSI; for (let i = 3; i < OSI; i++) T[o + i] = k >= obrot ? 0 : T[i]; T[o + a] = k >= 3 ? Q[a] : T[a]; T[o + b] = k >= 4 ? Q[b] : T[b]; T[o + 2] = k === ODCINKOW ? Q[2] : z; }
      }
      const k = this.odc * OSI; for (let i = 0; i < OSI; i++) { const x = osie[i][0]; A[x] = T[k + i]; B[x] = T[k + OSI + i]; }
      if (this._wolna(sc, c, A, B, osie, naCel, this.luzObj, this.luzObj, r)) { if (++this.odc === ODCINKOW) { this.objazd = 2; this.odc = 0; return true; } }
      else { this.kand = this.odc === 0 ? (pietro + 1) * 4 : this.kand + 1; this.odc = 0; }
    }
    return true;
  }

  /** Zapisuje miejsce, przez które okręt przejechał. */
  _zapisz(p, osie, r) {
    const n = this.ileSladu, W = this.slad; if (n === SLAD) return;
    let d = n ? 0 : S.co; for (let i = 0; i < OSI && n; i++) { const [x, , , , , , kat] = osie[i]; d += Math.abs(p[x] - W[(n - 1) * OSI + i]) * (kat ? r : 1); }
    if (d >= S.co) { for (let i = 0; i < OSI; i++) W[n * OSI + i] = p[osie[i][0]]; this.ileSladu++; }
  }

  /**
   * Krok wszystkich osi. `osie` — [oś, prędkość, cel, najszybciej, przyspieszenie, siada z odległości, kąt]: jak argumenty `dojedz`, trzy drogi i trzy kąty; `p` — miejsce i
   * prędkości, `naCel(p, wy)` — ich poza w świecie, `Q` — miejsce zbiórki na trzech pierwszych osiach, skąd do celu jest już prosto. Ściany ogląda co czwarty krok (średnio 0,1–0,2 ms na krok).
   * → false, gdy okręt utknął i nie ma też objazdu.
   */
  krok(sc, p, osie, naCel, dt, Q) {
    const r = sc.gracz.model.bodies[0].radius, T = this.T; let ruch = 0, czekaja = 0, jest = true;
    if (this.nr++ % 4 === 0) {
      const c = sc.ring ? sc.ring.pozy.cialo(sc.gracz) : null;
      if (c === null) { this.wolne = -1; this.objazd = 0; } else if (this.objazd === 0) { this._zapisz(p, osie, r); this._ocen(sc, c, p, osie, naCel, r); }
      else if (this.objazd === 1 && !this._szukaj(sc, c, p, osie, naCel, r, Q)) { if (this.cofniety || this.ileSladu < 2) jest = false; else { this.objazd = 3; this.odc = this.ileSladu - 1; this.cofniety = true; } }
    }
    const wraca = this.objazd === 3, leci = this.objazd === 2 || wraca, W = wraca ? this.slad : T, k = (wraca ? this.odc : this.odc + 1) * OSI, wPrzelocie = wraca && this.odc > 0; let naMiejscu = true, zostalo = 0;
    for (let i = 0; i < osie.length; i++) {
      const [x, v, cel, vM, a, blisko, kat] = osie[i];
      if (leci) { dojedz(p, x, v, W[k + i], vM, a, dt, blisko); const e = Math.abs(p[x] - W[k + i]) * (kat ? r : 1); zostalo += e; if (e > 2 || Math.abs(p[v]) * (kat ? r : 1) > 6) naMiejscu = false; }
      else if (this.objazd === 0 && this.wolne >> i & 1) dojedz(p, x, v, cel, vM, a, dt, blisko);
      else { czekaja++; p[v] -= Math.sign(p[v]) * Math.min(Math.abs(p[v]), a * dt); p[x] += p[v] * dt; }
      ruch += Math.abs(p[v]) * (kat ? r : 1);
    }
    if (wraca) { if (wPrzelocie ? zostalo < 0.6 * S.co : naMiejscu) { if (--this.odc < 0) { this.objazd = 1; this.kand = -1; } } }
    else if (leci && naMiejscu && ++this.odc === ODCINKOW) { this.objazd = 0; this.dno = null; this.nr = 0; }
    this.czekaja = czekaja; this.stoi = this.objazd === 0 && czekaja && ruch < 2 ? this.stoi + dt : 0;
    if (this.stoi > S.staje) { if (this.nrObj++ >= S.objazdow) return false; this.objazd = 1; this.kand = -1; this.stoi = 0; }
    return jest;
  }
}
