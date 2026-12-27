// Klej strony do efektu wody (`src/3d/plusk/`): skąd biorą się miejsca wzbitej wody nad planetą.
//   • POCISKI, RAKIETY, WIĄZKI — zdarzenia `ZD_WODA` rdzenia z migawki (`walka/wodaPlanety.js`), wielkość z karty broni;
//   • OKRĘT — stacje wzdłuż stępki Atlasa: gdy któraś przechodzi przez lustro, burta odrzuca wodę na bok w skali prędkości.
//     Ta sama droga daje spokojne wodowanie, ślizg i katastrofę; przy rozbiciu dochodzi wielki plusk w punkcie pierwszego styku.
// Moduł czyta migawkę i interpolowaną ramę kadłuba, niczego nie odsyła do rdzenia.
import { Vector3 } from 'three/webgpu';
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { geografia } from '../../game/planeta21/uklad.js';
import { teren } from '../../game/planeta21/teren.js';
import { czyWoda } from '../../okrety-szkielet/przyziemienie.js';
import { ID_BRONI } from '../../okrety-szkielet/walka/walka.js';
import { PD_BRONI } from '../../okrety-szkielet/walka/obronaPunktowa.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { ZD_ODLAMEK, ZD_WODA } from '../../okrety-szkielet/walka/wodaPlanety.js';

const sat = x => Math.min(1, Math.max(0, x));
const gladko = x => { const t = sat(x); return t * t * (3 - 2 * t); };

export const PRZELACZNIK_PLUSKU = {
  id: 'pluskOkretu', nazwa: 'Okręt wpada do wody', krotko: 'plusk okrętu', tryb: 'naZywo', domyslna: 'nowy',
  opis: 'Nowy: ściany wody wzdłuż burt, wielki plusk w miejscu uderzenia, krople i fale. Dawny: obłoczki i jeden wał piany. Strzały w wodę zawsze mają nowy rozbryzg.',
  opcje: [{ wartosc: 'nowy', etykieta: 'Nowy · fontanny i fale' }, { wartosc: 'razem', etykieta: 'Nowy razem z dawnym' }, { wartosc: 'dawny', etykieta: 'Dawny · obłoczki' }]
};

/** Wymiary pluska broni [m]: promień leja, korona, słup, rozwarcie słupa, para. Rosną z obrażeniami karty jak promień wybuchu. */
export function wymiaryBroni(id, rodzaj) {
  const obr = Math.max(3, Number(MASTER_WEAPONS[id]?.baseDamage) || 12);
  if (rodzaj === RODZAJ.WIAZKA) { const r = Math.min(30, 3.4 * obr ** 0.36); return { r, Hk: 0.9 * r, Hs: 1.6 * r, rozwarcie: 0.16, para: 1 }; }
  if (rodzaj === RODZAJ.RAKIETA) { const r = Math.min(120, 6.2 * obr ** 0.33); return { r, Hk: 1.55 * r, Hs: 2.8 * r, rozwarcie: 0.20, para: 0.1 }; }
  const r = Math.min(130, 6.6 * obr ** 0.33);
  return { r, Hk: 1.45 * r, Hs: 5.2 * r, rozwarcie: 0.07, para: 0 };
}

const _skos = { korona: 0, slup: 0, lej: 0 };
/**
 * Strzał ze skosa: `s` — sinus kąta od pionu. Korona (0…0,7) — o ile przód jest wyższy od tyłu; słup — droga w bok na metr w górę
 * przy wyrzucie (45° → 0,25, płasko → 0,5; w łuku widać mniej więcej półtora raza tyle); lej — wydłużenie bruzdy w promieniach.
 */
export function zeSkosu(s, out = _skos) { out.korona = 0.7 * s ** 1.6; out.slup = 0.5 * s ** 2; out.lej = 0.9 * s ** 3; return out; }

/** Połowa szerokości Atlasa w linii wody na długości x (te same przekroje co piana w `przyGruncie.js`). */
const burta = x => 150 + 55 * gladko((x + 605) / 238) - 142 * gladko((x - 285) / 712);
const STACJE = [900, 700, 480, 240, 0, -240, -470], ODSTEP = 235, DNO = -112;

export function pluski(plusk, k, pole, fale = null) {
  const geo = {}, G = {}, tab = [new Map(), new Map(), new Map()], p = new Vector3(), bok = new Vector3(), os = new Vector3(), pion = new Vector3();
  const o = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, kx: 0, ky: 0, kz: 0, px: 0, py: 0, pz: 0, ox: 0, oy: 0, oz: 0, r: 1, Hk: 0, Hs: 0, rozwarcie: 0, opoznienie: 0, slodka: 0, dno: 0, para: 0, sila: 1, piana: 1, krycie: 1,
    palce: undefined, fala: 1, osobno: false, opor: 0 };
  const stacje = STACJE.flatMap(x => [1, -1].map(strona => ({ x, strona, h: NaN, kiedy: -1 })));
  let ostZd = null, nPd = 0, czas = 0, wrak = false, wariant = 'nowy', slizg = 0, lustro = 0, kolnierz = 0, kiedyKolnierz = 0;
  let ileFali = 1;             // 0 — lej i fale okrętu liczy rdzeń (`src/3d/osrodek/`), tutaj zostaje sama woda w powietrzu

  function wysokosc(v) {
    const r = geografia(v.x, v.y, v.z, geo);
    teren(pole, geo.lon, geo.lat, G);
    return r - k.R - G.h;
  }
  /** Punkt na lustrze (rama planety), pion i woda miejsca: płytko — mniejsza, mętna. */
  function miejsce(x, y, z) {
    const d = Math.sqrt(x * x + y * y + z * z);
    o.x = x; o.y = y; o.z = z; o.nx = x / d; o.ny = y / d; o.nz = z / d;
    o.kx = o.ky = o.kz = o.px = o.py = o.pz = o.ox = o.oy = o.oz = 0;
    geografia(x, y, z, geo); teren(pole, geo.lon, geo.lat, G);
    o.slodka = G.h > 1 || G.brt < 0 && G.teren > 0 ? 1 : 0;
    o.sila = o.piana = o.krycie = o.fala = 1; o.palce = undefined; o.osobno = false; o.opoznienie = 0.05; o.dno = o.para = 0; o.Hs = 0; o.opor = 0;
    return Math.max(0, G.h - G.teren);
  }
  function wPlytkiej(glebokosc) {
    const u = gladko(glebokosc / (0.55 * o.r));
    o.dno = 1 - u;
    const s = 0.62 + 0.38 * u;
    o.r *= s; o.Hk *= s; o.Hs *= s;
  }

  /** Zdarzenia wody z pakietu migawki (każdy pakiet raz). `u` — przeliczenie układów powłoki. */
  function zKroku(fiz, u, t) {
    const zd = fiz.walka?.zd;
    if (!zd || zd === ostZd) return;
    ostZd = zd;
    const A = zd.odlamkiWody;
    if (fale && A) for (let i = 0; i < A.length; i += ZD_ODLAMEK)
      fale.odlamek(A[i] + u.X - k.x, A[i + 1] + u.Y + k.y, A[i + 2], A[i + 3], A[i + 4], t);
    const Z = zd.woda;
    if (!Z) return;
    for (let n = 0; n < zd.nWody; n++) {
      const q = n * ZD_WODA, bi = Z[q + 7], rodzaj = Z[q + 8], id = ID_BRONI[bi];
      if (!id) continue;
      let w = tab[rodzaj].get(bi);
      if (!w) tab[rodzaj].set(bi, w = wymiaryBroni(id, rodzaj));
      fale?.strzal(Z[q] + u.X - k.x, Z[q + 1] + u.Y + k.y, Z[q + 2], w.r, Z[q + 10], t);
      if (PD_BRONI[bi] && rodzaj !== RODZAJ.WIAZKA && nPd++ % 3) continue;
      const glebokosc = miejsce(Z[q] + u.X - k.x, Z[q + 1] + u.Y + k.y, Z[q + 2]), sila = Z[q + 10];
      const pionowo = Z[q + 3] * o.nx + Z[q + 4] * o.ny + Z[q + 5] * o.nz, skos = Math.sqrt(Math.max(0, 1 - pionowo * pionowo));
      // Płaskie uderzenie zostawia niższy słup i rozbryzg wzdłuż lotu.
      o.r = w.r * (0.6 + 0.4 * sila); o.Hk = w.Hk * sila; o.Hs = w.Hs * sila * (1 - 0.35 * skos * skos);
      o.rozwarcie = w.rozwarcie; o.para = w.para; o.sila = 0.4 + 0.6 * sila;
      wPlytkiej(glebokosc);
      if (skos > 0.02) {
        const S = zeSkosu(skos), tx = (Z[q + 3] - o.nx * pionowo) / skos, ty = (Z[q + 4] - o.ny * pionowo) / skos, tz = (Z[q + 5] - o.nz * pionowo) / skos, l = S.lej * o.r;
        o.kx = tx * S.korona; o.ky = ty * S.korona; o.kz = tz * S.korona;
        o.px = tx * S.slup; o.py = ty * S.slup; o.pz = tz * S.slup;
        // Pocisk rwie wodę dalej pod lustrem: bruzda zaczyna się w miejscu wejścia i biegnie z lotem.
        o.ox = tx * l; o.oy = ty * l; o.oz = tz * l;
        o.x += 0.5 * o.ox; o.y += 0.5 * o.oy; o.z += 0.5 * o.oz;
      }
      plusk.dodaj(o, t);
    }
  }

  /** Burta odrzuca wodę: punkt p na lustrze (rama planety), prędkość zamykania i pozioma [m/s]. */
  function odBurty(t, st, vn, vt, moc) {
    const v = Math.sqrt(vn * vn + 0.25 * vt * vt);
    // Pod nawisem burty wody nie widać: ściana staje tuż za nim.
    p.addScaledVector(bok, st.strona * (18 + 0.6 * Math.min(165, 24 + 0.46 * v)));
    const glebokosc = miejsce(p.x, p.y, p.z);
    o.r = Math.min(165, 24 + 0.46 * v) * moc; o.Hk = Math.min(620, 9 + 1.05 * v + 0.0125 * v * v) * moc; o.opor = v > 60 ? 0.6 : 0.4;
    o.rozwarcie = 0.1; o.palce = 11; o.osobno = true;
    const b = 0.86 * st.strona, wprzod = 0.0018 * Math.min(200, vt);
    o.kx = bok.x * b + os.x * wprzod; o.ky = bok.y * b + os.y * wprzod; o.kz = bok.z * b + os.z * wprzod;
    // Odcinek śladu leży wzdłuż linii burty, która zwęża się ku dziobowi i rufie.
    const l = 0.5 * ODSTEP, z = st.strona * (burta(st.x + 70) - burta(st.x - 70)) / 140;
    o.ox = (os.x + bok.x * z) * l; o.oy = (os.y + bok.y * z) * l; o.oz = (os.z + bok.z * z) * l;
    o.sila = sat(v / 70) * 0.8; o.fala = v > 9 && st.strona > 0 ? ileFali : 0;
    wPlytkiej(glebokosc);
    plusk.dodaj(o, t);
  }

  /** Klatka: `s` — stan lotu z migawki, `macierz` — kadłub w ramie planety (liczby podwójne), `obrys` gracza. */
  function okret(s, macierz, t) {
    const dt = t - czas;
    czas = t;
    const blisko = s && macierz && s.nad < 900 && wariant !== 'dawny' && dt > 0 && dt < 0.5;
    if (!s || !s.rozbity) { wrak = false; kolnierz = 0; }
    if (!blisko) { for (const st of stacje) st.h = NaN; return; }
    // Zestrzelony okręt jest wrakiem już w powietrzu: plusk czeka, aż doleci.
    if (s.rozbity && !wrak && s.uderzenie + s.poslizg > 0) {
      wrak = true;
      if (s.kontaktWoda && s.czasWraku < 1) uderzenie(s, t);
    }
    if (!s.woda && !s.kontaktWoda) { for (const st of stacje) st.h = NaN; return; }
    // Lustro pod okrętem zna już rdzeń; o teren stacja pyta dopiero, gdy wzbija wodę.
    if (s.woda) lustro = s.h - s.nad;
    const m = macierz.elements;
    os.set(m[0], m[1], m[2]).normalize(); bok.set(m[4], m[5], m[6]).normalize();
    pion.set(m[12], m[13], m[14]).normalize();
    // Boki i oś kadłuba położone na wodzie.
    os.addScaledVector(pion, -os.dot(pion)); if (os.lengthSq() < 0.02) os.copy(bok).cross(pion); os.normalize();
    bok.addScaledVector(pion, -bok.dot(pion)); if (bok.lengthSq() < 0.02) bok.copy(pion).cross(os); bok.normalize();
    if (kolnierz > 0 && s.rozbity && t >= kiedyKolnierz) wokolKadluba(s, macierz, t);
    slizg -= dt;
    const sunie = s.v > 5 && slizg <= 0;
    if (sunie) slizg = 0.16;
    for (const st of stacje) {
      p.set(st.x, st.strona * 0.72 * burta(st.x), DNO).applyMatrix4(macierz);
      const h = p.length() - k.R - lustro, h0 = st.h;
      st.h = h;
      if (!(h0 === h0) || h > 0) continue;
      const vn = (h0 - h) / dt, wchodzi = h0 > 0;
      // Zanurza się dalej: ściana wody idzie wzdłuż burty, dopóki kadłub ją rozpycha.
      const pcha = h > -210 && t > st.kiedy && (vn > 7 || sunie && h > -150);
      if (!wchodzi && !pcha || vn < 1 && s.v < 5) continue;
      p.addScaledVector(pion, -h);
      const dziob = 0.45 + 0.55 * sat((st.x + 500) / 1200);
      const moc = wchodzi ? 1 : vn > 7 ? 0.8 : 0.6 * dziob;
      p.addScaledVector(bok, st.strona * 0.28 * burta(st.x));
      wysokosc(p);
      if (!czyWoda(G)) continue;
      odBurty(t, st, Math.max(0, vn), s.v, moc);
      st.kiedy = t + (vn > 30 ? 0.3 : vn > 7 ? 0.5 : 0.42 + 0.1 * Math.abs(st.x) / 500);
    }
  }

  /** Masa wody wypchnięta kadłubem, który wchodzi za dziobem: korona wokół miejsca, gdzie jego oś przecina lustro. */
  function wokolKadluba(s, macierz, t) {
    const h = x => p.set(x, 0, 0).applyMatrix4(macierz).length() - k.R - lustro;
    const a = h(930), b = h(-600), v = Math.sqrt(s.v * s.v + s.vz * s.vz);
    kolnierz--; kiedyKolnierz = t + 0.42;
    if (a * b >= 0 || v < 40) return;
    const x = 930 + (-600 - 930) * a / (a - b);
    p.set(x, 0, 0).applyMatrix4(macierz);
    const glebokosc = miejsce(p.x, p.y, p.z), e = sat(v / 500);
    if (!czyWoda(G)) return;
    const w = (k.R + lustro) / p.length();
    o.x = p.x * w; o.y = p.y * w; o.z = p.z * w;
    o.r = (0.75 * burta(x) + 70) * (0.8 + 0.4 * e); o.Hk = 60 + 420 * e; o.opor = 0.6; o.palce = 19; o.osobno = true; o.fala = kolnierz === 3 ? ileFali : 0; o.sila = 0.6;
    const ukos = Math.min(0.5, 0.0012 * s.v);
    o.kx = os.x * ukos; o.ky = os.y * ukos; o.kz = os.z * ukos;
    wPlytkiej(glebokosc);
    plusk.dodaj(o, t);
  }

  /** Pierwszy styk przy rozbiciu: lej i korona w skali kadłuba, po zapadnięciu leja słup. */
  function uderzenie(s, t) {
    const x = s.kontaktX, y = s.kontaktY, z = s.kontaktZ, v = Math.sqrt(s.uderzenie * s.uderzenie + 0.27 * s.poslizg * s.poslizg);
    p.set(x, y, z); pion.copy(p).normalize();
    const h = wysokosc(p);
    p.addScaledVector(pion, -h);
    const glebokosc = miejsce(p.x, p.y, p.z), e = sat(v / 420);
    o.r = 62 + 170 * e; o.Hk = 70 + 640 * e; o.Hs = 90 + 760 * e; o.rozwarcie = 0.10; o.opoznienie = 0.6 + 0.6 * e; o.palce = 17; o.osobno = true; o.para = 0.35; o.opor = 0.6; o.fala = ileFali;
    wPlytkiej(glebokosc);
    plusk.dodaj(o, t);
    // Dalsze korony już tam, gdzie kadłub przecina wodę (`wokolKadluba`).
    kolnierz = 5; kiedyKolnierz = t + 0.3;
  }

  return { zKroku, okret, ustawWariant(v) { wariant = v; }, wPolu(wl) { ileFali = wl ? 0 : 1; }, reset() { plusk.czysc(); fale?.reset(); wrak = false; for (const st of stacje) st.h = NaN; } };
}
