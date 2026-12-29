// City builder — POŻARY DLA GRACZA: dane panelu, zdania do paska i do karty budynku. Czysty JS, bez DOM; widok — `dema/budowa-miasta/ui/pozary.js`.
import { AGENCI } from './agenciLiczby.js';
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { POZARY } from './pozaryLiczby.js';
import { czasNaprawy, nazwaBudynku, plonie, pozaryCzynne } from './pozaryMiasta.js';
export { ustawPozary } from './pozaryMiasta.js';

const P = POZARY.po, duza = (t) => t[0].toUpperCase() + t.slice(1);
const cyfry = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const ile = (n, jeden, kilka, wiele) => { const d = n % 10, s = n % 100; return `${n} ${n === 1 ? jeden : d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele}`; };
const wozy = (n) => ile(n, 'wóz', 'wozy', 'wozów');
export const czasSlownie = (s) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);

const jestStraz = (b) => b.typ === 'usluga' && GOSPODARKA.budowle[b.kl]?.usluga === 'straz', czynna = (b) => jestStraz(b) && b.prad && b.woda && b.pracuje > 0 && !b.zamkniety && !b.plac;
/** Czynne straże: { stacji — wszystkie, czynnych }. */
function straze(G) {
  let stacji = 0, czynnych = 0;
  for (const b of G.B) if (b && jestStraz(b)) { stacji++; if (czynna(b)) czynnych++; }
  return { stacji, czynnych };
}
/** Czy z którejś czynnej straży da się dojechać do pożaru. */
function przejazd(G, p) {
  const cel = G.kot[G.mapa.get(p.id)];
  return !!cel && G.B.some((b, i) => b && czynna(b) && G.kot[i] && czasPrzejazdu(G.siec, G.kot[i], cel, true) < Infinity);
}
/** Najbliższy wóz w drodze [s] albo null. */
const zaIle = (G, p) => (p.droga.length ? Math.max(0, Math.round(Math.min(...p.droga.map((w) => w.kiedy)) - G.czas)) : null);
/** Jedno zdanie o tym, co się dzieje z pożarem. */
function opisWpisu(G, p, S) {
  if (plonie(p)) {
    if (p.wozy) return `${p.faza === 'dogaszanie' ? 'ogień słabnie, ' : ''}${p.wozy >= 2 && p.wozy <= 4 ? 'gaszą' : 'gasi'} ${wozy(p.wozy)}${p.droga.length ? `, jedzie ${wozy(p.droga.length)}` : ''}`;
    const t = zaIle(G, p);
    if (t !== null) return t > 0 ? `straż będzie za ${czasSlownie(t)}` : 'straż zaraz będzie, stoi w korku';
    return !S.stacji ? 'brak straży pożarnej' : !S.czynnych ? 'straż nie działa: brak prądu, wody albo załogi' : !przejazd(G, p) ? 'straż nie ma przejazdu, sprawdź drogi' : 'wszystkie wozy są zajęte';
  }
  if (p.faza === 'odbudowa') return `drukarki odbudowują: ${Math.round(100 * p.postep)}%`;
  if (p.ruina) return G.czas - p.t < P.sprzatanie ? 'sprzątanie ruiny' : `odbudowa czeka na ${cyfry(p.koszt)} kr`;
  return `naprawa, jeszcze ${czasSlownie(czasNaprawy(p, G.B[G.mapa.get(p.id)]) - (G.czas - p.t))}`;
}

/** Wszystko dla panelu. `pali` i `ruiny` mają `x`, `y` do przeniesienia kamery. */
export function danePozarow(G) {
  const R = G.pozary, S = straze(G), nazwa = (p) => { const b = G.B[G.mapa.get(p.id)]; return b ? duza(nazwaBudynku(b)) : 'Budynek'; };
  const w = (p) => ({ nr: p.nr, id: p.id, x: p.x, y: p.y, nazwa: nazwa(p), faza: p.faza, sila: p.sila, spalone: p.spalone, ruina: p.ruina, wozy: p.wozy, za: zaIle(G, p), postep: p.postep, pomoc: p.wozy > 0 || p.droga.length > 0, opis: opisWpisu(G, p, S) });
  const widac = R.lista.filter((p) => p.zgloszony || p.ruina), doba = R.historia.filter((h) => G.czas - h.kiedy < AGENCI.doba);
  return {
    wlaczone: R.wlaczone, czynne: pozaryCzynne(G), za: R.ostrzezenie === null ? null : Math.max(0, Math.round(R.ostrzezenie + POZARY.ostrzezenie - G.czas)), ...S,
    pali: widac.filter(plonie).map(w), ruiny: widac.filter((p) => !plonie(p)).map(w),
    doba: { pozarow: doba.length, straconych: doba.filter((h) => h.stracony).length, koszt: doba.reduce((s, h) => s + h.koszt, 0) },
    historia: R.historia.slice(-5).reverse().map((h) => ({ ...h, nazwa: duza(h.nazwa), dawno: Math.round(G.czas - h.kiedy) }))
  };
}

/** Uwagi do paska miasta. */
export function uwagiPozarow(G) {
  const R = G.pozary, S = straze(G), out = [];
  if (!R.wlaczone) return out;
  const pali = R.lista.filter((p) => plonie(p) && p.zgloszony), bez = pali.filter((p) => !p.wozy && !p.droga.length);
  if (pali.length) out.push(`${duza(ile(pali.length, 'pożar', 'pożary', 'pożarów'))} w mieście.${bez.length ? ` ${!S.stacji ? 'Nie ma kto gasić, postaw straż pożarną.' : !S.czynnych ? 'Straż nie działa: brak prądu, wody albo załogi.' : 'Brakuje wozów, postaw drugą straż pożarną.'}` : ''}`);
  else if (R.ostrzezenie !== null && !S.stacji) out.push(pozaryCzynne(G) ? 'Miasto nie ma straży pożarnej, każdy pożar strawi cały budynek.' : 'Miasto jest już tak duże, że jutro mogą zacząć się pożary. Postaw straż pożarną.');
  const czeka = R.lista.filter((p) => p.ruina && p.faza === 'slad' && G.czas - p.t >= P.sprzatanie);
  if (czeka.length) out.push(`${duza(ile(czeka.length, 'ruina czeka', 'ruiny czekają', 'ruin czeka'))} na pieniądze na odbudowę: ${cyfry(czeka.reduce((s, p) => s + p.koszt, 0))} kr.`);
  return out;
}
/** Uwagi do karty budynku. */
export function uwagiOgnia(G, b) {
  const p = G.pozary.lista.find((q) => q.id === b.id && (q.zgloszony || q.ruina));
  return p ? [`${plonie(p) ? 'Pożar' : p.ruina ? 'Spalony' : 'Po pożarze'}: ${opisWpisu(G, p, straze(G))}.`, ...(p.ruina && GOSPODARKA.budowle[b.kl]?.roboty ? ['Roboty bez miejsca w bazie poszły na złom.'] : [])] : [];
}

/** Zdanie do paska stanu dla zdarzenia `{ typ: 'pozar' }`; null — nic do powiedzenia. */
export function opisPozaru(q) {
  switch (q.stan) {
    case 'zapowiedz': return 'Od jutra w mieście mogą wybuchać pożary. Postaw straż pożarną.';
    case 'zgloszony': return `Pożar: ${q.nazwa}.`;
    case 'przeskok': return `Ogień przeszedł na sąsiada: ${q.nazwa}.`;
    case 'ugaszony': return `Pożar ugaszony: ${q.nazwa}. Naprawa ${cyfry(q.koszt)} kr.`;
    case 'spalony': return `Spłonął budynek: ${q.nazwa}. Odbudowa będzie kosztować ${cyfry(q.koszt)} kr.${q.roboty ? ' Roboty bez bazy idą na złom.' : ''}`;
    case 'odbudowa': return `Drukarki odbudowują: ${q.nazwa}. Koszt ${cyfry(q.koszt)} kr.`;
    default: return null;
  }
}
/** Zdarzenie jest złą wiadomością (czerwony pasek stanu). */
export const pilnyPozar = (q) => q.stan === 'zgloszony' || q.stan === 'przeskok' || q.stan === 'spalony';
