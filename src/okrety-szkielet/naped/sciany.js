// ============================================================
// ŚCIANY RINGU DLA AUTOMATU NAPĘDU (moduł czysty rdzenia). Skok i hipercruise prowadzą okręt jako ducha, więc nic go wtedy nie zatrzyma, ale gracz
// ma dostać stery w wolnym miejscu i nie może rozbić się podczas obrotu, który robi za niego autopilot. Automat (`automat.js`) pyta tutaj, a
// odpowiada to samo pole ścian, z którym okręt się zderza (`ring/pozy.js`). Wpięcie tworzy ten obiekt tylko wtedy, gdy ściany są w scenie.
//
// Punkty jak w stanie automatu: układ fizyki, `z` od płaszczyzny gry sceny. Kierunek `D` { x, y, z } jest jednostkowy.
// ============================================================
import { poza } from '../ring/pozy.js';

export const SCIANY_NAPEDU = Object.freeze({
  luz: 40,               // [m] między kadłubem a ścianą przy obrocie, w drodze i na końcu lotu
  kurs: 60000,           // [m] tak daleko przed dziobem kurs ma być wolny, żeby ruszyć skokiem albo hipercruise'em bez celu
  przed: 700,            // [m] hipercruise staje co najmniej tyle przed ścianą, ponad drogę hamowania
  krok: 400,             // [m] co tyle szuka się wolnego końca lotu
  szuka: 90000,          // [m] i najdalej tyle: ring ma w poprzek 38 km
  ruch: Object.freeze({ bok: 1300, od: -1450, doo: -480 }),     // [m] tędy w kanale lecą statki: okręt obraca się nad nimi
  granica: 950,          // [m] tak daleko od płaszczyzny gry autopilot odsuwa okręt
  dz: Object.freeze([0, 200, 400, 600, 850, 1100, 1400, 1700, -250, -500]), ku: Object.freeze([0, .4, .7, 1])
});

export class ScianyNapedu {
  constructor(sc) { this.sc = sc; this.Z = new Float64Array(12); this.c = null; }
  get ring() { return this.sc.ring; }
  _z0() { return this.sc.zStartu ?? 0; }

  /** Dzisiejsza poza okrętu gracza → `Z`; false, gdy nie ma kadłuba. */
  _poza() { const g = this.sc.gracz, P = this.sc.ring.pozy; this.c = P.cialo(g); if (this.c === null) return false; P.dzisiaj(g, this.Z); return true; }
  /** Okręt stoi przy ringu: ściana może być bliżej niż jego długość. */
  blisko() { const b = this.sc.gracz.model.bodies[0]; return this.sc.ring._wPasie(b.pos, b.radius + 400); }

  /** Metry od okrętu do ściany na kursie `D` w obecnym ustawieniu kadłuba, najdalej `doo`; Infinity — wolno. */
  naKursie(D, doo) { return this._poza() ? this.sc.ring.pozy.droga(this.sc.gracz, this.c, this.Z, D.x, D.y, D.z, 0, doo, SCIANY_NAPEDU.luz) : Infinity; }

  /** Okręt jest teraz w ścianie: przelatuje przez nią jako duch. */
  wScianie() { return this._poza() && this.sc.ring.pozy.przeswit(this.sc.gracz, this.c, this.Z, 0) < 0; }

  /** Czy okręt oddany w punkcie (x, y, z) dziobem w stronę `D` ma przed sobą `dl` metrów wolnej drogi. */
  koniecWolny(x, y, z, D, dl) { return !this._poza() || this._koniec(x, y, z, D, dl); }
  _koniec(x, y, z, D, dl) {
    const Z = this.Z, P = this.sc.ring.pozy, L = SCIANY_NAPEDU.luz; Z[0] = x; Z[1] = y; Z[2] = z + this._z0(); poza(Z, Math.atan2(D.y, D.x), Math.asin(Math.max(-1, Math.min(1, D.z))));
    return P.przeswit(this.sc.gracz, this.c, Z, L) >= L && P.droga(this.sc.gracz, this.c, Z, D.x, D.y, D.z, 0, dl, SCIANY_NAPEDU.luz) === Infinity;
  }
  /** Najbliższe `od` miejsce na prostej z (s.x, s.y, s.z) w stronę `D`, w którym można oddać stery; `znak` −1 — szuka wstecz. → metry od `s`, Infinity — nie ma. */
  wolnyKoniec(s, D, od, dl, znak = 1, doo = SCIANY_NAPEDU.szuka) {
    if (!this._poza()) return od;
    for (let t = 0; t <= doo; t += SCIANY_NAPEDU.krok) { const u = od + znak * t; if (this._koniec(s.x + D.x * u, s.y + D.y * u, s.z + D.z * u, D, dl)) return u; }
    return Infinity;
  }

  /** Miejsce z dala od statków, które lecą kanałem: wielki okręt, który się tam obraca, zbiera je burtą. */
  _spokojnie(x, y, z) {
    if (!this.sc.ruchRingu) return true; const G = this.sc.ring, R = SCIANY_NAPEDU.ruch, dx = x - G.x, dy = y - G.y, ob = this.sc.gracz.d.obrys, hz = (ob.z1 - ob.z0) / 2;
    return Math.abs(Math.sqrt(dx * dx + dy * dy) - G.r) > R.bok || z - hz > R.doo || z + hz < R.od;
  }
  _obrot(kurs, kat) {
    const g = this.sc.gracz, R = g.model.D._refreshRot(g.model.bodies[0]), k0 = Math.atan2(R[3], R[0]), kat0 = Math.asin(Math.max(-1, Math.min(1, R[6]))); let d = kurs - k0; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    return this.sc.ring.pozy.obrot(g, this.c, this.Z, k0, d, kat0, kat, SCIANY_NAPEDU.luz);
  }
  /** Czy okręt może się tu, gdzie stoi, obrócić do kursu i pochylenia, nie zahaczając o ścianę ani o statki. */
  obrotWolny(kurs, kat) { return !this._poza() || (this._spokojnie(this.Z[0], this.Z[1], this.Z[2]) && this._obrot(kurs, kat)); }

  /**
   * Najbliższe miejsce, w którym da się obrócić i do którego kadłub doleci po prostej bez obrotu: nad i pod sobą oraz ku osi kanału.
   * → { x, y, z } jak w stanie automatu albo null.
   */
  miejsceObrotu(kurs, kat) {
    if (!this._poza()) return null; const G = this.sc.ring, S = SCIANY_NAPEDU, Z = this.Z, x0 = Z[0], y0 = Z[1], z0 = Z[2], zS = this._z0(), dx = x0 - G.x, dy = y0 - G.y, R = Math.sqrt(dx * dx + dy * dy) || 1, bok = R - G.r, L = [];
    for (const dz of S.dz) for (const k of S.ku) {
      if (k > 0 && Math.abs(bok) > 1600) continue; const z = Math.max(zS - S.granica, Math.min(zS + S.granica, z0 + dz)), b = bok * k;
      if (Math.abs(z - z0) + Math.abs(b) > 1) L.push({ b, z, d: Math.sqrt(b * b + (z - z0) ** 2) });
    }
    L.sort((a, b) => a.d - b.d);
    for (const q of L) {
      const ex = -q.b * dx / R / q.d, ey = -q.b * dy / R / q.d, ez = (q.z - z0) / q.d, x = x0 + ex * q.d, y = y0 + ey * q.d; if (!this._spokojnie(x, y, q.z)) continue;
      Z[0] = x; Z[1] = y; Z[2] = q.z; if (!this._obrot(kurs, kat)) continue;
      Z[0] = x0; Z[1] = y0; Z[2] = z0; if (G.pozy.droga(this.sc.gracz, this.c, Z, ex, ey, ez, 0, q.d, S.luz * .5) === Infinity) return { x, y, z: q.z - zS };
    }
    return null;
  }
}
