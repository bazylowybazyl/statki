// PANEL DOKU — DOM. Treść daje `opisDoku.js`, tu jest rysunek i mysz. Stoi w prawej kolumnie na czas postoju (panel celów podróży chowa się, bo
// okręt jest zgaszony), więc okręt i praca przy nim są cały czas widoczne. Przyciski nie zabierają fokusu grze, a poza nimi mysz przechodzi do sceny.
const STYL = `
#dok-okretu{position:fixed;right:14px;top:max(46px,4.3vh);z-index:31;width:min(396px,94vw);max-height:calc(100vh - 92px);display:flex;flex-direction:column;pointer-events:none;box-sizing:border-box;
  background:#07111df4;border:1px solid #879eb455;border-radius:7px;color:#b3c2d4;font:13.5px/1.42 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums}
@media (min-height:1300px){#dok-okretu{font-size:15.5px;width:462px}}
#dok-okretu.zapowiedz{right:auto;left:14px;width:min(330px,94vw)}
#dok-okretu[hidden],body.bez-hud #dok-okretu{display:none}
/* W doku przyrządy lotu, cele i znaczniki planet nic nie mówią, a zasłaniają okręt. Wracają z odlotem. */
body.w-doku #naped-panel,body.w-doku #cockpit-ui-host,body.w-doku #interfejs-nakladka,body.w-doku #mysliwce-panel{display:none}
body.w-doku #gl{cursor:default!important}
#dok-okretu header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:8px 14px 6px}
#dok-okretu header b{font-weight:600;color:#f1f5fe}
#dok-okretu header span{color:#e8c98a}
#dok-okretu dl{display:grid;grid-template-columns:max-content 1fr;gap:3px 16px;margin:0;padding:7px 14px 9px}
#dok-okretu>dl{border-top:1px solid #b0c8d826}
#dok-okretu dl:empty{display:none}
#dok-okretu dt{color:#8b9aa5}
#dok-okretu dd{margin:0;color:#f1f5fe;text-align:right}
#dok-okretu .czesci{overflow:auto;scrollbar-width:thin;scrollbar-color:#879eb455 transparent}
#dok-okretu section{border-top:1px solid #b0c8d826}
#dok-okretu .glowa{pointer-events:auto;cursor:pointer;display:grid;grid-template-columns:1fr auto;width:100%;padding:9px 14px 10px;background:none;border:0;font:inherit;color:inherit;text-align:left}
#dok-okretu .glowa b{font-weight:600;color:#e3edf8}
#dok-okretu .glowa span{color:#b3c2d4}
#dok-okretu .glowa i{grid-column:1/3;height:5px;margin-top:7px;border-radius:2px;background:#8fb4c926;overflow:hidden}
#dok-okretu .glowa i::before{content:"";display:block;height:100%;width:calc(100%*var(--ile));background:#8fb4c9;transition:width .25s linear}
#dok-okretu .praca .glowa i::before{background:#e8c98a}
#dok-okretu .praca .glowa span{color:#e8c98a}
#dok-okretu .glowa:hover b{color:#fff}
#dok-okretu .wnetrze{padding:0 0 11px}
#dok-okretu .wnetrze[hidden]{display:none}
#dok-okretu .uwaga{padding:3px 14px 7px;color:#ffb070}
#dok-okretu .uwaga:empty{display:none}
#dok-okretu .grupy{display:flex;gap:2px;padding:2px 10px 8px}
#dok-okretu .grupy:empty{display:none}
#dok-okretu .grupy button{flex:1 1 auto;padding:4px 6px 5px;border:1px solid transparent;border-radius:4px;background:none;color:#b3c2d4;font:inherit;cursor:pointer;pointer-events:auto;white-space:nowrap}
#dok-okretu .grupy button small{color:#8b9aa5;font-size:.88em;margin-left:5px}
#dok-okretu .grupy .wybrana{background:#8fb4c924;color:#f1f5fe}
#dok-okretu table{width:calc(100% - 20px);margin:0 10px 9px;border-collapse:collapse}
#dok-okretu th{font-weight:400;color:#8b9aa5;text-align:right;padding:2px 6px 5px;white-space:nowrap}
#dok-okretu th:first-child,#dok-okretu td:first-child{text-align:left}
#dok-okretu td{text-align:right;padding:4px 6px 5px;color:#e3edf8;border-top:1px solid #b0c8d817;line-height:1.25}
#dok-okretu td:first-child{width:100%}
#dok-okretu tr[data-bron]{pointer-events:auto;cursor:pointer}
#dok-okretu tr[data-bron]:hover td{background:#8fb4c914}
#dok-okretu tr.wybrana td{background:#8fb4c930;color:#fff}
#dok-okretu tr.na-okrecie td:first-child::after{content:"na okręcie";display:block;color:#e8c98a;font-size:.86em}
#dok-okretu td.lepiej{color:#8fd6a8}#dok-okretu td.gorzej{color:#ff9d86}
#dok-okretu tr.wybrana td.lepiej{color:#a6eabc}#dok-okretu tr.wybrana td.gorzej{color:#ffb19e}
#dok-okretu .dzialania{display:flex;flex-direction:column;gap:6px;padding:0 14px}
#dok-okretu .dzialania button{pointer-events:auto;cursor:pointer;display:flex;justify-content:space-between;gap:12px;padding:7px 11px 8px;border:1px solid #879eb466;border-radius:5px;background:none;color:#e3edf8;font:inherit;text-align:left}
#dok-okretu .dzialania button small{font-size:1em;color:#8b9aa5}
#dok-okretu .dzialania .glowny{background:#e8c98a;border-color:#e8c98a;color:#07111d;font-weight:600}
#dok-okretu .dzialania .glowny small{color:#07111dc9;font-weight:400}
#dok-okretu .dzialania button:hover{border-color:#e3edf8}
#dok-okretu footer{display:flex;justify-content:space-between;align-items:center;gap:4px 14px;padding:6px 10px 7px 14px;border-top:1px solid #b0c8d826}
#dok-okretu footer[hidden]{display:none}
#dok-okretu footer button{pointer-events:auto;cursor:pointer;margin-left:auto;background:none;border:1px solid transparent;border-radius:4px;padding:2px 5px 3px 3px;font:inherit;color:#e3edf8}
#dok-okretu footer button:hover{border-color:#879eb488;color:#fff}
#dok-okretu button:disabled{opacity:.45;cursor:default}
#dok-okretu kbd{display:inline-block;min-width:1.05em;text-align:center;margin-right:7px;padding:0 5px;border-radius:3px;background:#e8c98a;color:#07111d;font:600 .92em Consolas,monospace}`;

const kreska = (v) => (v > 0 ? 'lepiej' : v < 0 ? 'gorzej' : '');
const km = (m) => (m / 1000).toFixed(1).replace('.', ',');

/** `akcja(nazwa, wartosc)` — przyciski (`dok.dok`, `naprawa.…`, `bron.…`, `paliwo.…`) i wybory `czesc`, `grupa`, `bron`. Zwraca { ustaw(opis | null), widoczny, el }. */
export function utworzPanelDoku(doc, akcja) {
  const el = doc.createElement('section'), z = (nazwa, klasa = '', tekst = '') => { const e = doc.createElement(nazwa); if (klasa) e.className = klasa; if (tekst) e.textContent = tekst; return e; };
  el.id = 'dok-okretu'; el.hidden = true; el.setAttribute('aria-label', 'Dok okrętu');
  el.innerHTML = `<style>${STYL}</style><header><b></b><span></span></header><dl></dl><div class="czesci"></div><footer><span></span><div></div></footer>`;
  doc.body.appendChild(el);
  const [tytul, stan] = el.querySelector('header').children, lista = el.querySelector('dl'), czesci = el.querySelector('.czesci'), stopka = el.querySelector('footer'), [wskazowka, miejsce] = stopka.children;
  const pary = (w) => w.flatMap(([a, b]) => [z('dt', '', a), z('dd', '', b)]);
  const guzik = (p) => {
    const b = z('button', p.glowny ? 'glowny' : ''); b.type = 'button'; b.tabIndex = -1; b.disabled = p.wylaczony; b.dataset.akcja = p.akcja;
    if (p.klawisz) b.append(z('kbd', '', p.klawisz));
    b.append(p.tekst); if (p.dopisek) b.append(z('small', '', p.dopisek));
    return b;
  };
  function bronie(B) {
    const t = z('table'), n = z('tr');
    n.append(z('th', '', ''), z('th', '', 'Zasięg km'), z('th', '', 'Siła /s'), z('th', '', 'MW')); t.append(n);
    for (const b of B) {
      const r = z('tr', `${b.wybrana ? 'wybrana ' : ''}${b.naOkrecie ? 'na-okrecie' : ''}`); r.dataset.bron = b.id;
      r.append(z('td', '', b.nazwa), z('td', kreska(b.dZasieg), km(b.zasieg)), z('td', kreska(b.dSila), String(Math.round(b.sila))), z('td', kreska(-b.dMoc), String(Math.round(b.moc))));
      t.append(r);
    }
    return t;
  }
  function czesc(c) {
    const s = z('section', c.praca ? 'praca' : ''), g = z('button', 'glowa'), w = z('div', 'wnetrze'), pasek = z('i');
    g.type = 'button'; g.tabIndex = -1; g.dataset.czesc = c.id; g.setAttribute('aria-expanded', String(!!c.otwarta));
    g.append(z('b', '', c.tytul), z('span', '', c.stan), pasek); w.hidden = !c.otwarta;
    const dl = z('dl'); dl.append(...pary(c.wiersze)); w.append(dl);
    if (c.grupy?.length) { const r = z('div', 'grupy'); for (const q of c.grupy) { const b = z('button', q.wybrana ? 'wybrana' : '', q.tekst); b.type = 'button'; b.tabIndex = -1; b.dataset.grupa = q.id; b.append(z('small', '', String(q.ile))); r.append(b); } w.append(r); }
    if (c.bronie?.length) w.append(bronie(c.bronie));
    w.append(z('div', 'uwaga', c.uwaga));
    const d = z('div', 'dzialania'); d.append(...c.przyciski.map(guzik)); w.append(d);
    s.append(g, w); if (c.pasek === null) pasek.remove();
    return { s, pasek };
  }
  el.addEventListener('pointerdown', (e) => e.preventDefault());      // klawisze zostają w grze
  el.addEventListener('click', (e) => {
    const b = e.target.closest?.('button,tr[data-bron]');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.akcja) akcja(d.akcja); else if (d.czesc) akcja('czesc', d.czesc); else if (d.grupa !== undefined) akcja('grupa', d.grupa); else if (d.bron) akcja('bron', d.bron);
  });
  let bylo = '', paski = [];
  return {
    el,
    get widoczny() { return !el.hidden; },
    /** `pelny` — okręt stoi w doku; wcześniej to krótka zapowiedź po lewej, żeby nie zasłaniała celów podróży. */
    ustaw(o, pelny = true) {
      el.classList.toggle('zapowiedz', !pelny);
      // Pasek idzie co odświeżenie, a reszta tylko po zmianie: przebudowa listy pod kursorem gubiłaby klik.
      const klucz = o ? JSON.stringify(o, (k, v) => (k === 'pasek' ? undefined : v)) : '';
      if (klucz !== bylo) {
        bylo = klucz; el.hidden = !o; paski = [];
        if (o) {
          tytul.textContent = o.tytul; stan.textContent = o.stan;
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
