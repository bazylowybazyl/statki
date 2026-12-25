// PANEL KOLEI RINGU — TREŚĆ (moduł czysty: bez DOM). Z migawki stacji (`fiz.torStan.kolejka`) robi nagłówek, wiersze, kropki kolejki i
// przyciski. Rysuje je `panelKolei.js`. Bez ozdobnych napisów: każdy wiersz mówi coś, co zmienia decyzję gracza.

/** Stacje kolei: gdzie stoją i dokąd się z nich jedzie. */
export const STACJE_KOLEI = Object.freeze({ A: Object.freeze({ cel: 'Palma Nova, miasto rozrywki', gdzie: 'stacja przy Bramie' }), B: Object.freeze({ cel: 'Miasto mieszkalne, przed Bramę', gdzie: 'stacja przy Koronie' }) });
/** Cel z miasta A, gdy gracz wybrał pętlę powrotną. */
export const CEL_POWROTU = 'Powrót do miasta, przed Bramę';
const PLATFORMY = Object.freeze({ 'platforma-atlas': 'duża', 'platforma-jacht': 'jachtowa', 'platforma-liniowiec': 'pasażerska', 'platforma-kurier': 'kurierska', 'platforma-fregata': 'lekka', 'platforma-niszczyciel': 'średnia' });

export const zegar = (t) => { const s = Math.ceil(Math.max(0, t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Zapowiedź czekania co 5 s: kolejka jest żywa i co do sekundy nikt jej nie zna. */
const okolo = (t) => `ok. ${zegar(Math.max(5, Math.round(t / 5) * 5))}`;
export const tekstDrogi = (m) => (m >= 950 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
export function statkow(n) {
  const d = n % 10, s = n % 100;
  return `${n} ${n === 1 ? 'statek' : d > 1 && d < 5 && (s < 12 || s > 14) ? 'statki' : 'statków'}`;
}
const ZAMOW = Object.freeze({ akcja: 'zamow', klawisz: 'U', tekst: 'Zamów platformę' }), REZYGNUJ = Object.freeze({ akcja: 'rezygnuj', klawisz: 'U', tekst: 'Zrezygnuj' }), RUSZAJ = Object.freeze({ akcja: 'jedz', klawisz: 'W', tekst: 'Ruszaj' }), KIERUNEK = Object.freeze({ akcja: 'kierunek', klawisz: 'E', tekst: 'Zmień kierunek' });

/**
 * Treść panelu albo null, gdy ma być schowany. `k` — `torStan.kolejka`, `q` — { okret (nazwa), platforma (id), wojskowy, czasJazdy [s], wybor }, gdzie
 * `wybor` to kierunek na zwrotnicy ('zjazd' | 'prosto') albo null, gdy nie ma czego wybierać.
 * → { stan, wiersze: [[nazwa, wartość]…], kropki: liczba statków przed graczem albo null, wskazowka, przyciski }.
 */
export function opisKolei(k, q) {
  if (!k || !(k.blisko || k.faza)) return null;
  const { cel, gdzie } = STACJE_KOLEI[k.stacja] ?? STACJE_KOLEI.A, zmiana = q.wybor ? [KIERUNEK] : [], przed = ['Przed Tobą', `${statkow(k.przede)}, ${okolo(k.czas)}`], czeka = !k.droga && k.przede > 0;
  const W = (stan, wiersze, wskazowka = '', przyciski = [], kropki = null) => ({ stan, wiersze: [['Cel', q.wybor === 'prosto' ? CEL_POWROTU : cel], ...wiersze], wskazowka, przyciski, kropki });
  switch (k.faza) {
    case 'kolejka': return W('w kolejce', k.przede ? [przed] : [['Platforma', `w drodze, ${okolo(k.czas)}`]], !k.wStrefie ? 'Wróć do stacji' : k.zaslania ? 'Zasłaniasz tor statkom przed Tobą, odsuń okręt' : 'Zostań przy stacji', [REZYGNUJ], k.przede || null);
    case 'naprowadza': return W('dokowanie', [['Okręt', `prowadzi stacja, ${tekstDrogi(Math.abs(k.odleglosc))}`], ...(czeka ? [przed] : [])], '', [REZYGNUJ], czeka ? k.przede : null);
    case 'opada': return W('dokowanie', [['Okręt', 'schodzi na platformę'], ...(czeka ? [przed] : [])], '', [REZYGNUJ], czeka ? k.przede : null);
    case 'wpina': return W('dokowanie', [['Okręt', 'uchwyty zamknięte, zasilanie gaśnie'], ...(czeka ? [przed] : [])], '', [...zmiana, REZYGNUJ], czeka ? k.przede : null);
    case 'gotowy': return k.droga ? W('droga wolna', [['Jazda', zegar(q.czasJazdy)], ['Okręt', 'wyłączony, włączy się przed miastem']], '', [RUSZAJ, ...zmiana, REZYGNUJ])
      : W('w kolejce', [k.przede ? przed : ['Tor', 'zwalnia się'], ['Okręt', 'wyłączony, na platformie']], '', [...zmiana, REZYGNUJ], k.przede || null);
    case 'stoi': return W('droga wolna', [['Jazda', zegar(q.czasJazdy)], ['Okręt', 'wyłączy się na czas jazdy']], '', [RUSZAJ, ...zmiana, REZYGNUJ]);
    case 'odpina': return W('rezygnacja', [['Okręt', 'włącza się, uchwyty zaraz puszczą']]);
    case 'unosi': return W('rezygnacja', [['Okręt', 'odchodzi z platformy']]);
    default: {
      const prawo = k.priorytet ? 'wojskowy, ruch ustępuje' : q.wojskowy ? 'brak, za mała reputacja' : 'zwykły';
      const w = [['Jazda', zegar(q.czasJazdy)], ['Platforma', `${PLATFORMY[q.platforma] ?? 'duża'}, ${q.okret}`]];
      if (!k.wolno) return W(gdzie, w, 'Terra Nova odmawia Ci przejazdu');
      w.push(['Priorytet', prawo], ['Kolejka', k.przede ? `${statkow(k.przede)}, ${okolo(k.czas)}` : `nikt przed Tobą, ${okolo(k.czas)}`]);
      return W(gdzie, w, k.wStrefie ? '' : `Podleć do stacji, ${tekstDrogi(Math.abs(k.odleglosc))}`, k.wStrefie ? [ZAMOW] : [], null);
    }
  }
}
