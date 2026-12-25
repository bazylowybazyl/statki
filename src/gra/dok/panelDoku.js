// PANEL DOKU — DOM. Treść daje `opisDoku.js`, tu jest rysunek i mysz. Stoi w prawej kolumnie na czas postoju,
// więc okręt i praca przy nim są cały czas widoczne. Przyciski nie zabierają fokusu grze, a poza nimi mysz przechodzi do sceny.
// Wygląd wspólny ze zbrojownią (`src/gra/uzbrojenie/ekran.js`), do której panel prowadzi: pismo, skala i barwy z interfejsu, pisane kolorami Marsa.
import { U, ciecie } from '../interfejs/arkusz.js';
import { biezaceBarwy, przebarw } from '../interfejs/barwy.js';
import { napis } from '../interfejs/kroj.js';
import { ustawEkran, utworzEkran } from '../interfejs/rysik.js';

const OBWODKA = `text-shadow:0 0 ${U(3)} #0a0305,0 0 ${U(3)} #0a0305,0 0 ${U(2)} #0a0305,0 0 ${U(9)} #0a0305`;
const STYL = `
#dok-okretu{position:fixed;right:0;top:0;z-index:31;width:${U(464)};max-height:100vh;display:flex;flex-direction:column;pointer-events:none;box-sizing:border-box;padding:${U(32)} ${U(30)} ${U(34)} ${U(44)};
  background:linear-gradient(100deg,rgba(48,9,19,.94),rgba(16,5,9,.95) 70%);clip-path:polygon(${U(36)} 0,100% 0,100% 100%,${U(36)} 100%,0 calc(100% - ${U(120)}),0 ${U(120)});
  color:#fff0e6;font:600 ${U(17)}/1.35 Bahnschrift,"Arial Narrow",sans-serif;font-stretch:75%;font-variant-numeric:tabular-nums}
#dok-okretu.zapowiedz{right:auto;left:0;top:${U(48)};width:${U(452)};padding:${U(14)} ${U(60)} ${U(18)} ${U(22)};clip-path:none;background:linear-gradient(90deg,rgba(16,5,9,.82),rgba(16,5,9,.6) 55%,rgba(16,5,9,0));${OBWODKA}}
#dok-okretu[hidden],body.bez-hud #dok-okretu{display:none}
/* W doku przyrządy lotu, cele i znaczniki planet nic nie mówią, a zasłaniają okręt. Wracają z odlotem. */
body.w-doku #cockpit-ui-host,body.w-doku #interfejs-nakladka{display:none}
body.w-doku #gl{cursor:default!important}
#dok-okretu header{display:flex;justify-content:space-between;align-items:baseline;gap:${U(14)};white-space:nowrap}
#dok-okretu header b{font-size:${U(23)};color:#fff}#dok-okretu.zapowiedz header b{font-size:${U(18)}}
#dok-okretu header span{color:#ffb55e;overflow:hidden;text-overflow:ellipsis}
#dok-okretu dl{display:grid;grid-template-columns:max-content 1fr;gap:${U(3)} ${U(18)};margin:0}
#dok-okretu>dl{margin-top:${U(10)}}
#dok-okretu dl:empty{display:none}
#dok-okretu dt{color:#d3b3a8}
#dok-okretu dd{margin:0;color:#fff;text-align:right}#dok-okretu.zapowiedz dd{text-align:left}
#dok-okretu .czesci{overflow:auto;scrollbar-width:thin;scrollbar-color:#a02239 transparent}
#dok-okretu section{position:relative;margin-top:${U(16)};padding-left:${U(16)}}
#dok-okretu section::before{content:"";position:absolute;left:0;top:${U(3)};bottom:${U(2)};width:${U(4)};background:#5d1a28}#dok-okretu section.otwarta::before,#dok-okretu section.praca::before{background:#ff7d1f}
#dok-okretu button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;pointer-events:auto;text-align:left}
#dok-okretu .glowa{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:0 ${U(12)};width:100%}
#dok-okretu .glowa b{font-weight:600;font-size:${U(21)};color:#fff0e6;transition:color .15s}
#dok-okretu .glowa span{color:#e6cbc0}
#dok-okretu .glowa i{grid-column:1/3;height:${U(8)};margin-top:${U(5)};background:#2a0810;${ciecie(8)}}
#dok-okretu .glowa i::before{content:"";display:block;height:100%;width:calc(100%*var(--ile));background:#f0dcd2;transition:width .25s linear}
#dok-okretu .praca .glowa i::before{background:#ff7d1f}
#dok-okretu .praca .glowa span{color:#ffb55e}
#dok-okretu .glowa:hover b{color:#ffb55e}
#dok-okretu .wnetrze{padding:${U(9)} 0 ${U(4)}}
#dok-okretu .wnetrze[hidden]{display:none}
#dok-okretu .uwaga{padding-top:${U(7)};color:#ffb55e}
#dok-okretu .uwaga:empty{display:none}
#dok-okretu .dzialania{display:flex;flex-direction:column;gap:${U(5)};margin-top:${U(10)}}#dok-okretu .dzialania:empty{display:none}
#dok-okretu .dzialania button{display:flex;justify-content:space-between;align-items:center;gap:${U(12)};height:${U(46)};padding:0 ${U(28)};background:linear-gradient(#5a0f20,#340a14);${ciecie(46)};white-space:nowrap;transition:filter .15s}
#dok-okretu .dzialania button small{font-size:1em;color:#e6cbc0}
#dok-okretu .dzialania .glowny{background:linear-gradient(#ff952f,#ee5c0c);color:#160408}
#dok-okretu .dzialania .glowny small{color:#160408}
#dok-okretu .dzialania button:hover{filter:brightness(1.3)}#dok-okretu .dzialania .glowny:hover{filter:brightness(1.12)}
#dok-okretu footer{display:flex;justify-content:space-between;align-items:center;gap:${U(4)} ${U(14)};margin-top:${U(20)};color:#e6cbc0}#dok-okretu.zapowiedz footer{margin-top:${U(10)}}
#dok-okretu footer[hidden]{display:none}#dok-okretu footer span:empty{display:none}
#dok-okretu footer button{margin-left:auto;font-size:${U(18)};color:#fff0e6;transition:color .15s}#dok-okretu.zapowiedz footer div{margin-right:auto}
#dok-okretu footer button:hover{color:#ffb55e}
#dok-okretu button:disabled{opacity:.45;cursor:default;filter:none!important}
#dok-okretu kbd{display:inline-block;min-width:${U(26)};height:${U(26)};line-height:${U(27)};box-sizing:border-box;text-align:center;padding:0 ${U(9)};margin-right:${U(9)};background:#ff7d1f;color:#160408;font:inherit;line-height:${U(27)};text-shadow:none;${ciecie(26)}}`;

/** `akcja(nazwa, wartosc)` — przyciski (`dok.dok`, `naprawa.…`, `zbrojownia`, `bron.stop`, `paliwo.…`) i rozwinięta `czesc`. Zwraca { ustaw(opis | null), widoczny, el }. */
export function utworzPanelDoku(doc, akcja) {
  const el = doc.createElement('section'), z = (nazwa, klasa = '', tekst = '') => { const e = doc.createElement(nazwa); if (klasa) e.className = klasa; if (tekst) e.textContent = tekst; return e; };
  el.id = 'dok-okretu'; el.hidden = true; el.setAttribute('aria-label', 'Dok okrętu');
  el.innerHTML = `<style></style><header><b></b><span></span></header><dl></dl><div class="czesci"></div><footer><span></span><div></div></footer>`;
  doc.body.appendChild(el);
  // barwy idą za okrętem gracza (interfejs ustala je przy starcie, po tym module), skala za oknem
  const arkusz = el.querySelector('style'), E = utworzEkran(); let barwy = '', okno = '';
  function wyglad() {
    if (barwy !== biezaceBarwy()) { barwy = biezaceBarwy(); arkusz.textContent = przebarw(STYL); }
    const o = `${innerWidth}×${innerHeight}`; if (o !== okno) { okno = o; el.style.setProperty('--u', `${ustawEkran(E, innerWidth, innerHeight).s}px`); }
  }
  const [tytul, stan] = el.querySelector('header').children, lista = el.querySelector('dl'), czesci = el.querySelector('.czesci'), stopka = el.querySelector('footer'), [wskazowka, miejsce] = stopka.children;
  const pary = (w) => w.flatMap(([a, b]) => [z('dt', '', a), z('dd', '', b)]);
  const guzik = (p) => {
    const b = z('button', p.glowny ? 'glowny' : ''); b.type = 'button'; b.tabIndex = -1; b.disabled = p.wylaczony; b.dataset.akcja = p.akcja;
    if (p.klawisz) b.append(z('kbd', '', p.klawisz));
    b.append(p.tekst); if (p.dopisek) b.append(z('small', '', p.dopisek));
    return b;
  };
  function czesc(c) {
    const s = z('section', `${c.praca ? 'praca' : ''}${c.otwarta ? ' otwarta' : ''}`.trim()), g = z('button', 'glowa'), w = z('div', 'wnetrze'), pasek = z('i');
    g.type = 'button'; g.tabIndex = -1; g.dataset.czesc = c.id; g.setAttribute('aria-expanded', String(!!c.otwarta));
    g.append(z('b', '', c.tytul), z('span', '', c.stan), pasek); w.hidden = !c.otwarta;
    const dl = z('dl'); dl.append(...pary(c.wiersze)); w.append(dl);
    w.append(z('div', 'uwaga', c.uwaga));
    const d = z('div', 'dzialania'); d.append(...c.przyciski.map(guzik)); w.append(d);
    s.append(g, w); if (c.pasek === null) pasek.remove();
    return { s, pasek };
  }
  el.addEventListener('pointerdown', (e) => e.preventDefault());      // klawisze zostają w grze
  el.addEventListener('click', (e) => {
    const b = e.target.closest?.('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.akcja) akcja(d.akcja); else if (d.czesc) akcja('czesc', d.czesc);
  });
  let bylo = '', paski = [];
  return {
    el,
    get widoczny() { return !el.hidden; },
    /** `pelny` — okręt stoi w doku; wcześniej to krótka zapowiedź po lewej. */
    ustaw(o, pelny = true) {
      el.classList.toggle('zapowiedz', !pelny); if (o) wyglad();
      // Pasek idzie co odświeżenie, a reszta tylko po zmianie: przebudowa listy pod kursorem gubiłaby klik.
      const klucz = o ? JSON.stringify(o, (k, v) => (k === 'pasek' ? undefined : v)) : '';
      if (klucz !== bylo) {
        bylo = klucz; el.hidden = !o; paski = [];
        if (o) {
          if (tytul.title !== o.tytul) { tytul.title = o.tytul; tytul.innerHTML = napis(o.tytul.toUpperCase()); } stan.textContent = o.stan;
          lista.replaceChildren(...pary(o.wiersze));
          const przew = czesci.scrollTop, C = o.czesci.map(czesc);
          paski = C.map((c) => c.pasek); czesci.replaceChildren(...C.map((c) => c.s)); czesci.scrollTop = przew;
          wskazowka.textContent = o.wskazowka; miejsce.replaceChildren(...o.przyciski.map(guzik)); stopka.hidden = !o.wskazowka && !o.przyciski.length;
        }
      }
      if (o) o.czesci.forEach((c, i) => paski[i]?.style.setProperty('--ile', Math.max(0, Math.min(1, c.pasek || 0)).toFixed(4)));
    }
  };
}
