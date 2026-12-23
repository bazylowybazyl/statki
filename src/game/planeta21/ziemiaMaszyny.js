// Ruch maszyn na powierzchni zajechanej Ziemi: Żniwiarze na polach żniwnych, ich roboty i drony oraz zakłady stałe. Czysty moduł:
// z planu miast i czasu daje położenia brył w układzie zespołu (pole albo zakład), bez stanu, który trzeba zapisywać.
//
// Zespół ma środek na ziemi (lon, lat, h) i obiekty [m]: x na wschód, y na północ, z w górę od środka, osie X, Y, Z bryły, fazę ruchu i a — prędkość gąsienic i kół [m/s].
import { DZIELNICA, POKOS, RODZAJ, los } from './ziemiaMiasta.js';
import { probka } from './pole.js';

const TAU = Math.PI * 2, KRATKA = 40;
export const SEKCJE = Object.freeze(['glowica', 'huta', 'rampa']);
export const ROBOTY = Object.freeze({ woznica: 9, koparka: 6, sortownik: 6, dron: 9 });
/** Stosy wlewków i kostek za rampą: ile po obu burtach i co ile metrów. */
export const STOSY = Object.freeze({ ile: 24, co: 64 });
/** Rozstaw sekcji [m]: odległość ich środków od czoła pasa. Poprawia go `ustawWymiary` z prawdziwych modeli. */
const uklad = { srodki: [150, 415, 665], ogon: 770, ladowisko: 96 };
export function ustawWymiary({ srodki, ogon, ladowisko }) { uklad.srodki = srodki; uklad.ogon = ogon; uklad.ladowisko = ladowisko; }
export const wymiary = () => uklad;

/** Osie bryły stojącej na pochyłym gruncie: kurs i spadki wzdłuż (a) i w poprzek (b). */
export function osie(o, kurs, a, b) {
  const c = Math.cos(kurs), s = Math.sin(kurs), l = 1 / Math.sqrt(1 + a * a);
  const X = o.X, Y = o.Y, Z = o.Z;
  X[0] = c * l; X[1] = s * l; X[2] = a * l;
  Y[0] = -s; Y[1] = c; Y[2] = b;
  const k = X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2];
  for (let i = 0; i < 3; i++) Y[i] -= X[i] * k;
  const m = 1 / Math.sqrt(Y[0] * Y[0] + Y[1] * Y[1] + Y[2] * Y[2]);
  for (let i = 0; i < 3; i++) Y[i] *= m;
  Z[0] = X[1] * Y[2] - X[2] * Y[1]; Z[1] = X[2] * Y[0] - X[0] * Y[2]; Z[2] = X[0] * Y[1] - X[1] * Y[0];
  return o;
}
const obiekt = (siatka, faza) => ({ siatka, faza, x: 0, y: 0, z: 0, X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], a: 0 });
const lagodnie = t => t * t * (3 - 2 * t);

/** Wspólny grunt zespołu: wysokości w węzłach co 40 m, liczone przy pierwszym użyciu. */
class Grunt {
  constructor(pole, lon, lat) { Object.assign(this, { pole, lon, lat, R: pole.R, cb: Math.cos(lat), w: new Map(), s: {} }); this.h0 = this.wezel(0, 0); }
  wezel(i, j) {
    const k = i * 100003 + j;
    let h = this.w.get(k);
    if (h === undefined) {
      const x = i * KRATKA, y = j * KRATKA;
      probka(this.pole, this.lon + x / (this.R * this.cb), this.lat + y / this.R, this.s, 6);
      h = this.s.h - (x * x + y * y) / (2 * this.R);
      if (this.w.size > 12000) this.w.clear();
      this.w.set(k, h);
    }
    return h;
  }
  /** Wysokość nad środkiem zespołu. */
  h(x, y) {
    const u = x / KRATKA, v = y / KRATKA, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    return (this.wezel(i, j) * (1 - a) + this.wezel(i + 1, j) * a) * (1 - b) + (this.wezel(i, j + 1) * (1 - a) + this.wezel(i + 1, j + 1) * a) * b - this.h0;
  }
  /** Stawia obiekt na gruncie: średnia i spadki z podparcia ± dl / ± sz. */
  postaw(o, x, y, kurs, dl, sz, wys = 0) {
    const c = Math.cos(kurs), s = Math.sin(kurs);
    const p = this.h(x + c * dl, y + s * dl), t = this.h(x - c * dl, y - s * dl), l = this.h(x - s * sz, y + c * sz), r = this.h(x + s * sz, y - c * sz);
    o.x = x; o.y = y; o.z = (p + t + l + r) / 4 + wys;
    return osie(o, kurs, (p - t) / (2 * dl), (l - r) / (2 * sz));
  }
}

/** Pętla o prostych `dl` i nawrotach o promieniu r: droga → [wzdłuż, w poprzek, kurs]. */
export function petla(droga, dl, r, cel) {
  const luk = Math.PI * r, obw = 2 * (dl + luk);
  let d = ((droga % obw) + obw) % obw;
  if (d < dl) { cel[0] = d; cel[1] = -r; cel[2] = 0; return cel; }
  d -= dl;
  if (d < luk) { const a = d / r; cel[0] = dl + r * Math.sin(a); cel[1] = -r * Math.cos(a); cel[2] = a; return cel; }
  d -= luk;
  if (d < dl) { cel[0] = dl - d; cel[1] = r; cel[2] = Math.PI; return cel; }
  const a = (d - dl) / r; cel[0] = -r * Math.sin(a); cel[1] = r * Math.cos(a); cel[2] = Math.PI + a;
  return cel;
}
/** Droga drona 0…1: postój na płycie, wznoszenie, lot, powrót. Zwraca udział wzniesienia i oddalenia. */
export function lotDrona(u) {
  const w = u < 0.1 ? 0 : u < 0.55 ? lagodnie((u - 0.1) / 0.45) : u < 0.6 ? 1 : lagodnie(Math.max(0, 1 - (u - 0.6) / 0.38));
  return { gora: w, dal: w * w };
}

export function zespolPola(plan, pole, f) {
  const g = new Grunt(pole, f.lon, f.lat), obiekty = [], q = [0, 0, 0], c = f.c, s = f.s, TT = f.pasow * POKOS.szer / 2;
  const maszyny = [];
  for (let m = 0; m < f.maszyn; m++) {
    const z = f.ziarno + m * 31, M = { t: (f.k0 + m + 0.5) * POKOS.szer - TT, sekcje: SEKCJE.map((n, i) => obiekt(n, los(z, i, 1))), roboty: [], stosy: Array.from({ length: STOSY.ile }, (_, i) => obiekt('stosy', los(z, i, 2))), z };
    for (const [n, ile] of Object.entries(ROBOTY)) for (let i = 0; i < ile; i++) M.roboty.push(Object.assign(obiekt(n, los(z, i, n.length)), { nr: i, ile }));
    maszyny.push(M);
    obiekty.push(...M.sekcje, ...M.roboty, ...M.stosy);
  }
  // (wzdłuż pasa, w poprzek) → wschód, północ. `wzdluz` liczy się od środka pola.
  const wsch = (a, b) => a * c - b * s, pln = (a, b) => a * s + b * c;
  function krok(czas) {
    maszyny.forEach((M, m) => {
      const cz = plan.czolo(f, m, czas) - f.dl / 2, ogon = cz - uklad.ogon, kurs = f.kat;
      // Sekcje pracują powoli, więc grunt pod nimi liczy się raz na sekundę, po kolei.
      if (M.ost === undefined || czas - M.ost > 1 || czas < M.ost) {
        M.ost = czas;
        M.sekcje.forEach((o, i) => { const a = cz - uklad.srodki[i]; g.postaw(o, wsch(a, M.t), pln(a, M.t), kurs, 80, 92); o.a = POKOS.predkosc; });
      }
      // Stosy leżą w miejscu, gdzie je zostawiono. Nowy przybywa, gdy rampa przejedzie kolejny odstęp, najstarszy odbierają drony.
      const rzad = Math.floor((ogon - 46) / STOSY.co);
      if (rzad !== M.rzad) {
        M.rzad = rzad;
        M.stosy.forEach((o, i) => { const a = (rzad - (i >> 1)) * STOSY.co, b = M.t + (i & 1 ? 1 : -1) * 111; g.postaw(o, wsch(a, b), pln(a, b), kurs + (los(rzad - (i >> 1), i & 1, M.z) < 0.5 ? Math.PI : 0), 18, 7); });
      }
      for (const o of M.roboty) {
        const { nr, ile, faza } = o;
        if (o.siatka === 'woznica') {
          const w = nr % 3, r = 15 + 5 * w, dl = 520 + 90 * w, srod = [-62, 0, 62][w], obw = 2 * (dl + Math.PI * r);
          petla(czas * 7.5 + (Math.floor(nr / 3) + los(M.z, w, 7)) / Math.ceil(ile / 3) * obw, dl, r, q);
          const a = ogon - 34 - q[0], b = M.t + srod + q[1];
          g.postaw(o, wsch(a, b), pln(a, b), kurs + Math.PI - q[2], 12, 7); o.a = 7.5;
        } else if (o.siatka === 'koparka') {
          // Przy burtach, twarzą do ściany ruin, którą odsłonił pas.
          const str = nr & 1 ? 1 : -1, a = cz - 70 - 95 * (nr >> 1) + 16 * Math.sin(czas * 0.021 + faza * TAU), b = M.t + str * 121;
          g.postaw(o, wsch(a, b), pln(a, b), kurs + str * (Math.PI / 2 - 0.35), 9, 7); o.a = 0.4;
        } else if (o.siatka === 'sortownik') {
          const str = nr & 1 ? 1 : -1, a = ogon - 60 - 52 * (nr >> 1) - 9 * Math.sin(czas * 0.05 + faza * TAU), b = M.t + str * (33 + 6 * Math.sin(czas * 0.031 + faza * 9));
          g.postaw(o, wsch(a, b), pln(a, b), kurs - str * Math.PI / 2 + 0.3 * Math.sin(czas * 0.06 + faza * 5), 7, 6); o.a = 0.6;
        } else {
          const u = (czas / 150 + nr / ile + faza * 0.03) % 1, L = lotDrona(u), a0 = cz - uklad.srodki[2] - 40 + (nr % 3) * 40, kier = kurs + 2.2 + 0.5 * Math.sin(nr * 2.4);
          const x = wsch(a0, M.t) + Math.cos(kier) * L.dal * 1500, y = pln(a0, M.t) + Math.sin(kier) * L.dal * 1500, wraca = u > 0.575;
          const k = kier + (wraca ? Math.PI : 0), przech = L.gora * (1 - L.gora) * 0.5;
          o.x = x; o.y = y; o.z = g.h(wsch(a0, M.t), pln(a0, M.t)) + uklad.ladowisko + 6 + L.gora * 950 + Math.sin(czas * 1.3 + faza * 20) * 0.8;
          osie(o, k, -przech, 0.03 * Math.sin(czas * 0.7 + faza * 30)); o.a = 1;
        }
      }
    });
  }
  return { rodzaj: 'pole', klucz: 'p' + f.klucz, lon: f.lon, lat: f.lat, h: g.h0, promien: 5200, obiekty, maszyny, krok, f };
}

const MODULY = ['z_piec', 'z_silosy', 'z_kruszarnia', 'z_sklad', 'z_chlodnie', 'z_piec'];
export function zespolZakladu(plan, pole, d) {
  const g = new Grunt(pole, d.lon, d.lat), obiekty = [], roboty = [], z = d.ziarno, q = [0, 0, 0], kat = d.kat, c = Math.cos(kat), s = Math.sin(kat);
  const ile = 5 + Math.floor(los(z, 1, 1) * 2);
  for (let i = 0; i < ile; i++) {
    const a = (i % 3 - 1) * 232, b = ((i / 3 | 0) - 0.5) * 218, o = obiekt(i < 3 ? MODULY[(i + z) % 5] : MODULY[(i + z + 2) % 5], los(z, i, 3));
    // Moduł stoi pionowo na głębokim fundamencie, wysokość bierze z najwyższego naroża.
    let h = -1e9; for (const [u, v] of [[-90, -65], [90, -65], [90, 65], [-90, 65], [0, 0]]) h = Math.max(h, g.h((a + u) * c - (b + v) * s, (a + u) * s + (b + v) * c));
    o.x = a * c - b * s; o.y = a * s + b * c; o.z = h; osie(o, kat + (los(z, i, 5) < 0.5 ? Math.PI : 0), 0, 0);
    obiekty.push(o);
  }
  // Stosy wyrobu wzdłuż jezdni między rzędami modułów i na końcach placu.
  for (let i = 0; i < 14; i++) {
    const o = obiekt('stosy', los(z, i, 13)), str = i & 1 ? 1 : -1, a = i < 8 ? ((i >> 1) - 1.5) * 118 + 59 : str * (368 + 20 * (los(z, i, 14) - 0.5)), b = i < 8 ? str * 34 : ((i - 8 >> 1) - 1) * 66;
    g.postaw(o, a * c - b * s, a * s + b * c, kat + (i < 8 ? 0 : Math.PI / 2), 16, 7);
    obiekty.push(o);
  }
  for (let i = 0; i < 8; i++) roboty.push(Object.assign(obiekt('woznica', los(z, i, 11)), { nr: i }));
  for (let i = 0; i < 5; i++) roboty.push(Object.assign(obiekt('dron', los(z, i, 12)), { nr: i }));
  obiekty.push(...roboty);
  function krok(czas) {
    for (const o of roboty) {
      if (o.siatka === 'woznica') {
        petla(czas * 6.5 + o.nr / 8 * 2 * (560 + Math.PI * 14) , 560, 14, q);
        const a = q[0] - 280, b = q[1];
        g.postaw(o, a * c - b * s, a * s + b * c, kat + q[2], 12, 7); o.a = 6.5;
      } else {
        const L = lotDrona((czas / 170 + o.nr / 5 + o.faza * 0.05) % 1), k = kat + 0.7 + o.nr * 0.5, a = (o.nr - 2) * 60;
        o.x = a * c + Math.cos(k) * L.dal * 1300; o.y = a * s + Math.sin(k) * L.dal * 1300; o.z = g.h(a * c, a * s) + 30 + L.gora * 900; osie(o, k, -L.gora * (1 - L.gora) * 0.5, 0); o.a = 1;
      }
    }
  }
  return { rodzaj: 'zaklad', klucz: 'z' + d.klucz, lon: d.lon, lat: d.lat, h: g.h0, promien: 1700, obiekty, krok, d };
}

/** Zespoły w zasięgu punktu. Mapa `jest` trzyma je między wywołaniami; na jedno wywołanie powstaje najwyżej jeden nowy. */
export function okolicaMaszyn(plan, pole, lon, lat, zasieg, jest) {
  const R = plan.R, potrzebne = new Map(), odl = (a, b) => { let dl = a - lon; dl -= TAU * Math.round(dl / TAU); return Math.sqrt((dl * R * Math.cos(lat)) ** 2 + ((b - lat) * R) ** 2); };
  const r = plan.rejon(lon, lat);
  for (let j = -2; j <= 2; j++) { const rj = r.rj + j, i0 = Math.floor(lon / TAU * plan.ileR(rj)); for (let i = -2; i <= 2; i++) { const f = plan.poleZniwne(i0 + i, rj); if (f && odl(f.lon, f.lat) < zasieg + 4200) potrzebne.set('p' + f.klucz, () => zespolPola(plan, pole, f)); } }
  const p = plan.zPunktu(lon, lat), zas = Math.ceil(zasieg / DZIELNICA) + 1;
  for (let j = -zas; j <= zas; j++) { const i0 = Math.floor(lon / TAU * plan.ile(p.j + j)); for (let i = -zas; i <= zas; i++) { const d = plan.dzielnica(i0 + i, p.j + j); if (d.rodzaj === RODZAJ.ZAKLAD && odl(d.lon, d.lat) < zasieg) potrzebne.set('z' + d.klucz, () => zespolZakladu(plan, pole, d)); } }
  for (const k of jest.keys()) if (!potrzebne.has(k)) jest.delete(k);
  let brak = 0;
  for (const [k, nowy] of potrzebne) if (!jest.has(k)) { if (!brak) jest.set(k, nowy()); brak++; }
  return Math.max(0, brak - 1);
}
