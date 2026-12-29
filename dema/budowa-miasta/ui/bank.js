// PANEL BANKU (city builder): ocena kolonii, oferty z ratą i tym, co zostanie po ratach, czynne pożyczki i spłata przed czasem. Sam widok:
// liczby daje `src/game/cityBuilder/bankPanel.js`. Wygląd z `podatki.css` (klasa `podatki`) i kilku reguł `bank.css`.
//
// WPIĘCIE: `const panel = utworzPanelBanku(korzen, api)` — `korzen` jak w panelu podatków, `api` = { dane(), wez(klucz) → { ok, powod },
// splac(nr) → { ok, powod } }; `panel.otworz(bool)`, `panel.odswiez()` co ~500 ms (zamknięty nic nie robi). Przycisk otwierający pokaż, gdy
// `api.dane().bank.stan !== 'brak'` albo miasto ma czynną pożyczkę. Wzięcie i spłata pytają drugi raz tym samym przyciskiem.
const cyfry = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const kr = (n) => `${Math.round(n) < 0 ? '−' : ''}${cyfry(n)} kr`;
const zeZnakiem = (n) => `${Math.round(n) > 0 ? '+' : Math.round(n) < 0 ? '−' : ''}${cyfry(n)}`;
const proc = (v) => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')}%`;
const odmiana = (n, a, b, c) => { const d = n % 10, s = n % 100; return `${n} ${n === 1 ? a : d >= 2 && d <= 4 && (s < 12 || s > 14) ? b : c}`; };
const miesiecy = (n) => odmiana(n, 'miesiąc', 'miesiące', 'miesięcy'), miesiacach = (n) => (n === 1 ? 'miesiącu' : 'miesiącach');

function el(tag, klasa = '', tekst = '', ...dzieci) {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== '') e.textContent = tekst;
  e.append(...dzieci);
  return e;
}
const pisz = (e, t) => { if (e.textContent !== t) e.textContent = t; };

export function utworzPanelBanku(korzen, api) {
  let D = null, otwarty = false, pytanie = '', komunikat = '';
  const root = el('section', 'podatki bank'); root.setAttribute('aria-label', 'Bank'); root.inert = true; root.setAttribute('aria-hidden', 'true');
  korzen.append(root);
  const stan = el('span', 'pd-month'), zamknij = el('button', 'pd-close', '×'); zamknij.type = 'button'; zamknij.setAttribute('aria-label', 'Zamknij bank');
  const alarmy = el('div', 'pd-alerts'); alarmy.setAttribute('role', 'status');
  const ocena = el('strong', 'bk-score'), ocenaOpis = el('span', 'pd-sub'), warunki = el('span', 'pd-sub');
  const oferty = el('div', 'bk-offers'), czynne = el('div', 'bk-loans'), tytulCzynnych = el('h4', '', 'Pożyczki miasta');
  root.append(el('header', 'pd-head', '', el('h3', '', 'Bank'), stan, zamknij), alarmy,
    el('div', 'bk-rating', '', ocena, el('div', 'pd-dec-text', '', el('b', '', 'Ocena kolonii'), ocenaOpis, warunki)), el('h4', '', 'Oferty'), oferty, tytulCzynnych, czynne);

  /** Przycisk, który pyta drugi raz; `klucz` — o co pyta. */
  const guzik = (klucz, f) => {
    const b = el('button', 'pd-btn'); b.type = 'button';
    b.addEventListener('click', () => { if (pytanie !== klucz) { pytanie = klucz; komunikat = ''; } else { pytanie = ''; const r = f(); komunikat = r && !r.ok ? r.powod : ''; } odswiez(); });
    b.addEventListener('blur', () => { if (pytanie === klucz) { pytanie = ''; odswiez(); } });
    return b;
  };
  const karty = new Map(), wiersze = new Map();
  function karta(o) {
    let k = karty.get(o.klucz);
    if (!k) {
      k = { nazwa: el('b'), kwota: el('strong', 'bk-amount'), rata: el('span', 'pd-sub'), koszt: el('span', 'pd-sub'), po: el('span', 'bk-after'), uwaga: el('span', 'bk-note'), b: guzik(`wez:${o.klucz}`, () => api.wez(o.klucz)) };
      k.e = el('article', 'bk-offer', '', k.nazwa, k.kwota, k.rata, k.koszt, k.po, k.uwaga, k.b);
      karty.set(o.klucz, k); oferty.append(k.e);
    }
    const P = o.prognoza;
    pisz(k.nazwa, o.nazwa); pisz(k.kwota, kr(o.kwota)); pisz(k.rata, `${o.miesiecy} rat po ${kr(o.rata)}`); pisz(k.koszt, `Odsetki razem ${kr(o.odsetki)} (${proc(o.stopa)} na miesiąc)`);
    pisz(k.po, `Po ratach zostanie Ci ${zeZnakiem(P.poRatach)} kr miesięcznie.`); k.po.classList.toggle('neg', P.poRatach < 0);
    pisz(k.uwaga, !o.wolno ? o.powod : P.zabraknie ? `Przy dzisiejszych wpływach pieniądze skończą się po ${P.zabraknie} ${miesiacach(P.zabraknie)}.` : '');
    k.uwaga.classList.toggle('bk-warn', o.wolno && !!P.zabraknie);
    k.e.classList.toggle('bk-off', !o.wolno);
    k.b.disabled = !o.wolno; pisz(k.b, pytanie === `wez:${o.klucz}` ? 'Na pewno?' : 'Weź pożyczkę'); k.b.classList.toggle('pd-sure', pytanie === `wez:${o.klucz}`);
  }
  function wiersz(p) {
    let w = wiersze.get(p.nr);
    if (!w) { w = { nazwa: el('b'), opis: el('span', 'pd-sub'), b: guzik(`splac:${p.nr}`, () => api.splac(p.nr)) }; w.e = el('div', 'pd-levy', '', el('span', 'pd-dec-text', '', w.nazwa, w.opis), w.b); wiersze.set(p.nr, w); czynne.append(w.e); }
    pisz(w.nazwa, `${p.nazwa}: ${kr(p.kwota)}`);
    pisz(w.opis, `Zostało ${miesiecy(p.zostalo)} po ${kr(p.rata)}.`);
    const pyta = pytanie === `splac:${p.nr}`;
    pisz(w.b, pyta ? 'Na pewno?' : `Spłać teraz ${kr(p.splata)}`); w.b.disabled = !p.stac; w.b.title = p.stac ? 'Oddajesz kapitał i odsetki za ten miesiąc, przyszłe odsetki odpadają' : 'Za mało pieniędzy na koncie'; w.b.classList.toggle('pd-sure', pyta);
  }
  function odswiez() {
    if (!otwarty) return;
    D = api.dane(); if (!D) return;
    pisz(stan, D.raty ? `raty ${kr(D.raty)} na miesiąc, do oddania ${kr(D.dlug)}` : 'miasto nie ma długu');
    const l = [D.bank.stan === 'czynny' ? '' : `${D.bank.powod} Nowych pożyczek nie ma${D.raty ? ', ale raty idą dalej' : ''}.`, komunikat].filter(Boolean), podpis = l.join('|');
    if (alarmy.dataset.podpis !== podpis) { alarmy.dataset.podpis = podpis; alarmy.replaceChildren(...l.map((t) => el('p', '', t))); }
    pisz(ocena, String(D.ocena.ocena));
    pisz(ocenaOpis, `Renoma ${zeZnakiem(D.ocena.renoma)}, spłacanie ${zeZnakiem(D.ocena.splacanie)}. Rośnie z każdą ratą zapłaconą na czas.`);
    pisz(warunki, `Oprocentowanie ${proc(D.stopa)} na miesiąc, dług najwyżej ${kr(D.limit)}.`);
    D.oferty.forEach(karta);
    for (const [nr, w] of wiersze) if (!D.czynne.some((p) => p.nr === nr)) { w.e.remove(); wiersze.delete(nr); }
    D.czynne.forEach(wiersz);
    tytulCzynnych.hidden = !D.czynne.length;
  }
  function otworz(tak = !otwarty) {
    otwarty = !!tak; pytanie = komunikat = '';
    root.classList.toggle('open', otwarty); root.inert = !otwarty; root.setAttribute('aria-hidden', String(!otwarty));
    odswiez();
    return otwarty;
  }
  zamknij.addEventListener('click', () => otworz(false));
  return { element: root, otworz, odswiez, otwarty: () => otwarty };
}
