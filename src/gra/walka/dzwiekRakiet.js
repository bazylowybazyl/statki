import { ID_BRONI, WALKA, ZD_STRZAL, ZD_TRAF, ZD_TARCZA, ZD_ZESTRZELENIE, ZD_ROZDZIAL } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { TYP_WN, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { DZWIEKI_RAKIET, PLIKI_RAKIET, PRZECHWYCENIE, POLE_RAKIETY, KONIEC_POLA, ROZPAD_OKRETU } from '../../audio/brzmieniaRakiet.js';
import { mikserRakiet } from '../../audio/rakiety3d.js';
import { torWalki } from './torWalki.js';

const PROFILE = ID_BRONI.map(id => DZWIEKI_RAKIET[id]);

// Wspólne zdarzenie śmierci ma zabrzmieć raz, także gdy w tym samym kroku
// w ten sam okręt uderzyły pociski wież i rakiety.
function poRakiecie(zd, id) {
  const T = zd.trafienia;
  let rakieta = false;
  for (let o = 0; o < zd.nTrafien * ZD_TRAF; o += ZD_TRAF) {
    if (T[o+10] !== id) continue;
    if (T[o+12] === RODZAJ.RAKIETA && PROFILE[T[o+9]]) rakieta = true;
    else if (T[o+12] === RODZAJ.POCISK || T[o+12] === RODZAJ.WIAZKA) return false;
  }
  return rakieta;
}

export function utworzDzwiekRakiet(ctx, okno) {
  if (!ctx.kontekstAudio) return null;
  const tor = torWalki(ctx, okno, {
    id: 'glosnoscRakiet', nazwa: 'Głośność rakiet', krotko: 'rakiety',
    opis: 'Wyrzutnie, silniki rakiet i torped w locie, rozdzielenie Hydry, przechwycenia i detonacje głowic.'
  }, 'rakiety', PLIKI_RAKIET, mikserRakiet);
  const lot = new Uint16Array(WALKA.maksRakiet);
  let n = 0, ostatnie = null, wnetrze = null;

  function graj(b, x, y, z, ton, sila) {
    tor.miks.dodaj(b, x + ctx.u.X, y + ctx.u.Y, z, ton, sila, ctx.kam.cam);
  }

  function start(p, x, y, z) {
    graj(p.wyrzut, x, y, z, p.ton, p.sila);
    if (!p.zaplon) graj(p.ogien, x, y, z, p.ton, p.sila * .73);
  }

  function poKroku() {
    const f = ctx.fiz, W = f.walka, zd = W?.zd;
    if (!zd || zd === ostatnie) return;
    ostatnie = zd;
    const Z = f.wnetrznosci?.zdKroku, nowe = Z && Z !== wnetrze;
    wnetrze = Z;
    const gra = tor.aktywny();
    // Pula pocisków jest zagęszczana przez fizykę. Indeksy dotyczą tylko
    // aktualnej migawki. Pomiędzy krokami odwiedzamy już wyłącznie rakiety.
    n = 0;
    for (let i = 0; i < W.n; i++) {
      if (W.rodzaj[i] !== RODZAJ.RAKIETA) continue;
      const p = PROFILE[W.bron[i]];
      if (!p) continue;
      lot[n++] = i;
      // Jedno przejście przez próg, niezależnie od częstotliwości renderu.
      // Wiek migawki jest float32. Zapłon pilonów dostajemy z wylotem.
      const dt = W.wiek[i] - p.zaplon + 1e-6;
      if (gra && p.zaplon > 0 && dt >= 0 && dt < DT) {
        graj(p.ogien, W.px[i], W.py[i], W.pz[i], p.ton, p.sila * .85);
      }
    }
    if (!gra) return;
    const S = zd.strzaly, T = zd.trafienia, P = zd.tarcze;
    for (let o = 0; o < zd.nStrzalow * ZD_STRZAL; o += ZD_STRZAL) {
      const p = PROFILE[S[o+9]];
      if (p) start(p, S[o], S[o+1], S[o+2]);
    }
    for (let o = 0; o < zd.nTrafien * ZD_TRAF; o += ZD_TRAF) {
      const p = PROFILE[T[o+9]], rodzaj = T[o+12];
      if (!p) continue;
      if (rodzaj === ZD_ROZDZIAL) {
        if (p.potomna) start(p.potomna, T[o], T[o+1], T[o+2]);
      } else if (rodzaj === ZD_ZESTRZELENIE) {
        graj(PRZECHWYCENIE, T[o], T[o+1], T[o+2], p.ton, p.sila * .81);
      } else if (rodzaj === RODZAJ.RAKIETA) {
        // Zapalnik w przestrzeni oraz małe cele mają id −1.
        graj(p.wybuch, T[o], T[o+1], T[o+2], p.ton, p.sila * (T[o+10] < 0 ? .85 : 1));
      }
    }
    for (let o = 0; o < zd.nTarcz * ZD_TARCZA; o += ZD_TARCZA) {
      if (P[o+9] !== RODZAJ.RAKIETA) continue;
      // Testowy promień F7 ma zarówno indeks broni, jak i strzelca −1.
      const p = P[o+10] === -1 && P[o+15] === -1 ? DZWIEKI_RAKIET.missile_rack : PROFILE[P[o+10]];
      if (!p) continue;
      const x = P[o+11], y = P[o+12], z = P[o+13];
      graj(p.wybuch, x, y, z, p.ton, p.sila * .61);
      graj(POLE_RAKIETY, x, y, z, p.ton, p.sila);
      if (P[o+14] <= 0) graj(KONIEC_POLA, x, y, z, 1, .9);
    }
    if (nowe && zd.nTrafien) {
      for (let o = 0; o < Z.length; o += ZD_WN) {
        if (Z[o] !== TYP_WN.RDZEN && Z[o] !== TYP_WN.SMIERC) continue;
        if (poRakiecie(zd, Z[o+1])) graj(ROZPAD_OKRETU, Z[o+2], Z[o+3], Z[o+4], Z[o] === TYP_WN.RDZEN ? .9 : 1.08, .93);
      }
    }
  }

  function klatka(cam, dtO = 0) {
    if (!tor.aktywny()) return;
    const W = ctx.fiz.walka, miks = tor.miks;
    if (n && W?.zd === ostatnie) {
      const ox = cam.position.x - ctx.u.X, oy = cam.position.y - ctx.u.Y, oz = cam.position.z;
      for (let k = 0; k < n; k++) {
        const i = lot[k], p = PROFILE[W.bron[i]];
        const vx = W.vx[i], vy = W.vy[i], vz = W.vz[i];
        // Jak przy płomieniu dyszy w smugiRakiet.js, na chwilę obrazu.
        miks.silnik(p, W.px[i] + vx*dtO - ox, W.py[i] + vy*dtO - oy, W.pz[i] + vz*dtO - oz,
          vx, vy, vz, W.wiek[i] + dtO - p.zaplon, cam.prawo);
      }
    }
    miks.klatka(cam);
  }
  function testowy(o, traf) {
    if (!tor.aktywny()) return;
    const p = DZWIEKI_RAKIET.missile_rack;
    graj(p.wyrzut, o[0], o[1], o[2], 1, p.sila);
    if (traf) graj(p.wybuch, traf[0], traf[1], traf[2], 1, p.sila);
  }
  function reset() {
    tor.stop();
    ostatnie = wnetrze = null;
    n = 0;
  }
  return { poKroku, klatka, testowy, reset, get stat() { return tor.miks?.stat; } };
}
