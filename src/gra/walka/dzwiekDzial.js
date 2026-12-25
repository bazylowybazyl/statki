// Odsłuch migawki kroku. Wylot i trafienie mają niezależne czasy i punkty
// w świecie. Do miksera trafia pozycja w scenie, tak jak do kamery.
import { ID_BRONI, ZD_STRZAL, ZD_TRAF, ZD_TARCZA, ramaWiezy } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ, bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { TYP_WN, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { DZIALA, SUPERDZIALA, PLIKI_DZIAL, POLE, PRZECIAZENIE, WYGASZENIE, ROZPAD } from '../../audio/brzmieniaDzial.js';
import { torWalki } from './torWalki.js';
import { mikserDzial } from '../../audio/dziala3d.js';

const PROFILE = ID_BRONI.map(id => DZIALA[id]);
// Wiązka stojąca na celu (Orbis): liczba impulsów serii, 0 dla pozostałych broni.
const SERIA = ID_BRONI.map(id => { const B = bronOkretu(id); return B?.rodzaj === RODZAJ.WIAZKA && B.salwa > 1 ? B.salwa : 0; });
/** Najmniejszy odstęp odgłosów pola pod taką wiązką [s]. */
const ODSTEP_POLA = .28;
const zDziala = rodzaj => rodzaj === RODZAJ.POCISK || rodzaj === RODZAJ.WIAZKA;

function trafienieDziala(zd, id) {
  const T = zd?.trafienia;
  if (!T) return false;
  for (let o = 0; o < zd.nTrafien * ZD_TRAF; o += ZD_TRAF) {
    if (T[o+10] === id && zDziala(T[o+12]) && PROFILE[T[o+9]]) return true;
  }
  return false;
}

export function utworzDzwiekDzial(ctx, okno) {
  if (!ctx.kontekstAudio) return null;
  const czop = new Float64Array(3), os = new Float64Array(9);
  let ostatnie = null, wnetrze = null, strzal = 0, ciecie = 0, odPola = -Infinity;
  const lasery = new Map();      // okręt → numer ostatniego strzału jego superlasera
  const tor = torWalki(ctx, okno, {
    id: 'glosnoscDzial', nazwa: 'Głośność dział', krotko: 'działa',
    opis: 'Ładowanie dział i superbroni, wystrzały, trafienia w pancerz i tarcze oraz wybuchy. Oddalenie kamery wycisza walkę.'
  }, 'dziala', PLIKI_DZIAL, mikserDzial);
  function graj(b, x, y, z, ton, sila) {
    tor.miks.dodaj(b, x + ctx.u.X, y + ctx.u.Y, z, ton, sila, ctx.kam.cam);
  }

  // Nagranie wiązki trwa całą serię, więc gra tylko przy pierwszym impulsie.
  function dalszyImpuls(S, o) {
    const ile = SERIA[S[o+9]];
    if (!ile) return false;
    const w = ctx.fiz.okrety?.find(q => q.id === S[o+10])?.walka;
    return !!w && w.salwa[S[o+11]] !== ile - 1;
  }

  function wieze(zd) {
    const S = zd.strzaly, T = zd.trafienia, Z = zd.tarcze;
    for (let o = 0; o < zd.nStrzalow * ZD_STRZAL; o += ZD_STRZAL) {
      const p = PROFILE[S[o+9]];
      if (p && !dalszyImpuls(S, o)) graj(p.strzal, S[o], S[o+1], S[o+2], p.ton, p.sila);
    }
    for (let o = 0; o < zd.nTrafien * ZD_TRAF; o += ZD_TRAF) {
      const p = PROFILE[T[o+9]];
      if (!p || !zDziala(T[o+12])) continue;
      const ton = 1 + (p.ton - 1) * .5;
      graj(p.traf, T[o], T[o+1], T[o+2], ton, p.sila * (T[o+11] > 0 ? 1 : .83));
    }
    for (let o = 0; o < zd.nTarcz * ZD_TARCZA; o += ZD_TARCZA) {
      if (!zDziala(Z[o+9])) continue;
      const bi = Z[o+10], p = PROFILE[bi];
      // Indeks −1 dostają superbronie oraz testowy promień z F7. Bomby mają rodzaj RAKIETA.
      if (!p && bi !== -1) continue;
      if (bi >= 0 && SERIA[bi] && Z[o+14] > 0) {
        if (ctx.fiz.czas - odPola < ODSTEP_POLA && ctx.fiz.czas >= odPola) continue;
        odPola = ctx.fiz.czas;
      }
      const moc = p?.sila ?? .94, ciezkie = p ? p.strzal.ciezar >= 4 : Z[o+15] >= 0;
      const x = Z[o+11], y = Z[o+12], z = Z[o+13];
      graj(ciezkie ? PRZECIAZENIE : POLE, x, y, z, ciezkie ? 1 : 1.5 - moc*.66, moc*moc);
      if (Z[o+14] <= 0) graj(WYGASZENIE, x, y, z, 1, .95);
    }
  }

  function poKroku() {
    const f = ctx.fiz, zd = f.walka?.zd, s = f.superbronie?.stan, W = f.wnetrznosci?.zdKroku;
    const nowe = zd && zd !== ostatnie, rozpad = W && W !== wnetrze;
    const wystrzal = s?.strzal && s.strzal !== strzal;
    const szkoda = s ? s.belki + s.plyty : 0;
    const kontakt = s?.kontakt === 0 && szkoda > ciecie;
    ostatnie = zd; wnetrze = W; strzal = s?.strzal || 0; ciecie = szkoda;
    if (!tor.aktywny()) return;
    if (nowe) wieze(zd);
    if (wystrzal || kontakt) {
      const b = SUPERDZIALA[s.rodzaj];
      if (wystrzal) graj(b.strzal, s.ax, s.ay, s.az, 1, .96);
      if (kontakt) graj(b.traf, s.ix, s.iy, s.iz, 1, .86);
    }
    for (const ok of f.okrety || []) {
      const L = ok.superlaser?.stan;
      if (!L) continue;
      const m = lasery.get(ok.id), nowy = L.strzal && L.strzal !== m;
      if (L.strzal !== m) lasery.set(ok.id, L.strzal);
      if (nowy) graj(SUPERDZIALA.superlaser.strzal, L.ax, L.ay, L.az, 1, 1);
      if (L.faza === 'strzal' && L.kontakt === 0) graj(SUPERDZIALA.superlaser.traf, L.ix, L.iy, L.iz, 1, .97);
    }
    // Zdarzenia wnętrza odbiera też obraz. Nie czyścimy ich w odsłuchu.
    if (rozpad) {
      for (let o = 0; o < W.length; o += ZD_WN) {
        if (W[o] !== TYP_WN.RDZEN && W[o] !== TYP_WN.SMIERC) continue;
        if (!(kontakt && s.celId === W[o+1]) && !(nowe && trafienieDziala(zd, W[o+1]))) continue;
        graj(ROZPAD, W[o+2], W[o+3], W[o+4], W[o] === TYP_WN.RDZEN ? .9 : 1.08, .93);
      }
    }
  }
  function klatka(cam) {
    if (!tor.aktywny()) return;
    const s = ctx.fiz.superbronie?.stan, okrety = ctx.fiz.okrety, u = ctx.u, miks = tor.miks;
    if (s?.faza === 'ladowanie') {
      miks.laduj(SUPERDZIALA[s.rodzaj].laduj, cam, s.ax + u.X, s.ay + u.Y, s.az, s.u);
    }
    // Deimos podaje oś, a Valkyrie i kula laserowa ładują się na czopie wieży.
    // Same wystrzały przychodzą wyłącznie w ZD_STRZAL.
    for (let j = 0; j < (okrety?.length ?? 0); j++) {
      const ok = okrety[j], d = ok.deimos?.stan;
      const L = ok.superlaser?.stan;
      if (L?.faza === 'ladowanie') miks.laduj(SUPERDZIALA.superlaser.laduj, cam, L.ax + u.X, L.ay + u.Y, L.az, L.u, ok.id, -2, 1);
      if (d?.faza === 'ladowanie') {
        miks.laduj((DZIALA[ok.deimos.cfg?.karta.id] || DZIALA.mars_deimos).laduj, cam, d.ax + u.X, d.ay + u.Y, d.az, d.u, ok.id, -1, .84);
      }
      const w = ok.walka;
      if (!w) continue;
      for (let i = 0; i < w.n; i++) {
        const postep = w.ladowanie[i], glos = postep ? DZIALA[w.def[i].bron]?.laduj : null;
        if (!glos) continue;
        ramaWiezy(ok, w.def[i], czop, os);
        miks.laduj(glos, cam, czop[0] + u.X, czop[1] + u.Y, czop[2], postep, ok.id, i, .57);
      }
    }
    miks.klatka(cam);
  }
  function testowy(id, o, traf) {
    const p = id === 'lekka' ? DZIALA.railgun_mk2 : id === 'ciezka' ? DZIALA.special_yamato_l : null;
    if (!p || !tor.aktywny()) return;
    graj(p.strzal, o[0], o[1], o[2], p.ton, p.sila);
    if (traf) graj(p.traf, traf[0], traf[1], traf[2], 1, p.sila);
  }
  function reset() {
    tor.stop();
    ostatnie = wnetrze = null;
    strzal = ciecie = 0;
    lasery.clear();
    odPola = -Infinity;
  }
  return { poKroku, klatka, testowy, reset, get stat() { return tor.miks?.stat; } };
}
