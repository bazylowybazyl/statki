// WYBRANE — jedna wersja złożona z tego, co wybrał użytkownik: lot i walka Marsa, oznaczenia Terra Novy, wezwania Marsa z przeciąganiem okrętów
// w pole bitwy. Uzbrojenie (przeciąganie ze starej stacji, okręt w 3D) i mapa są zrobione od nowa w tym samym stylu.
import { przebarw, ustawBarwy } from './barwy.js';
import { skalaUI } from './mars-rys.js';
import { walka } from './mars-walka.js';
import { cssMapa } from './mars-mapa.js';
import { cssWezwania } from './mars-wezwania.js';
import { cssMapyWybranej, mapa } from './wybor-mapa.js';
import { RADAR, oznaczenia, swiat } from './wybor-znaki.js';
import { cssZbrojowni, uzbrojenie } from './wybor-uzbrojenie.js';
import { PoleBitwy } from './wybor-pole.js';
import { cssWezwanWybranych, wezwania } from './wybor-wezwania.js';

const css = `
.korzen{font-family:Bahnschrift,"Arial Narrow",sans-serif;font-stretch:75%;font-size:calc(16*var(--u));color:#fff0e6}
.ekr{--u:var(--us);position:absolute;inset:0;display:none;font-size:calc(16*var(--u))}.ekr.jest{display:block}button{outline:none}canvas{position:absolute;left:0;top:0;pointer-events:none}
.guziki>*{position:absolute;cursor:pointer}
.cienWzoru{position:absolute;left:0;right:0;bottom:0;height:calc(470*var(--u));background:linear-gradient(to top,rgba(10,3,6,.86),rgba(10,3,6,.72) 66%,transparent);pointer-events:none}
${cssMapa}${cssMapyWybranej}${cssWezwania}${cssWezwanWybranych}${cssZbrojowni}`;
const EKRANY = { walka: (k) => walka({ ...k, Z: RADAR, swiat }), mapa, wezwania, uzbrojenie, oznaczenia };

/** Broń fabryczna, którą gra zmieniła po zrobieniu danych pokazu: nazwa i zasięg w celowniku idą wprost z gry. */
const Z_GRY = { 'terra-nova': { 1: 'tn_orbis_m', 2: 'tn_orbis' } };
function bronZGry(S) { const F = Z_GRY[S.id]; if (!F || S.zGry) return; S.zGry = true; import('../zbrojownia.js').then(({ karta }) => { for (const b of S.bronie) if (F[b?.grupa]) { const k = karta(F[b.grupa]); b.krotko = k.nazwa; b.zasieg = k.zasieg; } S.wersja++; }).catch(() => { /* gra nie zna tej broni: zostają dane pokazu */ }); }

/** Ten sam interfejs w barwach frakcji: `barwy` — zestaw z `barwy.js` ('mars', 'tn'). */
export const zlozony = (barwy) => ({
  css: przebarw(css, barwy),
  zbuduj({ korzen, S, P }) {
    ustawBarwy(barwy); bronZGry(S);
    // wspólna warstwa pod ekranami: okręty, które gracz wezwał, stoją dalej w walce i na wykazie znaków
    const kanwa = korzen.ownerDocument.createElement('canvas'), pole = S.poleBitwy ??= new PoleBitwy(S, P); pole.wejdz(P); korzen.append(kanwa);
    const W = {}; for (const [id, f] of Object.entries(EKRANY)) { const el = korzen.ownerDocument.createElement('section'); el.className = `ekr ${id}`; korzen.append(el); W[id] = { el, f, w: null }; }
    korzen.addEventListener('click', (e) => e.target.closest?.('button')?.blur());   // klawisze gry mają działać dalej: guzik nie trzyma skupienia
    let ekran = null; const czynny = () => { const e = W[S.ekran] || W.walka; if (!e.w) e.w = e.f({ korzen: e.el, S, P, pole }); for (const q of Object.values(W)) q.el.classList.toggle('jest', q === e); if (ekran !== S.ekran) { ekran = S.ekran; P.kadr.classList.toggle('trzyD', ['mapa', 'uzbrojenie'].includes(ekran)); e.w.wejscie?.(); } return e.w; };
    P.radar.kolko(-1); P.radar.zasieg = P.radar._zasieg;   // na starcie 5 km: bitwa wypełnia dysk, reszta stoi na skraju
    let rozm = '';   // po zmianie rozmiaru kanwy rysują się od razu, nie dopiero w następnej klatce
    return { ekrany: W, odswiez() { ustawBarwy(barwy); korzen.style.setProperty('--us', `${skalaUI(P)}px`); const w = czynny(), r = `${P.W}×${P.H}`; w.odswiez(); if (r !== rozm) { rozm = r; w.klatka(0); } }, klatka(dt) { ustawBarwy(barwy); pole.krok(dt); const g = P.plotno(kanwa, P.W, P.H); if (!['mapa', 'uzbrojenie'].includes(S.ekran)) pole.rysuj(g, P.u, { zapowiedzi: S.ekran !== 'oznaczenia' }); czynny().klatka(dt); } };
  }
});
