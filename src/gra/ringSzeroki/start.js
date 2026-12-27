// Gałąź do jazdy dostaje osobny commit zmieniający tylko tę stałą.
export const START_NA_PLATFORMIE = true;
export const START_KOLEI = 'KOLEJ_LADU';

export function startTestowy(wl = START_NA_PLATFORMIE) {
  return wl ? { okretGracza: 'atlas', ukladPlanet: 'duzy', planeta21: 'wyl', probaSzkla: 'wylaczona', podejscieC: START_KOLEI } : null;
}

export function miejscaLadu(lista, uklad) {
  if (!uklad.droga.orbita?.ladRingu) return lista;
  return { ...lista, opcje: [
    { wartosc: START_KOLEI, etykieta: 'Nowa kolej · W' },
    { wartosc: 'RONDO', etykieta: 'Rondo · W' },
    { wartosc: 'NAD_LADEM', etykieta: 'Nad lądem' },
    { wartosc: 'PLECY', etykieta: 'Plecy' },
    ...lista.opcje
  ] };
}

export function startLotu(ctx, uklad, plecy) {
  const { r, kat } = uklad.droga.orbita.ladRingu, S = uklad.srodekRingu;
  // Dzienny ląd widać dopiero za terminatorem portu. Okręt ma kurs wzdłuż obręczy.
  const a = plecy ? kat : Math.atan2(-ctx.uklad.SUN.y - S.y, ctx.uklad.SUN.x - S.x) - 98 * Math.PI / 180;
  const rho = r + (plecy ? 9700 : -12500);
  return ctx.F.ustawGracza(S.x - ctx.u.X + rho * Math.cos(a), S.y - ctx.u.Y + rho * Math.sin(a), -88000, a - Math.PI / 2);
}
