// PANEL KOLEI RINGU — DOM. Treść daje `opisKolei.js`, tu jest tylko rysunek i mysz. Stoi w lewym górnym rogu, żeby nie zasłaniać Bramy i kolejki, i chowa się,
// gdy platforma rusza. Ustępuje w bok otwartym panelom F2 i P, które stoją w tej samej kolumnie. Leży nad nakładką interfejsu (z-index 25), bo znaczniki planet przebijały przez napisy. Przyciski robią to samo co klawisze (`akcja(nazwa)`) i nie zabierają fokusu grze.
const STYL = `
#kolej-ringu{position:fixed;left:14px;top:max(46px,4.3vh);z-index:31;width:min(372px,94vw);pointer-events:none;box-sizing:border-box;
  background:#07111df4;border:1px solid #879eb455;border-radius:7px;color:#b3c2d4;font:13.5px/1.42 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
@media (min-height:1300px){#kolej-ringu{font-size:15.5px;width:430px}}
#kolej-ringu[hidden],body.bez-hud #kolej-ringu{display:none}
body:has(>#przelaczniki-panel:not([hidden]))>#kolej-ringu{left:384px}
body:has(>#perf-gry:not([hidden]))>#kolej-ringu{left:calc(24px + clamp(380px,38vh,532px))}
body:has(>#perf-gry:not([hidden])):has(>#przelaczniki-panel:not([hidden]))>#kolej-ringu{left:calc(396px + clamp(380px,38vh,532px))}
#kolej-ringu header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:8px 14px 6px}
#kolej-ringu header b{font-weight:600;color:#f1f5fe}
#kolej-ringu header span{color:#e8c98a}
#kolej-ringu dl{display:grid;grid-template-columns:max-content 1fr;gap:3px 16px;margin:0;padding:7px 14px 9px;border-top:1px solid #b0c8d826}
#kolej-ringu dt{color:#8b9aa5}
#kolej-ringu dd{margin:0;color:#f1f5fe}
#kolej-ringu .kropki{display:flex;gap:5px;padding:1px 14px 10px}
#kolej-ringu .kropki[hidden]{display:none}
#kolej-ringu .kropki i{flex:1;height:5px;border-radius:2px;background:#8fb4c9}
#kolej-ringu .kropki i:last-child{background:#e8c98a}
#kolej-ringu footer{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 14px;padding:6px 10px 7px 14px;border-top:1px solid #b0c8d826}
#kolej-ringu footer[hidden]{display:none}
#kolej-ringu footer span:empty{display:none}
#kolej-ringu button{pointer-events:auto;cursor:pointer;background:none;border:1px solid transparent;border-radius:4px;padding:2px 5px 3px 3px;margin:0 14px 0 -4px;font:inherit;color:#e3edf8}
#kolej-ringu button:last-child{margin-right:0}
#kolej-ringu button:hover{border-color:#879eb488;color:#fff}
#kolej-ringu kbd{display:inline-block;min-width:1.05em;text-align:center;margin-right:7px;padding:0 5px;border-radius:3px;background:#e8c98a;color:#07111d;font:600 .92em Consolas,monospace}`;

/** `akcja(nazwa)` — klik przycisku: 'zamow' | 'rezygnuj' | 'jedz' | 'kierunek'. Zwraca { ustaw(opis | null), widoczny, el }. */
export function utworzPanelKolei(doc, akcja) {
  const el = doc.createElement('section');
  el.id = 'kolej-ringu'; el.hidden = true; el.setAttribute('aria-label', 'Kolej ringu');
  el.innerHTML = `<style>${STYL}</style><header><b>Kolej ringu</b><span></span></header><dl></dl><div class="kropki" aria-hidden="true" hidden></div><footer><span></span><div></div></footer>`;
  doc.body.appendChild(el);
  const stan = el.querySelector('header span'), lista = el.querySelector('dl'), kropki = el.querySelector('.kropki'), stopka = el.querySelector('footer'), wskazowka = stopka.querySelector('span'), miejsce = stopka.querySelector('div');
  el.addEventListener('pointerdown', (e) => e.preventDefault());      // klawisze zostają w grze
  el.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b) akcja(b.dataset.akcja); });
  let bylo = '';
  return {
    el,
    get widoczny() { return !el.hidden; },
    ustaw(o) {
      const klucz = o ? JSON.stringify(o) : '';
      if (klucz === bylo) return;
      bylo = klucz; el.hidden = !o;
      if (!o) return;
      stan.textContent = o.stan;
      lista.replaceChildren(...o.wiersze.flatMap(([a, b]) => { const t = doc.createElement('dt'), d = doc.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
      kropki.hidden = !o.kropki;
      if (o.kropki && kropki.childElementCount !== o.kropki + 1) kropki.replaceChildren(...Array.from({ length: o.kropki + 1 }, () => doc.createElement('i')));
      wskazowka.textContent = o.wskazowka;
      const k = o.przyciski.map((p) => p.akcja).join();
      if (miejsce.dataset.klucz !== k) {
        miejsce.dataset.klucz = k;
        miejsce.replaceChildren(...o.przyciski.map((p) => { const b = doc.createElement('button'), kbd = doc.createElement('kbd'); b.type = 'button'; b.tabIndex = -1; b.dataset.akcja = p.akcja; kbd.textContent = p.klawisz; b.append(kbd, p.tekst); return b; }));
      }
      stopka.hidden = !o.wskazowka && !o.przyciski.length;
    }
  };
}
