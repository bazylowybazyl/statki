// PANEL DOKU — TREŚĆ (moduł czysty: bez DOM). Z migawki doku (`fiz.dokStan`) i wyboru gracza robi opis, który rysuje `panelDoku.js`.
// Trzy części na jednym ekranie: naprawa, uzbrojenie, paliwo. Bez ozdobnych napisów: każdy wiersz mówi coś, co zmienia decyzję gracza.

export const CZESCI_DOKU = Object.freeze(['naprawa', 'uzbrojenie', 'paliwo']);

export const zegar = (t) => { const s = Math.ceil(Math.max(0, t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const tekstDrogi = (m) => (m >= 950 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
export const procent = (u) => `${Math.round(100 * Math.max(0, Math.min(1, u)))}%`;
/** 12 400 kr: spacja nierozdzielająca co trzy cyfry. */
export const kredyty = (k) => `${String(Math.round(k)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0kr`;
const liczba = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
/** Odmiana przy liczbie: [1 płyta, 2 płyty, 5 płyt]. */
export function sztuk(n, [jedna, dwie, piec]) {
  const d = n % 10, s = n % 100;
  return `${liczba(n)} ${n === 1 ? jedna : d > 1 && d < 5 && (s < 12 || s > 14) ? dwie : piec}`;
}

const przycisk = (akcja, tekst, dopisek = '', o = {}) => ({ akcja, tekst, dopisek, wylaczony: false, glowny: false, klawisz: '', ...o });
const cena = (c, k) => `${zegar(c)}  ·  ${kredyty(k)}`;

/** Wiersze stanu okrętu: tylko to, co wymaga pracy. */
function uszkodzenia(u) {
  const w = [];
  if (u.plyty) w.push(['Poszycie', sztuk(u.plyty, ['płyta', 'płyty', 'płyt'])]);
  if (u.belki) w.push(['Szkielet', sztuk(u.belki, ['belka', 'belki', 'belek'])]); else if (u.krzywe) w.push(['Szkielet', 'pogięty']);
  if (u.wieze) w.push(['Wieże', sztuk(u.wieze, ['wieża', 'wieże', 'wież'])]);
  if (u.silniki) w.push(['Napęd', sztuk(u.silniki, ['silnik', 'silniki', 'silników'])]);
  if (u.dysze) w.push(['Dysze manewrowe', liczba(u.dysze)]);
  if (u.rdzen > 0.005) w.push(['Reaktor', `sprawny w ${procent(1 - u.rdzen)}`]);
  return w;
}

function czescNaprawy(n) {
  const c = { id: 'naprawa', tytul: 'Naprawa', stan: procent(n.kadlub), pasek: n.kadlub, wiersze: uszkodzenia(n.zostalo), przyciski: [], uwaga: '' };
  if (n.trwa) {
    c.stan = `${procent(n.postep)}  ·  ${zegar(n.czas)}`; c.pasek = n.postep; c.praca = true;
    c.przyciski.push(przycisk('naprawa.stop', 'Przerwij', 'zostaje to, co zrobione'));
    return c;
  }
  if (!(n.wszystko.czas > 0)) { c.wiersze = []; c.stan = 'sprawny'; c.uwaga = 'Okręt nie wymaga naprawy'; return c; }
  if (n.kadlub > .995) c.stan = 'drobne ubytki';
  c.przyciski.push(przycisk('naprawa.wszystko', 'Napraw wszystko', cena(n.wszystko.czas, n.wszystko.koszt), { glowny: true }));
  if (n.uklady.czas > 0 && n.uklady.czas < n.wszystko.czas) c.przyciski.push(przycisk('naprawa.uklady', 'Tylko układy', cena(n.uklady.czas, n.uklady.koszt)));
  return c;
}

const ETAPY = Object.freeze([['jedzie nad gniazdo', 'lecą do gniazda'], ['zdejmuje starą broń', 'zdejmują starą broń'], ['odkłada ją na barkę', 'odkładają ją na barkę'], ['niesie nową', 'niosą nową'], ['osadza', 'osadzają']]);

function czescUzbrojenia(u, q, naprawa) {
  const c = { id: 'uzbrojenie', tytul: 'Uzbrojenie', stan: `pobór ${liczba(u.moc)} MW`, pasek: null, wiersze: [], przyciski: [], uwaga: '', grupy: [], bronie: [] };
  if (u.trwa) {
    c.stan = `${sztuk(u.trwa.zostalo, ['gniazdo', 'gniazda', 'gniazd'])}  ·  ${zegar(u.trwa.czas)}`; c.praca = true; c.pasek = u.trwa.postep;
    const T = u.trwa, dr = T.nosnik === 'drony';
    c.wiersze = [['Nowa broń', T.bron], T.przyplywa ? ['Barka', 'przypływa z nową bronią'] : T.odplywa ? ['Barka', 'odpływa ze starą bronią'] : [dr ? 'Drony' : 'Suwnica', ETAPY[T.etap]?.[dr ? 1 : 0] ?? 'czeka']];
    if (u.trwa.zostalo > 1) c.przyciski.push(przycisk('bron.stop', 'Skończ na zaczętych'));
    return c;
  }
  c.grupy = u.grupy.map((g) => ({ id: g.id, tekst: g.nazwa, ile: g.ile, wybrana: g.id === q.grupa }));
  const g = u.grupy.find((x) => x.id === q.grupa) ?? u.grupy[0];
  if (!g) { c.uwaga = 'Ten okręt nie ma gniazd do wymiany'; return c; }
  const teraz = g.bronie.find((b) => b.id === g.bron) ?? null;
  c.bronie = g.bronie.map((b) => ({ id: b.id, nazwa: b.nazwa.replace(/\s*\(Special\)$/, ''), naOkrecie: b.id === g.bron, wybrana: b.id === q.bron,
    zasieg: b.zasieg, sila: b.sila, moc: b.moc, dZasieg: teraz ? Math.sign(Math.round(b.zasieg - teraz.zasieg)) : 0, dSila: teraz ? Math.sign(Math.round(b.sila - teraz.sila)) : 0, dMoc: teraz ? Math.sign(Math.round(b.moc - teraz.moc)) : 0 }));
  const nowa = g.bronie.find((b) => b.id === q.bron);
  if (g.zniszczone) c.uwaga = `${sztuk(g.zniszczone, ['gniazdo jest zniszczone', 'gniazda są zniszczone', 'gniazd jest zniszczonych'])}. Najpierw naprawa.`;
  if (!nowa || u.ile < 1) return c;
  if (naprawa) { c.uwaga = 'Wymiana broni po naprawie'; return c; }
  const ile = u.ile, moc = u.dMoc;
  if (Math.abs(moc) >= 1) c.wiersze = [['Pobór po zmianie', `${liczba(u.moc + moc)} MW (${moc > 0 ? '+' : '−'}${liczba(Math.abs(moc))})`]];
  c.przyciski.push(przycisk('bron.zamien', q.gniazdo ? 'Zamień w tym gnieździe' : `Zamień ${sztuk(ile, ['gniazdo', 'gniazda', 'gniazd'])}`, cena(u.czas, ile * nowa.koszt), { glowny: true }));
  if (q.gniazdo) c.przyciski.push(przycisk('bron.cala', 'Cała grupa'));
  return c;
}

function czescPaliwa(p) {
  const c = { id: 'paliwo', tytul: 'Paliwo', stan: `${liczba(p.ile)} / ${liczba(p.maks)} t`, pasek: p.ile / p.maks, wiersze: [], przyciski: [], uwaga: '' };
  if (p.trwa) { c.praca = true; c.wiersze.push(['Przewody', p.podpiete < 1 ? 'podpinanie' : 'podpięte'], ['Do pełna', zegar(p.czas)]); c.przyciski.push(przycisk('paliwo.stop', 'Zakręć')); return c; }
  if (p.ile >= p.maks - 0.5) { c.stan = 'pełne'; return c; }
  c.przyciski.push(przycisk('paliwo.pelne', 'Do pełna', cena(p.czas, p.koszt), { glowny: true }));
  return c;
}

const DROGA = Object.freeze({
  naprowadza: (k) => [['Okręt', `prowadzi dok, ${tekstDrogi(k.odleglosc)}`]],
  osiada: () => [['Uchwyty', 'zamykają się, zasilanie gaśnie']],
  odpina: (k) => [k.wymiana?.gniazda.length ? ['Broń', 'wraca na gniazda, potem odlot'] : k.wymiana ? ['Barka', 'odpływa'] : k.naprawa?.trwa ? ['Naprawa', 'kończy zaczęte'] : k.paliwo?.podpiete > 0 ? ['Przewody', 'odpinają się'] : ['Okręt', 'włącza się, uchwyty zaraz puszczą']]
});

/**
 * Treść panelu albo null, gdy ma być schowany. `k` — `fiz.dokStan`, `q` — wybór gracza { otwarta, grupa, bron, gniazdo } i `okret` (nazwa).
 */
export function opisDoku(k, q) {
  if (!k || !(k.blisko || k.faza)) return null;
  const W = (stan, o) => ({ tytul: k.nazwa, stan, wiersze: [], czesci: [], przyciski: [], wskazowka: '', ...o });
  const odlot = przycisk('dok.dok', 'Odlot', '', { klawisz: 'I' });
  if (!k.faza) return W('dok okrętowy', { wiersze: [['Stanowisko', k.wolne ? 'wolne' : 'zajęte'], ['Okręt', q.okret]],
    wskazowka: k.wStrefie ? '' : `Podleć do bramy, ${tekstDrogi(k.odleglosc)}`, przyciski: k.wStrefie && k.wolne ? [przycisk('dok.dok', 'Poproś o dok', '', { klawisz: 'I' })] : [] });
  if (k.faza !== 'stoi') return W(k.faza === 'odpina' ? 'odlot' : 'dokowanie', { wiersze: DROGA[k.faza](k), przyciski: k.faza === 'naprowadza' || k.faza === 'osiada' ? [przycisk('dok.dok', 'Zrezygnuj', '', { klawisz: 'I' })] : [] });
  const czesci = [czescNaprawy(k.naprawa), czescUzbrojenia(k.uzbrojenie, q, k.naprawa.trwa), czescPaliwa(k.paliwo)];
  for (const c of czesci) c.otwarta = c.id === q.otwarta;
  return W(q.okret, { czesci, przyciski: [odlot], wskazowka: k.uzbrojenie.trwa?.trzyma ? 'Odlot po osadzeniu broni' : k.naprawa.trwa ? 'Odlot przerywa naprawę' : '' });
}
