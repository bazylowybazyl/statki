// PANEL KOLEI RINGU — DOM. Treść daje `opisKolei.js`, tu jest tylko rysunek i mysz. Stoi w lewym górnym rogu, żeby nie zasłaniać Bramy i kolejki, i chowa się, gdy platforma rusza.
// Bez ramki i tła okna: litery z obwódką leżą prosto na obrazie, a pod nimi jest tylko przyciemnienie, które znika ku środkowi ekranu. Ustępuje w bok otwartym panelom F2 i P, które stoją w tej
// samej kolumnie. Leży nad nakładką interfejsu (z-index 25), bo znaczniki planet przebijały przez napisy. Przyciski i cele robią to samo co klawisze (`akcja(nazwa, id)`) i nie zabierają fokusu grze.
const STYL = `
#kolej-ringu{position:fixed;left:0;top:max(34px,3.2vh);z-index:31;width:min(400px,94vw);padding:10px 60px 12px 18px;pointer-events:none;box-sizing:border-box;isolation:isolate;color:#c3d0de;font:clamp(14px,1.55vh,20px)/1.4 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums;text-shadow:0 0 3px #000,0 1px 2px #000}
@media (min-height:1300px){#kolej-ringu{width:520px}}
#kolej-ringu::before{content:"";position:absolute;inset:-6px 10px -6px -40px;z-index:-1;background:#04090f;opacity:.7;filter:blur(22px)}
#kolej-ringu[hidden],body.bez-hud #kolej-ringu{display:none}
body:has(>#przelaczniki-panel:not([hidden]))>#kolej-ringu{left:384px}
body:has(>#perf-gry:not([hidden]))>#kolej-ringu{left:calc(24px + clamp(380px,38vh,532px))}
body:has(>#perf-gry:not([hidden])):has(>#przelaczniki-panel:not([hidden]))>#kolej-ringu{left:calc(396px + clamp(380px,38vh,532px))}
#kolej-ringu header{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .7em}
#kolej-ringu header b{font-weight:600;font-size:1.18em;color:#fff}
#kolej-ringu header span{color:#9fe9e2}
#kolej-ringu p{margin:.35em 0 0;color:#eef4f7}
#kolej-ringu p[hidden]{display:none}
#kolej-ringu .cele{margin:.45em 0 0;display:grid;gap:.1em}
#kolej-ringu .cele:empty{display:none}
#kolej-ringu button{pointer-events:auto;cursor:pointer;background:none;border:0;padding:0;font:inherit;text-shadow:inherit;color:#c3d0de;text-align:left}
#kolej-ringu button:hover{color:#fff}
#kolej-ringu .cele button{display:grid;grid-template-columns:1.1em 1fr auto;align-items:baseline}
#kolej-ringu .cele button::before{content:""}
#kolej-ringu .cele button.wybrany{color:#fff;font-weight:600}
#kolej-ringu .cele button.wybrany::before{content:"▸";color:#e8c98a}
#kolej-ringu .zmiana{margin:.1em 0 0 1.1em;font-size:.86em;color:#aebccb}
#kolej-ringu .zmiana[hidden]{display:none}
#kolej-ringu dl{display:grid;grid-template-columns:max-content 1fr;gap:.12em 1em;margin:.45em 0 0}
#kolej-ringu dl:empty{display:none}
#kolej-ringu dt{color:#98a8b6}
#kolej-ringu dd{margin:0;color:#eef4f7}
#kolej-ringu .kropki{display:flex;gap:5px;margin:.5em 0 0;max-width:17em}
#kolej-ringu .kropki[hidden]{display:none}
#kolej-ringu .kropki i{flex:1;height:4px;border-radius:2px;background:#8fb4c9}
#kolej-ringu .kropki i:last-child{background:#e8c98a}
#kolej-ringu footer{display:flex;flex-wrap:wrap;gap:.3em 1.2em;margin:.6em 0 0}
#kolej-ringu footer[hidden]{display:none}
#kolej-ringu footer button{color:#eef4f7}
#kolej-ringu footer button:first-child{font-size:1.18em;font-weight:600;color:#fff}
#kolej-ringu kbd{display:inline-block;min-width:1.05em;text-align:center;margin-right:.45em;padding:0 .35em;border-radius:3px;background:#e8c98a;color:#07111d;font:600 .92em Consolas,monospace;text-shadow:none}`;

/** `akcja(nazwa, id)` — klik: 'zamow' | 'rezygnuj' | 'jedz' albo 'cel' z id celu. Zwraca { ustaw(opis | null), widoczny, el }. */
export function utworzPanelKolei(doc, akcja) {
  const el = doc.createElement('section');
  el.id = 'kolej-ringu'; el.hidden = true; el.setAttribute('aria-label', 'Szybka kolej');
  el.innerHTML = `<style>${STYL}</style><header><b>Szybka kolej</b><span></span></header><div class="cele"></div><div class="zmiana" hidden><kbd></kbd>zmienia cel</div><dl></dl><div class="kropki" aria-hidden="true" hidden></div><p hidden></p><footer></footer>`;
  doc.body.appendChild(el);
  const stan = el.querySelector('header span'), cele = el.querySelector('.cele'), zmiana = el.querySelector('.zmiana'), klawisz = zmiana.querySelector('kbd'), lista = el.querySelector('dl'), kropki = el.querySelector('.kropki'), wskazowka = el.querySelector('p'), stopka = el.querySelector('footer');
  el.addEventListener('pointerdown', (e) => e.preventDefault());      // klawisze zostają w grze
  el.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b) akcja(b.dataset.akcja, b.dataset.cel); });
  let bylo = '';
  const przycisk = (dane) => { const b = doc.createElement('button'); b.type = 'button'; b.tabIndex = -1; Object.assign(b.dataset, dane); return b; };
  return {
    el,
    get widoczny() { return !el.hidden; },
    ustaw(o) {
      const klucz = o ? JSON.stringify(o) : '';
      if (klucz === bylo) return;
      bylo = klucz; el.hidden = !o;
      if (!o) return;
      stan.textContent = o.stan;
      const kc = o.cele.map((c) => c.id).join();
      if (cele.dataset.klucz !== kc) { cele.dataset.klucz = kc; cele.replaceChildren(...o.cele.map((c) => { const b = przycisk({ akcja: 'cel', cel: c.id }), n = doc.createElement('span'), t = doc.createElement('span'); b.append(n, t); return b; })); }
      o.cele.forEach((c, i) => { const b = cele.children?.[i]; if (!b) return; b.classList.toggle('wybrany', c.wybrany); b.children[0].textContent = c.nazwa; b.children[1].textContent = c.czas; });
      zmiana.hidden = !o.zmiana; klawisz.textContent = o.zmiana;
      lista.replaceChildren(...o.wiersze.flatMap(([a, b]) => { const t = doc.createElement('dt'), d = doc.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
      kropki.hidden = !o.kropki;
      if (o.kropki && kropki.childElementCount !== o.kropki + 1) kropki.replaceChildren(...Array.from({ length: o.kropki + 1 }, () => doc.createElement('i')));
      wskazowka.textContent = o.wskazowka; wskazowka.hidden = !o.wskazowka;
      const k = o.przyciski.map((p) => p.akcja).join();
      if (stopka.dataset.klucz !== k) { stopka.dataset.klucz = k; stopka.replaceChildren(...o.przyciski.map((p) => { const b = przycisk({ akcja: p.akcja }), kbd = doc.createElement('kbd'); kbd.textContent = p.klawisz; b.append(kbd, p.tekst); return b; })); }
      stopka.hidden = !o.przyciski.length;
    }
  };
}
