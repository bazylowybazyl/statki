// dema/tarcza-wyglad/membrana/stan.js — STAN DRGAŃ MEMBRANY (moduł czysty: bez three i DOM; strona liczy raz na klatkę).
// Membrana nie jest symulacją fali (impuls dawałby pierścienie): każde trafienie POBUDZA figurę — parę modów własnych płyty
// cos·cos + s·cos·cos w lokalnym układzie trafienia. Figury wszystkich trafień sumują się w JEDNO pole S (graf.js), więc
// sąsiednie wzory łączą swoje linie węzłowe. Tu: energia, zasięg, przechodzenie wzoru we wzór, ciepło pola i dziury w binach.
import { punktPowierzchni } from '../../../src/okrety-szkielet/tarcze/ksztalt.js';

export const SLOTY = 18, SLOWA = 6, UDERZENIA = 16, SLOWA_U = 3;

/** Klasy trafienia: 0 lekka, 1 ciężka, 2 rakieta. R — zasięg figury [j.], fala — długość fali podstawowej [j.], tau — wybrzmiewanie
 *  [s], narost — czas narastania od punktu [s], h — wychylenie pola [j.], cieplo — grzanie, wgn — wgniecenie w punkcie [j.]. */
export const KLASY = Object.freeze([
  Object.freeze({ R: 92, fala: 245, tau: 0.34, narost: 0.07, h: 1.6, moc: 0.55, cieplo: 0.09, wgn: 3, plamka: 10, scal: 34, tempo: 2.4 }),
  Object.freeze({ R: 250, fala: 660, tau: 0.78, narost: 0.13, h: 7, moc: 1.0, cieplo: 0.26, wgn: 15, plamka: 24, scal: 70, tempo: 1.15 }),
  Object.freeze({ R: 500, fala: 1280, tau: 1.25, narost: 0.21, h: 13, moc: 1.45, cieplo: 0.5, wgn: 26, plamka: 46, scal: 110, tempo: 0.8 })
]);
/** Kolejne figury (n, m) od rzadkich do gęstych — wyłącznie sąsiednie numery modów: linie płyną jak zmarszczki piasku. Dalsze pary
 *  (2-4, 2-5…) zamykają linie w owale, które wyglądają jak oczy albo komórki. */
const FIGURY = Object.freeze([[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10]]);

/** Waga drugiego członu figury: zawsze ujemna — środek jest siodłem, więc wokół punktu trafienia nie powstaje pierścień. */
const znak = (los) => -0.96 + 0.42 * los();

export class StanMembrany {
  constructor(K, los) {
    this.K = K; this.los = los;
    this.s = Array.from({ length: SLOTY }, () => ({ e: 0, wiek: 0, klasa: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, t1: [1, 0, 0], t2: [0, 1, 0], R: 1, kappa: 1,
      faza: 0, a: 0, b: 1, sa: 0, sb: 0, ziarno: 0, omega: 0, goraco: 0, serie: 0, trzym: 0 }));
    this.u = Array.from({ length: UDERZENIA }, () => ({ wiek: 9, zycie: 0.1, x: 0, y: 0, z: 0, r: 1, moc: 0, wgn: 0, ziarno: 0, k: 0, kx: 0, ky: 0, kz: 0 }));
    this.nU = 0; this.nS = 0; this.nUz = 0;
    // figura całego pola i chwile: rozruch, pęknięcie, niepokój po trafieniu słabego pola
    this.g = { a: 1, b: 2, sa: -0.7, sb: -0.9, faza: 0, amp: 0, front: 9, blask: 0, kappa: 0.0036, niep: 0, wych: 0, pok: 0 };
    this.pek = -1; this.pekP = [0, 0, 0]; this.rozruch = 0; this.nerw = 0; this.dzSr = [0, 0, 0]; this.p = [0, 0, 0];
    this.cieplo = new Float32Array(K.nBinow); this.dziura = new Float32Array(K.nBinow); this.goracych = 0; this.dziur = 0; this.cieploMax = 0; this.zmianaTex = true;
  }
  czysc() {
    for (const s of this.s) s.e = 0;
    for (const u of this.u) u.wiek = 9;
    this.cieplo.fill(0); this.dziura.fill(0); this.goracych = 0; this.dziur = 0; this.cieploMax = 0; this.nS = this.nUz = 0; this.zmianaTex = true;
    this.pek = -1; this.rozruch = 0; this.nerw = 0; this.g.amp = 0; this.g.front = 9; this.g.blask = 0;
  }
  figura(poziom) { const i = Math.max(0, Math.min(FIGURY.length - 1, Math.round(poziom + (this.los() - 0.5) * 1.5))); return i; }
  /** Następna figura po `a` w stronę poziomu `cel` — zawsze SĄSIEDNIA (przejście o dwie naraz też zamyka linie w owale). */
  nastepna(a, cel) {
    const n = FIGURY.length - 1, d = cel - a, k = d > 0.4 ? 1 : d < -0.4 ? -1 : this.los() < 0.5 ? 1 : -1;
    return a + k < 0 ? 1 : a + k > n ? n - 1 : a + k;
  }
  /** Trafienie: nowa figura albo dołożenie energii do figury, która już tu gra (długi ogień nie układa wzoru na wzorze). */
  trafienie(t, slabe) {
    const kl = KLASY[t.klasa] || KLASY[1], los = this.los, c = this.K.c;
    // układ figury (rzut na płaszczyznę styczną) ma sens tylko dla punktu NA błonie: punkt nad nią zbiegałby linie w jednym miejscu
    const [px, py, pz] = punktPowierzchni(this.K, t.x - c[0], t.y - c[1], t.z - c[2], this.p);
    const u = this.u[this.nU = (this.nU + 1) % UDERZENIA];
    u.wiek = 0; u.zycie = 0.09 + 0.05 * t.klasa; u.x = px; u.y = py; u.z = pz; u.r = kl.plamka; u.moc = kl.moc; u.wgn = kl.wgn; u.ziarno = los(); u.k = t.klasa; u.kx = t.kx || 0; u.ky = t.ky || 0; u.kz = t.kz || 0;
    if (slabe > 0) this.nerw = Math.min(1, this.nerw + 0.35 + 0.2 * t.klasa);
    this.grzej(px, py, pz, kl.cieplo, 26 + 30 * t.klasa);
    let cel = null, naj = 1e9, nd = kl.scal * kl.scal;
    for (const s of this.s) {
      if (s.e > 0.02 && s.klasa >= t.klasa) { const dx = s.x - px, dy = s.y - py, dz = s.z - pz, d = dx * dx + dy * dy + dz * dz; if (d < nd) { nd = d; cel = s; } }
    }
    if (cel) {
      cel.e = Math.min(1.25, cel.e + 0.34); cel.goraco = Math.min(1.05, cel.goraco + 0.3); cel.serie++; u.moc = kl.moc / (1 + 0.22 * Math.min(12, cel.serie));   // seria nie przepala punktu
      cel.wiek = Math.max(cel.wiek, kl.narost);
      return cel;
    }
    for (const s of this.s) { const w = s.e * (0.5 + s.klasa); if (w < naj) { naj = w; cel = s; } }
    const s = cel;
    s.klasa = t.klasa; s.e = 1; s.wiek = 0; s.x = px; s.y = py; s.z = pz; s.nx = t.nx; s.ny = t.ny; s.nz = t.nz; s.ziarno = los(); s.goraco = 1; s.serie = 0; s.trzym = 0;
    s.R = kl.R * (0.86 + 0.28 * los()); s.kappa = 2 * Math.PI / (kl.fala * (0.88 + 0.24 * los())) * (1 + 0.25 * slabe);
    // osie figury: wzdłuż kadłuba, obrócone o los; punkt trafienia nie jest środkiem symetrii figury
    const obr = (los() - 0.5) * 2, co = Math.cos(obr), q = Math.sin(obr), dx = s.nx;
    let ax = 1 - dx * s.nx, ay = -dx * s.ny, az = -dx * s.nz, l = Math.sqrt(ax * ax + ay * ay + az * az);
    if (l < 0.25) { ax = -s.ny * s.nx; ay = 1 - s.ny * s.ny; az = -s.ny * s.nz; l = Math.sqrt(ax * ax + ay * ay + az * az); }
    ax /= l; ay /= l; az /= l;
    const bx = s.ny * az - s.nz * ay, by = s.nz * ax - s.nx * az, bz = s.nx * ay - s.ny * ax;
    s.t1[0] = ax * co + bx * q; s.t1[1] = ay * co + by * q; s.t1[2] = az * co + bz * q;
    s.t2[0] = bx * co - ax * q; s.t2[1] = by * co - ay * q; s.t2[2] = bz * co - az * q;
    const poziom = (t.klasa === 0 ? 1.8 : 2.9) + 3.6 * slabe;
    s.a = this.figura(poziom + 0.9); s.b = this.nastepna(s.a, poziom);
    s.sa = znak(los); s.sb = znak(los); s.faza = 0; s.omega = (t.klasa === 2 ? 26 : t.klasa === 1 ? 38 : 60) * (0.9 + 0.2 * los());
    return s;
  }
  pekniecie(p) {
    this.pek = 0; this.pekP[0] = p.x; this.pekP[1] = p.y; this.pekP[2] = p.z; this.nerw = 0;
    const u = this.u[this.nU = (this.nU + 1) % UDERZENIA];
    u.wiek = 0; u.zycie = 0.2; u.x = p.x; u.y = p.y; u.z = p.z; u.r = 62; u.moc = 1.7; u.wgn = -20; u.ziarno = this.los(); u.k = 2; u.kx = u.ky = u.kz = 0;
  }
  /** Figura całego pola: tryb TARCZE, rozruch, niepokój słabego pola, pękanie. */
  _calePole(dt, S) {
    const g = this.g, wr = S.stan === 1, pek = this.pek >= 0;
    if (wr) { this.rozruch = 1; g.front = S.postep * 1.5; } else { this.rozruch = Math.max(0, this.rozruch - dt / 0.9); if (this.rozruch <= 0) g.front = 9; else g.front = Math.min(9, g.front + dt * 3); }
    this.nerw = S.slabe > 0 ? Math.max(0, this.nerw - dt / 1.5) : 0;
    const nerw = this.nerw * S.slabe, cel = Math.max(0.30 * S.pokaz, 0.42 * this.rozruch * this.rozruch, 0.5 * nerw, pek ? 0.42 : 0);
    g.amp = cel; g.pok = Math.min(1, S.pokaz * 0.7); g.niep = S.pokaz > 0.05 || this.rozruch > 0 || pek ? Math.max(0, (S.pokaz > 0.05 ? 0.35 : 0) * S.slabe) : 1;
    g.blask = wr ? 1 : this.rozruch * 0.6;
    g.kappa = 3.3 / this.K.e[0] * (1 + 0.8 * S.slabe + (wr ? 0.5 * (1 - S.postep) : 0) + (pek ? 0.15 : 0));
    g.wych = (pek ? 6 : 7 * cel) * Math.cos(S.czas * (9 + 24 * S.slabe));
    g.faza += dt * (0.10 + 1.7 * S.slabe + (wr ? 1.4 : 0) + (pek ? 1.2 : 0));
    if (g.faza >= 1) { g.faza = Math.min(0.99, g.faza - 1); g.a = g.b; g.sa = g.sb; g.b = this.nastepna(g.a, 1.6 + 3.4 * S.slabe); g.sb = znak(this.los); }
    if (pek) { this.pek += dt; if (this.pek > 1.5) this.pek = -1; }
    return cel > 0.002 || pek;
  }
  zapiszCalePole(U) {
    const g = this.g, f = FIGURY[g.a], h = FIGURY[g.b], w = g.faza * g.faza * (3 - 2 * g.faza) * Math.PI / 2;
    U.glob.value.set(g.amp, g.front, g.blask, g.kappa); U.globF.value.set(f[0], f[1], h[0], h[1]); U.globW.value.set(Math.cos(w), Math.sin(w), g.sa, g.sb); U.globL.value.set(2.1, 0.7, g.wych, g.niep);
    U.pek.value.set(this.pekP[0], this.pekP[1], this.pekP[2], this.pek); U.pekW.value = g.pok; U.dz.value.set(this.dzSr[0], this.dzSr[1], this.dzSr[2], this.dziur);
  }
  grzej(x, y, z, ile, r) {
    const S = this.K.srodki, C = this.cieplo, r2 = r * r, zas = r2 * 6;
    for (let b = 0, o = 0; b < C.length; b++, o += 3) { const dx = S[o] - x, dy = S[o + 1] - y, dz = S[o + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < zas) C[b] = Math.min(1.5, C[b] + ile * Math.exp(-d / r2)); }
    this.goracych = 1;
  }
  krok(dt, S) {
    let n = 0, nu = 0;
    const slabe = S.slabe;
    for (const s of this.s) {
      if (s.e <= 0) continue;
      const kl = KLASY[s.klasa];
      s.wiek += dt;
      s.e *= Math.exp(-dt / (kl.tau * (1 + 0.35 * slabe)));
      // rozdarta błona drży, dopóki dziura się nie zabliźni (`trzym` — otwarcie binów w zasięgu figury): sam brzeg bez niej to świecący obrys
      s.e = Math.max(s.e, 0.42 * s.trzym); s.trzym = 0;
      s.goraco *= Math.exp(-dt / 0.32);
      if (s.e < 0.012) { s.e = 0; continue; }
      // przechodzenie wzoru we wzór: szybkie tuż po trafieniu i przy słabym polu, potem coraz wolniejsze
      s.faza += dt * kl.tempo * (0.5 + 1.5 * Math.min(1, s.e) + 3.2 * slabe + 0.5 * Math.min(3, s.serie * 0.12));
      if (s.faza >= 1) {
        s.faza -= 1; if (s.faza > 1) s.faza = 0;
        s.a = s.b; s.sa = s.sb;
        const gora = Math.min(3, s.serie * 0.18) + 3.6 * slabe;
        s.b = this.nastepna(s.a, (s.klasa === 0 ? 1.2 : 2) + gora + 1 * Math.min(1, s.e));
        s.sb = znak(this.los);
      }
      n++;
    }
    for (const u of this.u) if (u.wiek < 1.5) { u.wiek += dt; nu++; }
    this.nS = n; this.nUz = nu;
    this._biny(dt, S);
    const cale = this._calePole(dt, S);
    return n > 0 || nu > 0 || cale || this.cieploMax > 0.03 || this.dziur > 0;
  }
  _biny(dt, S) {
    const C = this.cieplo, D = this.dziura, Z = S.dziury;
    if (!this.goracych && !Z && !this.dziur) return;
    const ch = Math.exp(-dt / 1.25), wz = Math.min(1, dt / 0.16), op = dt / 0.75;
    let g = 0, nd = 0, m = 0, w = 0, sx = 0, sy = 0, sz = 0;
    const P = this.K.srodki;
    for (let b = 0; b < C.length; b++) {
      let c = C[b] * ch; if (c < 0.004) c = 0; C[b] = c; if (c > 0) { g = 1; if (c > m) m = c; }
      const otw = Z && (Z[b >>> 5] & (1 << (b & 31))) !== 0;
      let d = D[b]; d = otw ? Math.min(1, d + (1 - d) * wz + dt * 0.5) : Math.max(0, d - op); D[b] = d;
      if (d > 0) {
        const x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2]; nd++; w += d; sx += x * d; sy += y * d; sz += z * d;
        for (const s of this.s) if (s.e > 0 && s.trzym < d) { const dx = s.x - x, dy = s.y - y, dz = s.z - z; if (dx * dx + dy * dy + dz * dz < s.R * s.R * 0.3) s.trzym = d; }
      }
    }
    if (w > 0) { this.dzSr[0] = sx / w; this.dzSr[1] = sy / w; this.dzSr[2] = sz / w; }
    this.goracych = g; this.dziur = nd; this.cieploMax = m; this.zmianaTex = true;
  }
  /** Sloty → tablica vec4 (`SLOWA` na slot, stałe miejsca — kolejność w graf.js); zwraca najwyższy żywy + 1. Pusty slot: zasięg 0. */
  zapisz(V) {
    let n = 0;
    for (let i = 0; i < SLOTY; i++) {
      const s = this.s[i], o = i * SLOWA;
      if (s.e <= 0) { V[o].w = 0; continue; }
      const kl = KLASY[s.klasa], f = FIGURY[s.a], g = FIGURY[s.b], w = s.faza * s.faza * (3 - 2 * s.faza) * Math.PI / 2;
      const nar = 1 - Math.exp(-s.wiek / kl.narost), drg = Math.cos(s.omega * s.wiek);
      V[o].set(s.x, s.y, s.z, s.R);
      V[o + 1].set(s.t1[0], s.t1[1], s.t1[2], s.kappa);
      V[o + 2].set(s.t2[0], s.t2[1], s.t2[2], Math.min(1.35, s.e) * kl.moc);
      V[o + 3].set(f[0], f[1], g[0], g[1]);
      V[o + 4].set(Math.cos(w), Math.sin(w), s.sa, s.sb);
      V[o + 5].set(nar, kl.h * Math.min(1.2, s.e) * drg, s.goraco, s.ziarno);
      n = i + 1;
    }
    return n;
  }
  /** Uderzenia od miejsca `o0` tablicy: (punkt, promień) (moc błysku, wgniecenie, ziarno, wiek) (kierunek lotu, klasa). */
  zapiszUderzenia(V, o0) {
    let n = 0;
    for (let i = 0; i < UDERZENIA; i++) {
      const u = this.u[i], a = u.wiek / u.zycie, o = o0 + i * SLOWA_U;
      if (u.wiek >= 1.5) { V[o].w = 0; V[o + 1].set(-1, 0, 0, 9); continue; }
      V[o].set(u.x, u.y, u.z, u.r * (0.45 + 0.55 * Math.min(1, a * 3)));
      V[o + 1].set(u.moc * Math.exp(-a * 1.6), -u.wgn * Math.exp(-u.wiek * 5.5) * Math.cos(u.wiek * 21) * Math.min(1, u.wiek * 40), u.ziarno, u.wiek);
      V[o + 2].set(u.kx, u.ky, u.kz, u.k);
      n = i + 1;
    }
    return n;
  }
}
