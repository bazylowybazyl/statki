// ============================================================
// NOWA GRA — NA CO PATRZY REFLEKTOR ZA KURSOREM (moduł czysty). Punkt w świecie pod kursorem: okręt, grunt planety albo płaszczyzna
// na wysokości okrętu. Kąt lampy, jej łuk i płynny obrót liczy moduł świateł (`src/3d/swiatlaOkretow/zachowanie.js`), bo zna miejsce lampy.
// Do tego moc świateł przy napędzie: w skoku ciemno, w ładowaniu gasną z postępem.
// ============================================================
import { celKursora } from '../../okrety-szkielet/walka/celowanie.js';
import { promienEkranu } from '../kamera.js';
import { scenaNaFizyke } from '../uklad.js';

/** Promień kursora, który nic nie trafia i idzie w niebo, celuje w punkt tak daleki [j.]. */
const DALEKO = 1e5;
const _r = { o: [0, 0, 0], d: [0, 0, 0] }, _o = [0, 0, 0], _g = [0, 0, 0];

/** Punkt SCENY pod kursorem do `out` { x, y, z }; `poza` — środek okrętu gracza (układ fizyki). false — nie ma kursora. */
export function punktPodKursorem(ctx, poza, out) {
  const m = ctx.S?.mysz, u = ctx.u;
  if (!m) return false;
  const { d } = promienEkranu(ctx.kam, m.x, m.y, _r), o = scenaNaFizyke(u, _r.o[0], _r.o[1], _r.o[2], _o), fiz = ctx.fiz;
  const traf = celKursora(fiz.okrety, o[0], o[1], o[2], d[0], d[1], d[2], fiz.gracz);
  let x, y, z;
  if (traf) { x = traf.swiat[0]; y = traf.swiat[1]; z = traf.swiat[2]; }
  else if (fiz.atmosfera && ctx.lot21?.celNaGruncie?.(o, d, _g)) { x = _g[0]; y = _g[1]; z = _g[2]; }
  else {
    let t = Math.abs(d[2]) > 1e-4 ? (poza[2] - o[2]) / d[2] : -1;
    if (!(t > 0)) t = DALEKO;
    x = o[0] + d[0] * t; y = o[1] + d[1] * t; z = o[2] + d[2] * t;
  }
  out.x = u.X + x; out.y = u.Y + y; out.z = z;
  return true;
}

/** Ile światła gracza świecą przy tym stanie napędu (`fiz.napedStan`): w skoku 0, w ładowaniu gasną z postępem, poza tym 1. */
export function mocWNapedzie(naped) {
  const w = naped && naped.warp;
  if (!w) return 1;
  if (w.state === 'active') return 0;
  if (w.state !== 'charging') return 1;
  return 1 - Math.min(1, Math.max(0, (Number(w.charge) || 0) / Math.max(1e-3, Number(w.chargeTime) || 0)));
}
