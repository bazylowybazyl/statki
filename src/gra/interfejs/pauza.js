// ============================================================
// NOWA GRA — ŚCIĄGA KLAWISZY W PAUZIE: lista po lewej stronie ekranu na miękkim cieniu bez krawędzi, widoczna tylko w pauzie (Pause albo `).
// Pod nią OPCJE: układ interfejsu gracza (`edytorUkladu.js`). Kolejna opcja to kolejny wiersz w `OPCJE`.
// Nazwy są tutaj, klawisze bierze z rejestru akcji (`AKCJA_GRY`), więc zmiana klawisza sama zmienia ściągę (test `graInterfejs`).
// ============================================================
import { AKCJA_GRY } from '../akcje.js';
import { K } from './rysik.js';
import { U, utworzSekcje } from './arkusz.js';
import { napis } from './kroj.js';

/** [nagłówek, [[nazwa, id akcji, …], …]] — kilka akcji w wierszu to jedna para klawiszy. */
export const SCIAGA = Object.freeze([
  ['Lot', [['Ciąg i hamulec', 'lot.naprzod', 'lot.wstecz'], ['Obrót', 'lot.lewo', 'lot.prawo'], ['W bok', 'lot.bokL', 'lot.bokP'], ['W górę i w dół', 'lot.gora', 'lot.dol'], ['Dziób', 'lot.dziobDol', 'lot.dziobGora'], ['Beczka', 'lot.beczkaL', 'lot.beczkaP'],
    ['Wyrównaj okręt', 'lot.wyrownaj'], ['Dopalacz', 'lot.dopalacz'], ['Stabilizacja', 'naped.stabilizacja'], ['Powrót na poziom ringu', 'naped.plaszczyzna'], ['Zasilanie', 'naped.zasilanie'], ['Silniki', 'naped.silniki'], ['Klapy hamulcowe', 'planeta.klapy']]],
  ['Walka', [['Działa, bateria: automat albo ręka', 'bron.lekka', 'bron.ciezka'], ['Salwa rakiet', 'bron.rakieta'], ['Superbroń', 'walka.hexlance', 'walka.gungnir'], ['Bomby pod kursor', 'bomba.atom', 'bomba.plazma', 'bomba.supernova'], ['Namierz, następny cel', 'interfejs.namierz', 'interfejs.nastepny'],
    ['Wskaż cele (trzymaj i klikaj)', 'walka.namierzanie'], ['Skan okrętów i planet', 'interfejs.skan'], ['Myśliwce', 'mysliwce.z'], ['Tarcze', 'tarcze.postawa']]],
  ['Podróż', [['Mapa układu', 'mapa.otworz'], ['Poprzedni i następny cel', 'naped.celPoprzedni', 'naped.celNastepny'], ['Leć do celu albo przerwij', 'naped.lec'], ['Hipercruise', 'naped.hiper'], ['Warp', 'naped.warp'], ['Dok', 'dok.dok'], ['Kolej ringu', 'tor.zamow'], ['Wezwania', 'wezwania.otworz']]],
  ['Ekran', [['Widok z góry (dowodzenie)', 'kamera.wolna'], ['Schowaj interfejs', 'hud.ukryj'], ['Wydajność', 'perf.nakladka'], ['Przełączniki', 'przelaczniki.panel'], ['Bitwa testowa', 'ai.floty'], ['Okręty od nowa', 'scena.reset']]]
]);
const ZNAK = Object.freeze({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Spacja', ShiftLeft: 'Shift', AltLeft: 'Alt', ControlLeft: 'Ctrl', Minus: '−', CapsLock: 'CapsLock', BracketLeft: '[', BracketRight: ']', Enter: 'Enter', Home: 'Home', Tab: 'Tab' });
/** Napis klawisza akcji; warp ma dwa — krótszy. */
export function klawiszAkcji(id) { const L = AKCJA_GRY[id]?.klawisze; if (!L) return ''; const k = L.find((q) => /^Digit/.test(q)) || L[0]; return ZNAK[k] || k.replace(/^(Key|Digit)/, ''); }

const css = `
.ekr.pauza{z-index:28;pointer-events:none;font-size:${U(16)};font-weight:600;text-shadow:0 0 ${U(2)} #080204,0 0 ${U(3)} #080204,0 0 ${U(6)} #080204}
.ekr.pauza::before{content:"";position:absolute;inset:0 auto 0 0;width:calc(var(--mx) + ${U(960)});background:linear-gradient(90deg,rgba(8,2,4,.8),rgba(8,2,4,.66) 50%,rgba(8,2,4,0))}
.pauza .lista{position:absolute;left:calc(var(--mx) + ${U(40)});top:${U(58)};display:grid;grid-template-columns:auto auto;gap:${U(22)} ${U(46)};align-items:start}
.pauza .tyt{grid-column:1/-1;font-size:${U(34)};line-height:1;filter:drop-shadow(0 0 ${U(3)} #080204)}
.pauza .g{display:grid;grid-template-columns:auto auto;gap:${U(3)} ${U(12)};line-height:1.32}.pauza .g h3{grid-column:1/-1;margin:0 0 ${U(3)};font-size:${U(19)};color:#ffb55e}
.pauza .g b{justify-self:end;font-weight:600;white-space:nowrap}.pauza .g span{color:#e6cbc0;white-space:nowrap}
.pauza .opcje{grid-column:1/-1}.pauza .opcje h3{margin:0 0 ${U(8)};font-size:${U(19)};color:#ffb55e}
.ekr.pauza .opcje .segm{height:${U(44)};padding:0 ${U(34)};font-size:${U(20)};margin-left:0;clip-path:polygon(${U(44 * K)} 0,100% 0,calc(100% - ${U(44 * K)}) 100%,0 100%);pointer-events:auto;text-shadow:none}
`;
/** [id, nazwa na guziku]. Klik woła `opcja(id)`. */
export const OPCJE = Object.freeze([['uklad', 'Układ interfejsu']]);

export class Pauza {
  /** opcja(id) — gracz wybrał pozycję z opcji. */
  constructor(opcja = null) { this.wl = false; this.sekcja = null; this.opcja = opcja; }
  /** Co klatkę: pokazuje się i znika razem z pauzą. */
  klatka(wl) {
    if (wl === this.wl) return; this.wl = wl;
    if (!this.sekcja) {
      this.sekcja = utworzSekcje('pauza', css);
      this.sekcja.el.innerHTML = `<div class="lista"><div class="tyt">${napis('PAUZA', 'ostry')}</div>${SCIAGA.map(([t, L]) => `<div class="g"><h3>${t}</h3>${L.map(([n, ...id]) => `<b>${id.map(klawiszAkcji).join(' ')}</b><span>${n}</span>`).join('')}</div>`).join('')}<div class="opcje"><h3>Opcje</h3>${OPCJE.map(([id, n]) => `<button type="button" class="segm" tabindex="-1" data-opcja="${id}">${n}</button>`).join('')}</div></div>`;
      this.sekcja.el.addEventListener('click', (e) => { const b = e.target.closest('[data-opcja]'); if (b) this.opcja?.(b.dataset.opcja); });
    }
    this.sekcja.pokaz(wl);
  }
}
