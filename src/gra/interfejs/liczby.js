// NOWA GRA — LICZBY INTERFEJSU (moduł czysty): zapis po polsku, wspólny dla pasa, znaków, mapy i ekranów.

/** 10 452, 1,7 — spacja nierozdzielająca co trzy cyfry, przecinek, minus typograficzny. `m` — miejsca po przecinku. */
export const naTekst = (v, m = 0) => { const [a, b] = Math.abs(v).toFixed(m).split('.'); return `${v < 0 ? '−' : ''}${a.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}${b ? `,${b}` : ''}`; };
