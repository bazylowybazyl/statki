// PANEL KOLEI RINGU — DOM. Treść daje `opisKolei.js`, tu jest tylko rysunek i mysz. Stoi w lewym górnym rogu pod przyciskami F2 i bitwy testowej (te zajmują 8–34 px od góry), nie sięga pasa walki
// u dołu i chowa się, gdy platforma rusza. Bez ramki i tła: litery z obwódką leżą prosto na obrazie. Ustępuje w bok panelom, które stoją w tej samej kolumnie: F2, wydajność (P), bitwa testowa,
// zapowiedź doku. Leży nad nakładką interfejsu (z-index 25), bo znaczniki planet przebijały przez napisy. Przyciski i cele robią to samo co klawisze (`akcja(nazwa, id)`) i nie zabierają fokusu grze.
import { KLAWISZ, OBWODKA, PISMO, SKALA, U, arkuszBarw, ciecie, napis } from './wyglad.js';

const PERF = 'clamp(380px,38vh,532px)', OTWARTY = (id) => `body:has(>#${id}:not([hidden]))`;
const STYL = `
#kolej-ringu{${SKALA};position:fixed;left:0;top:max(44px,${U(48)});z-index:31;width:${U(460)};padding:0 ${U(20)} 0 ${U(22)};pointer-events:none;box-sizing:border-box;color:#fff4ec;font:600 ${U(18)}/1.32 ${PISMO};font-stretch:75%;font-variant-numeric:tabular-nums;${OBWODKA}}
#kolej-ringu[hidden],body.bez-hud #kolej-ringu{display:none}
body:has(>#dok-okretu.zapowiedz:not([hidden]))>#kolej-ringu{left:max(344px,${U(452)})}
${OTWARTY('przelaczniki-panel')}>#kolej-ringu{left:384px}
${OTWARTY('floty-panel')}>#kolej-ringu{left:474px}
${OTWARTY('perf-gry')}>#kolej-ringu{left:calc(24px + ${PERF})}
${OTWARTY('perf-gry')}:has(>#przelaczniki-panel:not([hidden]))>#kolej-ringu{left:calc(396px + ${PERF})}
${OTWARTY('perf-gry')}:has(>#floty-panel:not([hidden]))>#kolej-ringu{left:calc(486px + ${PERF})}
#kolej-ringu header{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 ${U(14)}}
#kolej-ringu header b{font-size:${U(18)};line-height:1;filter:drop-shadow(0 0 ${U(1.5)} #0a0305) drop-shadow(0 0 ${U(3)} #0a0305)}
#kolej-ringu header span{font-size:${U(20)};color:#ff9a3c}
#kolej-ringu button{pointer-events:auto;cursor:pointer;background:none;border:0;margin:0;padding:0;font:inherit;text-shadow:inherit;color:#fff4ec;text-align:left;transition:color .15s}
#kolej-ringu button:hover{color:#ff9a3c}
#kolej-ringu .cele{display:grid;width:${U(330)};margin-top:${U(8)};font-size:${U(21)}}
#kolej-ringu .cele:empty{display:none}
#kolej-ringu .cele button{display:grid;grid-template-columns:${U(20)} 1fr auto;align-items:center;color:#d9b3a7}
#kolej-ringu .cele button::before{content:"";width:${U(11)};height:${U(14)}}
#kolej-ringu .cele button.wybrany{color:#fff4ec}
#kolej-ringu .cele button.wybrany::before{background:#ff9a3c;clip-path:polygon(0 0,100% 50%,0 100%)}
#kolej-ringu .cele button:hover{color:#ff9a3c}
#kolej-ringu .zmiana{margin:${U(3)} 0 0 ${U(20)};color:#d9b3a7}
#kolej-ringu .zmiana[hidden]{display:none}
#kolej-ringu dl{display:grid;grid-template-columns:max-content 1fr;gap:${U(1)} ${U(16)};margin:${U(8)} 0 0}
#kolej-ringu dl:empty{display:none}
#kolej-ringu dt{color:#d9b3a7}
#kolej-ringu dd{margin:0}
#kolej-ringu .kropki{display:flex;width:${U(330)};margin-top:${U(8)}}
#kolej-ringu .kropki[hidden]{display:none}
#kolej-ringu .kropki i{flex:1;height:${U(9)};margin-right:${U(1)};background:#d9b3a7;${ciecie(9)}}
#kolej-ringu .kropki i:last-child{background:#ff9a3c}
#kolej-ringu p{margin:${U(8)} 0 0;font-size:${U(20)};line-height:1.25}
#kolej-ringu p[hidden]{display:none}
#kolej-ringu footer{display:flex;flex-wrap:wrap;align-items:center;gap:${U(6)} ${U(26)};margin-top:${U(12)}}
#kolej-ringu footer[hidden]{display:none}
#kolej-ringu footer button{font-size:${U(19)};color:#d9b3a7}
#kolej-ringu footer button:first-child{font-size:${U(25)};color:#fff4ec}#kolej-ringu footer button:hover{color:#ff9a3c}
#kolej-ringu kbd{${KLAWISZ(25)}}#kolej-ringu footer button:first-child kbd{${KLAWISZ(34)}}`;

/** `akcja(nazwa, id)` — klik: 'zamow' | 'rezygnuj' | 'jedz' albo 'cel' z id celu. Zwraca { ustaw(opis | null), widoczny, el }. */
export function utworzPanelKolei(doc, akcja) {
  const el = doc.createElement('section');
  el.id = 'kolej-ringu'; el.hidden = true; el.setAttribute('aria-label', 'Szybka kolej');
  el.innerHTML = `<style></style><header><b>${napis('Szybka kolej')}</b><span></span></header><div class="cele"></div><div class="zmiana" hidden><kbd></kbd>zmienia cel</div><dl></dl><div class="kropki" aria-hidden="true" hidden></div><p hidden></p><footer></footer>`;
  doc.body.appendChild(el); const barwy = arkuszBarw(el.querySelector('style'), STYL);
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
      barwy(); stan.textContent = o.stan;
      const kc = o.cele.map((c) => c.id).join();
      if (cele.dataset.klucz !== kc) { cele.dataset.klucz = kc; cele.replaceChildren(...o.cele.map((c) => { const b = przycisk({ akcja: 'cel', cel: c.id }), n = doc.createElement('span'), t = doc.createElement('span'); b.append(n, t); return b; })); }
      o.cele.forEach((c, i) => { const b = cele.children?.[i]; if (!b) return; b.classList.toggle('wybrany', c.wybrany); b.children[0].textContent = c.nazwa; b.children[1].textContent = c.czas; });
      zmiana.hidden = !o.zmiana; klawisz.textContent = o.zmiana;
      lista.replaceChildren(...o.wiersze.flatMap(([a, b]) => { const t = doc.createElement('dt'), d = doc.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
      kropki.hidden = !o.kropki;
      if (o.kropki && kropki.childElementCount !== o.kropki + 1) kropki.replaceChildren(...Array.from({ length: o.kropki + 1 }, () => doc.createElement('i')));
      wskazowka.textContent = o.wskazowka.replace(/ (?=PORT|km |km$|m |Tobą|stąd)/g, '\u00a0'); wskazowka.hidden = !o.wskazowka;
      const k = o.przyciski.map((p) => p.akcja).join();
      if (stopka.dataset.klucz !== k) { stopka.dataset.klucz = k; stopka.replaceChildren(...o.przyciski.map((p) => { const b = przycisk({ akcja: p.akcja }), kbd = doc.createElement('kbd'); kbd.textContent = p.klawisz; b.append(kbd, p.tekst); return b; })); }
      stopka.hidden = !o.przyciski.length;
    }
  };
}
