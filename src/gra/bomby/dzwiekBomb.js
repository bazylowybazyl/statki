import { LOT_BOMBY, ZD_BOMBA } from '../../okrety-szkielet/walka/bomby.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { DZWIEKI_BOMB, PLIKI_BOMB, mikserBomb } from '../../audio/bomby3d.js';
import { torWalki } from '../walka/torWalki.js';

export function utworzDzwiekBomb(ctx, okno) {
  if (!ctx.kontekstAudio) return null;
  const tor = torWalki(ctx, okno, {
    id: 'glosnoscBomb', nazwa: 'Głośność bomb', krotko: 'bomby',
    opis: 'Bomba atomowa, plazmowa i Supernova. Wyrzut, lot, zapadanie gwiazdy, wybuch i uderzenie fali.'
  }, 'bomby', PLIKI_BOMB, mikserBomb);

  let ostatni = null;

  function poKroku() {
    const L = ctx.fiz.bomby?.lustro;
    if (!L || L === ostatni) return;
    ostatni = L;
    if (!(L.n || L.nZd) || !tor.aktywny()) return;
    const A = L.lot, Z = L.zd, u = ctx.u, cam = ctx.kam.cam, miks = tor.miks;
    // Wyrzut potwierdza pierwszy krok lotu, także przy kilku rozkazach
    // w jednym kroku. Sam klawisz ani odrzucony rozkaz nie uruchamia głosu.
    for (let o = 0; o < L.n * LOT_BOMBY; o += LOT_BOMBY) {
      if (A[o+8] > DT + 1e-6) continue;
      const p = DZWIEKI_BOMB[A[o+6]];
      if (p) miks.dodaj(p.wyrzut, A[o] + u.X, A[o+1] + u.Y, A[o+2], 1, .88, cam);
    }
    for (let o = 0; o < L.nZd * ZD_BOMBA; o += ZD_BOMBA) {
      const p = DZWIEKI_BOMB[Z[o]];
      if (!p) continue;
      miks.wybuch(p, Z[o+1] + u.X, Z[o+2] + u.Y, Z[o+3], Z[o+7], cam);
    }
  }

  function klatka(cam, czas) {
    if (!tor.aktywny()) return;
    const L = ctx.fiz.bomby?.lustro, oko = cam.position, miks = tor.miks;
    if (L?.n && L === ostatni) {
      const A = L.lot, dt = czas - ctx.fiz.czas;
      const ox = oko.x - ctx.u.X, oy = oko.y - ctx.u.Y;
      for (let o = 0; o < L.n * LOT_BOMBY; o += LOT_BOMBY) {
        const p = DZWIEKI_BOMB[A[o+6]], t = A[o+8] + dt;
        // Jak w ObrazBomb._lot i lotSupernovy. Gwiazda zostawia smugę od razu.
        if (!p || t <= p.zaplon) continue;
        const vx = A[o+3], vy = A[o+4], vz = A[o+5];
        // Przed samym błyskiem silnik gaśnie, zostawiając miejsce na uderzenie.
        const moc = Math.min(1, (t - p.zaplon) / p.narastanie, Math.max(0, (A[o+9] - t - .055) / .11));
        miks.silnik(p, A[o] + vx*dt - ox, A[o+1] + vy*dt - oy, A[o+2] + vz*dt - oko.z,
          vx, vy, vz, t - p.zaplon, cam.prawo, moc);
      }
    }
    miks.klatka(cam, czas);
  }

  function reset() {
    tor.stop();
    ostatni = null;
  }
  return { poKroku, klatka, reset, get stat() { return tor.miks?.stat; } };
}
