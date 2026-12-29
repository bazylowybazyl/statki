// City builder — PRAWDZIWA PLANETA POD MIASTEM (czysty JS: przeglądarka, Node; bez three i DOM).
//
//  - `TerenPlanety` — wysokość gruntu i woda w metrach miasta: x — wschód, y — północ, z = 0 to poziom lądowiska.
//    Ta sama `probka`, z której korzystają lot, kamera i korzenie roślin, więc logika i obraz mówią o tym samym gruncie.
//  - `WysokoscMiasta` (`wysokoscMiasta.js`) — gładka wysokość `h`, na której stoją drogi, strefy i budynki. Droga ma granicę
//    nachylenia wzdłuż osi, strefa granicę nachylenia gruntu (`problemyTerenu`, `TerenPlanety.wolno`).
//  - `PoleZabudowy` — kratka wokół miasta: odległość od zabudowy, od wszystkiego, co usuwa rośliny (także mostów), i wysokość
//    gruntu po robotach `f`: `h`, a pod drogą i działką równa w poprzek. Odległości liczą się ze wzorów, nie z rastra, więc
//    krawędź drogi jest prosta także przy oczku kilku metrów. Siatkę drogi i grunt planety kładzie ta sama kratka `f`
//    łamana na te same trójkąty (`ziemia`), dlatego jedno nie przebija drugiego (`naTerenie.js`, `dema/budowa-miasta/terenMiasta.tsl.js`).
//  - MOST NAD WODĄ powstaje sam: `mostyNadWoda` znajduje wodę na trasie i wynosi nad nią jezdnię łukiem od brzegu do brzegu.
import { probka } from '../planeta21/pole.js';
import { odlKsztaltu, ramkaKsztaltu } from '../cityPlan/ksztalty.js';
import { CYTADELA, polSzerokosci } from './katalogBudowy.js';
import { rodzajKrawedzi, zW } from './poziomyDrog.js';
import { BUDOWLE, naSwiat } from './budowleBudowy.js';
import { brylyPolaczen } from './trasaPolaczen.js';
import { brylyTunelu, krawedzTunelu, problemyTunelu, przekrojTunelu, tuneleStanu } from './tunelePlanety.js';
import { WYSOKOSC, WysokoscMiasta, udzialTerenu } from './wysokoscMiasta.js';
import { brylyParku, problemParku } from './parkiBudowy.js';
import { wersjaDrog } from './drogiOsiedli.js';
import { brylyOsiedla } from './osiedleGrunt.js';
import { KratkaTarasow, oczkaTarasu } from './tarasyOsiedla.js';

export const TEREN = Object.freeze({
  /** Najwięcej ziemi do ścięcia albo dosypania pod działką budowli osobnej [m]. */
  roznica: 14,
  /** Droga i strefa nie podchodzą do lustra wody bliżej niż tyle [m]. */
  odWody: 24,
  /** Co ile metrów droga sprawdza wodę pod osią i brzegami. */
  krok: 12
});
/** Most nad wodą: przyczółek dalej od brzegu o tyle [m], odstęp punktów łuku, strzałka (najwyżej, ułamek długości), prześwit. */
export const MOST = Object.freeze({ przyczolek: 8, krok: 28, strzalka: 9, naMetr: 0.014, najkrotszy: 30, scal: 70, nadWoda: 0.8 });

export class TerenPlanety {
  /** `p` — pole planety (`przygotujPole`), `miejsce` — { lon, lat, wysokosc } środka miasta. */
  constructor(p, { lon, lat, wysokosc }) {
    const c = Math.cos(lat);
    this.p = p; this.h0 = wysokosc;
    this.Z = [-Math.cos(lon) * c, Math.sin(lat), Math.sin(lon) * c];
    this.E = [Math.sin(lon), 0, Math.cos(lon)];
    const { Z, E } = this;
    this.N = [Z[1] * E[2] - Z[2] * E[1], Z[2] * E[0] - Z[0] * E[2], Z[0] * E[1] - Z[1] * E[0]];
    this.przygotuj();
  }
  przygotuj() {
    this.s = {}; this.w = { z: 0, woda: 0 };
    this.pamiec = new Map();
    this.wysokoscMiasta = new WysokoscMiasta((x, y) => this.punkt(x, y).z);
    /** Wysokość miasta bez dróg [m]: gładki teren. */
    this.baza = (x, y) => this.wysokoscMiasta.h(x, y);
  }

  /** Grunt w punkcie miasta: { z — wysokość nad poziomem lądowiska [m] (na wodzie lustro), woda — odległość od brzegu [m], ujemna w wodzie }. */
  punkt(x, y) {
    const { p, Z, E, N, s, w } = this, R = p.R;
    const X = R * Z[0] + x * E[0] + y * N[0], Y = R * Z[1] + x * E[1] + y * N[1], T = R * Z[2] + x * E[2] + y * N[2];
    probka(p, Math.atan2(T, -X), Math.atan2(Y, Math.sqrt(X * X + T * T)), s);
    // Miasto stoi na płaszczyźnie, a kula ucieka spod niej: 5 km od środka to dwa metry.
    w.z = s.h - this.h0 - (x * x + y * y) / (2 * R);
    // Przy cytadeli ziemię wyrównało już lądowanie.
    const r2 = x * x + y * y, kres = WYSOKOSC.plyta[1];
    if (r2 < kres * kres) w.z *= udzialTerenu(Math.sqrt(r2));
    // Rzeka i jezioro mają odległość w oczkach pola, morze poznajemy po wysokości.
    const oczko = Math.PI * R / p.h;
    w.woda = Math.min(s.brt, s.jezioro) * oczko;
    if (s.teren < 1.5) w.woda = Math.min(w.woda, (s.teren - 1.5) * 20);
    return w;
  }
  wysokosc(x, y) { return this.punkt(x, y).z; }

  /** Dlaczego strefa nie powstanie w punkcie: '' — wolno, 'woda', 'stromo'. */
  powod(x, y) {
    if (this.punkt(x, y).woda < TEREN.odWody) return 'woda';
    return this.wysokoscMiasta.nachylenie(x, y) > WYSOKOSC.strefa ? 'stromo' : '';
  }
  wolno(x, y) { return !this.powod(x, y); }

  /** Czy pas o połowie szerokości `pol` wzdłuż A–B dotyka wody? Wynik pamiętany. */
  woda(ax, ay, bx, by, pol) {
    const klucz = `${Math.round(ax * 10)},${Math.round(ay * 10)},${Math.round(bx * 10)},${Math.round(by * 10)},${pol}`;
    let wynik = this.pamiec.get(klucz);
    if (wynik !== undefined) return wynik;
    wynik = false;
    const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy) || 1e-9, n = Math.max(1, Math.ceil(L / TEREN.krok));
    const nx = -dy / L * pol, ny = dx / L * pol;
    for (let i = 0; i <= n && !wynik; i++) for (let b = -1; b <= 1 && !wynik; b++) {
      wynik = this.punkt(ax + dx * i / n + nx * b, ay + dy * i / n + ny * b).woda < TEREN.odWody - 1;
    }
    if (this.pamiec.size > 20000) this.pamiec.clear();
    this.pamiec.set(klucz, wynik);
    return wynik;
  }
}

const procent = v => `${Math.round(v * 100)}%`;
const PROGI = { dojazd: 'drogi jednopasmowej', ulica: 'drogi dwupasmowej', aleja: 'drogi trzypasmowej', arteria: 'drogi czteropasmowej' };

/** Drogi i budowle stanu na wodzie albo stromiźnie, w kształcie problemów skrzyżowań: [{ klucz, x, y, opis }]. */
export function problemyTerenu(teren, stan) {
  if (!teren) return [];
  const out = [], W = stan.wezly, H = teren.wysokoscMiasta;
  for (const k of stan.krawedzie) {
    const A = W[k.a], B = W[k.b];
    const miejsce = `${Math.round(A.x)},${Math.round(A.y)}|${Math.round(B.x)},${Math.round(B.y)}`;
    if (rodzajKrawedzi(W, k) || krawedzTunelu(W, k)) continue;
    if (teren.woda(A.x, A.y, B.x, B.y, polSzerokosci(k.klasa))) { out.push({ klucz: `tw${miejsce}`, x: A.x, y: A.y, opis: 'woda: za blisko brzegu, żeby położyć drogę w gruncie' }); continue; }
    const n = H.naOdcinku(A.x, A.y, B.x, B.y), granica = WYSOKOSC.nachylenie[k.klasa] ?? 0.15;
    if (n.n > granica * (k.zakret || k.pierscien ? 1.25 : 1) + 0.002) {
      out.push({ klucz: `tn${miejsce}`, x: n.x, y: n.y, opis: `za stromo: ${procent(n.n)}, najwięcej ${procent(granica)} dla ${PROGI[k.klasa] ?? 'tej drogi'} — poprowadź ją ukosem do zbocza` });
    }
  }
  for (const t of tuneleStanu(stan, teren)) {
    // Wynik zależy tylko od osi tunelu, a przekrój to setki próbek terenu.
    const klucz = `tunel ${t.klucz}`;
    if (!teren.pamiec.has(klucz)) teren.pamiec.set(klucz, problemyTunelu(przekrojTunelu(t, teren), teren));
    for (const q of teren.pamiec.get(klucz)) out.push({ klucz: `tt${Math.round(q.x)},${Math.round(q.y)}`, x: q.x, y: q.y, opis: q.opis });
  }
  for (const b of stan.budowle || []) {
    const k = BUDOWLE[b.rodzaj];
    if (!k) continue;
    if (k.obraz === 'park') { const opis = problemParku(b, teren); if (opis) out.push({ klucz: `tb${b.id}`, x: b.x, y: b.y, opis }); continue; }
    const z = wysokoscDzialki(teren, b, k);
    let woda = false, roznica = 0;
    for (let i = 0; i <= 4 && !woda; i++) for (let j = 0; j <= 4 && !woda; j++) {
      const [x, y] = naSwiat(b, (i / 4 - 0.5) * k.dl, (j / 4 - 0.5) * k.gl), q = teren.punkt(x, y);
      woda = q.woda < TEREN.odWody; roznica = Math.max(roznica, Math.abs(q.z - z));
    }
    if (woda) out.push({ klucz: `tb${b.id}`, x: b.x, y: b.y, opis: 'woda: budowla nie zmieści się na brzegu' });
    else if (roznica > TEREN.roznica) out.push({ klucz: `tb${b.id}`, x: b.x, y: b.y, opis: `zbocze: pod budowlą trzeba by przesunąć ${Math.round(roznica)} m ziemi, najwięcej ${TEREN.roznica} m` });
  }
  return out;
}

/** Działka budowli osobnej jest pozioma, na wysokości drogi przed jej frontem. */
export function wysokoscDzialki(teren, b, k = BUDOWLE[b.rodzaj]) {
  const [x, y] = naSwiat(b, 0, -k.gl / 2 - 6);
  return teren.baza(x, y);
}

/**
 * MOSTY NAD WODĄ na trasie nowej drogi. `pts` — łamana, `zs` — wysokości nad gruntem [m]. Zwraca { pts, zs } z punktami
 * przęseł (jezdnia łukiem od przyczółka do przyczółka) albo { blad }. Bez wody zwraca to, co dostała.
 */
export function mostyNadWoda(teren, pts, zs, klasa) {
  const pol = polSzerokosci(klasa), cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  const wPunkcie = s => {
    let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
    const d = cum[i] - cum[i - 1] || 1e-9, u = Math.max(0, Math.min(1, (s - cum[i - 1]) / d)), A = pts[i - 1], B = pts[i];
    return { x: A[0] + (B[0] - A[0]) * u, y: A[1] + (B[1] - A[1]) * u, z: zs[i - 1] + (zs[i] - zs[i - 1]) * u, nx: -(B[1] - A[1]) / d, ny: (B[0] - A[0]) / d };
  };
  const mokro = s => { const q = wPunkcie(s); for (const b of [-pol, 0, pol]) if (teren.punkt(q.x + q.nx * b, q.y + q.ny * b).woda < TEREN.odWody) return true; return false; };
  const n = Math.max(1, Math.ceil(L / 6)), przesla = [];
  for (let i = 0; i <= n; i++) {
    const s = L * i / n;
    if (!mokro(s)) continue;
    const o = przesla[przesla.length - 1];
    if (o && s - o[1] < MOST.scal) o[1] = s; else przesla.push([s, s]);
  }
  if (!przesla.length) return { pts, zs };
  for (const p of przesla) {
    p[0] -= 6 + MOST.przyczolek; p[1] += 6 + MOST.przyczolek;
    if (p[0] < 0 || p[1] > L) return { blad: p[0] < 0 ? 'droga zaczyna się w wodzie: most stawia się od brzegu do brzegu' : 'droga kończy się w wodzie: poprowadź most aż na drugi brzeg' };
    const brak = MOST.najkrotszy - (p[1] - p[0]);
    if (brak > 0) { p[0] = Math.max(0, p[0] - brak / 2); p[1] = Math.min(L, p[1] + brak / 2); }
  }
  const r2 = v => Math.round(v * 100) / 100, wP = [], wZ = [];
  const dodaj = (x, y, z) => { const o = wP[wP.length - 1]; if (o && Math.hypot(o[0] - x, o[1] - y) < 0.6) { wZ[wZ.length - 1] = Math.max(wZ[wZ.length - 1], z); return; } wP.push([r2(x), r2(y)]); wZ.push(r2(z)); };
  let i = 0;
  for (const [s0, s1] of przesla) {
    for (; i < pts.length && cum[i] < s0 - 0.5; i++) dodaj(pts[i][0], pts[i][1], zs[i]);
    const A = wPunkcie(s0), B = wPunkcie(s1), zA = A.z + teren.baza(A.x, A.y), zB = B.z + teren.baza(B.x, B.y), dl = s1 - s0;
    const strzalka = Math.min(MOST.strzalka, dl * MOST.naMetr);
    // Punkty łuku i załamania trasy w obrębie przęsła, po kolei.
    const S = [s0], ile = Math.max(2, Math.ceil(dl / MOST.krok));
    for (let k = 1; k < ile; k++) S.push(s0 + dl * k / ile);
    for (; i < pts.length && cum[i] <= s1 + 0.5; i++) if (cum[i] > s0 + 0.5 && cum[i] < s1 - 0.5) S.push(cum[i]);
    S.push(s1);
    S.sort((a, b) => a - b);
    S.forEach((s, k) => {
      const q = wPunkcie(s), t = (s - s0) / dl, brzeg = k === 0 || k === S.length - 1;
      const nad = zA + (zB - zA) * t + 4 * strzalka * t * (1 - t) - teren.baza(q.x, q.y);
      dodaj(q.x, q.y, brzeg ? q.z : Math.max(MOST.nadWoda, q.z, nad));
    });
  }
  for (; i < pts.length; i++) dodaj(pts[i][0], pts[i][1], zs[i]);
  return { pts: wP, zs: wZ, mosty: przesla.length };
}

/** Jezdnia mostu niżej niż tyle nad ziemią leży na nasypie z gruntu, nie na filarach [m]. */
const NASYP = 2.5;
/** Odcinki krawędzi mostu, które leżą na ziemi: [[t0, t1]], i wysokości jej końców. Wynik pamiętany. */
function nasypyMostu(teren, A, B) {
  const klucz = `n${A.x},${A.y},${zW(A)}|${B.x},${B.y},${zW(B)}`;
  let w = teren.pamiec.get(klucz);
  if (w) return w;
  const zA = teren.baza(A.x, A.y) + zW(A), zB = teren.baza(B.x, B.y) + zW(B), n = Math.max(4, Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / 6)), odcinki = [];
  for (let i = 0, trwa = null; i <= n; i++) {
    const t = i / n, q = teren.punkt(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t), nisko = q.woda > 6 && zA + (zB - zA) * t - q.z < NASYP;
    if (!nisko) { trwa = null; continue; }
    if (trwa) trwa[1] = t; else odcinki.push(trwa = [t, t]);
  }
  w = { zA, zB, odcinki };
  teren.pamiec.set(klucz, w);
  return w;
}

/**
 * Waga drogi w kratce wysokości: największa na jej osi, a za końcem odcinka prawie żadna. Bez tego przy każdym węźle oba odcinki
 * liczyłyby się po równo, także ten, który tam nie sięga, i jezdnia miałaby garb.
 */
function wagaDrogi(ax, ay, dx, dy) {
  const L = Math.sqrt(dx * dx + dy * dy) || 1e-9, ux = dx / L, uy = dy / L;
  return (x, y) => {
    const s = (x - ax) * ux + (y - ay) * uy, w = (y - ay) * ux - (x - ax) * uy, poza = Math.max(0, -s, s - L);
    return 1 / ((1 + w * w / 25) * (1 + poza * poza / 9));
  };
}

/** Krąg pod cytadelą, który jest wyrównany od lądowania [m]. */
export const KRAG_CYTADELI = 205;

/**
 * Bryły zabudowy stanu: [{ klucz, x0, y0, x1, y1, odl(x, y), wys(x, y)?, most? }]. `wys` — wysokość, na której grunt pod bryłą
 * jest równy w poprzek (bez `teren` nie ma jej wcale). `most` — jezdnia nad gruntem: usuwa rośliny, ziemi nie rusza.
 * Tunel pod ziemią gruntu nie zajmuje. Droga osiedla (`wStrefie`) leży w bryle swojej strefy: wyrównuje grunt pasem o własnej szerokości
 * (`plasko`, `przejscie`), a odległości nie zmienia.
 */
export function brylyZabudowy(stan, strefy = [], teren = null) {
  const out = [];
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b], rodzaj = A && B ? rodzajKrawedzi(stan.wezly, k) : 2;
    // Tunel sam robi otwór w gruncie i mury (`tunelePlanety.js`), nasyp zasypałby mu wykop.
    if (rodzaj === 2 || (teren && krawedzTunelu(stan.wezly, k))) continue;
    const r = polSzerokosci(k.klasa), ax = A.x, ay = A.y, dx = B.x - ax, dy = B.y - ay, l2 = dx * dx + dy * dy || 1e-9, most = !!teren && rodzaj === 1;
    const rzut = (x, y) => Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), waga = wagaDrogi(ax, ay, dx, dy);
    out.push({ klucz: `${most ? 'm' : 'd'}${ax},${ay},${B.x},${B.y},${r}`, most, x0: Math.min(ax, B.x) - r, y0: Math.min(ay, B.y) - r, x1: Math.max(ax, B.x) + r, y1: Math.max(ay, B.y) + r,
      odl(x, y) {
        const t = rzut(x, y), qx = ax + dx * t - x, qy = ay + dy * t - y;
        return Math.sqrt(qx * qx + qy * qy) - r;
      },
      wys: teren && !most ? (x, y) => { const t = rzut(x, y); return teren.baza(ax + dx * t, ay + dy * t); } : null, waga });
    if (!most) continue;
    const { zA, zB, odcinki } = nasypyMostu(teren, A, B);
    for (const [t0, t1] of odcinki) {
      const naZiemi = (x, y) => Math.max(t0, Math.min(t1, rzut(x, y))), X = [ax + dx * t0, ax + dx * t1], Y = [ay + dy * t0, ay + dy * t1];
      out.push({ klucz: `n${ax},${ay},${zA}|${B.x},${B.y},${zB}|${t0},${r}`, x0: Math.min(...X) - r, y0: Math.min(...Y) - r, x1: Math.max(...X) + r, y1: Math.max(...Y) + r,
        odl(x, y) { const t = naZiemi(x, y), qx = ax + dx * t - x, qy = ay + dy * t - y; return Math.sqrt(qx * qx + qy * qy) - r; },
        wys: (x, y) => zA + (zB - zA) * naZiemi(x, y), waga: wagaDrogi(X[0], Y[0], X[1] - X[0], Y[1] - Y[0]) });
    }
  }
  // Dojazd do tunelu, dopóki leży na ziemi. Wykop i tunel zostawiają grunt naturalny.
  if (teren) for (const t of tuneleStanu(stan, teren)) {
    const klucz = `bt${t.klucz}`;
    if (!teren.pamiec.has(klucz)) teren.pamiec.set(klucz, brylyTunelu(t, przekrojTunelu(t, teren)).map(b => (b.os ? { ...b, waga: wagaDrogi(...b.os) } : b)));
    out.push(...teren.pamiec.get(klucz));
  }
  const c = stan.cytadela;
  if (c) {
    const r = Math.max(KRAG_CYTADELI, (c.bok || CYTADELA.bok) / 2);
    out.push({ klucz: `c${c.x},${c.y}`, x0: c.x - r, y0: c.y - r, x1: c.x + r, y1: c.y + r, odl: (x, y) => Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2) - r });
  }
  for (const b of stan.budowle || []) {
    const k = BUDOWLE[b.rodzaj];
    if (!k) continue;
    if (k.obraz === 'park') { out.push(...brylyParku(b, teren)); continue; }          // park idzie za stokiem
    const cs = Math.cos(b.obrot), sn = Math.sin(b.obrot), hx = k.dl / 2, hy = k.gl / 2, r = Math.sqrt(hx * hx + hy * hy), z = teren ? wysokoscDzialki(teren, b, k) : 0;
    out.push({ klucz: `b${b.id},${b.rodzaj},${b.x},${b.y},${b.obrot}`, x0: b.x - r, y0: b.y - r, x1: b.x + r, y1: b.y + r,
      odl(x, y) {
        const dx = x - b.x, dy = y - b.y, u = Math.abs(dx * cs + dy * sn) - hx, v = Math.abs(dy * cs - dx * sn) - hy, a = Math.max(u, 0), e = Math.max(v, 0);
        return Math.sqrt(a * a + e * e) + Math.min(0, Math.max(u, v));
      },
      wys: teren ? () => z : null, dzialka: teren ? { x: b.x, y: b.y, cs, sn, hx, hy, z } : null });
  }
  out.push(...brylyPolaczen(stan));                                                  // linie i rury: wąski pas bez drzew, ziemia zostaje
  for (const s of strefy) {
    if (!s.ksztalt) continue;
    const r = ramkaKsztaltu(s.ksztalt), K = s.ksztalt;
    out.push({ klucz: `s${s.klucz}`, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, odl: (x, y) => odlKsztaltu(K, x, y) });
    if (!teren || !wersjaDrog(s.klucz)) continue;
    const kl = `os${s.klucz}`;
    if (!teren.pamiec.has(kl)) teren.pamiec.set(kl, brylyOsiedla(s, teren.baza));
    out.push(...teren.pamiec.get(kl));
  }
  return out;
}

/** Droga jest równa w poprzek do `plasko` m od krawężnika, potem w `przejscie` m grunt wraca do gładkiego terenu. */
const POPRZECZKA = { plasko: 11.5, przejscie: 46 };
const ZASIEG_F = POPRZECZKA.plasko + POPRZECZKA.przejscie;
/** Jak daleko bryła zmienia wysokość gruntu [m]. */
const zasiegWysokosci = (b) => (b.przejscie ? b.plasko + b.przejscie : ZASIEG_F);

/**
 * DZIAŁKI BUDOWLI (kasyno, hotel, elektrownia…): stoją poziomo, a kratka wysokości ma oczko 8 m, więc przejście do wyższego sąsiada albo drogi
 * wypadało na niższej działce i zasypywało jej brzeg. Ziemia w prostokącie działki nie wychodzi więc nad jej poziom: tutaj w `wysokosc` i
 * `wysokoscPo`, na karcie w `terenMiasta.tsl.js`. `f` zostaje bez zmian, bo leżą na niej jezdnie i chodniki. `ile` — najwięcej numerów (0 — brak
 * działki), `styk` — tyle od brzegu działka ma pierwszeństwo w spornym oczku, `zapas` — tyle [m] poza brzegiem karta może zacząć ścinanie.
 */
export const DZIALKA = Object.freeze({ ile: 256, styk: 1, zapas: 6 });
/** Jak głęboko punkt leży poza prostokątem działki [m], w środku ujemnie. */
const pozaDzialka = (q, x, y) => { const dx = x - q.x, dy = y - q.y; return Math.max(Math.abs(dx * q.cs + dy * q.sn) - q.hx, Math.abs(dy * q.cs - dx * q.sn) - q.hy); };

/** Kratka N × N co `oczko` m wokół środka miasta: `d` odległość od zabudowy, `r` od wszystkiego nad roślinami, `f` wysokość gruntu. */
export class PoleZabudowy {
  constructor({ N = 1536, oczko = 8, zasieg = 260 } = {}) {
    this.N = N; this.oczko = oczko; this.zasieg = zasieg; this.x0 = -N * oczko / 2;
    this.d = new Float32Array(N * N).fill(zasieg);
    this.r = new Float32Array(N * N).fill(zasieg);
    this.f = new Float32Array(N * N);
    /** Które oczka mają już wysokość w `f`: gładki teren kosztuje, a zależy tylko od planety. */
    this.maF = new Uint8Array(N * N);
    this.bryly = new Map();
    this.teren = null;
    this.ramka = null;
    /** Gdzie ostatnie `ustaw` mogło zmienić wysokość gruntu: { x0, y0, x1, y1 } [m] albo null. */
    this.zmianaWysokosci = null;
    /**
     * TARASY DOMÓW (`tarasyOsiedla.js`): klucz strefy → wynik `krokiTarasow`, kratka ich czworokątów i id domu → poziom gruntu pod nim. `f` zostaje
     * bez nich: taras to skok wysokości na murze, którego kratka 8 m nie odda. `sciete` — ile tarasów zakrywa oczko: tam grunt planety znika.
     */
    this.tarasy = new Map(); this.kratkaTarasow = new KratkaTarasow(); this.podlogi = new Map();
    this.sciete = new Uint8Array(N * N); this.ramkaTarasow = null;
    /** Działki budowli (`DZIALKA`): klucz bryły → numer, numer → działka, numer działki w każdym oczku (0 — żadna) i oczka, które go mają. */
    this.numery = new Map(); this.sloty = new Array(DZIALKA.ile).fill(null); this.wDzialce = new Uint8Array(N * N); this.oczkaDzialek = [];
  }

  /** Numery działek po zmianie brył. Działka zachowuje swój numer, a oczko między dwiema bierze niższą. */
  ustawDzialki(bryly) {
    const { numery, sloty, wDzialce, N, x0, oczko } = this, h = oczko / 2;
    for (const [k, nr] of numery) if (!bryly.has(k)) { numery.delete(k); sloty[nr] = null; }
    for (const [k, b] of bryly) if (b.dzialka && !numery.has(k)) { const nr = sloty.indexOf(null, 1); if (nr < 0) break; numery.set(k, nr); sloty[nr] = b.dzialka; }
    for (const o of this.oczkaDzialek) wDzialce[o] = 0;
    this.oczkaDzialek.length = 0;
    // Najpierw oczka, których działka dotyka, potem sam zapas wokół niej.
    for (const m of [DZIALKA.styk, DZIALKA.zapas]) {
      const dotad = m === DZIALKA.styk ? null : wDzialce.slice();
      for (const nr of numery.values()) {
        const q = sloty[nr], c = Math.abs(q.cs), s = Math.abs(q.sn), rx = c * (q.hx + m) + s * (q.hy + m) + h, ry = s * (q.hx + m) + c * (q.hy + m) + h;
        const i0 = Math.max(0, Math.ceil((q.x - rx - x0) / oczko - 0.5)), i1 = Math.min(N - 1, Math.floor((q.x + rx - x0) / oczko - 0.5)), j0 = Math.max(0, Math.ceil((q.y - ry - x0) / oczko - 0.5)), j1 = Math.min(N - 1, Math.floor((q.y + ry - x0) / oczko - 0.5));
        for (let j = j0; j <= j1; j++) for (let i = i0, o = j * N + i0; i <= i1; i++, o++) {
          if (pozaDzialka(q, x0 + (i + 0.5) * oczko, x0 + (j + 0.5) * oczko) > m + h * (c + s) || (dotad && dotad[o])) continue;
          if (!wDzialce[o]) this.oczkaDzialek.push(o); else if (sloty[wDzialce[o]].z <= q.z) continue;
          wDzialce[o] = nr;
        }
      }
    }
  }
  /** Działka budowli, w której leży punkt, albo null. */
  dzialka(x, y) {
    const { N, x0, oczko } = this, i = Math.floor((x - x0) / oczko), j = Math.floor((y - x0) / oczko), q = i >= 0 && j >= 0 && i < N && j < N ? this.sloty[this.wDzialce[j * N + i]] : null;
    return q && pozaDzialka(q, x, y) < 0 ? q : null;
  }

  /** Tarasy strefy `klucz` albo null, gdy strefa znika. Zwraca ramkę { x0, y0, x1, y1 }, w której zmieniła się wysokość, albo null. */
  ustawTarasy(klucz, T) {
    const { tarasy, kratkaTarasow: K, podlogi, sciete, N } = this, stare = tarasy.get(klucz), r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const oczka = (X, d) => { for (const q of X.pola) for (const o of oczkaTarasu(q, this)) { sciete[o] += d; const i = o % N, j = (o - i) / N, w = this.ramkaTarasow ??= [N, N, -1, -1]; if (i < w[0]) w[0] = i; if (j < w[1]) w[1] = j; if (i > w[2]) w[2] = i; if (j > w[3]) w[3] = j; } };
    const obejmij = (X) => { if (X.ramka) { r.x0 = Math.min(r.x0, X.ramka.x0); r.y0 = Math.min(r.y0, X.ramka.y0); r.x1 = Math.max(r.x1, X.ramka.x1); r.y1 = Math.max(r.y1, X.ramka.y1); } };
    if (stare) { for (const q of stare.pola) K.usun(q); for (const [id, L] of stare.podlogi) if (podlogi.get(id) === L) podlogi.delete(id); oczka(stare, -1); obejmij(stare); tarasy.delete(klucz); }
    if (T) { for (const q of T.pola) K.dodaj(q); for (const [id, L] of T.podlogi) podlogi.set(id, L); oczka(T, 1); obejmij(T); tarasy.set(klucz, T); }
    return r.x1 > r.x0 ? r : null;
  }

  /** Oczka, których środki leżą w ramce bryły powiększonej o `z`: [i0, j0, i1, j1]. */
  oczka(b, z) {
    const { x0, oczko, N } = this, od = v => Math.max(0, Math.ceil((v - x0) / oczko - 0.5)), dokad = v => Math.min(N - 1, Math.floor((v - x0) / oczko - 0.5));
    return [od(b.x0 - z), od(b.y0 - z), dokad(b.x1 + z), dokad(b.y1 + z)];
  }
  doloz(b, [a0, b0, a1, b1]) {
    const { d, r, N, x0, oczko } = this, [i0, j0, i1, j1] = this.oczka(b, this.zasieg);
    for (let j = Math.max(j0, b0); j <= Math.min(j1, b1); j++) {
      const y = x0 + (j + 0.5) * oczko;
      for (let i = Math.max(i0, a0), o = j * N + i; i <= Math.min(i1, a1); i++, o++) {
        const v = b.odl(x0 + (i + 0.5) * oczko, y);
        if (v < r[o]) r[o] = v;
        if (!b.most && v < d[o]) d[o] = v;
      }
    }
  }
  /** Oczka [i0, j0, i1, j1], które nie mają jeszcze wysokości, dostają gładki teren. */
  dopelnijWysokosc([i0, j0, i1, j1]) {
    const { teren, f, maF, N, x0, oczko } = this;
    if (!teren) return;
    for (let j = j0; j <= j1; j++) for (let i = i0, o = j * N + i0; i <= i1; i++, o++) if (!maF[o]) { f[o] = teren.baza(x0 + (i + 0.5) * oczko, x0 + (j + 0.5) * oczko); maF[o] = 1; }
  }
  /** Wysokość gruntu w oczkach [i0, j0, i1, j1]: średnia dróg i działek w pobliżu, z daleka gładki teren. */
  liczWysokosc([i0, j0, i1, j1]) {
    const { teren, f, N, x0, oczko } = this, szer = i1 - i0 + 1, n = szer * (j1 - j0 + 1);
    if (!teren || n <= 0) return;
    const licznik = new Float64Array(n), waga = new Float64Array(n), udzial = new Float32Array(n);
    for (const b of this.bryly.values()) {
      if (!b.wys) continue;
      const plasko = b.plasko ?? POPRZECZKA.plasko, przejscie = b.przejscie ?? POPRZECZKA.przejscie, zasieg = plasko + przejscie;
      const q = this.oczka(b, zasieg);
      for (let j = Math.max(j0, q[1]); j <= Math.min(j1, q[3]); j++) {
        const y = x0 + (j + 0.5) * oczko;
        for (let i = Math.max(i0, q[0]); i <= Math.min(i1, q[2]); i++) {
          const x = x0 + (i + 0.5) * oczko, d = b.odl(x, y);
          if (d >= zasieg) continue;
          const t = Math.min(1, 1 - (d - plasko) / przejscie), g = t * t * (3 - 2 * t), o = (j - j0) * szer + i - i0;
          const w = g / (Math.max(d, 0) + 0.6) ** 2 * (b.waga ? b.waga(x, y) : 1);
          licznik[o] += w * b.wys(x, y); waga[o] += w;
          if (g > udzial[o]) udzial[o] = g;
        }
      }
    }
    for (let j = j0, o = 0; j <= j1; j++) for (let i = i0; i <= i1; i++, o++) {
      const h = teren.baza(x0 + (i + 0.5) * oczko, x0 + (j + 0.5) * oczko);
      this.maF[j * N + i] = 1;
      f[j * N + i] = waga[o] > 0 ? h + udzial[o] * (licznik[o] / waga[o] - h) : h;
    }
  }

  /** Nowa lista brył. Liczy tylko to, co się zmieniło. Zwraca zmieniony prostokąt oczek [i0, j0, i1, j1] albo null. */
  ustaw(lista, teren = null) {
    if (teren !== this.teren) { this.teren = teren; this.bryly = new Map(); this.d.fill(this.zasieg); this.r.fill(this.zasieg); this.f.fill(0); this.maF.fill(0); this.ustawDzialki(this.bryly); }
    const nowe = new Map(lista.map(b => [b.klucz, b])), N = this.N, dodane = [], r = [N, N, -1, -1];
    const obejmij = q => { r[0] = Math.min(r[0], q[0]); r[1] = Math.min(r[1], q[1]); r[2] = Math.max(r[2], q[2]); r[3] = Math.max(r[3], q[3]); };
    const znikaja = [], w = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const ruszy = b => { if (!b.wys) return; const z = zasiegWysokosci(b) + this.oczko; w.x0 = Math.min(w.x0, b.x0 - z); w.y0 = Math.min(w.y0, b.y0 - z); w.x1 = Math.max(w.x1, b.x1 + z); w.y1 = Math.max(w.y1, b.y1 + z); };
    for (const [k, b] of this.bryly) if (!nowe.has(k)) { if (!b.wStrefie) znikaja.push(this.oczka(b, this.zasieg)); ruszy(b); }
    for (const [k, b] of nowe) if (!this.bryly.has(k)) { if (!b.wStrefie) dodane.push(b); ruszy(b); }
    this.zmianaWysokosci = w.x1 > w.x0 ? w : null;
    if (!znikaja.length && !dodane.length && !this.zmianaWysokosci) return null;
    this.bryly = nowe;
    this.ustawDzialki(nowe);
    if (znikaja.length) {
      const u = [N, N, -1, -1];
      for (const q of znikaja) { u[0] = Math.min(u[0], q[0]); u[1] = Math.min(u[1], q[1]); u[2] = Math.max(u[2], q[2]); u[3] = Math.max(u[3], q[3]); }
      for (let j = u[1]; j <= u[3]; j++) { this.d.fill(this.zasieg, j * N + u[0], j * N + u[2] + 1); this.r.fill(this.zasieg, j * N + u[0], j * N + u[2] + 1); }
      for (const b of nowe.values()) if (!b.wStrefie) this.doloz(b, u);
      obejmij(u);
    }
    for (const b of dodane) { const q = this.oczka(b, this.zasieg); this.doloz(b, [0, 0, N - 1, N - 1]); obejmij(q); }
    if (this.zmianaWysokosci) obejmij(this.oczka(w, 0));
    this.dopelnijWysokosc(r);
    // Wysokość rusza się tylko przy drogach i działkach, a odległość `d` daleko poza nimi.
    if (this.zmianaWysokosci) this.liczWysokosc(this.oczka(w, 0));
    return this.ramka = r;
  }

  /** Wartość pola `T` w punkcie, dwuliniowo — tak samo czyta je karta. */
  czytaj(T, x, y) {
    const { N, x0, oczko } = this, u = (x - x0) / oczko - 0.5, v = (y - x0) / oczko - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const i0 = Math.max(0, Math.min(N - 1, i)), i1 = Math.max(0, Math.min(N - 1, i + 1)), a = Math.max(0, Math.min(N - 1, j)) * N, b = Math.max(0, Math.min(N - 1, j + 1)) * N;
    return (T[a + i0] * (1 - f) + T[a + i1] * f) * (1 - g) + (T[b + i0] * (1 - f) + T[b + i1] * f) * g;
  }
  /**
   * Wysokość `f` w punkcie. Ziemia miasta to dwa płaskie trójkąty na oczko, z przekątną od węzła (i, j) do (i + 1, j + 1). Te same linie tną
   * siatki (`polozNaTerenie`) i te same trójkąty czyta planeta, więc warstwy leżące centymetr nad sobą nie mogą się przeciąć na żadnym stoku.
   */
  ziemia(x, y) {
    const { N, x0, oczko, f: T } = this, u = (x - x0) / oczko - 0.5, v = (y - x0) / oczko - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const i0 = Math.max(0, Math.min(N - 1, i)), i1 = Math.max(0, Math.min(N - 1, i + 1)), a = Math.max(0, Math.min(N - 1, j)) * N, b = Math.max(0, Math.min(N - 1, j + 1)) * N;
    const h0 = T[a + i0], h3 = T[b + i1], h = f >= g ? T[a + i1] : T[b + i0];
    return f >= g ? h0 + (h - h0) * f + (h3 - h) * g : h0 + (h - h0) * g + (h3 - h) * f;
  }
  /** Odległość od zabudowy [m]. */
  w(x, y) { return this.czytaj(this.d, x, y); }
  /** Wysokość, na której stoi zabudowa w punkcie [m], na tarasie domu i na działce budowli najwyżej jej poziom. Daleko od niej — gładki teren, bez planety 0. */
  wysokosc(x, y) {
    let h = this.bezTarasow(x, y);
    const b = this.numery.size ? this.dzialka(x, y) : null;
    if (b && h > b.z) h = b.z;
    if (!this.kratkaTarasow.ile) return h;
    const q = this.kratkaTarasow.w(x, y);
    return q && h > q.L ? q.L : h;
  }
  /** Ta sama wysokość sprzed ścięcia tarasów: na niej leżą siatki ulic i stref, a mury sięgają do niej. */
  bezTarasow(x, y) {
    if (!this.teren) return 0;
    return this.w(x, y) < this.zasieg - 2 * this.oczko ? this.ziemia(x, y) : this.teren.baza(x, y);
  }
  /** Grunt planety po robotach [m]. */
  wysokoscPo(teren, x, y) {
    const z = teren.wysokosc(x, y), d = this.w(x, y);
    if (d >= this.zasieg - 2 * this.oczko) return z;
    const dz = this.ziemia(x, y) - z, h = z + dz * wyrownanie(d, dz), q = this.kratkaTarasow.ile ? this.kratkaTarasow.w(x, y) : null, b = this.numery.size ? this.dzialka(x, y) : null;
    return Math.min(h, q ? q.L : h, b ? b.z : h);
  }
}

/** Skarpa: pełne wyrównanie do `margines` m od zabudowy, dalej łagodne przejście w naturalny stok. */
export const SKARPA = Object.freeze({ margines: 11, naMetr: 2.6, najmniej: 9, najwiecej: 130 });

/**
 * Ile z różnicy wysokości `dz` [m] znika `d` metrów od zabudowy: 1 — grunt po robotach, 0 — naturalny. `odstep` — odstęp siatki
 * planety [m]: z daleka margines rośnie, żeby garb między rzadkimi wierzchołkami nie wystawał przez jezdnię.
 */
export function wyrownanie(d, dz, odstep = 0) {
  const od = Math.max(SKARPA.margines, odstep * 1.4), t = Math.max(0, Math.min(1, (d - od) / Math.max(SKARPA.najmniej, Math.min(SKARPA.najwiecej, Math.abs(dz) * SKARPA.naMetr))));
  return 1 - t * t * (3 - 2 * t);
}
