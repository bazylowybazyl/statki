// ============================================================
// NOWA GRA — ROZSTAW MAPY UKŁADU (moduł czysty: bez three, DOM i okna): gdzie i jak duże jest każde ciało w tej klatce, względem oka.
//
// WIELKOŚĆ: prawdziwa, ale ciało nigdy nie jest mniejsze niż kilka pikseli, bo z daleka planety znikają. Księżyce olbrzymów widać dopiero przy
// planecie w prawdziwej wielkości.
// GŁĘBIA: bufor gry ma 24 bity, a w jednym kadrze stoją rzeczy odległe o 900 km i 5 mln km. Każde ciało z tym, co wokół niego krąży, dostaje
// własny kawałek głębi: `k` skaluje je razem z odległością względem oka, więc obraz się nie zmienia, a kawałki leżą jeden za drugim. Kto
// kogo zasłania, rozstrzyga odległość² − zasięg² (kule ciał są rozłączne). To, w czym stoi oko, zostaje przy prawdziwych liczbach.
// ============================================================
const dl = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
/** Najmniejszy promień na ekranie [px projektu] i jego udział dla olbrzymów i Luny. */
const NAJMNIEJ = 7, DUZE = new Set(['jupiter', 'saturn', 'uranus', 'neptune']);
/** Grubość powietrza na obrazie [promienie ciała]; reszta wyglądu jest w `scena.js`. */
export const POWIETRZE = Object.freeze({ venus: 0.03, earth: 0.022, mars: 0.02, jupiter: 0.012, saturn: 0.012, uranus: 0.02, neptune: 0.02, planeta21: 0.022 });
/** Ile grubości sięga powłoka powietrza. */
export const ZASIEG_POWIETRZA = 3.1;
/** Skały przy celu w pasie: kawałków kształtu × kształtów i najdalsza od środka [km]. */
export const SKALY = Object.freeze({ ile: 60, ksztaltow: 4, zasieg: 3900 });

/** Promień tarczy kuli na ekranie [px]: z bliska obrys leży dalej od środka niż rzut promienia. */
const promienTarczy = (R, d, f) => f * R / Math.sqrt(Math.max(d * d - R * R, 0.01 * R * R));
const wpis = (o) => Object.assign(o, { w: [0, 0, 0], dal: 1, rys: 0, px: 0, k: 1, zasieg: 0, moc: 0, widac: true });

export class Rozstaw {
  constructor(M) {
    this.M = M; this.near = 1; this.far = 100;
    for (const c of M.ciala) { wpis(c); for (const k of c.ksiezyce) wpis(k); }
    this.slonce = wpis({ R: M.slonce, blask: 1 }); this.skaly = wpis({ p: [0, 0, 0], kule: null });
    this.lista = [...M.ciala, this.slonce, this.skaly];
  }

  /** K — `KameraMapy`, s — px na jednostkę projektu. */
  krok(K, s) {
    const o = K.oko, f = K.f;
    for (const c of this.M.ciala) {
      this._od(c, c.p, o); const naj = NAJMNIEJ * s * (c.matka ? 0.55 : DUZE.has(c.id) ? 1.35 : 1);
      c.rys = Math.max(c.R, naj * c.dal / f); c.px = promienTarczy(c.rys, c.dal, f); const sk = c.rys / c.R;
      c.widac = !(c.matka && c.px < 3 && sk > 3); let z = 1 + ZASIEG_POWIETRZA * (POWIETRZE[c.id] || 0);
      if (c.pierscienie) z = Math.max(z, c.pierscienie.dokad); if (c.ring) z = Math.max(z, c.ring / c.R + 0.01); c.zasieg = z * c.rys;
      for (const k of c.ksiezyce) { k.widac = sk < 1.02 && k.R * f / c.dal > 2; if (!k.widac) continue; this._od(k, k.p, o); k.rys = k.R; k.px = k.R * f / k.dal; c.zasieg = Math.max(c.zasieg, dl(k.p[0] - c.p[0], k.p[1] - c.p[1], k.p[2] - c.p[2]) + k.R); }
    }
    const S = this.slonce, B = this.skaly, J = this.M.skala.ciala;
    S.w[0] = -o[0]; S.w[1] = -o[1]; S.w[2] = -o[2]; S.dal = dl(o[0], o[1], o[2]) || 1; S.rys = Math.max(S.R, 5.5 * s * S.dal / f); S.px = S.rys * f / S.dal;
    S.blask = Math.max(S.rys * 15, 0.19 * S.dal); S.zasieg = Math.max(S.rys, Math.sqrt(S.dal * S.dal + S.blask * S.blask) - S.dal);
    this._od(B, B.p, o); B.zasieg = SKALY.zasieg * J; B.widac = B.kule !== null && B.dal < 1.2e5 * J;
    this._glebia();
  }
  _od(c, p, o) { const w = c.w; w[0] = p[0] - o[0]; w[1] = p[1] - o[1]; w[2] = p[2] - o[2]; c.dal = dl(w[0], w[1], w[2]) || 1e-9; }

  _glebia() {
    const L = this.lista, n = L.length; let koniec = 0, blisko = Infinity, i = 1;
    for (const c of L) c.moc = c.dal * c.dal - c.zasieg * c.zasieg;
    for (; i < n; i++) { const c = L[i]; let j = i - 1; while (j >= 0 && L[j].moc > c.moc) { L[j + 1] = L[j]; j--; } L[j + 1] = c; }
    for (i = 0; i < n; i++) {
      const c = L[i], przod = c.dal - c.zasieg; if (!c.widac) { c.k = 1; continue; }
      if (koniec === 0 || przod <= 0) { c.k = 1; koniec = Math.max(koniec, c.dal + c.zasieg); blisko = Math.min(blisko, this._blisko(c)); continue; }
      c.k = 1.02 * koniec / przod; koniec = c.k * (c.dal + c.zasieg);
    }
    // oko bliżej czegoś niż pół kilometra i tak widzi już tylko jego ścianę
    this.near = Math.max(0.5 * this.M.skala.ciala, 0.25 * blisko); this.far = 1.05 * koniec;
  }
  /** Odległość oka od najbliższej powierzchni ciała i tego, co przy nim stoi. */
  _blisko(c) {
    let d = c.dal - c.rys; const w = c.w;
    if (c === this.skaly) { const T = c.kule; d = Infinity; for (let i = 0; i < T.length; i += 4) d = Math.min(d, dl(w[0] + T[i], w[1] + T[i + 1], w[2] + T[i + 2]) - T[i + 3]); return Math.max(0, d); }
    const P = c.pierscienie;
    if (P) { const h = w[0] * P.n[0] + w[1] * P.n[1] + w[2] * P.n[2], r = Math.sqrt(Math.max(0, c.dal * c.dal - h * h)), q = Math.max(0, P.od * c.rys - r, r - P.dokad * c.rys); d = Math.min(d, Math.sqrt(h * h + q * q)); }
    if (c.ring) { const r = Math.sqrt(w[0] * w[0] + w[1] * w[1]) - c.ring / c.R * c.rys; d = Math.min(d, Math.sqrt(r * r + w[2] * w[2])); }
    if (c.ksiezyce) for (const k of c.ksiezyce) if (k.widac) d = Math.min(d, k.dal - k.R);
    return Math.max(0, d);
  }

  /** Czy punkt z `KameraMapy.rzut` chowa się za którymś z ciał. `czesc` — jaka część drogi do punktu ma być wolna. */
  zaslania(e, czesc = 1) {
    const x = e.wx, y = e.wy, z = e.wz, l = dl(x, y, z) || 1;
    for (const c of this.M.ciala) {
      if (c.px < 3 || !c.widac) continue;
      const w = c.w, b = (w[0] * x + w[1] * y + w[2] * z) / l; if (b <= 0) continue;
      const h = c.rys * c.rys - (c.dal * c.dal - b * b); if (h > 0 && b - Math.sqrt(h) < l * czesc) return true;
    }
    return false;
  }
}

/** Skały wokół celu w pasie: [x, y, z, R] na bryłę [km], dwie pierwsze z każdego kształtu wielkie. `los()` — 0…1. */
export function rozrzucSkaly(los, J) {
  const T = new Float64Array(4 * SKALY.ile * SKALY.ksztaltow);
  for (let i = 0; i < T.length; i += 4) {
    const wielka = i / 4 % SKALY.ile < 2, R = wielka ? 70 + 55 * los() : 2 + 40 * los() ** 5, d = wielka ? 320 + 560 * los() : 380 + 3300 * los(), a = los() * 2 * Math.PI;
    T[i] = Math.cos(a) * d * J; T[i + 1] = Math.sin(a) * d * J; T[i + 2] = (los() - 0.5) * 820 * J; T[i + 3] = R * J;
  }
  return T;
}
