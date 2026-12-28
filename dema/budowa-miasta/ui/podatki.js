// PANEL PODATKÓW (city builder): stawki trzech grup z rozbiciem na poziomy zabudowy, ulgi i opłaty, bilans „teraz / po zmianie /
// po kilku minutach”, prognoza PRZED zatwierdzeniem, historia miesięcy, ostrzeżenia. Sam widok: liczby daje `podatkiBudzetu.js`.
// Zmiany w panelu to PRZYMIARKA — miasto dostaje je dopiero po „Zatwierdź”.
//
// WPIĘCIE: `const panel = utworzPanelPodatkow(korzen, api)` — `korzen` element w `#ui-budowy` (zmienne barw z `pasek.css`),
// `api` = { dane(), prognoza(projekt), zatwierdz(projekt), danina() } (gotowe funkcje `podatkiBudzetu.js`); `panel.otworz(bool)`,
// `panel.odswiez()` co ~500 ms (zamknięty nic nie robi). Suwaki powstają raz, odświeżanie zmienia tylko teksty, więc nie zrywa ciągnięcia.
import { PODATKI } from '../../../src/game/cityBuilder/podatkiLiczby.js';

const cyfry = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const kr = (n) => `${n < 0 ? '−' : ''}${cyfry(n)}`;
const zeZnakiem = (n) => `${Math.round(n) > 0 ? '+' : Math.round(n) < 0 ? '−' : ''}${cyfry(n)}`;
const proc = (v) => `${(Math.round(v * 10) / 10).toString().replace('.', ',')}%`;
/** Średnia ważona liczbą podatników (nikt nie płaci — zwykła). */
const srednia = (t, w = null) => { const n = w ? w.reduce((a, v) => a + v, 0) : 0; return n > 0 ? t.reduce((a, v, i) => a + v * w[i], 0) / n : t.reduce((a, v) => a + v, 0) / t.length; };
const rozne = (t) => t.some((v) => v !== t[0]);
const KTO = { mieszkancy: 'Domy', patrycjusze: 'Rezydencje', handel: 'Sklepy i biura', przemysl: 'Fabryki', roboty: 'Roboty' };
const WIERSZE = [['mieszkancy', 'Mieszkańcy'], ['patrycjusze', 'Patrycjusze'], ['handel', 'Handel i biura'], ['przemysl', 'Przemysł'], ['roboty', 'Podatek od robotów'], ['przelot', 'Opłata za przelot']];
/** Wiersze, które widać tylko, gdy coś w nich jest (grupa śpi, opłata wyłączona). */
const NA_ZADANIE = ['patrycjusze', 'roboty', 'przelot'];
const Z = PODATKI.stawka;

/** Koszty miesiąca z historii (wpis sprzed pola `koszty` — suma tego, co wtedy było). */
const kosztyMiesiaca = (w) => w.koszty ?? w.drogi + w.budowle + (w.kosztRobotow || 0) + (w.dwor || 0) + (w.raty || 0);
/** Element z klasą, tekstem i dziećmi. */
function el(tag, klasa = '', tekst = '', ...dzieci) {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== '') e.textContent = tekst;
  e.append(...dzieci);
  return e;
}
const pisz = (e, t) => { if (e.textContent !== t) e.textContent = t; };

export function utworzPanelPodatkow(korzen, api) {
  let D = null, projekt = null, otwarty = false, widok = 'wykres', wskazany = -1, potwierdzDanine = false, podpisHistorii = '';
  const root = el('section', 'podatki'); root.setAttribute('aria-label', 'Podatki'); root.inert = true; root.setAttribute('aria-hidden', 'true');
  korzen.append(root);
  const naglowek = el('header', 'pd-head'), tytul = el('h3', '', 'Podatki'), miesiac = el('span', 'pd-month'), zamknij = el('button', 'pd-close', '×');
  zamknij.type = 'button'; zamknij.setAttribute('aria-label', 'Zamknij podatki');
  naglowek.append(tytul, miesiac, zamknij);
  const alarmy = el('div', 'pd-alerts'); alarmy.setAttribute('role', 'status');
  const lewa = el('div', 'pd-left'), prawa = el('div', 'pd-right');
  root.append(naglowek, alarmy, el('div', 'pd-cols', '', lewa, prawa));

  // ---------------------------------------------------------------- stawki
  const suwak = (nazwa, Z, zmiana) => {
    const s = el('input', 'pd-range'); s.type = 'range'; s.min = Z.min; s.max = Z.max; s.step = Z.krok; s.zakres = Z; s.setAttribute('aria-label', nazwa);
    s.style.setProperty('--zwykla', `${(100 * (Z.zwykla - Z.min)) / (Z.max - Z.min)}%`);
    s.addEventListener('input', () => zmiana(+s.value));
    return s;
  };
  const ustawSuwak = (s, v, tekst) => { const Z = s.zakres; if (+s.value !== v) s.value = v; s.style.setProperty('--v', `${(100 * (v - Z.min)) / (Z.max - Z.min)}%`); s.setAttribute('aria-valuetext', tekst); };
  const grupy = {};
  lewa.append(el('h4', '', 'Stawki'));
  for (const g of ['mieszkancy', 'patrycjusze', 'handel', 'przemysl', 'roboty']) {
    const Z = g === 'roboty' ? PODATKI.robot : PODATKI.stawka;
    const w = el('div', 'pd-group'), nazwa = el('b'), opis = el('span', 'pd-sub'), ile = el('strong', 'pd-rate'), rozbij = el('button', 'pd-more', 'poziomy'), poziomy = el('div', 'pd-levels');
    rozbij.type = 'button'; rozbij.setAttribute('aria-expanded', 'false'); poziomy.hidden = true;
    // główny suwak przesuwa wszystkie poziomy razem i zachowuje różnice między nimi
    let baza = null;
    const glowny = suwak(`Stawka: ${KTO[g]}`, Z, (v) => {
      baza ??= [...projekt.stawki[g]];
      const d = v - Math.round(srednia(baza, D.grupy.find((q) => q.klucz === g).podatnicy) / Z.krok) * Z.krok;
      projekt.stawki[g] = baza.map((b) => Math.max(Z.min, Math.min(Z.max, rozne(baza) ? b + d : v)));
      zmiana();
    });
    glowny.addEventListener('change', () => { baza = null; });
    const male = [0, 1, 2, 3].map((i) => {
      const s = suwak(`${KTO[g]}, poziom ${i + 1}`, Z, (v) => { projekt.stawki[g][i] = v; zmiana(); }), t = el('b'), n = el('span', 'pd-sub'), r = el('div', 'pd-level', '', el('span', '', `Poziom ${i + 1}`), s, t, n);
      poziomy.append(r);
      return { s, t, n, r };
    });
    rozbij.addEventListener('click', () => { poziomy.hidden = !poziomy.hidden; rozbij.setAttribute('aria-expanded', String(!poziomy.hidden)); });
    w.append(el('div', 'pd-line', '', nazwa, opis, rozbij), el('div', 'pd-line', '', glowny, ile), poziomy);
    lewa.append(w);
    w.hidden = true;
    grupy[g] = { w, nazwa, opis, ile, glowny, male, rozbij, poziomy, Z };
  }
  lewa.append(el('p', 'pd-note', `Kreska na suwaku to zwykła stawka. Niższa przyciąga ludzi i firmy, wyższa zniechęca. Miasto przyzwyczaja się kilka minut.`));

  // ---------------------------------------------------------------- ulgi i opłaty
  lewa.append(el('h4', '', 'Ulgi i opłaty'));
  const decyzje = {};
  for (const d of ['osadnicy', 'bezrobotni', 'zaklady', 'przelot']) {
    const b = el('button', 'pd-dec'), nazwa = el('b'), opis = el('span', 'pd-sub'), skutek = el('span', 'pd-sub pd-effect'), ile = el('strong');
    b.type = 'button';
    b.append(el('i', 'pd-switch'), el('span', 'pd-dec-text', '', nazwa, opis, skutek), ile);
    b.addEventListener('click', () => { projekt.ulgi[d] = !projekt.ulgi[d]; zmiana(); });
    lewa.append(b);
    decyzje[d] = { b, nazwa, opis, skutek, ile };
  }
  const danina = el('button', 'pd-btn'), daninaOpis = el('span', 'pd-sub'); danina.type = 'button';
  danina.addEventListener('click', () => {
    if (!potwierdzDanine) { potwierdzDanine = true; odswiez(); return; }
    potwierdzDanine = false; api.danina(); odswiez();
  });
  danina.addEventListener('blur', () => { if (potwierdzDanine) { potwierdzDanine = false; odswiez(); } });

  lewa.append(el('div', 'pd-levy', '', el('span', 'pd-dec-text', '', el('b', '', 'Danina kryzysowa'), daninaOpis), danina));

  // ---------------------------------------------------------------- bilans i prognoza
  prawa.append(el('h4', '', 'Bilans na miesiąc'));
  const tabela = el('table', 'pd-table'), glowa = el('tr', '', '', el('th')), kol = ['Teraz', 'Od razu', 'Po kilku min'].map((t) => { const h = el('th', '', t); h.scope = 'col'; glowa.append(h); return h; });
  const wiersz = (nazwa, klasa = '') => { const n = el('th', '', nazwa), c = [el('td'), el('td'), el('td')], r = el('tr', klasa, '', n, ...c); n.scope = 'row'; tabela.append(r); return { r, n, c }; };
  tabela.append(glowa);
  const wiersze = Object.fromEntries(WIERSZE.map(([k, n]) => [k, wiersz(n)]));
  const rozrywka = wiersz('Rozrywka');                                         // kasyna, hotele, bilety: podatki ich nie zmieniają
  // wiersze kosztów biorą się z bilansu, więc nowy koszt miasta pojawia się tu sam
  const koszty = new Map(), roznica = wiersz('Różnica', 'pd-total');
  const wierszKosztu = (n) => { let w = koszty.get(n); if (!w) { koszty.set(n, w = wiersz(n, koszty.size ? '' : 'pd-first')); } return w; };
  prawa.append(tabela);
  const skutki = el('div', 'pd-effects'), uwagi = el('div', 'pd-warnings');
  const skutek = (nazwa) => { const v = el('b'), r = el('div', 'pd-effect-row', '', el('span', '', nazwa), v); skutki.append(r); return v; };
  const sZad = skutek('Zadowolenie domów'), sChetni = skutek('Chętni na statek'), sEtaty = skutek('Obsadzone etaty'), sRoboty = skutek('Roboty: podatek minus koszt'), sDwor = skutek('Patrycjusze: podatek minus dwór');
  const zatwierdz = el('button', 'pd-btn pd-main', 'Zatwierdź'), cofnij = el('button', 'pd-btn', 'Przywróć'); zatwierdz.type = cofnij.type = 'button';
  zatwierdz.addEventListener('click', () => { api.zatwierdz(projekt); projekt = null; odswiez(); });
  cofnij.addEventListener('click', () => { projekt = null; odswiez(); });
  prawa.append(skutki, uwagi, el('div', 'pd-actions', '', cofnij, zatwierdz));

  // ---------------------------------------------------------------- historia
  const przelacz = el('button', 'pd-more', 'tabela'); przelacz.type = 'button';
  const historia = el('div', 'pd-history'), odczyt = el('p', 'pd-note pd-readout');
  przelacz.addEventListener('click', () => { widok = widok === 'wykres' ? 'tabela' : 'wykres'; pisz(przelacz, widok === 'wykres' ? 'tabela' : 'wykres'); podpisHistorii = ''; rysujHistorie(); });
  prawa.append(el('div', 'pd-line pd-hist-head', '', el('h4', '', 'Ostatnie miesiące'), przelacz), historia, odczyt);
  function opiszMiesiac() {
    const h = D.historia.slice(-12), w = h[wskazany] || h.at(-1);
    if (!w) { pisz(odczyt, ''); return; }
    const dod = [w.danina > 0 ? `danina ${zeZnakiem(w.danina)}` : '', Math.abs(w.imprezy || 0) >= 1 ? `imprezy ${zeZnakiem(w.imprezy)}` : '', w.bale ? `bal ${zeZnakiem(w.bale)}` : '', w.pozyczki ? `pożyczki ${zeZnakiem(w.pozyczki)}` : '', w.pozary ? `pożary ${zeZnakiem(w.pozary)}` : '', Math.abs(w.budowa) > 2 ? `budowa ${zeZnakiem(-w.budowa)}` : ''].filter(Boolean).join(', ');
    pisz(odczyt, `Miesiąc ${w.nr}: ${zeZnakiem(w.roznica)} kr${dod ? `, ${dod}` : ''}, konto ${kr(w.konto)} kr, mieszkańców ${cyfry(w.ludnosc)}.`);
  }
  function rysujHistorie() {
    const h = D.historia.slice(-12), podpis = `${widok}|${h.map((w) => w.nr).join()}|${h.at(-1)?.konto}`;
    if (podpis === podpisHistorii) return;
    podpisHistorii = podpis; historia.replaceChildren(); wskazany = -1;
    if (!h.length) { historia.append(el('p', 'pd-note', 'Pierwszy miesiąc jeszcze trwa.')); pisz(odczyt, ''); return; }
    if (widok === 'tabela') {
      const t = el('table', 'pd-table pd-hist-table'), g = el('tr'); for (const n of ['Mies.', 'Wpływy', 'Koszty', 'Różnica', 'Konto']) g.append(el('th', '', n));
      t.append(g);
      for (const w of [...h].reverse()) t.append(el('tr', '', '', ...[w.nr, kr(w.roznica + kosztyMiesiaca(w)), kr(kosztyMiesiaca(w)), zeZnakiem(w.roznica), kr(w.konto)].map((v) => el('td', '', String(v)))));
      historia.append(t); pisz(odczyt, ''); return;
    }
    // słupki różnicy miesięcznej: w górę zysk, w dół strata, wspólna linia zera
    const W = 300, H = 74, gora = Math.max(1, ...h.map((w) => w.roznica)), dol = Math.max(0, ...h.map((w) => -w.roznica)), k = (H - 6) / (gora + dol), y0 = 3 + gora * k, krok = W / 12, sz = 16;
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Różnica przychodów i kosztów w ostatnich miesiącach');
    const dodaj = (tag, a) => { const e = document.createElementNS(NS, tag); for (const n in a) e.setAttribute(n, a[n]); svg.append(e); return e; };
    h.forEach((w, i) => {
      const x = i * krok + (krok - sz) / 2, wys = Math.max(1.5, Math.abs(w.roznica) * k), r = Math.min(4, wys), s = w.roznica >= 0 ? -1 : 1;
      const b = dodaj('path', { class: s < 0 ? 'pd-plus' : 'pd-minus', d: `M${x} ${y0}v${s * (wys - r)}q0 ${s * r} ${r} ${s * r}h${sz - 2 * r}q${r} 0 ${r} ${-s * r}v${-s * (wys - r)}z` });
      const pole = dodaj('rect', { class: 'pd-hit', x: i * krok, y: 0, width: krok, height: H, tabindex: 0, 'aria-label': `Miesiąc ${w.nr}: ${zeZnakiem(w.roznica)} kr` });
      const na = () => { wskazany = i; svg.querySelectorAll('.on').forEach((e) => e.classList.remove('on')); b.classList.add('on'); opiszMiesiac(); };
      pole.addEventListener('pointerenter', na); pole.addEventListener('focus', na);
    });
    dodaj('line', { class: 'pd-zero', x1: 0, x2: W, y1: y0, y2: y0 });
    svg.addEventListener('pointerleave', () => { wskazany = -1; svg.querySelectorAll('.on').forEach((e) => e.classList.remove('on')); opiszMiesiac(); });
    historia.append(svg); opiszMiesiac();
  }

  // ---------------------------------------------------------------- odświeżanie
  const inny = () => JSON.stringify(projekt) !== JSON.stringify(D.projekt);
  function zmiana() { odswiezProjekt(); }
  function odswiezProjekt() {
    const q = api.prognoza(projekt), zm = inny();
    root.classList.toggle('pd-changed', zm);
    for (const g of D.grupy) {
      const e = grupy[g.klucz], s = projekt.stawki[g.klucz], sr = srednia(s, g.podatnicy), tekst = g.kredyty ? `${cyfry(sr)} kr` : proc(sr);
      ustawSuwak(e.glowny, Math.round(sr / e.Z.krok) * e.Z.krok, tekst);
      pisz(e.ile, rozne(s) ? `śr. ${tekst}` : tekst);
      if (g.rozbicie) e.male.forEach((m, i) => { ustawSuwak(m.s, s[i], proc(s[i])); pisz(m.t, proc(s[i])); });
    }
    for (const d of D.decyzje) {
      const e = decyzje[d.klucz], wl = projekt.ulgi[d.klucz];
      e.b.setAttribute('aria-pressed', String(wl));
      const v = d.klucz === 'przelot' ? q.odRazu.przychod.przelot : -q.odRazu.przychod.ulgi[d.klucz];
      pisz(e.ile, wl ? `${zeZnakiem(v)} kr` : '');
    }
    const p = [q.teraz, q.odRazu, q.potem];
    for (const [k] of WIERSZE) { p.forEach((x, i) => pisz(wiersze[k].c[i], kr(x.przychod[k]))); }
    rozrywka.r.hidden = !q.rozrywka; rozrywka.c.forEach((c) => pisz(c, kr(q.rozrywka)));
    for (const k of NA_ZADANIE) wiersze[k].r.hidden = !p.some((x) => x.przychod[k]);
    for (const w of koszty.values()) w.r.hidden = true;
    let przed = roznica.r;
    for (const [n, v] of [...D.bilans.koszty].reverse()) {                       // od końca, każdy przed poprzednim: kolejność jak w bilansie
      const w = wierszKosztu(n); w.r.hidden = false;
      if (w.r.nextSibling !== przed) tabela.insertBefore(w.r, przed);
      przed = w.r;
      const potem = n === 'Utrzymanie dworu' ? q.dworPotem : n === 'Roboty: bazy i naprawy' ? v + q.naprawyPotem : v;
      w.c.forEach((c, j) => pisz(c, kr(j === 2 ? -potem : -v)));
    }
    for (const w of koszty.values()) w.r.classList.toggle('pd-first', w.r === przed);
    p.forEach((x, i) => { pisz(roznica.c[i], zeZnakiem(x.roznica)); roznica.c[i].classList.toggle('neg', x.roznica < 0); });
    const pary = (a, b) => (!zm || a === b ? `${a ?? '—'}` : `${a ?? '—'} → ${b ?? '—'}`);
    pisz(sZad, pary(q.zadowolenie.teraz, q.zadowolenie.potem));
    pisz(sChetni, `${pary(q.chetni.teraz, q.chetni.potem)} osób`);
    const etaty = D.grupy.filter((g) => ['handel', 'przemysl'].includes(g.klucz)).reduce((s, g) => s + g.podatnicy.reduce((a, v) => a + v, 0), 0);
    // czy roboty i patrycjusze się opłacają: podatek od nich minus to, co kosztują
    for (const [k, e, kosztPotem] of [['roboty', sRoboty, D.roboty.koszt + q.naprawyPotem], ['patrycjusze', sDwor, q.dworPotem]]) {
      const t = `${zeZnakiem(q.teraz.przychod[k] - D[k].koszt)} kr`, p = `${zeZnakiem(q.potem.przychod[k] - kosztPotem)} kr`;
      e.parentElement.hidden = !D[k].koszt && !D[k].wplyw;
      pisz(e, zm && t !== p ? `${t} → ${p}` : t);
    }
    pisz(sEtaty, zm && q.etaty ? `${cyfry(etaty)} → ${cyfry(etaty + q.etaty)}` : cyfry(etaty));
    uwagi.replaceChildren(...(zm ? q.uwagi.map((u) => el('p', '', u)) : []));
    zatwierdz.disabled = cofnij.disabled = !zm;
  }
  function odswiez() {
    if (!otwarty) return;
    const nowe = api.dane();
    if (!nowe) return;
    // przymiarka zostaje, dopóki gracz jej nie zatwierdzi; bez zmian idzie za stanem miasta
    if (!projekt || !D || !inny()) projekt = { stawki: Object.fromEntries(Object.entries(nowe.projekt.stawki).map(([k, v]) => [k, [...v]])), ulgi: { ...nowe.projekt.ulgi } };
    D = nowe;
    pisz(miesiac, `miesiąc ${D.miesiac.nr}, rozliczenie za ${Math.max(0, Math.ceil(D.miesiac.zS - D.miesiac.s))} s`);
    const podpis = D.ostrzezenia.map((o) => o.tekst).join('|');
    if (alarmy.dataset.podpis !== podpis) { alarmy.dataset.podpis = podpis; alarmy.replaceChildren(...D.ostrzezenia.map((o) => el('p', o.waga === 'zle' ? 'pd-bad' : '', o.tekst))); }
    for (const k in grupy) grupy[k].w.hidden = !D.grupy.some((g) => g.klucz === k);
    for (const g of D.grupy) {
      const e = grupy[g.klucz];
      e.rozbij.hidden = !g.rozbicie; if (!g.rozbicie) e.poziomy.hidden = true;
      pisz(e.nazwa, g.nazwa); pisz(e.opis, g.opis);
      e.male.forEach((m, i) => { pisz(m.n, g.podatnicy[i] ? `${cyfry(g.podatnicy[i])} ${g.klucz === 'mieszkancy' ? 'osób' : 'etatów'}` : 'brak'); m.r.classList.toggle('pd-empty', !g.podatnicy[i]); });
    }
    for (const d of D.decyzje) { const e = decyzje[d.klucz]; pisz(e.nazwa, d.nazwa); pisz(e.opis, d.opis); pisz(e.skutek, d.skutek); }
    pisz(danina, potwierdzDanine ? 'Na pewno?' : `+${cyfry(D.danina.kwota)} kr`); danina.disabled = !D.danina.wolno; danina.classList.toggle('pd-sure', potwierdzDanine);
    pisz(daninaOpis, D.danina.za > 0 ? `Następna możliwa za ${Math.ceil(D.danina.za / D.miesiac.zS)} mies.` : 'Pieniądze od razu, ale mieszkańcy będą źli przez kilka miesięcy.');
    odswiezProjekt(); rysujHistorie();
  }
  function otworz(tak = !otwarty) {
    otwarty = !!tak; if (!otwarty) { projekt = null; potwierdzDanine = false; }
    root.classList.toggle('open', otwarty); root.inert = !otwarty; root.setAttribute('aria-hidden', String(!otwarty));
    odswiez();
    return otwarty;
  }
  zamknij.addEventListener('click', () => otworz(false));
  return { element: root, otworz, odswiez, otwarty: () => otwarty };
}
