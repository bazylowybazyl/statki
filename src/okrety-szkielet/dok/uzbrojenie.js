// UZBROJENIE OKRĘTU GRACZA (moduł czysty rdzenia: bez three, DOM i okna): co pasuje na gniazdo, zmiana broni w biegu i praca suwnicy oraz dronów.
//
// Lista wież modelu (`wiezeModelu`) jest wspólna dla wszystkich okrętów tego typu, więc zmiana broni pisze w KOPII na okręcie (`ok.walka.def`), tej samej
// długości i kolejności: migawka, obraz i automat ognia numerują wieże tak samo jak dotąd. Lustro strony robi to samo tą samą funkcją (`ustawBron`),
// a zapis gracza to tylko różnice od wyposażenia fabrycznego, po nazwie gniazda.
//
// Wymiana: stara broń schodzi z gniazda, jedzie do magazynu w ścianie doku, nowa wraca tą samą drogą. Baterię główną na pokładzie nosi suwnica, resztę drony.
// Gdzie broń jest w danej chwili, liczy `drogaBroni`, ta sama dla rdzenia i dla obrazu.
import { GRUPY, NAZWY_GRUP, RODZINY_WIEZ, bronOkretu, skalaWiezy } from '../walka/bronie.js';
import { wiezeModelu } from '../walka/gniazda.js';
import { indeksBroni } from '../walka/walka.js';
import { weaponPowerMW } from '../../data/shipClasses.js';
import { DOK_R01 } from './stanowiska.js';

export const WYMIANA = Object.freeze({
  suwnica: Object.freeze([['jedzie', 4], ['zdejmuje', 3.2], ['odwozi', 4.6], ['przywozi', 4.6], ['osadza', 3.6]]),
  drony: Object.freeze([['jedzie', 1.6], ['zdejmuje', 1.8], ['odwozi', 3.8], ['przywozi', 3.8], ['osadza', 2.2]]),
  dronow: 5,             // tyle gniazd naraz obsługują drony
  nadPokladem: 150,      // [m] tak wysoko suwnica unosi broń, zanim ruszy w bok
  odKadluba: 90          // [m] drony odsuwają broń od gniazda
});

/** Promień pierścienia obrotnicy każdej rodziny, w jednostkach modelu wieży (z `weapons3D.js`): nowa broń dostaje skalę, w której pasuje na tę samą podstawę. */
export const PIERSCIEN = Object.freeze({ marsPhobos: 32.16, marsValkyrie: 39.19, marsHydra: 19.09, marsFlak: 15.07, marsPd: 13.06, tnGlowna: 26.46, tnBateria: 11.4, tnDzialko: 6,
  pirateFang: 16.22, pirateRipper: 64.48, tempest1: 7.9, tempest2: 11.46, yamato2: 22.88, yamato: 22.88, heliosPd: 6.76, ciws1: 6.36, ciws2: 7.43, cruise: 8.42,
  vulcan: 11.44, helios: 16.64, heavy: 11.96, lance: 7.9, goliath: 24.96, plasmaGatling: 19.76, valkyrie: 17.68 });

/** Bronie z magazynu doku na grupę. Broń fabryczna okrętu jest zawsze dostępna, także marsjańska na okręcie Marsa. */
export const MAGAZYN = Object.freeze({
  [GRUPY.BATERIA]: Object.freeze(['special_yamato_cannon', 'special_valkyrie_railgun', 'special_plasma_gatling', 'special_goliath_autocannon']),
  [GRUPY.DZIALA]: Object.freeze(['railgun_mk2', 'lance_rail_m', 'helios_laser', 'heavy_autocannon', 'vulcan_minigun']),
  [GRUPY.RAKIETY]: Object.freeze(['missile_rack', 'fast_missile_rack', 'grad_launcher']),
  [GRUPY.OBRONA]: Object.freeze(['ciws_mk1', 'laser_pd_mk1'])
});
const CENA_ROZMIARU = Object.freeze({ S: 1800, M: 6400, L: 17500, Capital: 46000 });
/** Cena sztuki z rozmiaru i obrażeń na sekundę. */
export function cenaBroni(id) { const B = bronOkretu(id), k = { rail: 1.15, plasma: 1.1, rocket: .8 }[B.kategoria] ?? 1; return Math.round((CENA_ROZMIARU[B.rozmiar] ?? 6400) * k / 100) * 100; }
/** Obrażenia na sekundę ze wszystkich luf. */
export const silaBroni = (id) => { const B = bronOkretu(id); return B.obrazenia * B.lufy * B.salwa / B.przeladowanie; };

const fabryczne = (ok) => wiezeModelu(ok.d);

/** Gniazdo `i` z bronią `id` (null — puste). Ta sama funkcja w rdzeniu i w lustrze strony. */
export function ustawBron(ok, i, id) {
  const W = ok.walka, F = fabryczne(ok)[i];
  if (!W || !F) return false;
  if (W.def === fabryczne(ok)) W.def = W.def.slice();
  if (id === null) { W.def[i] = Object.freeze({ ...W.def[i], rodzinaObrazu: null, puste: true }); W.zyje[i] = 0; return true; }
  const B = bronOkretu(id);
  if (!B) return false;
  if (id === F.bron) W.def[i] = F;
  else {
    const fam = B.rodzina, R = fam ? RODZINY_WIEZ[fam] : null, wiezyczka = !!F.rodzinaObrazu && !!R, podstawa = F.rodzina && PIERSCIEN[F.rodzina] ? PIERSCIEN[F.rodzina] * F.skala : null;
    const wlasna = skalaWiezy(id, 'Capital'), skala = wiezyczka && podstawa ? Math.min(1.35 * wlasna, podstawa / PIERSCIEN[fam]) : F.skala;
    W.def[i] = Object.freeze({ ...F, bron: id, rodzina: wiezyczka ? fam : F.rodzina, rodzinaObrazu: wiezyczka ? fam : null, skala, wyrzutnia: F.wyrzutnia || !!R?.wyrzutnia });
  }
  W.bron[i] = B; W.bi[i] = indeksBroni(id);
  W.przel[i] = W.ladowanie[i] = W.salwaT[i] = 0; W.salwa[i] = W.lufa[i] = 0; W.celA[i] = W.rakC[i] = -1; W.blad[i] = 9;
  W.yaw[i] = F.yaw0; W.pitch[i] = B.katWyrzutu;
  if (W.yawPoprz) { W.yawPoprz[i] = W.yaw[i]; W.pitchPoprz[i] = W.pitch[i]; }
  W.wersjaBroni = (W.wersjaBroni || 0) + 1;
  return true;
}

/** Wyposażenie zapisane przez gracza { nazwa gniazda: broń }. Wpis, który nie pasuje do dzisiejszego modelu, jest pomijany. */
export function nalozUzbrojenie(ok, spis) {
  const F = fabryczne(ok);
  for (let i = 0; i < F.length; i++) { const id = spis?.[F[i].nazwa]; if (id && id !== F[i].bron && pasuje(F[i], id)) ustawBron(ok, i, id); }
}
/** Różnice od wyposażenia fabrycznego, do zapisu. */
export function spisUzbrojenia(ok) {
  const F = fabryczne(ok), D = ok.walka?.def ?? F, w = {};
  for (let i = 0; i < F.length; i++) if (!D[i].puste && D[i].bron !== F[i].bron) w[F[i].nazwa] = D[i].bron;
  return w;
}
/** Broń dostępna na gnieździe: ta sama grupa co fabryczna; tuby torped i kasety Hydry zostają przy swoim. */
export function pasuje(F, id) {
  if (id === F.bron) return true;
  if (F.tuba || !MAGAZYN[F.grupa]?.includes(id)) return false;
  return F.grupa === GRUPY.RAKIETY || !!F.rodzinaObrazu;
}
const zywe = (ok, W, i) => ok.stan.stan[W.def[i].o] === 0;

/** Grupy broni okrętu z listą do wyboru: { id, nazwa, ile, zniszczone, gniazda, bron, bronie }. Czyta je panel z lustra. */
export function grupyBroni(ok, lot) {
  const W = ok.walka, F = fabryczne(ok), D = W?.def ?? F, G = [];
  for (const g of [GRUPY.BATERIA, GRUPY.DZIALA, GRUPY.RAKIETY, GRUPY.OBRONA]) {
    const gniazda = []; for (let i = 0; i < F.length; i++) if (F[i].grupa === g && !F[i].tuba) gniazda.push(i);
    if (!gniazda.length) continue;
    const licz = new Map(); for (const i of gniazda) licz.set(D[i].bron, (licz.get(D[i].bron) || 0) + 1);
    const bron = [...licz].sort((a, b) => b[1] - a[1])[0][0], lista = [...new Set([F[gniazda[0]].bron, ...MAGAZYN[g]])].filter((id) => gniazda.some((i) => pasuje(F[i], id)));
    G.push({ id: g, nazwa: { [GRUPY.BATERIA]: 'Bateria', [GRUPY.DZIALA]: 'Działa', [GRUPY.RAKIETY]: 'Rakiety', [GRUPY.OBRONA]: 'Obrona' }[g] ?? NAZWY_GRUP[g], ile: gniazda.length, gniazda, bron, mieszana: licz.size > 1,
      zniszczone: W ? gniazda.filter((i) => !zywe(ok, W, i)).length : 0,
      bronie: lista.map((id) => { const B = bronOkretu(id), n = g === GRUPY.BATERIA ? WYMIANA.suwnica : WYMIANA.drony; return { id, nazwa: B.nazwa, zasieg: lot ? lot(B).zasieg : B.zasieg, sila: silaBroni(id), moc: weaponPowerMW(id), koszt: cenaBroni(id), czas: n.reduce((s, [, t]) => s + t, 0) }; }) });
  }
  return G;
}
/** Pobór mocy wszystkich broni na okręcie [MW]. */
export const mocBroni = (ok) => (ok.walka?.def ?? fabryczne(ok)).reduce((s, w) => s + (w.puste ? 0 : weaponPowerMW(w.bron)), 0);

/** Baterię na pokładzie podnosi suwnica, resztę (burty, dno, małe wieże) drony. */
export const nosnik = (w) => (w.grupa === GRUPY.BATERIA && w.gora > 0 && (!w.osie || w.osie[8] > .8) ? 'suwnica' : 'drony');

const glad = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
/** Magazyn broni w ścianie doku, na wysokości gniazda, w ramie okrętu. Suwnica zawiesza broń wysoko nad nabrzeżem. */
export function magazynBroni(w, wy) {
  const s = nosnik(w), b = w.p[1] >= 0 ? 1 : -1;
  wy[0] = w.p[0]; wy[1] = b * (DOK_R01.polowa + (s === 'suwnica' ? -190 : 60)); wy[2] = s === 'suwnica' ? w.p[2] + WYMIANA.nadPokladem + 120 : -90;
  return wy;
}
/** Kierunek, w którym broń schodzi z gniazda (rama okrętu). */
export function osGniazda(w, wy) { if (w.osie) { wy[0] = w.osie[2]; wy[1] = w.osie[5]; wy[2] = w.osie[8]; } else { wy[0] = wy[1] = 0; wy[2] = w.gora; } return wy; }

const _m = [0, 0, 0], _n = [0, 0, 0];
/**
 * Miejsce broni gniazda `w` w ramie okrętu na etapie `etap` (numer) w chwili `u` 0…1 → wy [x, y, z], zwraca true, gdy broń jest w drodze (ma być rysowana
 * osobno). Suwnica prowadzi ją pionowo, w bok i z powrotem, drony po łuku od gniazda do luku.
 */
export function drogaBroni(w, etap, u, wy) {
  const s = nosnik(w) === 'suwnica', h = s ? WYMIANA.nadPokladem : WYMIANA.odKadluba, p = w.p, v = glad(u);
  osGniazda(w, _n); magazynBroni(w, _m);
  if (s) _n[0] = _n[1] = 0;
  const G = [p[0] + _n[0] * h, p[1] + _n[1] * h, p[2] + _n[2] * h];
  let a, b, t, luk = 0;
  switch (etap) {
    case 1: a = p; b = G; t = u * u * (3 - 2 * u); break;
    case 2: a = G; b = _m; t = v; luk = s ? 0 : 1; break;
    case 3: a = _m; b = G; t = v; luk = s ? 0 : 1; break;
    case 4: a = G; b = p; t = u * u * (3 - 2 * u); break;
    default: wy[0] = p[0]; wy[1] = p[1]; wy[2] = p[2]; return false;
  }
  for (let i = 0; i < 3; i++) wy[i] = a[i] + (b[i] - a[i]) * t;
  if (luk) wy[2] += (w.gora > 0 ? 1 : -1) * 60 * Math.sin(Math.PI * t);
  return true;
}

/** Praca przy uzbrojeniu: kolejka gniazd, z których suwnica bierze po jednym, a drony po kilka. */
export class WymianaBroni {
  /** `dane` { gniazda: [numery], bron: id } → { ok, powod } albo { ok, praca }. */
  static przygotuj(sc, ok, dane) {
    const id = dane?.bron, F = fabryczne(ok), W = sc.walka.wiezeOkretu(ok);
    if (!bronOkretu(id)) return { ok: false, powod: 'Nie ma takiej broni' };
    const L = (dane.gniazda ?? []).filter((i) => F[i] && pasuje(F[i], id) && W.def[i].bron !== id && zywe(ok, W, i));
    if (!L.length) return { ok: false, powod: 'Nie ma gdzie jej osadzić' };
    return { ok: true, praca: new WymianaBroni(ok, L, id) };
  }
  constructor(ok, L, id) {
    this.ok = ok; this.id = id; this.t = 0; this.razem = 0; this.konczy = false; this.zmiany = [];
    this.kolejka = L.map((i) => ({ i, nosnik: nosnik(fabryczne(ok)[i]), stara: ok.walka.def[i].bron, etap: 0, t: 0 }));
    // suwnica jedzie po kolei wzdłuż okrętu, zamiast skakać z dziobu na rufę
    this.kolejka.sort((a, b) => ok.walka.def[b.i].p[0] - ok.walka.def[a.i].p[0]);
    this.ile = L.length; this.wToku = []; this.gotowe = 0;
    const T = (n) => WYMIANA[n].reduce((s, [, t]) => s + t, 0), s = this.kolejka.filter((q) => q.nosnik === 'suwnica').length;
    this.razem = Math.max(s * T('suwnica'), Math.ceil((L.length - s) / WYMIANA.dronow) * T('drony'));
  }
  /** Broń wisi w powietrzu: odlot musi poczekać. */
  get trzyma() { return this.wToku.some((q) => q.etap > 0); }
  /** Zaczęte gniazda dostają swoją broń, następnych nikt nie zaczyna. */
  przerwij() { this.konczy = true; for (let i = this.wToku.length - 1; i >= 0; i--) if (this.wToku[i].etap === 0) this.wToku.splice(i, 1); }
  krok(dt) {
    this.t += dt; this.zmiany.length = 0;
    while (!this.konczy) {
      const drony = this.wToku.filter((q) => q.nosnik === 'drony').length, suwnica = this.wToku.length - drony, k = this.kolejka.findIndex((q) => (q.nosnik === 'suwnica' ? !suwnica : drony < WYMIANA.dronow));
      if (k < 0) break;
      this.wToku.push(this.kolejka.splice(k, 1)[0]);
    }
    for (let j = this.wToku.length - 1; j >= 0; j--) {
      const q = this.wToku[j], E = WYMIANA[q.nosnik];
      q.t += dt;
      while (q.etap < E.length && q.t >= E[q.etap][1]) {
        q.t -= E[q.etap][1]; q.etap++;
        if (q.etap === 1) this.zmien(q.i, null);
        if (q.etap === E.length) { this.zmien(q.i, this.id); this.ok.walka.zyje[q.i] = zywe(this.ok, this.ok.walka, q.i) ? 1 : 0; this.gotowe++; this.wToku.splice(j, 1); break; }
      }
    }
    return !this.wToku.length && (this.konczy || !this.kolejka.length);
  }
  zmien(i, id) { ustawBron(this.ok, i, id); this.zmiany.push([i, id]); }
  /** Dla migawki: gniazda w pracy [numer, etap, u, broń w drodze], ile zostało i ile jeszcze to potrwa. */
  stan() {
    return { bron: this.id, ile: this.ile, zostalo: this.kolejka.length * (this.konczy ? 0 : 1) + this.wToku.length, czas: Math.max(0, this.razem - this.t), postep: Math.min(1, this.t / this.razem),
      gniazda: this.wToku.map((q) => [q.i, q.etap, q.etap < 5 ? q.t / WYMIANA[q.nosnik][q.etap][1] : 1, q.etap < 3 ? q.stara : this.id]), zmiany: this.zmiany.length ? this.zmiany.slice() : null };
  }
}
