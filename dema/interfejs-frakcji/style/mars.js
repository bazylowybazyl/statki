// MARS — „czerwony cyberpunk”: ciężki, kanciasty pancerz cięty jednym skosem. Broń to taśma amunicyjna, którą ładowanie zjada ukośnym cięciem.
// Ekrany leżą w osobnych plikach `mars-*.js`; ten składa je w jeden styl.
import { skalaUI } from './mars-rys.js';
import { walka } from './mars-walka.js';
import { cssMapa, mapa } from './mars-mapa.js';
import { cssWezwania, wezwania } from './mars-wezwania.js';
import { cssUzbrojenie, uzbrojenie } from './mars-uzbrojenie.js';
import { oznaczenia } from './mars-oznaczenia.js';

const css = `
.korzen{font-family:Bahnschrift,"Arial Narrow",sans-serif;font-stretch:75%;font-size:calc(16*var(--u));color:#fff0e6}
.ekr{--u:var(--us);position:absolute;inset:0;display:none;font-size:calc(16*var(--u))}.ekr.jest{display:block}button{outline:none}canvas{position:absolute;left:0;top:0;pointer-events:none}
.guziki>*{position:absolute;cursor:pointer}
${cssMapa}${cssWezwania}${cssUzbrojenie}`;
const EKRANY = { walka, mapa, wezwania, uzbrojenie, oznaczenia };

export default {
  id: 'mars', nazwa: 'Mars', css,
  zbuduj({ korzen, S, P }) {
    const W = {}; for (const [id, f] of Object.entries(EKRANY)) { const el = korzen.ownerDocument.createElement('section'); el.className = `ekr ${id}`; korzen.append(el); W[id] = { el, f, w: null }; }
    korzen.addEventListener('click', (e) => e.target.closest?.('button')?.blur());   // klawisze gry mają działać dalej: guzik nie trzyma skupienia
    const czynny = () => { const e = W[S.ekran] || W.walka; if (!e.w) e.w = e.f({ korzen: e.el, S, P }); for (const q of Object.values(W)) q.el.classList.toggle('jest', q === e); return e.w; };
    P.radar.kolko(-1); P.radar.zasieg = P.radar._zasieg;   // na starcie 5 km: bitwa wypełnia dysk, reszta stoi na skraju
    let rozm = '';   // po zmianie rozmiaru kanwy rysują się od razu, nie dopiero w następnej klatce
    return { odswiez() { korzen.style.setProperty('--us', `${skalaUI(P)}px`); const w = czynny(), r = `${P.W}×${P.H}`; w.odswiez(); if (r !== rozm) { rozm = r; w.klatka(0); } }, klatka(dt) { czynny().klatka(dt); } };
  }
};
