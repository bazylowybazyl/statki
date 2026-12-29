// PANEL POŻARÓW (city builder): co się pali i kiedy będzie straż, ruiny i odbudowa, ostatnia doba, przełącznik „Pożary”. Sam widok: liczby daje
// `pozaryPanel.js`. Wygląd wspólny z panelem rozrywki (`imprezy.css`), własne tylko paski ognia (`pozary.css`).
//
// WPIĘCIE: `const panel = utworzPanelPozarow(korzen, api)`, `api` = { dane(), ustaw(tak), pokaz({ id, x, y }) — kamera nad budynek }; `panel.otworz(tak)`,
// `panel.odswiez()` co ~500 ms (zamknięty nic nie robi).
const cyfry = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const dawno = (s) => (s < 90 ? 'przed chwilą' : `${Math.round(s / 60)} min temu`);
function el(tag, klasa = '', tekst = '', ...dzieci) {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== '') e.textContent = tekst;
  e.append(...dzieci);
  return e;
}
const pisz = (e, t) => { t = String(t); if (e.textContent !== t) e.textContent = t; };
const guzik = (klasa, f) => { const b = el('button', klasa); b.type = 'button'; b.addEventListener('click', f); return b; };

export function utworzPanelPozarow(korzen, api) {
  let otwarty = false;
  const root = el('section', 'imprezy pozary'); root.setAttribute('aria-label', 'Pożary'); root.inert = true; root.setAttribute('aria-hidden', 'true');
  korzen.append(root);
  const doba = el('span', 'im-month'), zamknij = guzik('im-close', () => otworz(false)); zamknij.textContent = '×'; zamknij.setAttribute('aria-label', 'Zamknij pożary');
  const stan = el('p', 'im-verdict'), pali = el('div', 'po-lista'), ruinyTyt = el('h4', '', 'Po pożarze'), ruiny = el('div', 'po-lista'), histTyt = el('h4', '', 'Ostatnie pożary'), hist = el('div');
  const opisWyl = el('span', 'im-sub'), wylacznik = guzik('im-dec', () => { api.ustaw(!api.dane().wlaczone); odswiez(); });
  wylacznik.append(el('i', 'im-switch'), el('span', '', '', el('b', '', 'Pożary w mieście'), opisWyl));
  root.append(el('header', 'im-head', '', el('h3', '', 'Pożary'), doba, zamknij), stan, pali, ruinyTyt, ruiny, histTyt, hist, wylacznik);

  // wiersze zostają przy swoich pożarach: odświeżanie nie zrywa wskazania ani kliknięcia
  const wiersze = new Map();
  function wiersz(q) {
    let w = wiersze.get(q.nr);
    if (!w) {
      const nazwa = el('b'), opis = el('span', 'im-sub'), pasek = el('i'), procent = el('span', 'im-sub po-ile');
      w = { q, nazwa, opis, pasek, procent, e: guzik('po-wiersz', () => api.pokaz({ id: w.q.id, x: w.q.x, y: w.q.y })) };
      w.e.title = 'Pokaż na mapie'; w.e.append(el('span', '', '', nazwa, opis), el('span', 'po-pasek', '', pasek), procent);
      wiersze.set(q.nr, w);
    }
    w.q = q; pisz(w.nazwa, q.nazwa); pisz(w.opis, q.opis);
    const ogien = q.sila > 0, v = ogien ? q.spalone : q.ruina ? q.postep : 1 - q.spalone;
    w.pasek.style.width = `${Math.round(100 * v)}%`; pisz(w.procent, ogien ? `spłonęło ${Math.round(100 * v)}%` : q.ruina ? `stoi ${Math.round(100 * v)}%` : '');
    w.e.classList.toggle('po-ogien', ogien); w.e.classList.toggle('po-bez', ogien && !q.pomoc);
    return w.e;
  }
  function lista(e, l) { const nowe = l.map(wiersz); if (nowe.length !== e.children.length || nowe.some((w, i) => w !== e.children[i])) e.replaceChildren(...nowe); }

  function odswiez() {
    if (!otwarty) return;
    const D = api.dane();
    lista(pali, D.pali); lista(ruiny, D.ruiny);
    const zywe = new Set([...D.pali, ...D.ruiny].map((q) => q.nr)); for (const nr of wiersze.keys()) if (!zywe.has(nr)) wiersze.delete(nr);
    ruinyTyt.hidden = !D.ruiny.length; histTyt.hidden = !D.historia.length;
    const straz = !D.stacji ? 'Miasto nie ma straży pożarnej.' : D.czynnych < D.stacji ? `Działa ${D.czynnych} z ${D.stacji} straży. Sprawdź prąd, wodę i załogę.` : '';
    pisz(stan, D.pali.length ? (D.pali.length === 1 ? 'Pali się jeden budynek.' : `Palą się budynki: ${D.pali.length}.`) + (straz && ` ${straz}`)
      : !D.wlaczone ? 'Pożary są wyłączone.' : D.za === null ? 'Miasto jest jeszcze za małe na pożary.' : D.za > 0 ? `Pierwsze pożary mogą wybuchnąć za ${Math.max(1, Math.round(D.za / 60))} min. ${straz}` : `Nikt nie zgłasza pożaru. ${straz}`);
    pisz(doba, `ostatnia doba: pożarów ${D.doba.pozarow}, straconych budynków ${D.doba.straconych}, koszt ${cyfry(D.doba.koszt)} kr`);
    const podpis = D.historia.map((h) => `${h.nr}:${Math.round(h.dawno / 60)}`).join();
    if (hist.dataset.podpis !== podpis) {
      hist.dataset.podpis = podpis;
      hist.replaceChildren(...D.historia.map((h) => el('div', 'im-item', '', el('span', '', '', el('b', '', h.nazwa), el('span', `im-tag ${h.stracony ? 'im-bad' : 'im-good'}`, h.stracony ? 'spłonął' : 'uratowany'),
        el('span', 'im-sub', `${dawno(h.dawno)}, ${h.dojazd === null ? 'straż nie dojechała' : `straż po ${h.dojazd} s`}`)), el('strong', '', `${cyfry(h.koszt)} kr`))));
    }
    wylacznik.setAttribute('aria-pressed', D.wlaczone);
    pisz(opisWyl, D.wlaczone ? 'Ogień wybucha najczęściej w fabrykach i elektrowniach, najrzadziej w biurach.' : 'Nic się nie zapali. Straż jeździ tylko do drobnych wezwań.');
  }
  function otworz(tak = !otwarty) { otwarty = tak; root.classList.toggle('open', tak); root.inert = !tak; root.setAttribute('aria-hidden', String(!tak)); odswiez(); }
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); otworz(false); } });
  return { otworz, odswiez, root, get otwarty() { return otwarty; } };
}
