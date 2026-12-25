// UZBROJENIE OKRĘTU GRACZA (moduł czysty rdzenia: bez three, DOM i okna): co pasuje na gniazdo, zmiana broni w biegu i praca suwnicy oraz dronów.
//
// Lista wież modelu (`wiezeModelu`) jest wspólna dla wszystkich okrętów tego typu, więc zmiana broni pisze w KOPII na okręcie (`ok.walka.def`), tej samej
// długości i kolejności: migawka, obraz i automat ognia numerują wieże tak samo jak dotąd. Lustro strony robi to samo tą samą funkcją (`ustawBron`),
// a zapis gracza to tylko różnice od wyposażenia fabrycznego, po nazwie gniazda.
//
// Wymiana: z góry spływa BARKA z nowymi wieżami na łożach i staje przy burcie. Stara broń schodzi z gniazda na wolne łoże, nowa rusza z sąsiedniego, więc
// na barce zawsze jest miejsce. Baterię główną na pokładzie nosi suwnica (barka podjeżdża wtedy pod kolejne gniazdo), resztę drony. Gdzie broń jest
// w danej chwili, liczy `drogaBroni`, ta sama dla rdzenia i dla obrazu.
import { GRUPY, NAZWY_GRUP, RODZINY_WIEZ, bronOkretu, skalaWiezy } from '../walka/bronie.js';
import { wiezeModelu } from '../walka/gniazda.js';
import { indeksBroni } from '../walka/walka.js';

export const WYMIANA = Object.freeze({
  suwnica: Object.freeze([['jedzie', 4], ['zdejmuje', 3.2], ['odwozi', 5.4], ['przywozi', 5.4], ['osadza', 3.6]]),
  drony: Object.freeze([['jedzie', 1.6], ['zdejmuje', 1.8], ['odwozi', 4.4], ['przywozi', 4.4], ['osadza', 2.2]]),
  przyplywa: 8, odplywa: 6,      // [s] barka
  dronow: 5,             // tyle gniazd naraz obsługują drony
  nadPokladem: 150,      // [m] tak wysoko suwnica unosi broń, zanim ruszy w bok
  odKadluba: 90          // [m] drony odsuwają broń od gniazda
});

/** Promień pierścienia obrotnicy każdej rodziny, w jednostkach modelu wieży (z `weapons3D.js`): nowa broń dostaje skalę, w której pasuje na tę samą podstawę. */
export const PIERSCIEN = Object.freeze({ marsPhobos: 32.16, marsValkyrie: 39.19, marsValkyrie4: 92.45, marsHydra: 19.09, marsFlak: 15.07, marsPd: 13.06, tnGlowna: 28.35, tnBateria: 12.6, tnDzialko: 6,
  pirateFang: 16.22, pirateRipper: 64.48, tempest1: 7.9, tempest2: 11.46, yamato2: 22.88, yamato: 22.88, heliosPd: 6.76, ciws1: 6.36, ciws2: 7.43, cruise: 8.42,
  vulcan: 11.44, helios: 16.64, heavy: 11.96, lance: 7.9, goliath: 24.96, plasmaGatling: 19.76, valkyrie: 17.68 });

/** Bronie z magazynu doku na grupę. Broń fabryczna okrętu jest zawsze dostępna, także marsjańska na okręcie Marsa. */
export const MAGAZYN = Object.freeze({
  [GRUPY.BATERIA]: Object.freeze(['special_yamato_cannon', 'special_valkyrie_railgun', 'special_plasma_gatling', 'special_goliath_autocannon']),
  [GRUPY.DZIALA]: Object.freeze(['railgun_mk2', 'lance_rail_m', 'helios_laser', 'heavy_autocannon', 'vulcan_minigun']),
  [GRUPY.RAKIETY]: Object.freeze(['missile_rack', 'fast_missile_rack', 'grad_launcher', 'tn_fulmen']),
  [GRUPY.OBRONA]: Object.freeze(['ciws_mk1', 'laser_pd_mk1'])
});
const CENA_ROZMIARU = Object.freeze({ S: 1800, M: 6400, L: 17500, Capital: 46000 });
/** Cena sztuki z rozmiaru i obrażeń na sekundę. */
export function cenaBroni(id) { const B = bronOkretu(id), k = { rail: 1.15, plasma: 1.1, rocket: .8 }[B.kategoria] ?? 1; return Math.round((CENA_ROZMIARU[B.rozmiar] ?? 6400) * k / 100) * 100; }
/** Obrażenia na sekundę ze wszystkich luf. */
export const silaBroni = (id) => { const B = bronOkretu(id); return B.obrazenia * B.lufy * B.salwa / B.przeladowanie; };

const fabryczne = (ok) => wiezeModelu(ok.d);

/** Rodzina i skala wieży `id` na fabrycznym gnieździe `F`: ta sama podstawa, więc wieża pasuje na pierścień. Rodzina null — kaseta bez wieży. */
export function wygladBroni(F, id) {
  if (id === F.bron) return { rodzina: F.rodzinaObrazu ?? null, skala: F.skala };
  const fam = bronOkretu(id)?.rodzina, wiezyczka = !!F.rodzinaObrazu && !!RODZINY_WIEZ[fam], podstawa = F.rodzina && PIERSCIEN[F.rodzina] ? PIERSCIEN[F.rodzina] * F.skala : null;
  return { rodzina: wiezyczka ? fam : null, skala: wiezyczka && podstawa ? Math.min(1.35 * skalaWiezy(id, 'Capital'), podstawa / PIERSCIEN[fam]) : F.skala };
}
/** Gniazdo `i` z bronią `id` (null — puste). Ta sama funkcja w rdzeniu i w lustrze strony. */
export function ustawBron(ok, i, id) {
  const W = ok.walka, F = fabryczne(ok)[i];
  if (!W || !F) return false;
  if (W.def === fabryczne(ok)) W.def = W.def.slice();
  if (id === null) { W.def[i] = Object.freeze({ ...W.def[i], rodzinaObrazu: null, puste: true }); W.zyje[i] = 0; return true; }
  const B = bronOkretu(id);
  if (!B) return false;
  if (id === F.bron) W.def[i] = F;
  else { const q = wygladBroni(F, id); W.def[i] = Object.freeze({ ...F, bron: id, rodzina: q.rodzina ?? F.rodzina, rodzinaObrazu: q.rodzina, skala: q.skala, wyrzutnia: F.wyrzutnia || !!RODZINY_WIEZ[B.rodzina]?.wyrzutnia }); }
  W.bron[i] = B; W.bi[i] = indeksBroni(id);
  W.zasoby?.zmianaBroni(i, W.bron);
  W.przel[i] = W.ladowanie[i] = W.salwaT[i] = 0; W.salwa[i] = W.lufa[i] = 0; W.celA[i] = W.rakC[i] = -1; W.blad[i] = 9;
  W.yaw[i] = F.yaw0; W.pitch[i] = B.katWyrzutu;
  if (W.yawPoprz) { W.yawPoprz[i] = W.yaw[i]; W.pitchPoprz[i] = W.pitch[i]; }
  W.wersjaBroni = (W.wersjaBroni || 0) + 1;
  return true;
}

/** Wyposażenie zapisane przez gracza { nazwa gniazda: broń }, reszta gniazd fabryczna. Wpis, który nie pasuje do dzisiejszego modelu, jest pomijany. */
export function nalozUzbrojenie(ok, spis) {
  const F = fabryczne(ok);
  for (let i = 0; i < F.length; i++) { const z = spis?.[F[i].nazwa], id = z && pasuje(F[i], z) ? z : F[i].bron; if (ok.walka.def[i].bron !== id) ustawBron(ok, i, id); }
}
/** Różnice od wyposażenia fabrycznego, do zapisu. Gniazdo, z którego broń właśnie zeszła, liczy się ze starą. */
export function spisUzbrojenia(ok) {
  const F = fabryczne(ok), D = ok.walka?.def ?? F, w = {};
  for (let i = 0; i < F.length; i++) if (D[i].bron !== F[i].bron) w[F[i].nazwa] = D[i].bron;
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
      bronie: lista.map((id) => { const B = bronOkretu(id); return { id, nazwa: B.nazwa, zasieg: lot ? lot(B).zasieg : B.zasieg, sila: silaBroni(id), moc: poborBroni(id), koszt: cenaBroni(id) }; }) });
  }
  return G;
}
/** Pobór mocy broni przy ciągłym ogniu [MW]: energia strzału (`walka/zasoby.js`) na czas przeładowania. Działa balistyczne i zwykłe rakiety nie biorą nic. */
export function poborBroni(id) { const B = bronOkretu(id); return B?.energia > 0 ? B.energia / B.przeladowanie : 0; }
/** Pobór mocy wszystkich broni na okręcie [MW], bez obrony punktowej (strzela tylko do rakiet), chyba że okręt ma tylko ją. */
export function mocBroni(ok) {
  const D = ok.walka?.def ?? fabryczne(ok), sama = D.every((w) => w.grupa === GRUPY.OBRONA);
  return D.reduce((s, w) => s + (w.puste || (w.grupa === GRUPY.OBRONA && !sama) ? 0 : poborBroni(w.bron)), 0);
}

/** Które z tych gniazd naprawdę zmienią broń na `id`: żywe, pasujące i jeszcze bez niej. To samo sito ma rozkaz, cena, czas i pobór mocy w panelu. */
export function doZamiany(ok, gniazda, id) {
  const F = fabryczne(ok), W = ok.walka; if (!W || !bronOkretu(id)) return [];
  return [...new Set(Array.isArray(gniazda) ? gniazda : [])].filter((i) => Number.isInteger(i) && F[i] && pasuje(F[i], id) && W.def[i].bron !== id && zywe(ok, W, i));
}
/** O ile zmieni się pobór mocy [MW]. */
export const zmianaMocy = (ok, gniazda, id) => gniazda.reduce((s, i) => s + poborBroni(id) - poborBroni(ok.walka.def[i].bron), 0);

/** Baterię na pokładzie podnosi suwnica, resztę (burty, dno, małe wieże) drony. */
export const nosnik = (w) => (w.grupa === GRUPY.BATERIA && w.gora > 0 && (!w.osie || w.osie[8] > .8) ? 'suwnica' : 'drony');

const glad = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u));
/** Barka z łożami (model `barka` w `scripts/blender/dok21/zestaw.py`): pokład na łoża [m] przy skali 1, połowa szerokości z silnikami, wysokość pokładu nad płaszczyzną okrętu. */
export const BARKA = Object.freeze({ pokladX: 226, pokladY: 112, przodX: 4, polowa: 96, odBurty: 46, z: 168, skalaMin: .62, skalaMaks: 1.7, loze: 1.36, kaseta: 11 });
/** Promień łoża pod broń `id` z gniazda `w`: pierścień wieży w skali gniazda, kasety wyrzutni mają stały. */
export const promienLoza = (F, id) => { const q = wygladBroni(F, id); return q.rodzina ? Math.max(3, PIERSCIEN[q.rodzina] * q.skala) : BARKA.kaseta; };
/** Rozkład łóż: tyle rzędów, żeby barka była jak najmniejsza. → { n, r, skala, rzedy, kol, krok, rzad } w metrach. */
export function rozkladBarki(n, r) {
  let naj = null;
  for (const rzedy of [2, 3, 4]) {
    const kol = Math.ceil(n / rzedy), krok = 2 * r * BARKA.loze + 6, skala = Math.max(BARKA.skalaMin, kol * krok / BARKA.pokladX, rzedy * krok / BARKA.pokladY);
    if (!naj || skala < naj.skala - .01) naj = { n, r, skala, rzedy, kol, krok: Math.min(kol > 1 ? BARKA.pokladX * skala / kol : krok, krok * 1.7), rzad: Math.min(BARKA.pokladY * skala / rzedy, krok * 1.6) };
  }
  return naj;
}
/** Środek łoża `m` w osiach barki. */
export function miejsceLoza(R, m, wy) {
  wy[0] = BARKA.przodX * R.skala + (Math.floor(m / R.rzedy) - (R.kol - 1) / 2) * R.krok; wy[1] = (m % R.rzedy - (R.rzedy - 1) / 2) * R.rzad;
  return wy;
}
/** Kierunek, w którym broń schodzi z gniazda (rama okrętu). */
export function osGniazda(w, wy) { if (w.osie) { wy[0] = w.osie[2]; wy[1] = w.osie[5]; wy[2] = w.osie[8]; } else { wy[0] = wy[1] = 0; wy[2] = w.gora; } return wy; }

const _m = [0, 0], _n = [0, 0, 0], _g = [0, 0, 0], _b = [0, 0, 0], _1 = [0, 0, 0], _2 = [0, 0, 0];
/**
 * Miejsce i ułożenie broni gniazda `w` w ramie okrętu na etapie `etap` (numer) w chwili `u` 0…1 → wy [x, y, z], zwraca, ile jest już ustawiona jak na
 * barce (0 — jak na gnieździe, 1 — jak na łożu). Suwnica niesie ją nad pokładem i opuszcza na łoże, drony po łuku: nad kadłubem albo pod nim, zależnie od
 * strony gniazda. `K` — barka: { x, y, z, R, strona, gora, dol, pol } (`WymianaBroni.barka`), `loze` — numer łoża.
 */
export function drogaBroni(w, etap, u, K, loze, wy) {
  const s = nosnik(w) === 'suwnica', p = w.p;
  if (etap < 1 || etap > 4) { wy[0] = p[0]; wy[1] = p[1]; wy[2] = p[2]; return 0; }
  osGniazda(w, _n); if (s) _n[0] = _n[1] = 0;
  const h = s ? WYMIANA.nadPokladem : WYMIANA.odKadluba;
  for (let i = 0; i < 3; i++) _g[i] = p[i] + _n[i] * h;
  // stara broń czeka na gnieździe, aż hak do niej dojedzie i pierścień zawiesia siądzie pod nią
  if (etap === 1 || etap === 4) { const v = etap === 1 ? Math.max(0, (u - (s ? .32 : .12)) / (s ? .68 : .88)) : 1 - u, t = v * v * (3 - 2 * v); for (let i = 0; i < 3; i++) wy[i] = p[i] + (_g[i] - p[i]) * t; return 0; }
  // nowa broń leży jeszcze chwilę na łożu, aż hak albo drony do niej dojadą
  const v = etap === 2 ? u : 1 - Math.max(0, (u - .16) / .84);
  miejsceLoza(K.R, loze, _m); _b[0] = K.x + _m[0]; _b[1] = K.y + _m[1]; _b[2] = K.z;
  if (s) {
    // wózek suwnicy jedzie w bok na tej samej wysokości, dopiero nad łożem opuszcza hak
    const t = glad(v / .72), q = glad((v - .5) / .5);
    wy[0] = _g[0] + (_b[0] - _g[0]) * t; wy[1] = _g[1] + (_b[1] - _g[1]) * t; wy[2] = _g[2] + (_b[2] - _g[2]) * q;
    return glad((v - .1) / .6);
  }
  const pod = w.gora < 0, t = glad(v), a = 1 - t;
  _1[0] = _g[0] + (_b[0] - _g[0]) * .2; _1[1] = pod ? K.strona * (K.pol + 90) : _g[1]; _1[2] = pod ? _g[2] - 90 : Math.max(_g[2] + 30, K.gora + 70);
  _2[0] = _b[0]; _2[1] = pod ? _b[1] + K.strona * 240 : _b[1]; _2[2] = Math.max(_b[2] + 140, pod ? 0 : K.gora + 70);
  for (let i = 0; i < 3; i++) wy[i] = a * a * a * _g[i] + 3 * a * a * t * _1[i] + 3 * a * t * t * _2[i] + t * t * t * _b[i];
  return glad((v - .15) / .7);
}

/** Ile potrwa wymiana w tych gniazdach [s], razem z barką: suwnica bierze po jednym, drony po kilka naraz. */
export function czasWymiany(ok, gniazda) {
  const F = fabryczne(ok), s = gniazda.filter((i) => nosnik(F[i]) === 'suwnica').length, T = (n) => WYMIANA[n].reduce((q, [, t]) => q + t, 0);
  return WYMIANA.przyplywa + s * T('suwnica') + Math.ceil((gniazda.length - s) / WYMIANA.dronow) * T('drony') + WYMIANA.odplywa;
}

/** Praca przy uzbrojeniu: kolejka gniazd, z których suwnica bierze po jednym, a drony po kilka. */
export class WymianaBroni {
  /** `dane` { gniazda: [numery], bron: id } → { ok, powod } albo { ok, praca }. */
  static przygotuj(sc, ok, dane) {
    const id = dane?.bron; sc.walka.wiezeOkretu(ok);
    if (!bronOkretu(id)) return { ok: false, powod: 'Nie ma takiej broni' };
    const L = doZamiany(ok, dane.gniazda, id);
    if (!L.length) return { ok: false, powod: 'Nie ma gdzie jej osadzić' };
    return { ok: true, praca: new WymianaBroni(ok, L, id) };
  }
  constructor(ok, L, id) {
    this.ok = ok; this.id = id; this.t = 0; this.konczy = false; this.zmiany = []; this.wToku = []; this.gotowe = 0; this.ile = L.length;
    const F = fabryczne(ok), D = ok.walka.def, ob = ok.d.obrys;
    this.kolejka = L.map((i) => ({ i, nosnik: nosnik(F[i]), stara: D[i].bron, etap: 0, t: 0, odklada: 0, bierze: 0 }));
    // suwnica jedzie po kolei wzdłuż okrętu, zamiast skakać z dziobu na rufę; drony ruszają, gdy skończy
    this.kolejka.sort((a, b) => (a.nosnik === b.nosnik ? D[b.i].p[0] - D[a.i].p[0] : a.nosnik === 'suwnica' ? -1 : 1));
    const d = this.kolejka.filter((q) => q.nosnik === 'drony').length;
    // wolne łoża: tyle, ile broni może być naraz w powietrzu. Kto skończył, zwolnił łoże następnemu.
    const zapas = d ? Math.min(d, WYMIANA.dronow) : 1;
    this.kolejka.forEach((q, j) => { q.odklada = j; q.bierze = j + zapas; });
    this.loza = this.kolejka.map((q) => [q.bierze, q.i, id]);
    let r = 0; for (const i of L) r = Math.max(r, promienLoza(F[i], id), promienLoza(F[i], D[i].bron));
    const R = rozkladBarki(L.length + zapas, r), sr = this.kolejka.reduce((q, k) => q + D[k.i].p[1], 0) / L.length, strona = sr < -1 ? -1 : 1, pol = Math.max(ob.y1, -ob.y0);
    this.barka = { x: this.celBarki(this.kolejka[0], R), vx: 0, y: strona * (pol + BARKA.odBurty + BARKA.polowa * R.skala), z: BARKA.z, R, strona, gora: ob.z1, dol: ob.z0, pol, jest: 0 };
    this.razem = czasWymiany(ok, L);
  }
  /** Gdzie ma stać barka: przy suwnicy łoża tej sztuki leżą naprzeciw gniazda, przy dronach w środku ich roboty. */
  celBarki(q, R) {
    const D = this.ok.walka.def;
    if (q?.nosnik === 'suwnica') { const a = miejsceLoza(R, q.odklada, [0, 0])[0], b = miejsceLoza(R, q.bierze, [0, 0])[0]; return D[q.i].p[0] - (a + b) / 2; }
    const L = [...this.wToku, ...this.kolejka].filter((k) => k.nosnik === 'drony');
    return L.length ? L.reduce((s, k) => s + D[k.i].p[0], 0) / L.length : this.barka?.x ?? 0;
  }
  /** Broń wisi w powietrzu: odlot musi poczekać. */
  get trzyma() { return this.wToku.some((q) => q.etap > 0); }
  /** Zaczęte gniazda dostają swoją broń, następnych nikt nie zaczyna; zapowiadany czas to już tylko one i odpłynięcie barki. */
  przerwij() {
    this.konczy = true; let r = 0; for (let i = this.wToku.length - 1; i >= 0; i--) if (this.wToku[i].etap === 0) this.wToku.splice(i, 1);
    for (const q of this.wToku) { const E = WYMIANA[q.nosnik]; let s = -q.t; for (let e = q.etap; e < E.length; e++) s += E[e][1]; r = Math.max(r, s); }
    this.razem = this.t + r + this.barka.jest * WYMIANA.odplywa;
  }
  krok(dt) {
    this.t += dt; this.zmiany.length = 0;
    const K = this.barka, koniec = !this.wToku.length && (this.konczy || !this.kolejka.length);
    if (koniec) { K.jest = Math.max(0, K.jest - dt / WYMIANA.odplywa); return K.jest === 0; }
    if (K.jest < 1) { K.jest = Math.min(1, K.jest + dt / WYMIANA.przyplywa); return false; }
    while (!this.konczy && this.kolejka.length) {
      const q = this.kolejka[0], suwnica = this.wToku.some((k) => k.nosnik === 'suwnica');
      if (suwnica || (q.nosnik === 'suwnica' ? this.wToku.length : this.wToku.length >= WYMIANA.dronow)) break;
      this.wToku.push(this.kolejka.shift());
    }
    // barka przesuwa się, zanim suwnica sięgnie po broń: rozpędza się i hamuje w czasie etapu „jedzie”
    const cel = this.celBarki(this.wToku[0], K.R) - K.x, w = 1.4; K.vx += (cel * w * w - 2 * w * K.vx) * dt; K.x += K.vx * dt;
    for (let j = this.wToku.length - 1; j >= 0; j--) {
      const q = this.wToku[j], E = WYMIANA[q.nosnik];
      q.t += dt;
      while (q.etap < E.length && q.t >= E[q.etap][1]) {
        // trafione w międzyczasie: nie ma czego zdejmować ani na czym osadzić, nowa broń zostaje na swoim łożu, a następny odkłada starą na łoże, którego ten nie użył
        if (q.etap === 0 && !zywe(this.ok, this.ok.walka, q.i)) { const n = this.kolejka.find((k) => k.odklada === q.bierze); if (n) n.odklada = q.odklada; this.wToku.splice(j, 1); break; }
        q.t -= E[q.etap][1]; q.etap++;
        if (q.etap === 1) this.zmien(q.i, null);
        if (q.etap === 3) { this.loza.splice(this.loza.findIndex((l) => l[0] === q.bierze), 1); this.loza.push([q.odklada, q.i, q.stara]); }
        if (q.etap === E.length) { this.osadz(q.i, this.id); this.gotowe++; this.wToku.splice(j, 1); break; }
      }
    }
    return false;
  }
  osadz(i, id) { this.zmien(i, id); this.ok.walka.zyje[i] = zywe(this.ok, this.ok.walka, i) ? 1 : 0; }
  /** Dok znika w połowie pracy: broń z powietrza wraca na gniazda, żeby żadne nie zostało puste. → zmiany dla lustra */
  porzuc() { this.zmiany = []; for (const q of this.wToku) if (q.etap > 0) this.osadz(q.i, q.etap < 3 ? q.stara : this.id); this.wToku.length = 0; return this.zmiany; }
  zmien(i, id) { ustawBron(this.ok, i, id); this.zmiany.push([i, id]); }
  /** Dla migawki: gniazda w pracy [numer, etap, u, broń w drodze, łoże], barka z łożami [łoże, gniazdo, broń], ile zostało i ile jeszcze to potrwa. */
  stan() {
    const K = this.barka;
    return { bron: this.id, ile: this.ile, zostalo: this.kolejka.length * (this.konczy ? 0 : 1) + this.wToku.length, czas: Math.max(0, this.razem - this.t), postep: Math.min(1, this.t / this.razem),
      gniazda: this.wToku.map((q) => [q.i, q.etap, q.etap < 5 ? q.t / WYMIANA[q.nosnik][q.etap][1] : 1, q.etap < 3 ? q.stara : this.id, q.etap < 3 ? q.odklada : q.bierze]),
      barka: { ...K }, odplywa: !this.wToku.length && (this.konczy || !this.kolejka.length), loza: this.loza.map((l) => l.slice()), zmiany: this.zmiany.length ? this.zmiany.slice() : null };
  }
}
