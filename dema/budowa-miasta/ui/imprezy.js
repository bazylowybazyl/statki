// PANEL ROZRYWKI (city builder): zakładka „Imprezy” (wydarzenie, termin, bilet, reklama, prognoza przed zapłatą, plan, wyniki) i
// zakładka „Miejsca i goście” (wypoczynek mieszkańców, parki, wesołe miasteczko, kasyna, hotele). Sam widok: liczby daje `rozrywkaPanel.js`.
//
// WPIĘCIE: `const panel = utworzPanelImprez(korzen, api)` — `korzen` element w `#ui-budowy` (zmienne barw z `pasek.css`), `api` = {
// dane(), prognoza(z), przeszkoda(z), zamow(z) → { ok, powod }, odwolaj(nr), cena(kr), limit(tak) }; `panel.otworz(tak, zakladka?)`,
// `panel.odswiez()` co ~500 ms (zamknięty nic nie robi). Elementy powstają raz, odświeżanie zmienia tylko teksty, więc nie zrywa suwaków.

const cyfry = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const kr = (n) => `${Math.round(n) < 0 ? '−' : ''}${cyfry(n)} kr`;
const zeZnakiem = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n) < 100 ? String(Math.abs(Math.round(n * 10) / 10)).replace('.', ',') : cyfry(n)}`;
const minuty = (s) => { const m = Math.ceil(s / 30) / 2; return `${String(m).replace('.', ',')} min`; };
const cena = (v) => (v === 0 ? 'za darmo' : `${String(v).replace('.', ',')} kr`);
const OCENA = { tlumy: 'im-good', dobra: 'im-good', slaba: 'im-mid', przerwana: 'im-bad', odwolana: 'im-mid' };
const zakres2 = (a, b) => (a === b ? cyfry(a) : `${cyfry(a)}–${cyfry(b)}`);

function el(tag, klasa = '', tekst = '', ...dzieci) {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== '') e.textContent = tekst;
  e.append(...dzieci);
  return e;
}
const pisz = (e, t) => { t = String(t); if (e.textContent !== t) e.textContent = t; };
const guzik = (klasa, tekst, f) => { const b = el('button', klasa, tekst); b.type = 'button'; b.addEventListener('click', f); return b; };
/** Podmienia dzieci tylko wtedy, gdy zmienił się podpis (inaczej ginie fokus i wskazanie). */
const podmien = (e, podpis, zrob) => { if (e.dataset.podpis === podpis) return; e.dataset.podpis = podpis; e.replaceChildren(...zrob()); };

export function utworzPanelImprez(korzen, api) {
  let D = null, otwarty = false, zakladka = 'imprezy', komunikat = '';
  const Z = { stadion: null, klucz: null, start: null, bilet: 0, reklama: 0 };
  const root = el('section', 'imprezy'); root.setAttribute('aria-label', 'Rozrywka'); root.inert = true; root.setAttribute('aria-hidden', 'true');
  korzen.append(root);
  const konto = el('span', 'im-month'), karty = {}, strony = {}, tabs = el('div', 'im-tabs'); tabs.setAttribute('role', 'tablist');
  for (const [k, n] of [['imprezy', 'Imprezy'], ['miejsca', 'Miejsca i goście']]) {
    const b = karty[k] = guzik('im-tab', n, () => pokaz(k)); b.setAttribute('role', 'tab');
    strony[k] = el('div', 'im-page'); strony[k].setAttribute('role', 'tabpanel'); tabs.append(b);
  }
  const zamknij = guzik('im-close', '×', () => otworz(false)); zamknij.setAttribute('aria-label', 'Zamknij rozrywkę');
  root.append(el('header', 'im-head', '', el('h3', '', 'Rozrywka'), tabs, konto, zamknij), strony.imprezy, strony.miejsca);

  // ---------------------------------------------------------------- nowa impreza
  const lewa = el('div', 'im-left'), prawa = el('div', 'im-right'), brak = el('p', 'im-empty', 'Zbuduj stadion, żeby urządzać imprezy. Stadion miejski wystarczy na mecze, koncerty i festyny.');
  strony.imprezy.append(brak, el('div', 'im-cols', '', lewa, prawa));
  const stadiony = el('div', 'im-seg'), lista = el('div', 'im-list'), kalendarz = el('div', 'im-cal');
  const suwak = el('input', 'im-range'), cenaTxt = el('strong', 'im-price'), reklama = el('div', 'im-seg');
  suwak.type = 'range'; suwak.min = 0; suwak.setAttribute('aria-label', 'Cena biletu');
  suwak.addEventListener('input', () => { Z.bilet = +suwak.value; prognoza(); });
  lista.setAttribute('role', 'listbox'); lista.setAttribute('aria-label', 'Impreza');
  lewa.append(stadiony, el('h4', '', 'Impreza'), lista, el('h4', '', 'Termin'), kalendarz, el('h4', '', 'Bilet'), el('div', 'im-line', '', suwak, cenaTxt), el('h4', '', 'Reklama'), reklama);

  // ---------------------------------------------------------------- prognoza
  const tytul = el('h4', '', 'Prognoza'), skala = el('div', 'im-scale'), zakres = el('i', 'im-span'), kreska = el('i', 'im-mark'), werdykt = el('p', 'im-verdict'), skladniki = el('div', 'im-parts');
  skala.append(zakres, kreska);
  const wiersz = (nazwa) => { const v = el('b'), r = el('div', 'im-row', '', el('span', '', nazwa), v); return { r, v }; };
  const W = { koszt: wiersz('Organizacja'), wplyw: wiersz('Wpływy'), zysk: wiersz('Zostaje miastu'), radosc: wiersz('Nastrój mieszkańców'), renoma: wiersz('Renoma kolonii') };
  W.zysk.r.classList.add('im-total');
  const uwaga = el('p', 'im-warn'), zamow = guzik('im-btn im-main', 'Zamów', () => { const r = api.zamow({ ...Z }); komunikat = r.ok ? '' : r.powod; if (r.ok) Z.start = null; odswiez(); });
  prawa.append(tytul, werdykt, skala, skladniki, ...Object.values(W).map((w) => w.r), uwaga, el('div', 'im-actions', '', zamow));
  const plan = el('div', 'im-plan'), wyniki = el('div', 'im-results');
  strony.imprezy.append(el('div', 'im-cols im-under', '', el('div', '', '', el('h4', '', 'Zaplanowane'), plan), el('div', '', '', el('h4', '', 'Ostatnie wyniki'), wyniki)));

  function wybierz(klucz) {
    Z.klucz = klucz; const d = D.imprezy.find((q) => q.klucz === klucz);
    Z.bilet = d.bilet; suwak.max = d.bilet * 3; suwak.step = d.bilet > 4 ? 1 : 0.5; suwak.style.setProperty('--zwykla', `${100 / 3}%`);
    Z.start = null; rysujWybor();
  }
  function rysujWybor() {
    const st = D.stadiony.find((s) => s.id === Z.stadion);
    podmien(stadiony, D.stadiony.map((s) => s.id + s.dziala).join() + Z.stadion, () => (D.stadiony.length < 2 ? [] : D.stadiony.map((s, i) => { const b = guzik('', `${s.nazwa}${D.stadiony.filter((q) => q.nazwa === s.nazwa).length > 1 ? ` ${i + 1}` : ''}`, () => { Z.stadion = s.id; Z.start = null; if (D.imprezy.find((q) => q.klucz === Z.klucz).klasa > s.klasa) wybierz('mecz'); rysujWybor(); }); b.setAttribute('aria-pressed', String(s.id === Z.stadion)); return b; })));
    const d = D.imprezy.find((q) => q.klucz === Z.klucz), terminy = D.terminy(Z.stadion, d.klucz), wolne = terminy.filter((t) => !t.zajety);
    if (!wolne.some((t) => t.start === Z.start)) Z.start = (wolne.find((t) => t.wieczor) ?? wolne[0] ?? terminy[0])?.start ?? null;
    podmien(lista, `${Z.klucz}|${st?.klasa}`, () => D.imprezy.map((q) => {
      const da = st && st.klasa >= q.klasa, b = guzik('im-event', '', () => wybierz(q.klucz));
      b.append(el('b', '', q.nazwa), el('span', 'im-sub', da ? `${kr(q.koszt)}, ${q.godziny}` : `potrzebny ${q.potrzebny}`));
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(q.klucz === Z.klucz)); b.disabled = !da;
      return b;
    }));
    kalendarz.title = `Widzowie zaczynają jechać ${minuty(D.etapy.zjazd)} przed startem, potem impreza trwa ${minuty(D.etapy.trwa)}.`;
    podmien(kalendarz, `${Z.start}|${Z.stadion}|${terminy.map((t) => t.start + (t.zajety || '')).join()}`, () => terminy.map((t) => {
      const b = guzik('im-term', '', () => { Z.start = t.start; rysujWybor(); });
      b.append(el('b', '', t.nazwa), el('span', 'im-sub', t.zajety ? 'zajęty' : '')); b.disabled = !!t.zajety; b.setAttribute('aria-pressed', String(t.start === Z.start)); if (t.zajety) b.title = t.zajety;
      return b;
    }));
    terminy.forEach((t, i) => { if (!t.zajety) pisz(kalendarz.children[i].lastChild, `za ${minuty(t.za)}`); });
    podmien(reklama, `${Z.klucz}|${Z.reklama}`, () => D.reklama.map((n, i) => { const k = D.kosztReklamy(Z.klucz, i), b = guzik('', '', () => { Z.reklama = i; rysujWybor(); }); b.append(el('b', '', n), el('span', 'im-sub', k ? `+${kr(k)}` : '0 kr')); b.setAttribute('aria-pressed', String(i === Z.reklama)); return b; }));
    prognoza();
  }
  function prognoza() {
    if (+suwak.value !== Z.bilet) suwak.value = Z.bilet;
    suwak.style.setProperty('--v', `${(100 * Z.bilet) / (+suwak.max || 1)}%`); suwak.setAttribute('aria-valuetext', cena(Z.bilet)); pisz(cenaTxt, cena(Z.bilet));
    const q = Z.stadion ? api.prognoza({ ...Z }) : null, d = D.imprezy.find((e) => e.klucz === Z.klucz);
    prawa.classList.toggle('im-off', !q);
    if (!q) return;
    pisz(tytul, `Prognoza: ${d.nazwa}`);
    zakres.style.left = `${100 * q.od.frekwencja}%`; zakres.style.width = `${Math.max(1, 100 * (q.do.frekwencja - q.od.frekwencja))}%`; kreska.style.left = `${100 * q.frekwencja}%`;
    pisz(werdykt, `Przyjdzie ${zakres2(q.od.widzow, q.do.widzow)} widzów, miejsc jest ${cyfry(q.miejsc)}.`);
    if (!skladniki.children.length) for (const s of q.czynniki) { const pasek = el('i'), opis = el('span', 'im-sub'); const r = el('div', 'im-part', '', el('b', '', s.nazwa), el('span', 'im-bar', '', pasek), opis); r.q = { pasek, opis }; skladniki.append(r); }
    q.czynniki.forEach((s, i) => { const e = skladniki.children[i]; e.q.pasek.style.width = `${Math.round(100 * s.czesc)}%`; e.classList.toggle('im-weak', s.czesc < 0.75); pisz(e.q.opis, s.opis); });
    pisz(W.koszt.v, kr(-q.koszt));
    pisz(W.wplyw.v, `${zakres2(q.od.wplyw, q.do.wplyw)} kr`);
    pisz(W.zysk.v, `${zeZnakiem(q.zysk)} kr`); W.zysk.v.classList.toggle('im-neg', q.zysk < 0);
    pisz(W.radosc.v, `${zeZnakiem(q.radosc)} pkt na parę minut`); pisz(W.renoma.v, `${zeZnakiem(q.renoma)} pkt`);
    const przeszkoda = api.przeszkoda({ ...Z }), tekst = komunikat || przeszkoda || (q.bezPradu ? `Uwaga na prąd: stadion weźmie ${String(q.prad / 1000).replace('.', ',')} MW, a miasto ma za mały zapas. Po ${q.przerwa} s bez prądu albo wody impreza przepada.` : '');
    pisz(uwaga, tekst); uwaga.hidden = !tekst; zamow.disabled = !!przeszkoda; pisz(zamow, `Zamów za ${kr(q.koszt)}`);
    komunikat = '';
  }

  // ---------------------------------------------------------------- miejsca i goście
  const blok = (nazwa) => { const stan = el('strong'), opis = el('p', 'im-note'), e = el('div', 'im-block', '', el('div', 'im-line', '', el('b', '', nazwa), stan), opis); return { e, stan, opis }; };
  const M = { wypoczynek: blok('Wypoczynek mieszkańców'), parki: blok('Parki'), miasteczko: blok('Wesołe miasteczko'), kasyna: blok('Kasyna'), hotele: blok('Hotele'), goscie: blok('Goście w mieście') };
  const pasekW = el('i'), skalaW = el('div', 'im-need', '', pasekW); M.wypoczynek.e.append(skalaW);
  const cenaW = el('input', 'im-range'), cenaWTxt = el('strong', 'im-price'); cenaW.type = 'range'; cenaW.min = 0; cenaW.step = 0.5; cenaW.setAttribute('aria-label', 'Bilet do wesołego miasteczka');
  cenaW.addEventListener('input', () => { api.cena(+cenaW.value); pisz(cenaWTxt, cena(+cenaW.value)); cenaW.style.setProperty('--v', `${(100 * +cenaW.value) / +cenaW.max}%`); });
  const wierszCeny = el('div', 'im-line', '', el('span', '', 'Bilet'), cenaW, cenaWTxt); M.miasteczko.e.append(wierszCeny);
  const kasyna = el('div', 'im-casinos'); M.kasyna.e.append(kasyna);
  const limit = guzik('im-dec', '', () => { api.limit(!D.miejsca.kasyna.limit); odswiez(); });
  limit.append(el('i', 'im-switch'), el('span', '', '', el('b', '', 'Limit stawek'), el('span', 'im-sub', 'Mniejsze wpływy, ale dużo mniej długów i przestępstw.'))); M.kasyna.e.append(limit);
  strony.miejsca.append(el('div', 'im-cols', '', el('div', '', '', M.wypoczynek.e, M.parki.e, M.miasteczko.e), el('div', '', '', M.kasyna.e, M.hotele.e, M.goscie.e)));
  const naMiesiac = (n) => `${zeZnakiem(n)} kr na miesiąc`, znak = (e, n) => e.classList.toggle('im-neg', n < 0);
  function rysujMiejsca() {
    const w = D.wypoczynek, m = D.miejsca;
    pisz(M.wypoczynek.stan, w.potrzebny ? `${w.procent}%` : 'jeszcze niepotrzebny'); pasekW.style.width = `${w.procent}%`; skalaW.hidden = !w.potrzebny; skalaW.classList.toggle('im-weak', w.procent < 60);
    pisz(M.wypoczynek.opis, !w.potrzebny ? 'Mała kolonia ma dość zajęć. Od około tysiąca mieszkańców ludzie zaczną szukać parków i rozrywki.' : `${w.bezParku > 5 ? `Bez parku w zasięgu spaceru mieszka ${w.bezParku}% ludzi. ` : 'Prawie każdy ma park w zasięgu spaceru. '}${w.chetni < 100 ? `Z powodu nudy przylatuje tylko ${w.chetni}% chętnych.` : 'Nuda nikogo nie zniechęca do przylotu.'}`);
    pisz(M.parki.stan, m.parki.ile || 'brak'); pisz(M.parki.opis, m.parki.ile ? `Korzysta ${cyfry(m.parki.mieszkancow)} mieszkańców, bez tłoku zmieści się ${cyfry(m.parki.miejsc)}. Większy park sięga dalej, a różne wielkości dają więcej niż same skwery.` : 'Park działa na domy w zasięgu spaceru.');
    pisz(M.miasteczko.stan, m.miasteczko.ile ? naMiesiac(m.miasteczko.kr) : 'brak'); wierszCeny.hidden = !m.miasteczko.ile;
    pisz(M.miasteczko.opis, m.miasteczko.ile ? `${cyfry(m.miasteczko.gosci)} gości na miesiąc.` : 'Przyjeżdża całe miasto. Hałas przeszkadza tylko najbliższym domom.');
    if (document.activeElement !== cenaW) { cenaW.max = m.miasteczko.zakres.max; cenaW.value = m.miasteczko.cena; cenaW.style.setProperty('--v', `${(100 * m.miasteczko.cena) / m.miasteczko.zakres.max}%`); cenaW.style.setProperty('--zwykla', `${(100 * m.miasteczko.zakres.zwykla) / m.miasteczko.zakres.max}%`); pisz(cenaWTxt, cena(m.miasteczko.cena)); }
    pisz(M.kasyna.stan, m.kasyna.ile ? naMiesiac(m.kasyna.kr) : 'brak'); limit.hidden = !m.kasyna.ile; limit.setAttribute('aria-pressed', String(m.kasyna.limit));
    pisz(M.kasyna.opis, m.kasyna.ile ? `Zadłużenie mieszkańców ${m.kasyna.dlugi}%, przestępczość ${m.kasyna.przestepczosc}%.` : 'Zarabiają na graczach, ale każde następne dzieli te same pieniądze i dokłada długów. Potrzebują komisariatu w pobliżu.');
    podmien(kasyna, m.kasyna.lista.map((k) => `${k.id}|${k.zysk}|${k.powod}`).join(), () => m.kasyna.lista.map((k) => el('div', 'im-item', '', el('span', '', '', el('b', '', k.nazwa), el('span', 'im-sub', k.powod)), el('strong', k.zysk < 0 ? 'im-neg' : '', `${zeZnakiem(k.zysk)} kr`))));
    pisz(M.hotele.stan, m.hotele.ile ? naMiesiac(m.hotele.kr) : 'brak'); pisz(M.hotele.opis, m.hotele.ile ? `Zajęte łóżka: ${cyfry(m.hotele.goscie + m.hotele.osadnicy)} z ${cyfry(m.hotele.lozek)}.` : 'Bez hotelu goście śpią na statku i wydają mniej. Osadnicy mogą w nim poczekać na dom.');
    znak(M.miasteczko.stan, m.miasteczko.kr); znak(M.kasyna.stan, m.kasyna.kr); znak(M.hotele.stan, m.hotele.kr);
    const n = D.goscie.reduce((a, [, v]) => a + v, 0); pisz(M.goscie.stan, cyfry(n)); pisz(M.goscie.opis, n ? `${D.goscie.map(([k, v]) => `${k}: ${cyfry(v)}`).join(', ')}.` : 'Załogi schodzą na ląd, gdy przyleci statek z osadnikami.');
  }

  // ---------------------------------------------------------------- odświeżanie
  function odswiez() {
    if (!otwarty) return;
    const nowe = api.dane();
    if (!nowe) return;
    D = nowe;
    pisz(konto, `${D.konto === null ? '' : `konto ${kr(D.konto)}, `}jest ${D.godzina}`);
    if (!D.stadiony.some((s) => s.id === Z.stadion)) Z.stadion = D.stadiony[0]?.id ?? null;
    brak.hidden = D.stadiony.length > 0; root.classList.toggle('im-none', !D.stadiony.length);
    if (!Z.klucz) wybierz('mecz'); else rysujWybor();
    podmien(plan, D.plan.map((p) => `${p.nr}${p.trwa}${!!p.stoi}`).join(), () => (D.plan.length ? D.plan.map((p) => {
      const r = el('div', `im-item${p.stoi ? ' im-stop' : ''}`, '', el('span', '', '', el('b', '', p.nazwa), el('span', 'im-sub')));
      if (!p.trwa) { let pewne = false; const b = guzik('im-btn', 'Odwołaj', () => { if (!pewne) { pewne = true; pisz(b, `Oddadzą ${kr(p.zwrot)}. Na pewno?`); return; } api.odwolaj(p.nr); odswiez(); }); b.addEventListener('blur', () => { pewne = false; pisz(b, 'Odwołaj'); }); r.append(b); }
      return r;
    }) : [el('p', 'im-note', 'Nic nie jest zaplanowane.')]));
    D.plan.forEach((p, i) => pisz(plan.children[i].querySelector('.im-sub'), p.stoi ? `stoi: brak ${p.stoi === 'prad' ? 'prądu' : 'wody'}, przepadnie za ${p.przerwaZa} s` : p.kiedy));
    podmien(wyniki, String(D.historia.at(-1)?.nr ?? 0) + D.historia.length, () => (D.historia.length ? D.historia.slice(-5).reverse().map((w) => el('div', 'im-item', '', el('span', '', '', el('b', '', w.nazwa), el('span', `im-tag ${OCENA[w.ocena]}`, w.nazwaOceny), el('span', 'im-sub', `widzów ${cyfry(w.widzow)}, renoma ${zeZnakiem(w.renoma)}${w.powody.length ? `. ${w.ocena === 'przerwana' || w.ocena === 'odwolana' ? 'Powód' : 'Widzów zabrało'}: ${w.powody.join('; ')}.` : ''}`)), el('strong', w.wplyw < w.koszt ? 'im-neg' : '', `${zeZnakiem(w.wplyw - w.koszt)} kr`))) : [el('p', 'im-note', 'Pierwsza impreza dopiero przed miastem.')]));
    rysujMiejsca();
  }
  function pokaz(k) { zakladka = k; for (const q in strony) { strony[q].hidden = q !== k; karty[q].setAttribute('aria-selected', String(q === k)); } }
  function otworz(tak = !otwarty, k = null) {
    otwarty = !!tak; if (k && strony[k]) pokaz(k);
    root.classList.toggle('open', otwarty); root.inert = !otwarty; root.setAttribute('aria-hidden', String(!otwarty));
    odswiez();
    return otwarty;
  }
  pokaz(zakladka);
  return { element: root, otworz, odswiez, otwarty: () => otwarty };
}
