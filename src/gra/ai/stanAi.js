// NOWA GRA — STAN MODUŁU AI STRONY (moduł czysty: bez three, DOM i okna; test `aiGry`). Przełączniki w grze (panel F2)
// i czyste pomocniki: miejsce okrętu przed dziobem gracza, odczyt stanu AI z lustra (`ok.strona`, `ok.aiStan` z migawki).
import { AI_CELNOSC, AI_AGRESJA, AI_DOMYSLNE } from '../../data/aiOkretow.js';
import { NAZWY_TRYBOW } from '../../okrety-szkielet/ai/mozg.js';

/** „Kukły przy starcie: bierne / z AI” — kukły resetu (F9 i start) z pilotem i mózgiem. Na żywo: od razu i po resecie. */
export const PRZELACZNIK_KUKIEL = Object.freeze({
  id: 'aiKukly', nazwa: 'Kukły przy starcie', krotko: 'kukły',
  opis: 'Bierne — kukły stoją jak cele ćwiczebne. Z AI — wrogie kukły (Bellator i Iron Skull) latają i strzelają; frachtowiec zostaje bierny. Okrętów dodanych w biegu (F3, F6) przełącznik nie rusza.',
  opcje: Object.freeze([{ wartosc: 'bierne', etykieta: 'bierne' }, { wartosc: 'ai', etykieta: 'z AI' }]),
  domyslna: 'bierne', tryb: 'naZywo'
});
export const PRZELACZNIK_CELNOSCI = Object.freeze({
  id: 'aiCelnosc', nazwa: 'Przeciwnik: celność', krotko: 'celność',
  opis: 'Jak daleko od celu idzie seria wroga (błąd poprawki rośnie z odległością; wyprzedzenie celu liczy wieża zawsze).',
  opcje: Object.freeze(Object.entries(AI_CELNOSC).map(([w, c]) => ({ wartosc: w, etykieta: c.etykieta }))),
  domyslna: AI_DOMYSLNE.celnosc, tryb: 'naZywo'
});
export const PRZELACZNIK_AGRESJI = Object.freeze({
  id: 'aiAgresja', nazwa: 'Przeciwnik: agresja', krotko: 'agresja',
  opis: 'Ostrożny trzyma się dalej, krótkie serie z długimi przerwami, bez rakiet; agresywny podchodzi bliżej i strzela prawie bez przerw.',
  opcje: Object.freeze(Object.entries(AI_AGRESJA).map(([w, a]) => ({ wartosc: w, etykieta: a.etykieta }))),
  domyslna: AI_DOMYSLNE.agresja, tryb: 'naZywo'
});

/**
 * Miejsce okrętu przed dziobem gracza (układ fizyki): `odl` j. przed dziobem (+ promień gracza), przesunięty w bok o `bok`
 * j., na wysokości gracza + `dz`, dziobem do gracza. R — macierz ramy M gracza (wierszami), p — jej początek.
 */
export function miejscePrzedDziobem(R, p, promien, odl, bok = 0, dz = 0) {
  const fx = R[0], fy = R[3], fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
  const x = p[0] + ux * (odl + promien) - uy * bok, y = p[1] + uy * (odl + promien) + ux * bok;
  return { x, y, z: p[2] + dz, kurs: Math.atan2(p[1] - y, p[0] - x) };
}

/** Odczyt AI okrętów lustra (hak narzędzi, linia HUD). */
export function stanOkretowAi(fiz) {
  return fiz.okrety.map((ok) => {
    const s = ok.aiStan, b = ok.model.bodies[0];
    return { id: ok.id, model: ok.d.klucz, gracz: ok === fiz.gracz, strona: ok.strona || null, ai: !!(s && s.wl), tryb: s ? NAZWY_TRYBOW[s.tryb] || '' : '',
      cel: s && s.wl ? s.cel : -1, odl: s && s.wl ? Math.round(s.odl) : 0, dzialajacy: ok === fiz.gracz ? true : ok.dzialajacy,
      pozycja: [b.pos.x, b.pos.y, b.pos.z].map((v) => +v.toFixed(1)) };
  });
}

/** Linia HUD: wrogowie z AI (w walce / wszyscy). */
export function liniaAi(fiz) {
  let n = 0, walka = 0, ai = 0;
  for (const ok of fiz.okrety) {
    const s = ok.aiStan;
    if (!s || !s.wl) continue;
    ai++;
    if (ok.strona === 'piraci') { n++; if (s.cel >= 0 && ok.dzialajacy) walka++; }
  }
  return ai ? `AI: swoich ${ai - n} · wrogów ${n} (w walce ${walka}) · G floty · F3 wróg · F1 AI wroga ${n ? 'wył.' : 'wł.'}` : 'G floty · F3 wróg z AI · F1 AI wł.';
}
