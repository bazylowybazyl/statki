// ============================================================
// NOWA GRA — PARA I DYM Z ROZDARĆ (strona, reguła `smuga-wyrw`): uszkodzony okręt w powietrzu planety ciągnie smugę z dziur w kadłubie.
// Rozdarcia przychodzą ze zdarzeń rdzenia (WYRWA, OTWOR, STANOWISKO, SILNIK, PEKNIECIE), brzeg dziury z lustra płyt (które odpadły, a które
// się trzymają — `src/3d/smugaWyrw/zrodla.js`), obraz liczy karta (`smuga3D.js`). W próżni nic nie leci, a dym się nie wypala: okręt podziurawiony
// w kosmosie zaczyna dymić dopiero w atmosferze. Upust „Gaz” i dekompresja jachtu działają obok bez zmian.
// Obraz nie zmienia wyniku gry. Czas — obraz fizyki (pauza stoi), losowość `fxRandom`, bez alokacji w klatce.
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { DepthTexture } from 'three/webgpu';
import { compileAsyncNaCelu } from '../../3d/rozgrzewka.js';
import { fxRandom } from '../../3d/fx/fxRandom.js';
import { OKRETOW, Smuga3D } from '../../3d/smugaWyrw/smuga3D.js';
import { DYSZ, ZRODLA, brzegDziury, ilePowietrza, moceDymu, moceParzy } from '../../3d/smugaWyrw/zrodla.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { TYP_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { gestoscOdczuwalna, powietrzeCiala } from '../../game/planeta21/powietrzeCial.js';
import { KRES, gestoscPowietrza } from '../../game/planeta21/uklad.js';

/** TYMCZASOWY (2026-12-27): czeka na ocenę użytkownika, potem wpis znika z panelu. */
export const PRZELACZNIK_SMUGI = Object.freeze({
  id: 'smugaWyrw', nazwa: 'Para i dym z rozdarć', krotko: 'dym z rozdarć', tryb: 'naZywo', domyslna: 'wl',
  opis: 'Podziurawiony okręt w powietrzu planety ciągnie za sobą parę, a potem ciemny dym z dziur w kadłubie. Smuga zostaje w powietrzu, więc w skręcie widać łuk. W próżni jej nie ma.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })])
});

/** Strojenie (hak narzędzi `wnetrznosci.smuga.strojenie`). Prędkości w m/s, promienie w promieniach rozdarcia. */
export const SMUGA = {
  ran: 24, naOkret: 7,
  zywych: 13500,                       // tyle porcji naraz; więcej rozdarć — rzadsze porcje, dłuższe zasłony
  mpx: 150,                             // tyle milionów pikseli porcji (w skali obrazu gry) wolno narysować, dalej działa sito
  para: { v: [90, 270], zycie: [1.6, 3.6], r: [0.42, 5.4], krycie: 0.50, opor: 1.9, wznos: 10 },
  dym: { v: [9, 26], zycie: [5.5, 11.5], r: [0.42, 5.0], krycie: 0.86, opor: 1.5, wznos: 25 },
  wiatr: [13, 5, 6],
  promien: [1.55, 1.36, 1.12], niebo: [0.127, 0.173, 0.248]
};

const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x), gladko = x => { const t = sat(x); return t * t * (3 - 2 * t); };
const los = (a, b) => a + (b - a) * fxRandom.next();
const nowaRana = () => ({ ok: null, t0: 0, r: 0, moc: 1, zapas: 0, zapasMaks: 1, silnik: false, n: 0, oderwane: -1, licz: 0, miejsce: -1, powietrze: 0, ma: false, tP: 0, sterta: 0,
  p: new Float64Array(3), nor: new Float64Array(3), kotwy: new Int32Array(DYSZ), lok: new Float64Array(DYSZ * 3), w: new Float64Array(DYSZ * 3), reszta: new Float32Array(DYSZ), sila: new Float32Array(DYSZ) });

export class SmugaWyrw {
  constructor(ctx) {
    this.ctx = ctx;
    const O = this.obraz = new Smuga3D(ctx.okr3d.kierunekSlonca, ctx.okr3d.grupa, Core3D.composerTarget?.depthTexture ?? new DepthTexture(1, 1));
    Core3D.addPoSwiecie((kamera) => O.rysuj(Core3D.renderer, kamera, Core3D.composerTarget));
    if (Core3D.renderer) Core3D.warmup.run('para i dym z rozdarć', () => O.rozgrzej(Core3D.renderer, Core3D.cameraPersp, Core3D.composerTarget, compileAsyncNaCelu));
    this.rany = Array.from({ length: SMUGA.ran }, nowaRana);
    this.miejsca = Array.from({ length: OKRETOW }, () => ({ ok: null, zyjeDo: -1e9 }));
    this.wl = true; this.ukryta = false; this.czas = null; this.nr = 0; this.rho = null;
    this.stat = { zdarzenia: 0, rany: 0, czynne: 0, porcje: 0, sito: 1, mpx: 0, ms: 0 };
    this._k = { temp: 0, rho: 0, cis: 0, dzwiek: 0 }; this._gora = [0, 0, 1]; this._wiatr = [0, 0, 0]; this._prom = [1, 1, 1]; this._niebo = [0, 0, 0];
    this._q = new Float64Array(3); this._v = new Float64Array(3); this._nw = new Float64Array(3); this._c = new Float64Array(3);
  }

  ustaw(wl) { this.wl = !!wl; if (!this.wl) this.obraz.wyczysc(); }
  poResecie() { for (const w of this.rany) w.ok = null; for (const m of this.miejsca) { m.ok = null; m.zyjeDo = -1e9; } this.obraz.wyczysc(); this.czas = null; }

  /** Zdarzenie wnętrzności (rekord `Z` od `o`) → rozdarcie okrętu `ok`. */
  zdarzenie(ok, Z, o, t) {
    const typ = Z[o];
    let r = Z[o + 8], moc = 1, silnik = false;
    if (typ === TYP_WN.STANOWISKO) r = 1.15 * (r % 1000);
    else if (typ === TYP_WN.SILNIK) { r *= 0.8; moc = 1.25; silnik = true; }
    else if (typ === TYP_WN.OTWOR) { r *= 1.1; moc = 0.45 * Z[o + 12]; }
    else if (typ === TYP_WN.PEKNIECIE) { if (Z[o + 9] ** 2 + Z[o + 10] ** 2 + Z[o + 11] ** 2 > 0.5) return; r = 0.55 * r; moc = 1.2; }
    else if (typ !== TYP_WN.WYRWA) return;
    const m = ok.model, p = m.doRamy(Z[o + 2], Z[o + 3], Z[o + 4], this._c), R = m.ramaM.R, dx = Z[o + 9], dy = Z[o + 10], dz = Z[o + 11];
    let nx = R[0] * dx + R[3] * dy + R[6] * dz, ny = R[1] * dx + R[4] * dy + R[7] * dz, nz = R[2] * dx + R[5] * dy + R[8] * dz, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 0.1) { nx = 0; ny = 0; nz = l = 1; }
    this.stat.zdarzenia++;
    this.dodaj(ok, p[0], p[1], p[2], nx / l, ny / l, nz / l, r, moc, t, silnik);
  }

  /** Rozdarcie w punkcie ramy modelu. Blisko istniejącego — to samo, większe i z nowym wyrzutem. */
  dodaj(ok, x, y, z, nx, ny, nz, r, moc, t, silnik = false) {
    const C = ZRODLA;
    r = Math.min(C.promien[1], Math.max(C.promien[0], r));
    let w = null, wolna = null, slabaOk = null, slaba = null, ile = 0;
    const waga = q => q.zapas / q.zapasMaks * q.r;
    for (const q of this.rany) {
      if (!q.ok) { wolna ??= q; continue; }
      if (!slaba || waga(q) < waga(slaba)) slaba = q;
      if (q.ok !== ok) continue;
      ile++;
      if (!slabaOk || waga(q) < waga(slabaOk)) slabaOk = q;
      if (q.silnik === silnik && (q.p[0] - x) ** 2 + (q.p[1] - y) ** 2 + (q.p[2] - z) ** 2 < (C.scal * (q.r + r)) ** 2) w = q;
    }
    const zapas = C.zapas * moc * (0.55 + 0.45 * r / C.wzorzec);
    if (w) {
      const a = r * r / (r * r + w.r * w.r);      // środek i wielkość z obu dziur
      w.p[0] += (x - w.p[0]) * a; w.p[1] += (y - w.p[1]) * a; w.p[2] += (z - w.p[2]) * a;
      w.r = Math.min(C.promien[1], Math.sqrt(w.r * w.r + 0.5 * r * r)); w.moc = Math.max(w.moc, moc); w.zapasMaks = Math.max(w.zapasMaks, zapas); w.zapas = Math.min(w.zapasMaks, w.zapas + 0.6 * zapas);
    } else {
      w = ile >= SMUGA.naOkret ? slabaOk : wolna || slaba;
      w.ok = ok; w.p[0] = x; w.p[1] = y; w.p[2] = z; w.nor[0] = nx; w.nor[1] = ny; w.nor[2] = nz; w.r = r; w.moc = moc; w.zapas = w.zapasMaks = zapas; w.silnik = silnik; w.reszta.fill(0);
      this.stat.rany++;
    }
    w.t0 = t; w.oderwane = -1; w.ma = false;
    return w;
  }

  _brzeg(w) {
    const ok = w.ok, L = ok.stan.licz, od = L.oderwane + 65536 * L.dopasowania;
    if (w.oderwane === od || w.oderwane >= 0 && ++w.licz < 20) return w.n > 0;
    w.oderwane = od; w.licz = 0;
    const n = brzegDziury(ok.d.M, ok.d.glb.trafienia.aabb, ok.stan.stan, w.p[0], w.p[1], w.p[2], w.nor[0], w.nor[1], w.nor[2], w.r, w.kotwy, w.lok);
    if (n !== w.n) w.ma = false;
    w.n = n;
    // Z jednego miejsca brzegu leci więcej niż z drugiego, zawsze z tego samego.
    for (let k = 0; k < n; k++) w.sila[k] = 0.55 + 0.45 * Math.sin(k * 2.4 + w.r) + 0.35 * Math.sin(k * 5.1 + w.p[0] * 0.07);
    return n > 0;
  }

  /** Miejsce dyszy `k` w ramie obrazu → świat fizyki. */
  _dysza(w, k, rama, sh, out) {
    const P = w.ok.stan.poza, b = w.kotwy[k] * POZA_FLOAT, L = w.lok, x = L[k * 3], y = L[k * 3 + 1], z = L[k * 3 + 2], R = rama.R;
    const mx = P[b] * x + P[b + 1] * y + P[b + 2] * z + P[b + 3] + sh[0], my = P[b + 4] * x + P[b + 5] * y + P[b + 6] * z + P[b + 7] + sh[1], mz = P[b + 8] * x + P[b + 9] * y + P[b + 10] * z + P[b + 11] + sh[2];
    out[0] = rama.pos[0] + R[0] * mx + R[1] * my + R[2] * mz; out[1] = rama.pos[1] + R[3] * mx + R[4] * my + R[5] * mz; out[2] = rama.pos[2] + R[6] * mx + R[7] * my + R[8] * mz;
    return out;
  }

  /** Gęstość powietrza tam, gdzie jest okręt [kg/m³], i pion planety w `_gora`. */
  _powietrze(ok, pos, k) {
    const x = pos[0] + this.ctx.u.X - k.x, y = pos[1] + this.ctx.u.Y + k.y, z = pos[2], r = Math.sqrt(x * x + y * y + z * z), h = r - k.R, g = this._gora;
    g[0] = x / r; g[1] = y / r; g[2] = z / r;
    if (h > KRES || gestoscPowietrza(k) <= 0) return 0;
    const a = this.ctx.fiz.atmosfera;
    if (a?.wGryzie && ok === this.ctx.fiz.gracz) return 0;
    return gestoscOdczuwalna(powietrzeCiala(k, h, this._k).rho);
  }

  _miejsce(ok, t) {
    let wolne = -1;
    for (let i = 0; i < OKRETOW; i++) { const m = this.miejsca[i]; if (m.ok === ok) return i; if (wolne < 0 && (!m.ok || m.zyjeDo < t)) wolne = i; }
    if (wolne >= 0) { this.miejsca[wolne].ok = ok; this.miejsca[wolne].zyjeDo = t; }
    return wolne;
  }

  /** Klatka. `t` — czas obrazu fizyki, `cam` — kamera klatki, `slonce` — kierunek KU Słońcu. */
  klatka(t, cam) {
    const O = this.obraz, fiz = this.ctx.fiz, okr = fiz.okrety, k = this.ctx.lot21?.k;
    const dt = this.czas === null || t < this.czas ? 0 : Math.min(0.12, t - this.czas);
    if (this.czas !== null && t < this.czas - 0.5) this.poResecie();
    this.czas = t; this.nr++;
    let czynne = 0, suma = 0, pierwsza = null;
    if (this.wl && k) for (const w of this.rany) {
      if (!w.ok) continue;
      if (okr.indexOf(w.ok) < 0) { w.ok = null; continue; }
      const rama = this._rama(w.ok);
      w.powietrze = ilePowietrza(this._powietrze(w.ok, rama.pos, k));
      if (w.powietrze <= 0.001) { w.ma = false; w.sterta = 0; continue; }
      const wiek = t - w.t0, para = moceParzy(wiek) * w.powietrze, dym = moceDymu(wiek, w.zapas / w.zapasMaks) * w.powietrze;
      if (dt > 0 && wiek > 0.35) w.zapas -= dt * (0.4 + 0.6 * w.powietrze);
      if (w.zapas <= 0 && para <= 0.001) { w.ok = null; continue; }
      w.sterta = para + dym;
      if (w.sterta < 0.004 || !this._brzeg(w)) { w.sterta = 0; w.ma = false; continue; }
      pierwsza ??= w; czynne++;
      suma += w.n * (para * 2.4 + dym * 8) / Math.max(0.3, para + dym);
    } else if (!k) for (const w of this.rany) w.sterta = 0;
    this.stat.czynne = czynne;
    if (!pierwsza && !(O.pula.zyjeDo > t)) { if (O.siatka.visible) O.klatka(t, true); return; }
    const c = cam?.position, X = this.ctx.u.X, Y = this.ctx.u.Y;
    if (pierwsza) {
      // Początek przy okręcie; pion i światło w miejscu pierwszego czynnego rozdarcia.
      const p = (this._rama(fiz.gracz && this._dymi(fiz.gracz) ? fiz.gracz : pierwsza.ok)).pos;
      this._powietrze(pierwsza.ok, p, k); O.ustawPoczatek(p[0], p[1], p[2], t);
      const rzadko = Math.max(1, suma / ZRODLA.odstep / SMUGA.zywych);
      if (dt > 0) for (const w of this.rany) if (w.ok && w.sterta > 0) this._emituj(w, t, dt, ZRODLA.odstep * rzadko);
    }
    this._okrety(t);
    const g = fiz.gracz, rg = g && this._rama(g).pos;
    if (g) O.ustawGracza(rg[0], rg[1], rg[2], 0.42 * (g.d.obrys.x1 - g.d.obrys.x0)); else O.ustawGracza(0, 0, 0, 0);
    this._swiatlo();
    O.otoczenie(t, this._wiatr, this._gora, this._prom, this._niebo, this._sito(cam, c, X, Y));
    O.klatka(t, this.ukryta);
  }

  _dymi(ok) { for (const w of this.rany) if (w.ok === ok && w.sterta > 0) return true; return false; }
  _rama(ok) { const ob = this.ctx.okr3d.obrazOkretu(ok); return ob && ob.okret === ok ? ob.rama : ok.model.ramaM; }

  _okrety(t) {
    for (let i = 0; i < OKRETOW; i++) {
      const m = this.miejsca[i];
      if (!m.ok) continue;
      if (m.zyjeDo < t || this.ctx.fiz.okrety.indexOf(m.ok) < 0) { m.ok = null; this.obraz.zwolnijOkret(i); continue; }
      // Wrak w kawałkach nie ma już bryły z modelu.
      let caly = true;
      const S = this.ctx.fiz.spadki;
      if (S) for (const s of S) if (s.id === m.ok.id && s.pekniec > 0) caly = false;
      const rama = this._rama(m.ok);
      this.obraz.ustawOkret(i, rama, rama.sh || m.ok.model.ramaM.sh, caly ? this.obraz.wezModel(m.ok.d, this.nr) : null);
    }
  }

  /** Wiatr styczny do planety, barwa Słońca i nieba z wysokości Słońca (cień planety i zachód dokłada karta). */
  _swiatlo() {
    const g = this._gora, w = SMUGA.wiatr, s = this.ctx.okr3d.kierunekSlonca, d = w[0] * g[0] + w[1] * g[1] + w[2] * g[2], mu = s.x * g[0] + s.y * g[1] + s.z * g[2];
    const P = this.ctx.lot21?.obraz?.pole?.profil, dzien = gladko((mu + 0.15) / 0.57), n = P?.wypelnienie || SMUGA.niebo, b = P?.promien?.[0], a = SMUGA.promien;
    for (let i = 0; i < 3; i++) {
      this._wiatr[i] = w[i] - d * g[i];
      this._prom[i] = b ? 1.32 * b[i] : a[i];
      this._niebo[i] = n[i] * (0.02 + 0.98 * dzien) + this._prom[i] * 0.10 * gladko((mu + 0.05) / 0.25);
    }
  }

  /** Ile porcji narysować: przy smudze na cały ekran część znika, a reszta gęstnieje. */
  _sito(cam, c, X, Y) {
    let mpx = 0;
    if (c) {
      const px = cam.viewH / 2 / Math.tan(cam.fov * Math.PI / 360) * (Core3D.pxScale || 1);
      for (const w of this.rany) {
        if (!w.ok || !(w.sterta > 0)) continue;
        const p = this._rama(w.ok).pos, d = Math.max(90, Math.sqrt((p[0] + X - c.x) ** 2 + (p[1] + Y - c.y) ** 2 + (p[2] - c.z) ** 2) * 0.8), r = 2.6 * w.r * px / d;
// Z bliska większość smugi jest poza kadrem, więc liczy się tylko jej widoczny odcinek.
        const v = w.ok.model.bodies[0].vel, dluga = Math.max(8 * w.r, 7 * Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)) * px / d;
        mpx += w.n * 45 * Math.min(1, 1.3 * cam.viewW / dluga) * Math.min(2e6, 4 * r * r) * 1e-6;
      }
    }
    const cel = mpx > SMUGA.mpx ? Math.max(0.12, SMUGA.mpx / mpx) : 1;
    this.stat.sito += (cel - this.stat.sito) * 0.08; this.stat.mpx = mpx;
    return this.stat.sito;
  }

  _emituj(w, t, dt, odstep) {
    const ok = w.ok, rama = this._rama(ok), sh = rama.sh || ok.model.ramaM.sh, R = rama.R, b = ok.model.bodies[0], om = b.angVel, q = this._q, v = this._v, s = this.ctx.okr3d.kierunekSlonca;
    const wiek = t - w.t0, para = moceParzy(wiek), dym = moceDymu(wiek, w.zapas / w.zapasMaks), P = SMUGA.para, D = SMUGA.dym, miejsce = this._miejsce(ok, t);
    const rzadkie = 0.35 + 0.65 * w.powietrze, N = this._nw, n = w.nor, W = this._wiatr;
    N[0] = R[0] * n[0] + R[1] * n[1] + R[2] * n[2]; N[1] = R[3] * n[0] + R[4] * n[1] + R[5] * n[2]; N[2] = R[6] * n[0] + R[7] * n[1] + R[8] * n[2];
    // środek dziury w świecie: kto stoi po stronie Słońca, ten jest jaśniejszy
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < w.n; k++) { const x = w.w[k * 3], y = w.w[k * 3 + 1], z = w.w[k * 3 + 2]; cx += x; cy += y; cz += z; }
    cx /= w.n; cy /= w.n; cz /= w.n;
    const dl = ok.d.obrys.x1 - ok.d.obrys.x0, r = w.r * Math.min(1.7, Math.max(0.8, Math.sqrt(dl / 700))), skala = Math.sqrt(r / ZRODLA.wzorzec), wzor = dl > 1100 ? 2 : 0;
    for (let k = 0; k < w.n; k++) {
      this._dysza(w, k, rama, sh, q);
      const j = k * 3, x0 = w.ma ? w.w[j] : q[0], y0 = w.ma ? w.w[j + 1] : q[1], z0 = w.ma ? w.w[j + 2] : q[2];
      const rx = q[0] - rama.pos[0], ry = q[1] - rama.pos[1], rz = q[2] - rama.pos[2];
      v[0] = b.vel.x + om.y * rz - om.z * ry; v[1] = b.vel.y + om.z * rx - om.x * rz; v[2] = b.vel.z + om.x * ry - om.y * rx;
      const ped = Math.sqrt((v[0] - W[0]) ** 2 + (v[1] - W[1]) ** 2 + (v[2] - W[2]) ** 2);
      const bok = w.ma ? Math.max(-1, Math.min(1, ((q[0] - cx) * s.x + (q[1] - cy) * s.y + (q[2] - cz) * s.z) / w.r)) : 0;
      w.reszta[k] += dt / odstep;
      while (w.reszta[k] >= 1) {
        w.reszta[k] -= 1;
        const f = 1 - Math.min(1, w.reszta[k] * odstep / dt), tb = t - (1 - f) * dt, x = x0 + (q[0] - x0) * f, y = y0 + (q[1] - y0) * f, z = z0 + (q[2] - z0) * f;
        // Para i dym na zmianę według tego, ile czego jest.
        const naPare = fxRandom.next() * (para + dym) < para, C = naPare ? P : D, moc = naPare ? para : dym;
        const sila = w.sila[k] * (0.86 + 0.14 * Math.sin(tb * 3.7 + k * 2.3) * Math.sin(tb * 1.3 + w.r + k)), widac = Math.min(1, moc * 1.25) * Math.max(0.12, sila) * w.moc;
        if (widac < 0.02) continue;
        const pr = los(C.v[0], C.v[1]) * (naPare ? 0.45 + 0.55 * para : 1) * skala, z1 = los(-0.45, 0.45), z2 = los(-0.45, 0.45), z3 = los(-0.45, 0.45);
        const zycie = los(C.zycie[0], C.zycie[1]) * (0.55 + 0.45 * Math.min(1, moc)) * rzadkie, r0 = r * C.r[0] * los(0.75, 1.2), r1 = r * C.r[1] * los(0.8, 1.2) * (0.7 + 0.3 * Math.min(1, moc));
        this.obraz.dodaj(x, y, z, v[0] + (N[0] + z1) * pr, v[1] + (N[1] + z2) * pr, v[2] + (N[2] + z3) * pr, tb, zycie, r0, r1,
          Math.min(0.92, C.krycie * widac) * (0.4 + 0.6 * w.powietrze), fxRandom.next(), wzor + (naPare ? 0.06 : 0.9 + 0.1 * fxRandom.next()), C.opor * los(0.85, 1.2) * rzadkie, C.wznos * los(0.6, 1.3),
          0.62 * ped * odstep, bok, naPare ? 1.4 : 1.7, miejsce, skala * los(0.8, 1.25));
        if (miejsce >= 0) this.miejsca[miejsce].zyjeDo = Math.max(this.miejsca[miejsce].zyjeDo, tb + zycie);
        this.stat.porcje++;
      }
      w.w[j] = q[0]; w.w[j + 1] = q[1]; w.w[j + 2] = q[2];
    }
    w.ma = true;
  }

  stats() { return { ...this.stat, wPierscieniu: this.obraz.pula.uzyte, zyje: this._zyje(), widac: this.obraz.siatka.visible, wl: this.wl }; }
  _zyje() { const d = this.obraz.pula.dane, t = this.czas ?? 0; let n = 0; for (let i = 0; i < this.obraz.pula.uzyte; i++) if (d[i * 20 + 3] + d[i * 20 + 7] >= t && d[i * 20 + 3] <= t) n++; return n; }
}
