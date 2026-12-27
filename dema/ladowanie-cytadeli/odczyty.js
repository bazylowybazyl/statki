import { udzialStoku } from './skaner.js';

// Iglica leci podstawą do przodu. Horyzont pokazuje płaszczyznę podstawy
// względem poziomu, a na podejściu względem gruntu pod podporami.
export function odczytyIglicy(s, out) {
  out.predkosc = s.v;
  out.vz = s.vh;
  out.mach = s.mach;
  out.h = s.cel.wysokosc + s.h;
  out.nad = out.zapas = s.nad;
  out.kat = s.katPodstawy;
  out.przechyl = 0;
  // W zasięgu odczytu stoku oba tory biegną nad celem. Wyprostowanie
  // podłoża pod podporami zmniejsza różnicę wysokości jak w oddzialywanie.js.
  const stok = udzialStoku(s.h);
  out.stokX = Math.atan(Math.tan(s.cel.stokX) * stok);
  out.stokY = Math.atan(Math.tan(s.cel.stokY) * stok);
  return out;
}
