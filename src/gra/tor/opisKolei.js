// PANEL KOLEI RINGU — TREŚĆ (moduł czysty: bez DOM). Z migawki stacji (`fiz.torStan.kolejka`) robi nazwę miejsca, cele z czasem jazdy, wiersze, kropki kolejki i
// przyciski. Rysuje je `panelKolei.js`. Bez ozdobnych napisów: każdy wiersz mówi coś, co zmienia decyzję gracza.
//
// Gracz ma z panelu zawsze wiedzieć: dokąd, ile czasu, ilu przed nim i co nacisnąć. Tam, gdzie platforma nie podjedzie, zostaje jedno zdanie: co przeszkadza i jak daleko jest najbliższy przystanek.
// Bez numerów budowli i kilometrów ringu: rdzeń ich używa (`brama G0002`, „Kolej, km 114”), a `nazwaMiejsca` i `bezNumeru` zamieniają je na słowa.
import { nrDrogi } from '../../game/tor21/trasa21.js';
import { NAJWIEKSZY } from './platforma.js';

/** Stacje przy rampach: gdzie stoją i dokąd się z nich jedzie. Miejsca na lewym pokładzie nazywa układ (`lewa21.js`). */
export const STACJE_KOLEI = Object.freeze({ A: Object.freeze({ cel: 'Palma Nova, miasto rozrywki', gdzie: 'Stacja przy Bramie' }), B: Object.freeze({ cel: 'Miasto mieszkalne, przed Bramę', gdzie: 'Stacja Palma Nova' }) });
/** Cele jazdy z miasta B: wyjścia z pasa powrotnego (`siec21.js`, zwrotnica `port`). Cele z miasta A to `CELE_KOLEI`. */
export const CELE_Z_B = Object.freeze([Object.freeze({ id: 'port', nazwa: 'Terra Nova, port', wyjscie: 'port' }), Object.freeze({ id: 'brama', nazwa: 'Terra Nova, przed Bramą', wyjscie: 'prosto' })]);
const PLATFORMY = Object.freeze({ 'platforma-atlas': 'duża', 'platforma-aquila': 'duża', 'platforma-pancernik': 'duża', 'platforma-jacht': 'jachtowa', 'platforma-liniowiec': 'pasażerska', 'platforma-kurier': 'kurierska', 'platforma-fregata': 'lekka', 'platforma-niszczyciel': 'średnia' });
/** Co stoi w miejscu, w którym platforma nie podjedzie (`powod` z migawki) → zdanie. Bramy mają numer, więc idą osobno. */
const POWODY = Object.freeze({ dok: 'Tu stoi dok.', dworzec: 'Tu jest dworzec.', zjazd: 'Tu szyny schodzą pod pokład.', 'pokład bez szyn': 'Tu nie ma szyn.', 'zajezdnia platform': 'To zajezdnia, puste platformy.', 'odkryty tor': 'Tu nie ma kanału.', 'poza kanałem': 'Jesteś poza kanałem.' });

export const zegar = (t) => { const s = Math.ceil(Math.max(0, t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Zapowiedź czekania co 5 s: kolejka jest żywa i co do sekundy nikt jej nie zna. */
const okolo = (t) => `ok. ${zegar(Math.max(5, Math.round(t / 5) * 5))}`;
export const tekstDrogi = (m) => (m >= 950 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
export function statkow(n) {
  const d = n % 10, s = n % 100;
  return `${n} ${n === 1 ? 'statek' : d > 1 && d < 5 && (s < 12 || s > 14) ? 'statki' : 'statków'}`;
}
/** „3,2 km przed Tobą”: `odl` — dodatnia w stronę lotu ku Bramie, `zwrot` — czy dziób patrzy w tę samą stronę (+1) czy w przeciwną (−1). */
export const gdzieOd = (odl, zwrot = 1) => (Math.abs(odl) < 100 ? 'tuż obok' : `${tekstDrogi(Math.abs(odl))} ${odl * zwrot > 0 ? 'przed Tobą' : 'za Tobą'}`);
/** Miejsce wsiadania z rdzenia → nazwa dla gracza. Miejsca na odcinkach między stacjami nie mają własnych nazw. */
const PRZYSTANEK = 'Przystanek';
export const nazwaMiejsca = (n) => (!n ? '' : n.startsWith('Kolej') ? PRZYSTANEK : n === 'Stacja przy Koronie' ? STACJE_KOLEI.B.gdzie : n);
/** „stocznia R01” → „stocznia”: numer na budowli widać, a w zdaniu nic nie mówi. */
const bezNumeru = (t) => t.replace(/ [A-Z]{1,2}\d*$/, '');
/** Odmowa rdzenia na ekran. */
export const tekstOdmowy = (t) => bezNumeru(String(t).replace('stacji przy Koronie', 'stacji w Palma Nova'));
/** Dlaczego platforma tu nie podjedzie i gdzie podjedzie: jedno zdanie do panelu i do napisu po naciśnięciu U. `najblizej` { odleglosc, nazwa }. */
export function czemuNie(powod, najblizej, zwrot = 1) {
  const p = POWODY[powod] ?? (powod ? `Tu jest ${bezNumeru(powod)}.` : ''), N = najblizej, n = nazwaMiejsca(N?.nazwa);
  return [p, N && Number.isFinite(N.odleglosc) ? `Najbliższy przystanek${n && n !== PRZYSTANEK ? `: ${n},` : ''} ${gdzieOd(N.odleglosc, zwrot)}` : ''].filter(Boolean).join(' ');
}
/** Okręt, którego nie uniesie żadna platforma (`zaDuzy` z `wybierzPlatforme`). */
export const zaDuzyOkret = (okret) => `${okret} nie zmieści się na platformie. Największa wozi okręty do ${tekstDrogi(NAJWIEKSZY.dl)}`;
/** Dokąd jedzie platforma, do napisu przejazdu. Bez sieci kolei jest tylko „do miasta”. */
export function dokadJedzie(st) {
  if (st.wyjscie === undefined) return 'do miasta';
  const nr = nrDrogi(st.s), naPortowy = nr === 4 || st.wyjscie !== 'prosto';
  return nr !== 1 && nr !== 2 && nr !== 4 && st.wybor === 'zjazd' ? 'do Palma Nova' : naPortowy ? 'do portu' : 'do Bramy';
}

/** Panel z samym zdaniem, bez celów i przycisków. */
export const zdanie = (stan, wskazowka) => ({ stan, cele: [], wiersze: [], wskazowka, przyciski: [], kropki: null, zmiana: '' });
/** Fazy, w których działa klawisz E. */
const E_ZMIENIA = new Set(['naprowadza', 'opada', 'wpina', 'gotowy', 'stoi']);
export const zmianaCeluNaStacji = faza => E_ZMIENIA.has(faza);
const ZAMOW = Object.freeze({ akcja: 'zamow', klawisz: 'U', tekst: 'Zamów platformę' }), REZYGNUJ = Object.freeze({ akcja: 'rezygnuj', klawisz: 'U', tekst: 'Zrezygnuj' }), RUSZAJ = Object.freeze({ akcja: 'jedz', klawisz: 'W', tekst: 'Ruszaj' });

/**
 * Treść panelu albo null, gdy ma być schowany. `k` — `torStan.kolejka`, `q` — { okret (nazwa), platforma (id), zaDuzy, wojskowy, zwrot (czy dziób patrzy ku Bramie), cele: [{ id, nazwa, czas [s], wybrany }] };
 * bez sieci kolei `cele` nie ma, a jest `czasJazdy` [s].
 * → { stan, cele: [{ id, nazwa, czas, wybrany }], wiersze: [[nazwa, wartość]…], kropki: liczba statków przed graczem albo null, wskazowka, przyciski, glowny }. `glowny` — przycisk, na który czeka stacja.
 */
export function opisKolei(k, q) {
  if (!k || !(k.blisko || k.faza)) return null;
  const S = STACJE_KOLEI[k.stacja], N = k.wezwanie?.najblizej, gdzie = S?.gdzie ?? nazwaMiejsca(N?.nazwa), przed = ['Przed Tobą', `${statkow(k.przede)}, ${okolo(k.czas)}`], czeka = !k.droga && k.przede > 0;
  const cele = (q.cele ?? []).map((c) => ({ id: c.id, nazwa: c.nazwa, czas: zegar(c.czas), wybrany: !!c.wybrany })), wybrany = cele.find((c) => c.wybrany) ?? null;
  if (q.zaDuzy) return zdanie(gdzie, zaDuzyOkret(q.okret));
  // w trakcie dokowania i na platformie zmienia się tylko to, co robi stacja: cele zostają, a E przełącza je, od kiedy okręt prowadzi stacja (wcześniej E to lot w bok), aż do ruszenia
  const W = (stan, wiersze, wskazowka = '', przyciski = [], kropki = null) => ({ stan, cele, wiersze: [...(cele.length ? [] : [['Cel', (S ?? STACJE_KOLEI.A).cel]]), ...wiersze], wskazowka, przyciski, kropki, zmiana: cele.length > 1 && zmianaCeluNaStacji(k.faza) ? 'E' : '' });
  const jazda = wybrany ? [] : [['Jazda', zegar(q.czasJazdy)]];
  switch (k.faza) {
    case 'kolejka': return W('w kolejce', k.przede ? [przed] : [['Platforma', `w drodze, ${okolo(k.czas)}`]], k.zaslania ? 'Zasłaniasz tor statkom przed Tobą, odsuń okręt' : k.rodzaj === 'poklad' ? (k.wStrefie ? 'Zostań w tym miejscu' : 'Wróć nad szyny') : k.wStrefie ? 'Zostań przy stacji' : 'Wróć do stacji', [REZYGNUJ], k.przede || null);
    case 'naprowadza': return W('dokowanie', [['Okręt', `prowadzi stacja${Math.abs(k.odleglosc) > 250 ? `, ${tekstDrogi(Math.abs(k.odleglosc))}` : ''}`], ...(czeka ? [przed] : [])], '', [REZYGNUJ], czeka ? k.przede : null);
    case 'opada': return W('dokowanie', [['Okręt', 'schodzi na platformę'], ...(czeka ? [przed] : [])], '', [REZYGNUJ], czeka ? k.przede : null);
    case 'wpina': return W('dokowanie', [['Okręt', 'uchwyty zamknięte, zasilanie gaśnie'], ...(czeka ? [przed] : [])], '', [REZYGNUJ], czeka ? k.przede : null);
    case 'gotowy': return k.droga ? W('droga wolna', [...jazda, ['Okręt', 'wyłączony, włączy się przed końcem jazdy']], '', [RUSZAJ, REZYGNUJ])
      : W('w kolejce', [k.przede ? przed : ['Tor', 'zwalnia się'], ['Okręt', 'wyłączony, na platformie']], '', [REZYGNUJ], k.przede || null);
    case 'stoi': return W('droga wolna', [...jazda, ['Okręt', 'wyłączy się na czas jazdy']], '', [RUSZAJ, REZYGNUJ]);
    case 'odpina': return W('rezygnacja', [['Okręt', 'włącza się, uchwyty zaraz puszczą']]);
    case 'unosi': return W('rezygnacja', [['Okręt', k.rodzaj === 'poklad' ? 'stacja odprowadza go nad kanał' : 'odchodzi z platformy']]);
    default: {
      // Poza zasięgiem wezwania zostaje jedno zdanie: co tu stoi i gdzie platforma podjedzie. Przy stacji przy rampie wystarczy odległość.
      if (k.rodzaj === 'poklad' && !k.wStrefie) return zdanie('', czemuNie(k.wezwanie.powod, N, q.zwrot));
      const prawo = k.priorytet ? 'wojskowy, ruch ustępuje' : q.wojskowy ? 'brak, za mała reputacja' : 'zwykły';
      const w = [...jazda, ['Platforma', `${PLATFORMY[q.platforma] ?? 'duża'}, ${q.okret}`]];
      if (!k.wolno) return W(gdzie, w, 'Terra Nova odmawia Ci przejazdu');
      w.push(['Priorytet', prawo], ['Kolejka', k.przede ? `${statkow(k.przede)}, ${okolo(k.czas)}` : `pusta, platforma za ${okolo(k.czas)}`]);
      return W(gdzie, w, k.wStrefie ? '' : `Podleć do stacji, ${tekstDrogi(Math.abs(k.odleglosc))}`, k.wStrefie ? [ZAMOW] : [], null);
    }
  }
}
