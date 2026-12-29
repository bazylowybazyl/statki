// dema/pojazdy-miasta/ruch.js
//
// POJAZDY MIASTA — próbny ruch dema. Jeżdżące trzymają się pasów i łączników z `gruntMiasta` (te same pola: `punkty`,
// `v`, `nastepne`), jadą w kolejkach bez wyprzedzania (odstęp i hamowanie modelem IDM), stają na światłach, skręcają
// z kierunkowskazem. Latające krążą korytarzami nad ulicami, przechylają się w zakrętach, część siada na lądowisku.
// Czysty JS, krok stały. Wynik to pozy w rekordach modułu obrazu (`R` z dane.js).
import { BARWY_SLUZB, DACHY, LAKIERY_CIEZKIE, R, REKORD, SW, dachDla, lakierZ, losowe } from './dane.js';

const G = 9.81, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), katRoz = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Łamana z długością łuku: punkt i kierunek w odległości s. */
export class Tor {
  constructor(punkty, zamkniety = false) {
    this.p = punkty; this.n = punkty.length / 3; this.c = new Float64Array(this.n); this.zamkniety = zamkniety;
    for (let i = 1; i < this.n; i++) { const a = i * 3; this.c[i] = this.c[i - 1] + Math.sqrt((punkty[a] - punkty[a - 3]) ** 2 + (punkty[a + 1] - punkty[a - 2]) ** 2 + (punkty[a + 2] - punkty[a - 1]) ** 2); }
    this.L = this.c[this.n - 1];
  }
  w(s, o) {
    if (this.zamkniety) s = ((s % this.L) + this.L) % this.L; const c = this.c, p = this.p; let a = 0, b = this.n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (c[m] <= s) a = m; else b = m - 1; }
    const q = c[a + 1] - c[a], f = q > 1e-9 ? (s - c[a]) / q : 0, i = a * 3; o[0] = p[i] + (p[i + 3] - p[i]) * f; o[1] = p[i + 1] + (p[i + 4] - p[i + 1]) * f; o[2] = p[i + 2] + (p[i + 5] - p[i + 2]) * f; return o;
  }
  /** Największa prędkość na najciaśniejszym łuku przy przyspieszeniu bocznym `ab`. */
  predkoscLuku(ab) { let k = 0; const p = this.p; for (let i = 1; i + 1 < this.n; i++) { const a = Math.atan2(p[i * 3 + 1] - p[i * 3 - 2], p[i * 3] - p[i * 3 - 3]), b = Math.atan2(p[i * 3 + 4] - p[i * 3 + 1], p[i * 3 + 3] - p[i * 3]), d = (this.c[i + 1] - this.c[i - 1]) / 2; if (d > 0.05) k = Math.max(k, Math.abs(katRoz(b - a)) / d); } return k < 1e-4 ? 99 : Math.sqrt(ab / k); }
}

/** Skład ruchu: [model, waga]. Modele spoza zestawu wypadają. */
export const SKLAD = Object.freeze({
  jezdzace: [['miejski', 20], ['rodzinny', 26], ['sportowy', 6], ['limuzyna', 8], ['dostawczy', 13], ['autobus', 5], ['ciezarowka', 7], ['policja', 3], ['karetka', 2], ['straz', 1]],
  latajace: [['lotny', 34], ['aerotaxi', 30], ['kurier', 22], ['patrol', 8]]
});

/**
 * @param {{ poj: object, grunt: object, ile: number, latajace: number, korytarze?: object[], ziarno?: number }} o
 */
export function utworzRuch({ poj, grunt, ile, latajace = 0, korytarze = [], ziarno = 7 }) {
  const los = losowe(ziarno), nPas = grunt.pasy.length, M = poj.M, rek = poj.rek;
  // element = pas albo łącznik; kolejka pojazdów od czoła
  const el = [...grunt.pasy.map((p) => ({ tor: new Tor(p.punkty), v: p.v / 3.6, pas: p, kol: [] })), ...grunt.laczniki.map((l) => ({ tor: new Tor(l.punkty), v: 14, lacz: l, kol: [] }))];
  for (const e of el) if (e.lacz) e.v = Math.min(14, e.tor.predkoscLuku(2.4));
  // światła: na każdym skrzyżowaniu ramiona wjazdowe dostają zielone po kolei
  const skrz = new Map(); for (const l of grunt.laczniki) if (l.rodzaj === 'skrzyzowanie' && l.skret !== 'zawroc') { let s = skrz.get(l.polaczenie); if (!s) skrz.set(l.polaczenie, s = { ramiona: [], faza: los() * 40 }); const b = grunt.pasy[l.z].krawedz * 2 + (grunt.pasy[l.z].kier > 0 ? 1 : 0); if (!s.ramiona.includes(b)) s.ramiona.push(b); el[l.z].skrz = s; el[l.z].ramie = b; }
  for (const s of skrz.values()) if (s.ramiona.length < 3) s.ramiona.length = 0;
  const ZIEL = 8.5, CZER = 2.6; let czas = 0;
  const zielone = (e) => { const s = e.skrz; if (!s || !s.ramiona.length) return true; const c = (ZIEL + CZER) * s.ramiona.length, t = (czas + s.faza) % c, i = Math.floor(t / (ZIEL + CZER)); return s.ramiona[i] === e.ramie && t - i * (ZIEL + CZER) < ZIEL; };

  const wybor = (lista) => { const l = lista.filter(([n]) => poj.nr[n] !== undefined), s = l.reduce((a, q) => a + q[1], 0); let q = los() * s; for (const [n, w] of l) { q -= w; if (q < 0) return n; } return l[0]?.[0]; };
  const osie = M.map((m) => { const x = m.czesci.filter((c) => c.ruch === 1 || c.ruch === 2).map((c) => c.os[0]); return x.length ? [Math.min(...x), Math.max(...x)] : [-1, 1]; });
  const nowy = (nazwa, pola) => { const i = poj.nr[nazwa], b = BARWY_SLUZB[nazwa], z = los(), ciezki = nazwa === 'ciezarowka', l = b ? b[0] : ciezki ? LAKIERY_CIEZKIE[Math.floor(los() * LAKIERY_CIEZKIE.length)] : lakierZ(los()); return { m: i, nazwa, slot: poj.dodaj(nazwa, { lakier: l, dach: b ? b[1] : ciezki || nazwa === 'dostawczy' || nazwa === 'kurier' ? DACHY.bialy : dachDla(l), ziarno: z, ...pola }), dl: M[i].pudlo[1][0] - M[i].pudlo[0][0], v: 0, a: 0, s: 0, droga: los() * 100, kier: 0, cel: 1 }; };
  const auta = [], loty = [], o1 = [0, 0, 0], o2 = [0, 0, 0], o3 = [0, 0, 0];

  // ── jeżdżące ──
  const dalej = (a, e) => { const n = e.pas.nastepne; if (!n.length) return null; if (n.length === 1) return n[0]; const w = n.map((q) => (q.lacznik < 0 ? 4 : { prosto: 5, prawo: a.dl > 8 ? 1.2 : 2.6, lewo: a.dl > 8 ? 1.2 : 2.2, zawroc: 0.02 }[grunt.laczniki[q.lacznik].skret] ?? 1)); let q = los() * w.reduce((x, y) => x + y, 0); for (let i = 0; i < n.length; i++) { q -= w[i]; if (q < 0) return n[i]; } return n[0]; };
  const tail = (e) => (e.kol.length ? e.kol[e.kol.length - 1] : null);
  {
    // równomiernie po pasach: miejsca co stały odcinek całej długości
    const pasy = el.slice(0, nPas).filter((e) => e.tor.L > 16), suma = pasy.reduce((s, e) => s + e.tor.L, 0), co = suma / Math.max(1, ile); let q = co * los(), k = 0;
    for (const e of pasy) {
      while (q < e.tor.L && k < ile) { const nazwa = wybor(SKLAD.jezdzace); if (!nazwa) break; const a = nowy(nazwa, { swiatla: SW.pozycyjne }); if (a.slot < 0) break; a.s = e.tor.L - q; const p = tail(e); if (p && p.s - a.s < p.dl / 2 + a.dl / 2 + 2) a.s = p.s - p.dl / 2 - a.dl / 2 - 2; if (a.s < a.dl / 2) { poj.usun(a.slot); q += co; continue; } a.e = e; a.prz = null; a.nast = dalej(a, e); a.v = e.v * 0.5; a.cel = 0.86 + los() * 0.26; if (a.dl > 8) a.cel *= 0.86; e.kol.push(a); auta.push(a); k++; q += co; }
      q -= e.tor.L;
    }
  }
  /** Punkt na trasie pojazdu w odległości `d` od jego środka (w tył po poprzednim elemencie, w przód po następnym). */
  const naTrasie = (a, d, o) => {
    let s = a.s + d; const L = a.e.tor.L;
    if (s < 0) { if (a.prz) return a.prz.tor.w(Math.max(0, a.prz.tor.L + s), o); a.e.tor.w(0, o); a.e.tor.w(Math.min(1, L), o3); const l = Math.sqrt((o3[0] - o[0]) ** 2 + (o3[1] - o[1]) ** 2) || 1; o[0] += (o3[0] - o[0]) / l * s; o[1] += (o3[1] - o[1]) / l * s; return o; }
    if (s <= L) return a.e.tor.w(s, o); const n = nastepny(a); if (n) return n.tor.w(Math.min(s - L, n.tor.L), o); return a.e.tor.w(L, o);
  };
  const nastepny = (a) => { if (a.e.lacz) return el[a.e.lacz.do]; const n = a.nast; return !n ? null : n.lacznik >= 0 ? el[nPas + n.lacznik] : el[n.pas]; };

  function krokAut(dt) {
    for (const e of el) for (let i = 0; i < e.kol.length; i++) {
      const a = e.kol[i], v0 = e.v * a.cel; let odst = 1e3, vp = v0, vmax = v0;
      if (i > 0) { const p = e.kol[i - 1]; odst = p.s - a.s - (p.dl + a.dl) / 2; vp = p.v; }
      else {
        // czoło kolejki patrzy na następne elementy trasy
        let d = e.tor.L - a.s, n = nastepny(a), g = 0, pas = e.pas ? e : null;
        if (pas && !zielone(e)) { const st = d - a.dl / 2 - 1.2, dr = a.v * a.v / 7; if (st > dr - 2 || a.v < 1) { odst = Math.max(0.05, st); vp = 0; } }
        while (n && d < 90 && g++ < 3) { vmax = Math.min(vmax, Math.sqrt(n.v * n.v * 1.0 + 2 * 1.9 * Math.max(0, d - a.dl * 0.3))); const p = tail(n); if (p) { const q = d + p.s - (p.dl + a.dl) / 2; if (q < odst) { odst = q; vp = p.v; } break; } d += n.tor.L; n = n.lacz ? el[n.lacz.do] : null; }
      }
      // IDM: przyspieszenie z prędkości docelowej i odstępu
      const A = a.dl > 8 ? 1.3 : 2.3, B = 2.6, T = 1.1, s0 = 2.1, dv = a.v - vp, sz = s0 + Math.max(0, a.v * T + a.v * dv / (2 * Math.sqrt(A * B))), cel = Math.max(0.1, vmax);
      let ac = A * (1 - (a.v / cel) ** 4 - (sz / Math.max(odst, 0.1)) ** 2); ac = clamp(ac, -7, A); if (a.v > cel) ac = Math.max(ac, -3.2);
      a.a += (ac - a.a) * Math.min(1, dt * 9); a.v = Math.max(0, a.v + ac * dt); a.s += a.v * dt; a.droga += a.v * dt;
      const doK = e.tor.L - a.s; a.kier = 0; if (e.pas && a.nast && a.nast.lacznik >= 0 && doK < 48) { const k = grunt.laczniki[a.nast.lacznik].skret; a.kier = k === 'lewo' || k === 'zawroc' ? 1 : k === 'prawo' ? -1 : 0; } else if (e.lacz) a.kier = e.lacz.skret === 'lewo' || e.lacz.skret === 'zawroc' ? 1 : e.lacz.skret === 'prawo' ? -1 : 0;
      a.stop = a.a < -0.55 || a.v < 0.4;
    }
    for (const e of el) while (e.kol.length && e.kol[0].s > e.tor.L) { const a = e.kol[0], n = nastepny(a); if (!n) { a.s = e.tor.L; a.v = 0; break; } e.kol.shift(); a.s -= e.tor.L; a.prz = e; a.e = n; if (n.pas) a.nast = dalej(a, n); n.kol.push(a); }
  }

  // ── latające ──
  const kor = korytarze.map((k) => ({ ...k, tor: new Tor(k.punkty, true), kol: [] }));
  if (kor.length && latajace) {
    const suma = kor.reduce((s, k) => s + k.tor.L * (k.waga ?? 1), 0);
    for (const k of kor) { const n = Math.round(latajace * k.tor.L * (k.waga ?? 1) / suma), od = losowe(ziarno * 31 + kor.indexOf(k)); for (let i = 0; i < n; i++) { const nazwa = k.model ?? wybor(SKLAD.latajace); if (!nazwa || poj.nr[nazwa] === undefined) break; const a = nowy(nazwa, { swiatla: SW.pozycyjne }); if (a.slot < 0) break; a.k = k; a.s = k.tor.L * (n - i - 0.2 + od() * 0.4) / n; a.v = k.v; a.cel = 0.92 + los() * 0.12; a.kurs = null; a.prze = 0; a.poch = 0; a.ciag = 0.5; a.wych = 0.2; a.kat = los() * 6; a.postoj = 0; k.kol.push(a); loty.push(a); } }
  }
  function krokLotow(dt) {
    for (const k of kor) { const n = k.kol.length; for (let i = 0; i < n; i++) {
      const a = k.kol[i], p = k.kol[(i + n - 1) % n]; let v0 = k.v * a.cel;
      if (k.postoje) for (const q of k.postoje) { let d = q.s - a.s; if (d < -k.tor.L / 2) d += k.tor.L; if (d > 0 && d < 120 && a.byl !== q) v0 = Math.min(v0, Math.sqrt(2 * 1.6 * d) + 0.35); if (Math.abs(d) < 0.35 && a.byl !== q) { a.byl = q; a.postoj = q.czas; } if (a.byl === q && Math.abs(d) > 40) a.byl = null; if (a.byl === q && a.postoj <= 0 && Math.abs(d) < 30) v0 = Math.min(v0, 2.2 + Math.abs(d) * 0.55); }
      if (a.postoj > 0) { a.postoj -= dt; a.v = 0; a.a = 0; a.stoi = true; } else {
        a.stoi = false; let od = n > 1 ? p.s - a.s : 1e3; if (od < 0) od += k.tor.L; od -= (p.dl + a.dl) / 2; const sz = 7 + Math.max(0, a.v * 1.0 + a.v * (a.v - p.v) / 6); const ac = clamp(3 * (1 - (a.v / Math.max(v0, 0.2)) ** 4 - (n > 1 ? (sz / Math.max(od, 0.5)) ** 2 : 0)), -7, 3); a.a += (ac - a.a) * Math.min(1, dt * 4); a.v = Math.max(0, a.v + ac * dt); a.s += a.v * dt; if (a.s >= k.tor.L) a.s -= k.tor.L;
      }
    } }
  }

  // cień latającego leży na tym, co pod nim: jezdni albo dachu (`wysokoscPod`), gdy wołający ją zna
  const zGr = (x, y) => (grunt.wysokoscPod ? grunt.wysokoscPod(x, y) : grunt.wysokosc ? grunt.wysokosc(x, y) : 0);
  /** Pozy do rekordów modułu obrazu. `noc` 0…1. */
  function wpisz(dt, noc, latarnia) {
    const sw = SW.pozycyjne | (noc > 0.35 ? SW.glowne | SW.wnetrze : 0);
    for (const a of auta) {
      const o = a.slot * REKORD, [xt, xp] = osie[a.m]; naTrasie(a, xt, o1); naTrasie(a, xp, o2); const dx = o2[0] - o1[0], dy = o2[1] - o1[1], dz = o2[2] - o1[2], l = Math.sqrt(dx * dx + dy * dy) || 1, kurs = Math.atan2(dy, dx), f = -xt / (xp - xt);
      naTrasie(a, xp + 0.7, o3); const sk = clamp(katRoz(Math.atan2(o3[1] - o2[1], o3[0] - o2[0]) - kurs), -0.62, 0.62); a.skret = (a.skret ?? sk) + (sk - (a.skret ?? sk)) * Math.min(1, dt * 10); const kap = Math.tan(a.skret) / (xp - xt);
      rek[o] = o1[0] + dx * f; rek[o + 1] = o1[1] + dy * f; rek[o + 2] = o1[2] + dz * f; rek[o + 3] = kurs; const boczne = a.v * a.v * kap;
      rek[o + R.pochylenie] = Math.atan2(dz, l) + clamp(a.a * 0.0042, -0.026, 0.014); rek[o + R.przechyl] = clamp(boczne * 0.0075, -0.03, 0.03); rek[o + R.obrot] = a.droga % 4096; rek[o + R.skret] = a.skret;
      const syg = M[a.m].sluzba && a.alarm; rek[o + R.swiatla] = sw | (a.stop ? SW.stop : 0) | (a.kier > 0 ? SW.kierL : a.kier < 0 ? SW.kierP : 0) | SW.tablica | (syg ? SW.sygnal : 0); rek[o + R.latarnia] = latarnia ? latarnia(rek[o], rek[o + 1]) : 0;
    }
    for (const a of loty) {
      const o = a.slot * REKORD, t = a.k.tor; t.w(a.s, o1); t.w(a.s + 3.0, o2); t.w(a.s - 3.0, o3); let dx = o2[0] - o3[0], dy = o2[1] - o3[1]; const hor = Math.sqrt(dx * dx + dy * dy), cel = hor > 0.8 ? Math.atan2(dy, dx) : a.kurs ?? 0; if (a.kurs === null) a.kurs = cel;
      const od = katRoz(cel - a.kurs), w = clamp(od * 3.2, -1.1, 1.1); a.kurs += w * dt; a.om = (a.om ?? 0) + (w - (a.om ?? 0)) * Math.min(1, dt * 5);
      // przechył do środka zakrętu z przyspieszenia bocznego, nos w dół przy przyspieszaniu, gondole prowadzą
      const prz = clamp(-Math.atan2(a.v * a.om, G) * 0.62, -0.40, 0.40), po = clamp(-a.a * 0.034 - a.v * 0.0011, -0.13, 0.12), vz = (o2[2] - o3[2]) / 6 * a.v; a.prze += (prz - a.prze) * Math.min(1, dt * 3.4); a.poch += (po - a.poch) * Math.min(1, dt * 2.6); a.wych += (clamp(a.v * 0.0135 + a.a * 0.055, -0.30, 0.52) - a.wych) * Math.min(1, dt * 2.8);
      const h = Math.max(0, o1[2] - zGr(o1[0], o1[1])); const c = a.stoi && h < 0.4 ? 0.02 : clamp(0.55 + vz * 0.09 + Math.abs(a.a) * 0.07 + Math.abs(a.prze) * 0.3, 0.25, 1); a.ciag += (c - a.ciag) * Math.min(1, dt * 2.2); a.kat = (a.kat + dt * (4 + 15 * Math.min(1, a.ciag * 1.6))) % (Math.PI * 2 * 35);
      rek[o] = o1[0]; rek[o + 1] = o1[1]; rek[o + 2] = o1[2] + (a.stoi ? 0 : Math.sin(czas * 1.3 + a.slot) * 0.02); rek[o + 3] = a.kurs; rek[o + R.pochylenie] = a.poch; rek[o + R.przechyl] = a.prze; rek[o + R.obrot] = a.kat; rek[o + R.skret] = h; rek[o + R.ciag] = a.ciag; rek[o + R.wychyl] = a.wych;
      const om = a.om; rek[o + R.swiatla] = sw | SW.tablica | (a.a < -0.8 ? SW.stop : 0) | (Math.abs(om) > 0.12 && a.v > 2 ? (om > 0 ? SW.kierL : SW.kierP) : 0) | (a.nazwa === 'patrol' && a.alarm ? SW.sygnal : 0); rek[o + R.latarnia] = latarnia ? Math.max(0.16, latarnia(o1[0], o1[1]) * clamp(1 - h / 14, 0, 1)) : 0;   // poświata miasta od dołu, żeby kadłub nie ginął nocą
    }
  }
  const KROK = 1 / 30; let reszta = 0;
  return {
    auta, loty, el, korytarze: kor, get czas() { return czas; },
    krok(dt, noc = 0, latarnia = null) { reszta = Math.min(reszta + dt, 0.25); while (reszta >= KROK) { reszta -= KROK; czas += KROK; krokAut(KROK); krokLotow(KROK); } wpisz(dt, noc, latarnia); },
    /** Stan świateł na pasach dochodzących do skrzyżowań: [x, y, z, kierunek, zielone]. */
    sygnaly() { const out = []; for (const e of el) if (e.skrz && e.skrz.ramiona.length && e.pas.k === 0) { const p = e.tor.p, n = p.length; out.push([p[n - 3], p[n - 2], p[n - 1], Math.atan2(p[n - 2] - p[n - 5], p[n - 3] - p[n - 6]), zielone(e) ? 1 : 0]); } return out; },
    zwolnij() { for (const a of [...auta, ...loty]) poj.usun(a.slot); auta.length = loty.length = 0; }
  };
}

/** Pętla korytarza z łukami w narożach: prostokąt (x0, y0)–(x1, y1) na wysokości z nad terenem. */
export function petlaKorytarza(x0, y0, x1, y1, z, r, h, { kier = 1, krok = 4 } = {}) {
  const p = [], ark = (cx, cy, a0) => { const n = Math.ceil(Math.PI / 2 * r / krok); for (let i = 0; i < n; i++) { const a = a0 + Math.PI / 2 * i / n; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }, pr = (ax, ay, bx, by) => { const l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2), n = Math.max(1, Math.ceil(l / krok)); for (let i = 0; i < n; i++) p.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]); };
  pr(x0 + r, y0, x1 - r, y0); ark(x1 - r, y0 + r, -Math.PI / 2); pr(x1, y0 + r, x1, y1 - r); ark(x1 - r, y1 - r, 0); pr(x1 - r, y1, x0 + r, y1); ark(x0 + r, y1 - r, Math.PI / 2); pr(x0, y1 - r, x0, y0 + r); ark(x0 + r, y0 + r, Math.PI);
  if (kier < 0) p.reverse(); p.push(p[0]);
  // wysokość nad terenem wygładzona wzdłuż toru
  const zz = p.map(([x, y]) => h(x, y)), n = p.length - 1, out = []; for (let i = 0; i <= n; i++) { let s = 0; for (let k = -12; k <= 12; k++) s += zz[(i + k + n * 2) % n]; out.push(p[i][0], p[i][1], z + s / 25); } return Float32Array.from(out);
}

/** Pętla z lądowiskiem: dolot łukiem, pionowe zejście, postój, wznoszenie i powrót. Zwraca { punkty, postoje }. */
export function petlaLadowania(px, py, z, h, { r = 34, czas = 7, zPad = 0.2 } = {}) {
  const g = h(px, py) + zPad, p = [], dl = 60, k = (x, y, q) => p.push(x, y, q); const N = 26;
  for (let i = 0; i < 20; i++) { const f = i / 20; k(px - dl * (1 - f), py, g + (z - g) * (0.42 + 0.58 * (1 - f) ** 1.6)); }
  const zd = g + (z - g) * 0.42; for (let i = 0; i < 12; i++) k(px, py, zd + (g - zd) * i / 12); const iP = p.length / 3; k(px, py, g); for (let i = 1; i < 12; i++) k(px, py, g + (zd - g) * i / 12);
  for (let i = 0; i < 20; i++) { const f = i / 20; k(px + dl * f, py, g + (z - g) * (0.42 + 0.58 * f ** 0.7)); }
  for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + Math.PI * i / N; k(px + dl + Math.cos(a) * r, py + r + Math.sin(a) * r, z); } for (let i = 0; i < 24; i++) k(px + dl - 2 * dl * i / 24, py + 2 * r, z); for (let i = 0; i < N; i++) { const a = Math.PI / 2 + Math.PI * i / N; k(px - dl + Math.cos(a) * r, py + r + Math.sin(a) * r, z); }
  k(p[0], p[1], p[2]); const punkty = Float32Array.from(p), t = new Tor(punkty, true); return { punkty, postoje: [{ s: t.c[iP], czas }] };
}
