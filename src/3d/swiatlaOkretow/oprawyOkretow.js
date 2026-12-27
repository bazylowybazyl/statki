// ============================================================
// OPRAWY OKRĘTÓW: raz na klatkę zamienia miejsca lamp na modelach (tabela `src/data/oprawyOkretow.js`) na rekordy lamp w SCENIE,
// z których część obrazu robi plamę, snop, cień, blask i obudowę.
//
// POZA: lampa jedzie z płytą, na której stoi (pozy płyt z puli okrętu × macierz grupy, czyli dokładnie to, co rysuje kadłub w tej
// klatce), więc oś reflektora to dziób okrętu z kursem, pochyleniem, przechyłem i wysokością. Lampa znika z płytą, która odpadła albo
// odjechała z odciętą częścią, i gaśnie na płycie wygiętej o ponad 35°.
// MOC: prąd okrętu (`pradOkretu`) → obwiednia rozpalania frakcji → migotanie → Słońce (w pełnym Słońcu lampy przygasają) → `wej.moc`.
// Ta sama liczba mnoży plamę, snop i szkło, więc wszystko mruga razem. Lampy kadłuba idą za falą światła od reaktora (rozruch i gaszenie
// sekcja po sekcji), reflektory zapalają się po nich, a ich snop rośnie od lampy.
// KOLEJNOŚĆ REKORDÓW: oprawy nieruchome, lampy okrętów, które świecą, a na końcu ciemne obudowy, więc brak miejsca nie gasi żadnej lampy.
// ILE: długość okrętu na ekranie wybiera poziom (same szkła, jeden snop, dwa snopy, komplet), przejścia trwają 0,35 s. Snopów i lamp
// podświetlenia jest na klatkę ograniczona liczba; dostają je najpierw gracz, potem największe na ekranie, a kto już świeci, ten ma
// pierwszeństwo, więc nic nie mruga między dwoma okrętami.
//
// Bez `window` i stanu gry. Oko i skalę podaje `index.js`, resztę strona wpisuje do `wej`.
// ============================================================
import { Core3D } from '../core3d.js';
import { POZA_FLOAT, LOT_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { OPRAWY_OKRETOW } from '../../data/oprawyOkretow.js';
import { NAV_LIGHT_STYLES, NAV_LIGHT_DEFAULT_STYLE, NAV_LIGHT_LOOK, navBlinkCode, navBlinkValue, navPhaseFromId } from '../../data/shipNavLights.js';
import { podpisModelu } from '../okretySzkielet/lod.js';
import { STAN_CIENIA, luminancjaCpu, widocznoscSloncaCpu } from '../slonce/cienCial.js';
import { cienRinguCpu } from '../ringStocznia/cienPortu21.js';
import { BARWA_ZARU, frakcjaModelu } from './frakcje.js';
import { lampyWlasneModelu } from './lampyWlasne.js';
import { lampyKierunkowe } from './lampyKadluba.js';
import { dlugoscModelu, odczytOpraw, policzOprawy, zapisOpraw } from './oprawyModelu.js';
import { OprawyStale } from './oprawyStale.js';
import { RDZEN_DOM, SIGMA_DOM } from './profil.js';
import { CIEN, KROK_REKORDU, POLE as P, RODZAJ } from './styk.js';
import { MAX_TRAFIEN, ZACHOWANIE, gladko, hasz, impulsTrafien, kierunekSzukacza, krokObwiedni, krokSzukacza, krokWagi, migotanie, poziomSwiatel, zapasc, zaplon } from './zachowanie.js';

const RAD = Math.PI / 180, TG = (k) => Math.tan(k * RAD), ogr = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Wymiary i moce lamp. Kąty to połowa wiązki [°], zasięgi z długości okrętu, `I` plama, `J` snop, `osiowo` / `bokiem` szkło. */
export const LAMPY = {
  reflektor: { kat: 9, zasieg: 5, zasiegDuzy: 3.2, min: 800, max: 9000, I: 18, J: 1.1, osiowo: 10, bokiem: 1.4 },
  szukacz: { kat: 5, zasieg: 5, min: 2400, max: 9000, I: 28, J: 1.4, osiowo: 12, bokiem: 1.4 },
  /** Światło, które reflektor rozlewa na własną obudowę i blachę pod sobą: snop ma wychodzić z czegoś, co widać. Zasięg z długości okrętu. */
  odblask: { zasieg: 0.1, min: 26, max: 190, wys: 0.24, wstecz: 0.35, kat: 68, I: 5 },
  podswietlenie: { I: 1, poklad: 1, sigma: 0.45, rdzen: 0.7, osiowo: 1.4, bokiem: 0.7 },     // `I`, `poklad` — mnożniki mocy lampy ścian i lampy pokładowej
  nawigacyjna: { zasieg: 0.05, min: 22, max: 85, I: 9, bokiem: 2.5, przedBurta: 0.3 },
  sigma: SIGMA_DOM, rdzen: RDZEN_DOM,
  /** Snop widać krócej, niż sięga światło; przy zapalaniu rośnie od lampy. */
  dlugoscSnopu: 0.9,
  /** W pełnym Słońcu lampy przygasają do tylu. */
  slonce: { plama: 0.45, snop: 0.15, kadlub: 0.15, szklo: 0.7 }
};
/** Limity klatki. */
export const LIMITY = Object.freeze({ snopy: 24, podswietlenie: 200, odblaski: 48, nawigacja: 48, okrety: 64, obudowyOdPx: 60, punktyDoPx: 20 });
const MAX = LIMITY.okrety, COS_WYGIECIA = Math.cos(35 * RAD), LUZ = 0.12;

const liniowa = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const naJeden = (b) => { const m = Math.max(...b); return b.map((v) => v / m); };
const STYL = NAV_LIGHT_STYLES[NAV_LIGHT_DEFAULT_STYLE], NAV = { lewa: naJeden(liniowa(STYL.port)), prawa: naJeden(liniowa(STYL.starboard)), wzor: STYL.pattern, przesuniecie: STYL.sideLag, moc: STYL.power / 1.5 };

/** Zasięg reflektora: mały okręt świeci pięć swoich długości przed siebie, superkapitał trochę ponad trzy. */
export function zasiegReflektora(T, dl) {
  const w = T.zasiegDuzy ? T.zasieg + (T.zasiegDuzy - T.zasieg) * gladko(300, 1500, dl) : T.zasieg;
  return ogr(w * dl, T.min, T.max);
}

/**
 * Lampa `l` (rama P0) w scenie: środek szkła, oś i „góra” do `out` [9], a `out[9]` to na wejściu kwadrat dopuszczalnego odsunięcia od
 * miejsca spoczynku. `os` — kierunek inny niż spoczynkowy ([oś 3, góra 3]) albo null.
 * Zwraca 0 — lampy nie ma (płyta odpadła), 1 — świeci, 2 — płyta wygięta, lampa ciemna.
 */
export function pozaLampy(partie, l, os, out) {
  const o = l.obj, lot = partie.lot, T = partie.poza, b = o * POZA_FLOAT;
  if (b + 11 >= T.length || (lot && lot[o * LOT_FLOAT + 7] > 0.5)) return 0;
  const x = T[b] * l.x + T[b + 1] * l.y + T[b + 2] * l.z + T[b + 3], y = T[b + 4] * l.x + T[b + 5] * l.y + T[b + 6] * l.z + T[b + 7], z = T[b + 8] * l.x + T[b + 9] * l.y + T[b + 10] * l.z + T[b + 11];
  const ex = x - l.x, ey = y - l.y, ez = z - l.z;
  if (!(ex * ex + ey * ey + ez * ez <= out[9])) return 0;     // odcięta część; też NaN
  const kx = os ? os[0] : l.ax, ky = os ? os[1] : l.ay, kz = os ? os[2] : l.az, qx = os ? os[3] : l.gx, qy = os ? os[4] : l.gy, qz = os ? os[5] : l.gz;
  const ax = T[b] * kx + T[b + 1] * ky + T[b + 2] * kz, ay = T[b + 4] * kx + T[b + 5] * ky + T[b + 6] * kz, az = T[b + 8] * kx + T[b + 9] * ky + T[b + 10] * kz;
  const gx = T[b] * qx + T[b + 1] * qy + T[b + 2] * qz, gy = T[b + 4] * qx + T[b + 5] * qy + T[b + 6] * qz, gz = T[b + 8] * qx + T[b + 9] * qy + T[b + 10] * qz;
  const m = partie.grupa.matrixWorld.elements;
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12]; out[1] = m[1] * x + m[5] * y + m[9] * z + m[13]; out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  let X = m[0] * ax + m[4] * ay + m[8] * az, Y = m[1] * ax + m[5] * ay + m[9] * az, Z = m[2] * ax + m[6] * ay + m[10] * az, w = Math.sqrt(X * X + Y * Y + Z * Z);
  if (!(w > 1e-6)) return 0;
  X /= w; Y /= w; Z /= w;
  out[3] = X; out[4] = Y; out[5] = Z;
  let U = m[0] * gx + m[4] * gy + m[8] * gz, V = m[1] * gx + m[5] * gy + m[9] * gz, W = m[2] * gx + m[6] * gy + m[10] * gz;
  w = U * X + V * Y + W * Z; U -= w * X; V -= w * Y; W -= w * Z;
  w = Math.sqrt(U * U + V * V + W * W) || 1;
  out[6] = U / w; out[7] = V / w; out[8] = W / w;
  // wygięcie liczy się z obrotu samej płyty, więc reflektor za myszą wolno odchylić
  return ax * kx + ay * ky + az * kz < COS_WYGIECIA ? 2 : 1;
}

/** Prąd okrętu dla lamp: { reflektory, nav, kadlub (czoło fali światła doszło do okrętu) } 0…1; wrak, okręt zniszczony albo ukryty — zera. */
export function pradOkretu(ob, gracz, out) {
  const ok = ob.okret, Z = ob.partie.zasilanie;
  out.reflektory = 0; out.nav = 0; out.kadlub = 0;
  // `dzialajacy` gracza jest zawsze fałszem (pole kukieł), jego śmierć to `zniszczony`
  if (!ok || ok.zniszczony || (!ok.dzialajacy && ob !== gracz) || ob.partie.grupa.visible === false) return out;
  if (!Z) { out.reflektory = 1; out.nav = 1; out.kadlub = 1; return out; }
  if (Z.faza.x === -1) return out;
  const L = Z.kanaly;
  // w rozruchu reflektory zapalają się ostatnie i migoczą jak świetlówki obwodu 0
  out.reflektory = L.flood * (L.flicker ? Z.lampy.x : 1);
  out.nav = Z.faza.z;
  out.kadlub = 1;
  return out;
}

/** Pamięć świateł jednego okrętu. */
class StanOkretu {
  constructor(d) {
    this.wersja = -1; this.okret = null; this.dl = dlugoscModelu(d);
    this.F = frakcjaModelu(d.klucz); this.oprawy = null; this.faza = 0; this.nr = 0;
    this.t = new Float64Array(5 * MAX_TRAFIEN); this.nT = 0;            // trafienia
    this.w = new Float64Array(11);                                      // wagi i obwiednie: miejsca niżej
    this.kier = new Float64Array(6); this.kier[0] = 1;                  // reflektor za myszą
    this.czolo = 2; this.gasnie = false; this.ciemne = false; this.zaKamera = false;     // fala światła po kadłubie, czy zostały ciemne obudowy
    this.mruga = false; this.tOst = -1e9; this.poziom = -1; this.snopy = 0; this.px = 0; this.slonce = 1; this.prad = 0; this.nav = 0; this.rosnie = false; this.plynnie = false;
  }
}
/** Miejsca w `StanOkretu.w`: obwiednia i żar lamp, obwiednia i żar szukacza, waga szkieł, snopów, drugiej lampy pary, liczba lamp kadłuba, waga plamy, obwiednia i żar lamp kadłuba. */
const E = 0, ZAR = 1, ES = 2, ZAR_S = 3, W_SZKLO = 4, W_SNOP = 5, W_DRUGA = 6, N_KADLUB = 7, W_PLAMA = 8, EK = 9, ZAR_K = 10;
/** Przebiegi po okrętach: najpierw lampy, które świecą, potem same obudowy. */
const SWIECACE = 0, CIEMNE = 1;

export class OprawyOkretow {
  /** `swiat` — `SwiatOkretow3D`, `rekordy` — `RekordySwiatel`, `wej` — `utworzWejscie()`. */
  constructor(swiat, rekordy, wej) {
    this.swiat = swiat; this.rekordy = rekordy; this.wej = wej;
    this.stale = new OprawyStale();
    this.strojenie = LAMPY;
    this.stat = { okrety: 0, reflektory: 0, podswietlenie: 0, nawigacyjne: 0, szukacz: 0, stale: 0, slonce: 1, pominiete: 0 };
    this.modele = new Map();
    this._stany = new WeakMap(); this._wersja = 0; this._czas = NaN;
    this._kol = new Array(MAX).fill(null); this._waga = new Float64Array(MAX); this._nr = new Int32Array(MAX); this._n = 0;
    this._p = new Float64Array(10); this._b1 = new Float64Array(3); this._b2 = new Float64Array(3); this._os = new Float64Array(6); this._cel = new Float64Array(3); this._v = [1, 1, 1]; this._prad = { reflektory: 0, nav: 0, kadlub: 0 };
    this._sciana = (D, o) => this._zaSciana(D, o);
  }

  /** Miejsca lamp modeli od razu, pod kurtyną. */
  przygotuj(modele) { for (const d of modele) this.oprawy(d); }

  /** Oprawy modelu z tabeli. Model bez wpisu albo po nowym eksporcie liczy się na miejscu (wolno), z ostrzeżeniem. */
  oprawy(d) {
    let O = this.modele.get(d.klucz);
    if (O) return O;
    const T = OPRAWY_OKRETOW[d.klucz], podpis = podpisModelu(d);
    if (T && T.podpis === podpis) O = odczytOpraw(T, dlugoscModelu(d));
    else {
      console.warn(`[światła okrętów] ${d.klucz}: ${T ? 'model zmienił się od czasu policzenia lamp' : 'brak miejsc lamp w tabeli'} — liczę teraz. Uruchom: node scripts/oprawy-okretow.mjs --zapisz --modele ${d.klucz}`);
      O = odczytOpraw(zapisOpraw(policzOprawy(d, lampyWlasneModelu(d), { prob: 240 }), podpis), dlugoscModelu(d));
    }
    O.kierunkowe = lampyKierunkowe(d.klucz, podpis, O.podswietlenie);
    this.modele.set(d.klucz, O);
    return O;
  }

  /** Okręty stanęły gdzie indziej: wszystko rozpala się od zera. */
  wyczysc() { this._wersja++; this._czas = NaN; }

  /** Trafiony okręt mruga: `sila` 0…1, punkt w ramie okrętu (P0). */
  trafienie(id, sila, x, y, z) {
    const O = this.swiat.obrazy;
    for (let i = 0; i < O.length; i++) {
      if (O[i]?.okret?.id !== id) continue;
      const S = this._stan(O[i]), b = (S.nT++ % MAX_TRAFIEN) * 5;
      S.tOst = S.t[b] = Core3D.frameNowMs() * 0.001; S.t[b + 1] = ogr(sila, 0, 1); S.t[b + 2] = x; S.t[b + 3] = y; S.t[b + 4] = z;
      return true;
    }
    return false;
  }

  _stan(ob) {
    let S = this._stany.get(ob);
    if (!S) this._stany.set(ob, S = new StanOkretu(ob.d));
    if (S.wersja !== this._wersja || S.okret !== ob.okret) {
      // nowa scena albo okręt od nowa: ciemno, lampa za myszą zaparkowana na wprost
      S.wersja = this._wersja; S.okret = ob.okret; S.oprawy = this.oprawy(ob.d); S.w.fill(0); S.t.fill(-1e9); S.nT = 0; S.tOst = -1e9; S.poziom = -1; S.snopy = 0;
      S.czolo = 2; S.gasnie = false; S.kier.fill(0); S.kier[0] = 1; S.nr = (ob.okret?.id | 0) * 64; S.faza = navPhaseFromId(ob.okret?.id);
    }
    return S;
  }

  /** Rekordy klatki. `oko` — elementy macierzy świata kamery, `skala` — px CSS na jednostkę w odległości 1. */
  klatka(ctx, oko, skala) {
    this._oko = oko;
    const L = this.rekordy, st = this.stat, O = this.swiat.obrazy, gracz = this.swiat.obrazGracza(), W = this.wej, t = Core3D.frameNowMs() * 0.001;
    const r = t - this._czas, dt = r > 0 ? Math.min(0.1, r) : 0;     // zegar stoi albo się cofnął: nic nie narasta
    this._czas = t;
    L.zacznij();
    this._odblaskow = 0;
    st.okrety = 0; st.reflektory = 0; st.podswietlenie = 0; st.nawigacyjne = 0; st.szukacz = 0;
    this._wybierz(O, gracz, oko, skala, dt, t);
    this._przydziel(gracz, dt);
    const n = this._n;
    this.stale.krok(dt);
    st.stale = this.stale.lista.length ? this.stale.zapisz(L, oko, skala, this._sciana, dt) : 0;
    for (let i = 0; i < n; i++) { this._kol[i].ciemne = false; this._okret(O[this._nr[i]], this._nr[i], this._kol[i], gracz, W, t, dt, SWIECACE); }
    for (let i = 0; i < n; i++) if (this._kol[i].ciemne) this._okret(O[this._nr[i]], this._nr[i], this._kol[i], gracz, W, t, 0, CIEMNE);
    st.pominiete = L.pominiete;
    for (let i = 0; i < n; i++) this._kol[i] = null;
  }

  /** Okręty, które w ogóle coś pokazują, od największego na ekranie; gracz pierwszy. Obwiednie idą dla każdego, także dalekiego. */
  _wybierz(O, gracz, oko, skala, dt, t) {
    const K = this._kol, G = this._waga, N = this._nr, prad = this._prad, cien = STAN_CIENIA.aktywny && STAN_CIENIA.wlaczony;
    let n = 0;
    for (let i = 0; i < O.length; i++) {
      const ob = O[i];
      if (!ob || !ob.okret || ob.partie.grupa.visible === false) continue;
      const S = this._stan(ob), w = S.w, m = ob.partie.grupa.matrixWorld.elements;
      pradOkretu(ob, gracz, prad);
      S.prad = prad.reflektory; S.nav = prad.nav; S.mruga = t - S.tOst < ZACHOWANIE.trafienie;
      const cel = S.prad > 0.02 ? 1 : 0;
      S.rosnie = cel > w[E];
      w[E] = krokObwiedni(w[E], cel, S.F.zaplon, dt);
      w[ZAR] = krokObwiedni(w[ZAR], cel, cel ? S.F.zaplon : ZACHOWANIE.stygnie, dt);
      // lampy kadłuba: fala światła od reaktora; kiedy się cofa, szkła stygną
      const Zs = ob.partie.zasilanie, czolo = Zs ? Zs.faza.x : 2, celK = prad.kadlub > 0 && czolo > -0.5 ? 1 : 0;
      if (czolo < S.czolo - 1e-6) S.gasnie = true; else if (czolo > S.czolo + 1e-6) S.gasnie = false;
      S.czolo = czolo;
      w[EK] = krokObwiedni(w[EK], celK, 0.6 * S.F.zaplon, dt);
      w[ZAR_K] = krokObwiedni(w[ZAR_K], celK && !S.gasnie ? 1 : 0, celK && !S.gasnie ? S.F.zaplon : ZACHOWANIE.stygnie, dt);
      const dx = m[12] - oko[12], dy = m[13] - oko[13], dz = m[14] - oko[14], odl = Math.sqrt(dx * dx + dy * dy + dz * dz), px = S.dl * skala / Math.max(odl - 0.5 * S.dl, 0.25 * S.dl);
      // skok kamery (inne ujęcie) to nie jest lot: poziom bez pamięci i bez przejścia
      const skok = !(dt > 0) || !(S.px > 0) || px > 2 * S.px || S.px > 2 * px;
      S.px = px; S.plynnie = !skok;
      // cały snop za kamerą: lampa i koniec zasięgu (z szerokością wiązki) po złej stronie jej płaszczyzny
      const R = zasiegReflektora(this.strojenie.reflektor, S.dl), wprzod = -(dx * oko[8] + dy * oko[9] + dz * oko[10]), wDziob = -(m[0] * oko[8] + m[1] * oko[9] + m[2] * oko[10]);
      S.zaKamera = wprzod + S.dl < 0 && wprzod + S.dl + (R + S.dl) * wDziob + 0.2 * R < 0;
      S.poziom = poziomSwiatel(px, skok ? -1 : S.poziom);
      if (S.poziom === 0 && (skok || !(w[W_SZKLO] > 0))) { w[W_SZKLO] = w[W_SNOP] = w[W_DRUGA] = w[N_KADLUB] = w[W_PLAMA] = 0; S.snopy = 0; continue; }
      const waga = ob === gracz ? Infinity : px * (!skok && S.snopy ? 1.25 : 1);
      let at = n;
      while (at > 0 && G[at - 1] < waga) at--;
      if (at >= MAX) continue;
      for (let k = Math.min(n, MAX - 1); k > at; k--) { K[k] = K[k - 1]; G[k] = G[k - 1]; N[k] = N[k - 1]; }
      K[at] = S; G[at] = waga; N[at] = i;
      if (n < MAX) n++;
    }
    this._n = n;
    for (let i = 0; i < n; i++) {
      const m = O[N[i]].partie.grupa.matrixWorld.elements;
      // pod dachem bramy, w tunelu i w hali lampy świecą jak w cieniu planety
      K[i].slonce = (cien ? luminancjaCpu(widocznoscSloncaCpu(m[12], m[13], m[14], STAN_CIENIA, this._v)) : 1) * cienRinguCpu(m[12], m[13], m[14]);
      // W cieniu ograniczamy poświatę okien i białych świetlówek w wariancie z reflektorami pokładowymi.
      const okna = O[N[i]].partie.zasilanie?.jasnoscOkien, op = K[i].oprawy;
      if (okna) okna.value = this.wej.kierunkowe && op.kierunkowe !== op.podswietlenie ? 0.12 + 0.88 * K[i].slonce : 1;
    }
    this.stat.slonce = n && O[N[0]] === gracz ? K[0].slonce : 1;
  }

  /** Limity klatki: najpierw każdemu po jednym snopie, potem drugie; lampy kadłuba od największych okrętów. */
  _przydziel(gracz, dt) {
    const K = this._kol, n = this._n, W = this.wej, ileStalych = Math.min(10, this.stale.lista.length);
    let snopy = LIMITY.snopy - ileStalych - (W.szukacz.wl ? 1 : 0), lampy = LIMITY.podswietlenie;
    // snop w całości za kamerą dostaje to, co zostanie
    for (let i = 0; i < n; i++) K[i].snopy = 0;
    for (let q = 0; q < 2; q++) {
      for (let i = 0; i < n; i++) { const S = K[i]; if (S.zaKamera === (q === 1) && S.w[E] > 0 && S.poziom >= 2 && snopy > 0) { S.snopy = 1; snopy--; } }
      for (let i = 0; i < n && snopy > 0; i++) { const S = K[i]; if (S.zaKamera === (q === 1) && S.snopy === 1 && S.poziom >= 3) { S.snopy = 2; snopy--; } }
    }
    for (let i = 0; i < n; i++) {
      const S = K[i], w = S.w, d = S.plynnie ? dt : 0, kom = S.oprawy.podswietlenie.length;
      // wrak i okręt bez prądu nie zajmują miejsc lampom, które świecą
      const chce = !(w[EK] > 0) ? 0 : S.poziom >= 4 ? kom : S.poziom === 3 ? Math.min(12, kom) : S.poziom === 2 ? Math.min(4, kom) : 0, ile = Math.min(chce, lampy);
      lampy -= ile;
      w[W_SZKLO] = krokWagi(w[W_SZKLO], S.poziom > 0 ? 1 : 0, d);
      w[W_PLAMA] = krokWagi(w[W_PLAMA], S.poziom >= 2 ? 1 : 0, d);
      w[W_SNOP] = krokWagi(w[W_SNOP], S.snopy > 0 ? 1 : 0, d);
      w[W_DRUGA] = krokWagi(w[W_DRUGA], S.snopy > 1 || (S.poziom >= 3 && !S.snopy) ? 1 : 0, d);
      // komplet zapala się lampa po lampie, od najważniejszych, w tym samym czasie co inne przejścia
      w[N_KADLUB] = krokWagi(w[N_KADLUB], ile, d, ZACHOWANIE.przejscie / Math.max(2, kom));
    }
  }

  /** Nowy rekord z pozą lampy (`_p`) i wspólnymi polami. */
  _rekord(l, S, nr, idx, rodzaj) {
    const L = this.rekordy, o = L.nowy();
    if (o < 0) return o;
    const D = L.dane, p = this._p;
    for (let k = 0; k < 9; k++) D[o + k] = p[k];
    D[o + P.SZKLO] = l.szklo; D[o + P.RODZAJ] = rodzaj; D[o + P.OKRET] = nr; D[o + P.WYS] = l.wys; D[o + P.PX] = S.px; D[o + P.ID] = S.nr + idx;
    D[o + P.BRYLA] = S.px >= LIMITY.obudowyOdPx && !l.wlasna ? 1 : 0;
    return o;
  }
  /** Barwa: lampa rozpala się z żaru do barwy frakcji (obwiednia `e`). */
  _barwa(out, b, e) { const s = gladko(0, 0.7, e); for (let k = 0; k < 3; k++) out[k] = BARWA_ZARU[k] + (b[k] - BARWA_ZARU[k]) * s; }
  /** Migotanie lampy `nr` stojącej w `l`; spokojny okręt z pełnym prądem nic tu nie liczy. */
  _mruga(S, l, nr, t, prad) { return S.mruga || prad < ZACHOWANIE.slabyPrad ? migotanie(nr, t, S.mruga ? impulsTrafien(S.t, t, l.x, l.y, l.z, S.dl) : 0, prad) * (S.mruga ? zapasc(S.t, t, l.x, l.y, l.z, S.dl) : 1) : 1; }

  _okret(ob, nr, S, gracz, W, t, dt, przebieg) {
    const T = this.strojenie, D = this.rekordy.dane, st = this.stat, O = S.oprawy, F = S.F, w = S.w, dl = S.dl, p = this._p, jego = ob === gracz, zewn = jego ? W.moc : W.mocInnych;
    const jasno = S.slonce, sPlama = 1 + (T.slonce.plama - 1) * jasno, sSnop = 1 + (T.slonce.snop - 1) * jasno, sKadlub = 1 + (T.slonce.kadlub - 1) * jasno, sSzklo = 1 + (T.slonce.szklo - 1) * jasno;
    const e = w[E], obudowy = S.px >= LIMITY.obudowyOdPx, moc = zaplon(e, S.rosnie, F.przygasa) * S.prad * zewn * F.moc, swieci = moc > 0.003 && w[W_SZKLO] > 0;
    if (przebieg === SWIECACE) st.okrety++;
    p[9] = (LUZ * dl) ** 2;
    this._barwa(this._b1, F.barwa, e); this._barwa(this._b2, F.kopula, w[EK]);
    const b1 = this._b1, b2 = this._b2;
    // para reflektorów; z daleka świeci jedna prawdziwa lampa za dwie, a gdy sprawna jest tylko jedna, to ona
    const druga = w[W_DRUGA], tg = TG(T.reflektor.kat * F.wiazka), R = zasiegReflektora(T.reflektor, dl), Q = O.reflektory;
    const obie = Q.length < 2 || (pozaLampy(ob.partie, Q[0], null, p) === 1 && pozaLampy(ob.partie, Q[1], null, p) === 1);
    for (let i = 0; i < Q.length; i++) {
      const l = Q[i], jest = pozaLampy(ob.partie, l, null, p);
      if (!jest || (!swieci && !obudowy)) continue;
      const m = jest === 1 && swieci ? moc * this._mruga(S, l, S.nr + i, t, S.prad) * (1 + F.rozrzut * (2 * hasz(S.nr + i, 11) - 1)) : 0, udzial = !obie ? 1 : i ? druga : 2 - druga;
      if (this._nieTeraz(S, m > 0, przebieg)) continue;
      const o = this._rekord(l, S, nr, i, RODZAJ.REFLEKTOR);
      if (o < 0) return;
      D[o + P.CR] = b1[0]; D[o + P.CG] = b1[1]; D[o + P.CB] = b1[2];
      D[o + P.TB] = tg; D[o + P.TG] = tg; D[o + P.R] = R; D[o + P.SIGMA] = T.sigma; D[o + P.RDZEN] = T.rdzen; D[o + P.SNOP] = T.dlugoscSnopu * (0.12 + 0.88 * gladko(0.1, 1, e));
      D[o + P.I] = T.reflektor.I * m * udzial * sPlama * w[W_PLAMA]; D[o + P.J] = T.reflektor.J * m * udzial * w[W_SNOP] * sSnop; D[o + P.S] = m * w[W_SZKLO] * sSzklo;
      D[o + P.OSIOWO] = T.reflektor.osiowo; D[o + P.BOKIEM] = T.reflektor.bokiem; D[o + P.ZAR] = Math.max(w[ZAR] * zewn * 0.25, m);
      D[o + P.CIEN] = S.poziom >= 4 && jego ? CIEN.DUZY : S.poziom >= 3 ? CIEN.MALY : CIEN.BRAK;
      if (m > 0) { this._zaSciana(D, o); st.reflektory++; if (druga > 0.004) this._odblask(o, dl, sKadlub * druga); }
    }
    if (jego && O.szukacz) this._szukacz(ob, nr, S, W, t, dt, sPlama, sSnop, sSzklo, sKadlub, obudowy, przebieg);
    // podświetlenie kadłuba: sekcje idą za falą światła od reaktora
    const lampy = W.kierunkowe ? O.kierunkowe : O.podswietlenie;
    const ile = obudowy ? lampy.length : Math.min(lampy.length, Math.ceil(w[N_KADLUB])), suma = S.poziom === 2 ? 1.6 : S.poziom === 3 ? 1.2 : 1, B = T.podswietlenie;
    const Zs = ob.partie.zasilanie, mocK = zaplon(w[EK], !S.gasnie, F.przygasa) * zewn * F.moc, praca = !Zs || S.czolo > 1.5;
    for (let i = 0; i < ile; i++) {
      const l = lampy[i], waga = ogr(w[N_KADLUB] - i, 0, 1);
      if (!(waga > 0) && !obudowy) break;
      let os = null;
      if (F.krzywo) os = this._krzywo(l, S.nr + 16 + i, F.krzywo);
      const jest = pozaLampy(ob.partie, l, os, p);
      if (!jest) continue;
      const fala = praca ? 1 : Zs.mocObwodu(l.x, l.obj), m = jest === 1 && mocK * waga * fala > 0.003 ? mocK * waga * fala * this._mruga(S, l, S.nr + 16 + i, t, S.gasnie ? S.prad : 1) * (1 + F.rozrzut * (2 * hasz(S.nr + i, 23) - 1)) : 0;
      if (this._nieTeraz(S, m > 0, przebieg)) continue;
      const o = this._rekord(l, S, nr, 16 + i, RODZAJ.PODSWIETLENIE);
      if (o < 0) return;
      const kolor = l.barwa ? this._b1 : b2;
      if (l.barwa) this._barwa(kolor, l.barwa, w[EK]);
      D[o + P.CR] = kolor[0]; D[o + P.CG] = kolor[1]; D[o + P.CB] = kolor[2];
      D[o + P.TB] = l.tb; D[o + P.TG] = l.tg; D[o + P.R] = l.r; D[o + P.SIGMA] = B.sigma; D[o + P.RDZEN] = B.rdzen;
      D[o + P.SUFIT] = l.sufit ?? 0;
      D[o + P.I] = l.moc * (l.klasa === 'poklad' ? B.poklad * F.poklad : B.I) * m * suma * sKadlub; D[o + P.S] = m * w[W_SZKLO] * sSzklo; D[o + P.OSIOWO] = B.osiowo; D[o + P.BOKIEM] = B.bokiem;
      D[o + P.ZAR] = Math.max(S.gasnie ? w[ZAR_K] * zewn * 0.3 : 0, m);
      // własna ściana: światło nie wychodzi po jej drugiej stronie
      const g = ob.partie.grupa.matrixWorld.elements, b = l.obj * POZA_FLOAT, V = ob.partie.poza, nx = V[b] * l.nx + V[b + 1] * l.ny + V[b + 2] * l.nz, ny = V[b + 4] * l.nx + V[b + 5] * l.ny + V[b + 6] * l.nz, nz = V[b + 8] * l.nx + V[b + 9] * l.ny + V[b + 10] * l.nz;
      const NX = g[0] * nx + g[4] * ny + g[8] * nz, NY = g[1] * nx + g[5] * ny + g[9] * nz, NZ = g[2] * nx + g[6] * ny + g[10] * nz;
      D[o + P.NX] = NX; D[o + P.NY] = NY; D[o + P.NZ] = NZ; D[o + P.ND] = l.wys - l.gleb - (NX * p[0] + NY * p[1] + NZ * p[2]);
      if (l.klasa === 'poklad' && m > 0) D[o + P.I] *= this._podSwiatlo(p, g);
      if (m > 0) st.podswietlenie++;
    }
    if (st.okrety <= LIMITY.nawigacja) this._nawigacja(ob, nr, S, zewn, t, sSzklo, obudowy, przebieg);
  }

  /** Czy rekord należy do drugiego przebiegu; ciemna obudowa zapisuje okręt na przebieg CIEMNE. */
  _nieTeraz(S, swieci, przebieg) {
    if (swieci) return przebieg !== SWIECACE;
    if (przebieg === SWIECACE) { S.ciemne = true; return true; }
    return false;
  }

  /**
   * Odblask reflektora z rekordu `o` na jego obudowie i na blasze pod nią: słabe, szerokie światło tuż nad lampą, zwrócone w dół i trochę
   * wstecz. Bez niego czubek dziobu jest czarny i snop zaczyna się w próżni.
   */
  _odblask(o, dl, sKadlub) {
    if (this._odblaskow >= LIMITY.odblaski) return;
    const L = this.rekordy, D = L.dane, T = this.strojenie.odblask, q = L.nowy();
    if (q < 0) return;
    this._odblaskow++;
    const r = ogr(T.zasieg * dl, T.min, T.max), h = T.wys * r, m = D[o + P.S], c = Math.sqrt(1 - T.wstecz * T.wstecz);
    for (let k = 0; k < 3; k++) {
      const a = D[o + P.AX + k], g = D[o + P.GX + k];
      D[q + k] = D[o + k] + g * h; D[q + P.AX + k] = -T.wstecz * a - c * g; D[q + P.GX + k] = c * a - T.wstecz * g; D[q + P.CR + k] = D[o + P.CR + k];
    }
    D[q + P.TB] = D[q + P.TG] = TG(T.kat); D[q + P.SZKLO] = D[o + P.SZKLO]; D[q + P.R] = r; D[q + P.I] = T.I * m * sKadlub; D[q + P.RODZAJ] = RODZAJ.PODSWIETLENIE; D[q + P.OKRET] = D[o + P.OKRET];
    D[q + P.SIGMA] = 0.6; D[q + P.RDZEN] = 0.6; D[q + P.PX] = D[o + P.PX]; D[q + P.ID] = D[o + P.ID] + 3;
  }

  /**
   * Lampa pokładowa świeci płasko, więc kamera stojąca nisko naprzeciw niej widzi w lakierze sam połysk, jaśniejszy od wszystkiego dookoła.
   * Taka lampa przygasa do jednej czwartej; z kamery gry (z góry) i zza lampy nic się nie zmienia. `g` — macierz okrętu.
   */
  _podSwiatlo(p, g) {
    const e = this._oko, x = e[12] - p[0], y = e[13] - p[1], z = e[14] - p[2], d = Math.sqrt(x * x + y * y + z * z) || 1;
    return 1 - 0.75 * gladko(-0.1, 0.6, (x * p[3] + y * p[4] + z * p[5]) / d) * (1 - gladko(0.3, 0.7, Math.abs(x * g[8] + y * g[9] + z * g[10]) / d));
  }

  /** Mała lampa wisząca krzywo: ta sama odchyłka przez całe życie okrętu. */
  _krzywo(l, nr, ile) {
    const q = this._os, a = (2 * hasz(nr, 31) - 1) * TG(ile), b = (2 * hasz(nr, 37) - 1) * TG(ile), sx = l.ay * l.gz - l.az * l.gy, sy = l.az * l.gx - l.ax * l.gz, sz = l.ax * l.gy - l.ay * l.gx;
    q[0] = l.ax + a * l.gx + b * sx; q[1] = l.ay + a * l.gy + b * sy; q[2] = l.az + a * l.gz + b * sz;
    const d = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]); q[0] /= d; q[1] /= d; q[2] /= d;
    q[3] = l.gx; q[4] = l.gy; q[5] = l.gz;
    return q;
  }

  /** Reflektor za myszą gracza: kąt liczy się od lampy, w ramie okrętu, w jej łuku. */
  _szukacz(ob, nr, S, W, t, dt, sPlama, sSnop, sSzklo, sKadlub, obudowy, przebieg) {
    const l = S.oprawy.szukacz, T = this.strojenie.szukacz, D = this.rekordy.dane, w = S.w, F = S.F, p = this._p, q = this._os, C = this._cel, wl = W.szukacz.wl && S.prad > 0.02, b = this._b1;
    w[ES] = krokObwiedni(w[ES], wl ? 1 : 0, wl ? F.zaplon : 0.18, dt);
    w[ZAR_S] = krokObwiedni(w[ZAR_S], wl ? 1 : 0, wl ? F.zaplon : ZACHOWANIE.stygnie, dt);
    if (!pozaLampy(ob.partie, l, null, p)) return;
    if (wl) {
      const m = ob.partie.grupa.matrixWorld.elements, x = W.szukacz.x - p[0], y = W.szukacz.y - p[1], z = W.szukacz.z - p[2];
      kierunekSzukacza(m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z, l.dol, C);
    } else { C[0] = 1; C[1] = 0; C[2] = 0; }
    const K = S.kier;
    // ciemna lampa po zmianie sceny stoi już tam, gdzie zaświeci: nie widać dojazdu, którego nie było
    if (wl && w[ES] === 0 && !(dt > 0)) { K.fill(0); K[0] = C[0]; K[1] = C[1]; K[2] = C[2]; } else {
      krokSzukacza(K, C, dt);
      // między dwoma miejscami łuku prosta droga wychodzi poza łuk (przez własny pokład): kierunek zostaje w łuku w każdej klatce
      if (wl && dt > 0) kierunekSzukacza(K[0], K[1], K[2], l.dol, K);
    }
    // płyta pod lampą bywa wygięta: kierunek jest w ramie okrętu, więc idzie przez odwrotny obrót płyty
    const V = ob.partie.poza, v = l.obj * POZA_FLOAT;
    const g0 = -K[2] * K[0], g1 = -K[2] * K[1], g2 = 1 - K[2] * K[2];
    for (let k = 0; k < 3; k++) { q[k] = V[v + k] * K[0] + V[v + 4 + k] * K[1] + V[v + 8 + k] * K[2]; q[3 + k] = V[v + k] * g0 + V[v + 4 + k] * g1 + V[v + 8 + k] * g2; }
    const jest = pozaLampy(ob.partie, l, q, p), e = w[ES], moc = zaplon(e, wl, F.przygasa) * S.prad * W.moc * F.moc;
    if (!jest || (!(moc > 0.003) && !obudowy)) return;
    const m = jest === 1 && moc > 0.003 ? moc * this._mruga(S, l, S.nr + 2, t, S.prad) : 0, tg = TG(T.kat);
    if (this._nieTeraz(S, m > 0, przebieg)) return;
    const o = this._rekord(l, S, nr, 2, RODZAJ.SZUKACZ);
    if (o < 0) return;
    this._barwa(b, F.barwa, e);
    D[o + P.CR] = b[0]; D[o + P.CG] = b[1]; D[o + P.CB] = b[2];
    D[o + P.TB] = tg; D[o + P.TG] = tg; D[o + P.R] = zasiegReflektora(T, S.dl); D[o + P.SIGMA] = this.strojenie.sigma; D[o + P.RDZEN] = this.strojenie.rdzen; D[o + P.SNOP] = this.strojenie.dlugoscSnopu * (0.12 + 0.88 * gladko(0.1, 1, e));
    D[o + P.I] = T.I * m * sPlama; D[o + P.J] = T.J * m * sSnop; D[o + P.S] = m * sSzklo; D[o + P.OSIOWO] = T.osiowo; D[o + P.BOKIEM] = T.bokiem;
    D[o + P.ZAR] = Math.max(w[ZAR_S] * W.moc * 0.25, m); D[o + P.CIEN] = CIEN.DUZY;
    if (m > 0) { this._zaSciana(D, o); this.stat.szukacz++; this._odblask(o, S.dl, sKadlub); }
  }

  /** Sześć lamp nawigacyjnych: lewa burta czerwona, prawa zielona. Kadłub i sąsiadów oświetlają tylko w błysku. */
  _nawigacja(ob, nr, S, zewn, t, sSzklo, obudowy, przebieg) {
    const T = this.strojenie.nawigacyjna, D = this.rekordy.dane, w = S.w, p = this._p, L = S.oprawy.nawigacyjne, moc = S.nav * zewn * w[W_SZKLO] * NAV.moc;
    if (!(moc > 0.003) && !obudowy) return;
    const lewy = navBlinkValue(t, navBlinkCode(NAV.wzor, S.faza)), prawy = NAV.przesuniecie ? navBlinkValue(t, navBlinkCode(NAV.wzor, S.faza + NAV.przesuniecie)) : lewy, R = ogr(T.zasieg * S.dl, T.min, T.max), ile = S.px < LIMITY.punktyDoPx ? Math.min(2, L.length) : L.length;     // z bardzo daleka po jednej lampie na burtę
    for (let i = 0; i < ile; i++) {
      const l = L[i], jest = pozaLampy(ob.partie, l, null, p);
      if (!jest) continue;
      const lewa = l.burta > 0, blysk = lewa ? lewy : prawy, k = lewa ? NAV.lewa : NAV.prawa, m = jest === 1 && moc > 0.003 ? moc * this._mruga(S, l, S.nr + 8 + i, t, S.nav) : 0;
      if (this._nieTeraz(S, m > 0, przebieg)) continue;
      const o = this._rekord(l, S, nr, 8 + i, RODZAJ.NAWIGACYJNA);
      if (o < 0) return;
      D[o + P.CR] = k[0]; D[o + P.CG] = k[1]; D[o + P.CB] = k[2]; D[o + P.R] = R; D[o + P.BOKIEM] = T.bokiem;
      D[o + P.S] = m * Math.max(blysk, 0.5 * NAV_LIGHT_LOOK.idle) * sSzklo; D[o + P.ZAR] = m * Math.max(blysk, NAV_LIGHT_LOOK.idle);
      if (m > 0) this.stat.nawigacyjne++;
      if (!(m > 0 && blysk > 0.004) || S.poziom < 3) continue;
      // samo światło stoi przed burtą: przy samej blasze padałoby na nią stycznie i niczego nie pokazało
      const q = this.rekordy.nowy();
      if (q < 0) return;
      for (let j = 0; j < KROK_REKORDU; j++) D[q + j] = D[o + j];
      D[q + P.X] += p[3] * T.przedBurta * R; D[q + P.Y] += p[4] * T.przedBurta * R; D[q + P.Z] += p[5] * T.przedBurta * R;
      D[q + P.I] = T.I * m * blysk; D[q + P.S] = 0; D[q + P.ZAR] = 0; D[q + P.BRYLA] = 0; D[q + P.ID] += 32;
    }
  }

  /** Duża ściana z `wej.sciany` na drodze lampy: światło kończy się na niej. */
  _zaSciana(D, o) {
    const S = this.wej.sciany, A = S.dane, x = D[o + P.X], y = D[o + P.Y], z = D[o + P.Z], ax = D[o + P.AX], ay = D[o + P.AY], az = D[o + P.AZ];
    let naj = D[o + P.R];
    for (let i = 0; i < S.n; i++) {
      const b = i * 12, nx = A[b + 3], ny = A[b + 4], nz = A[b + 5], k = nx * ax + ny * ay + nz * az, h = nx * (A[b] - x) + ny * (A[b + 1] - y) + nz * (A[b + 2] - z);
      if (Math.abs(k) < 1e-6) continue;
      const t = h / k;
      if (!(t > 0 && t < naj)) continue;
      // punkt na płaszczyźnie w połówkach boków prostokąta, z zapasem na szerokość wiązki w tej odległości
      const vx = x + ax * t - A[b], vy = y + ay * t - A[b + 1], vz = z + az * t - A[b + 2], r = t * Math.max(D[o + P.TB], D[o + P.TG]) + D[o + P.SZKLO];
      const u2 = A[b + 6] * A[b + 6] + A[b + 7] * A[b + 7] + A[b + 8] * A[b + 8], w2 = A[b + 9] * A[b + 9] + A[b + 10] * A[b + 10] + A[b + 11] * A[b + 11];
      if (Math.abs(vx * A[b + 6] + vy * A[b + 7] + vz * A[b + 8]) > u2 + r * Math.sqrt(u2) || Math.abs(vx * A[b + 9] + vy * A[b + 10] + vz * A[b + 11]) > w2 + r * Math.sqrt(w2)) continue;
      const znak = h > 0 ? -1 : 1;
      naj = t;
      D[o + P.NX] = znak * nx; D[o + P.NY] = znak * ny; D[o + P.NZ] = znak * nz; D[o + P.ND] = -znak * (nx * A[b] + ny * A[b + 1] + nz * A[b + 2]);
    }
  }
}
