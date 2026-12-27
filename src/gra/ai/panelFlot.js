// Panel poligonu. Lista pochodzi z faktycznie wczytanych szkieletów, uzbrojenie z gniazd.
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { GRUPY } from '../../okrety-szkielet/walka/bronie.js';
import { LIMIT_FLOT } from '../../okrety-szkielet/swiat/floty.js';

const STRONY = ['tn', 'piraci'];
const NAZWY = { tn: 'Moja flota', piraci: 'Wróg' };
const ROZMIARY = [0, 1, 3, 5, 10, 15, 20, 25, 30];
const IKONA = '<svg aria-hidden="true" viewBox="0 0 24 20" fill="currentColor"><path d="M12 0l5 13-5-3-5 3zM5 8l4 12-4-3-5 3zm14 0 5 12-5-3-4 3z"/></svg>';

/** Na poligonie Terra Nova przeciw Złomiarzom. Od piątki dołączają Atlas i Iron Skull. */
export function gotowaFlota(modele, n, strona = 'tn') {
  const lista = [];
  const swoi = strona === 'tn', lider = swoi ? 'atlas' : 'iron-skull';
  if (n >= 5 && modele[lider]) lista.push(lider);
  const eskorta = (swoi ? ['pancernik-tn', 'niszczyciel-tn', 'fregata-tn'] : ['bellator', 'hasta', 'custos']).filter((k) => modele[k]);
  if (!eskorta.length && modele[lider]) eskorta.push(lider);
  for (let i = 0; eskorta.length && lista.length < n; i++) lista.push(eskorta[i % eskorta.length]);
  return lista;
}

/** Skład floty Marsa (przycisk „Flota Marsa” — strona wybrana jawnie, Mars nie ma strony domyślnej). */
export const SKLAD_MARSA = Object.freeze(['supercapital-mars', 'pancernik-mars', 'niszczyciel-mars', 'niszczyciel-mars',
  'fregata-mars', 'fregata-mars', 'fregata-mars']);
export function flotaMarsa(modele) { return SKLAD_MARSA.filter((k) => modele[k]); }

// Rzut z góry z mapy wysokości kadłuba. Jeden odcinek na ciąg pełnych komórek w wierszu, raz na model.
function sylwetka({ W, H, top }) {
  let d = '';
  for (let y = 0; y < H; y++) {
    let a = -1;
    for (let x = 0; x <= W; x++) {
      if (x < W && Number.isFinite(top[y * W + x])) { if (a < 0) a = x; }
      else if (a >= 0) { d += `M${a} ${H - y}h${x - a}`; a = -1; }
    }
  }
  return `<svg aria-hidden="true" viewBox="0 0 ${W} ${H + 1}"><path stroke="currentColor" stroke-width="1.4" d="${d}"/></svg>`;
}

function wiersz(k, d) {
  const wieze = wiezeModelu(d);
  const model = MODELE_SZKIELETU[k];
  const opis = wieze.every((w) => w.grupa === GRUPY.OBRONA) ? 'Tylko obrona punktowa' : model.klasa + (model.zlomiarze ? ' · Złomiarze' : k.endsWith('-tn') ? ' · Terra Nova' : '');
  const kolumna = (s) => {
    const nazwa = `${d.nazwa} · ${NAZWY[s]}`;
    return `<div class="${s}" data-strona="${s}">
      <button class="jeden" data-jeden aria-label="Przywołaj ${nazwa}">+ 1</button>
      <div class="liczba">
        <button data-zmien="-1" aria-label="Zmniejsz liczbę · ${nazwa}">−</button>
        <output></output>
        <button data-zmien="1" aria-label="Zwiększ liczbę · ${nazwa}">+</button>
      </div>
    </div>`;
  };
  return `<div class="rzad" data-model="${k}">
    <div class="model">${sylwetka(d.mapa)}<div>${d.nazwa}<small>${opis}</small></div></div>
    ${STRONY.map(kolumna).join('')}
  </div>`;
}

export function panelFlot(ctx) {
  const { fiz, F, przelaczniki: R } = ctx;
  const superkapital = R.wartosc('superkapitalBitwy');
  const modele = { ...fiz.modele };
  const klucze = Object.keys(MODELE_SZKIELETU).filter(k => modele[k]);
  const nastawy = R.lista('floty');
  const przycisk = document.createElement('button');
  przycisk.id = 'floty-przycisk';
  przycisk.innerHTML = 'Bitwa testowa <b>[</b>';
  przycisk.title = 'Bitwa testowa: klawisz [';
  przycisk.setAttribute('aria-controls', 'floty-panel');
  przycisk.setAttribute('aria-expanded', 'false');
  const el = document.createElement('section');
  el.id = 'floty-panel';
  el.setAttribute('aria-label', 'Bitwa testowa');
  el.hidden = true;
  el.innerHTML = `
    <header>${IKONA}<strong>Bitwa testowa</strong>
      <button data-perf>Wydajność <kbd>P</kbd></button>
      <button data-zamknij aria-label="Zamknij panel flot" title="Zamknij: [ albo Esc">×</button>
    </header>
    <div class="stan">Na polu <b class="tn"></b><b class="piraci"></b><span></span></div>
    <div class="nastawy-ai">${nastawy.map(p => `<div title="${p.opis}"><span>${p.nazwa}</span>
      ${p.opcje.map(o => `<button data-ai="${p.id}" data-wartosc="${o.wartosc}">${o.etykieta}</button>`).join('')}</div>`).join('')}</div>
    <div class="tryb">
      <button data-tryb="jeden">Dodaj okręt</button>
      <button data-tryb="sklad">Skład flot</button>
    </div>
    <div class="rzad nazwy"><span>Model</span><span class="tn">Moja flota</span><span class="piraci">Wróg</span></div>
    ${klucze.map((k) => wiersz(k, fiz.modele[k])).join('')}
    <div class="rozmiary"><span>Na stronę</span>${ROZMIARY.map((n) => `<button data-ile="${n}">${n}</button>`).join('')}</div>
    <div class="rozmiary mars"><span>Flota Marsa</span><button data-mars="tn">${NAZWY.tn}</button><button data-mars="piraci">${NAZWY.piraci}</button></div>
    <div class="posilki">
      <button class="tn" data-flota="tn"></button>
      <button class="piraci" data-flota="piraci"></button>
    </div>
    <button class="bitwa" data-bitwa></button>
    <div class="info" role="status"></div>
    <footer>Nowa bitwa przywraca twój okręt i zeruje pomiar. Limit wynosi ${LIMIT_FLOT.okrety} okrętów AI łącznie. <span class="brak"></span><button data-reset>Przywróć kukły <kbd>F9</kbd></button></footer>`;
  for (const b of [przycisk, ...el.querySelectorAll('button')]) { b.type = 'button'; b.tabIndex = -1; }
  document.body.append(przycisk, el);
  const szukaj = (s) => el.querySelector(s);
  const info = szukaj('.info'), bitwa = szukaj('[data-bitwa]');
  const swoi = szukaj('.stan .tn'), wrogowie = szukaj('.stan .piraci'), inne = szukaj('.stan span');
  let tryb = 'jeden', rozmiar = 5, czeka = false;
  function dostepneModele() {
    const brak = [];
    for (const k of klucze) {
      if (!MODELE_SZKIELETU[k].naZyczenie) continue;
      const dostepny = k === fiz.kluczGracza || superkapital === 'oba' || superkapital === k;
      szukaj('[data-model="' + k + '"]').hidden = !dostepny;
      if (dostepny) modele[k] = fiz.modele[k];
      else { delete modele[k]; brak.push(MODELE_SZKIELETU[k].nazwa); }
    }
    szukaj('.brak').textContent = brak.length ? 'Superkapitały dostępne po włączeniu w F2 — ' + brak.join(', ') + '. ' : '';
  }
  dostepneModele();
  const floty = { tn: gotowaFlota(modele, rozmiar, 'tn'), piraci: gotowaFlota(modele, rozmiar, 'piraci') };
  F.naZmianeOkretow.push(co => {
    if (co !== 'gracz') return;
    dostepneModele();
    for (const s of STRONY) floty[s] = floty[s].filter(k => modele[k]);
    if (!el.hidden) odswiez();
  });
  const pisz = (pole, t) => { if (pole.textContent !== t) pole.textContent = t; };

  function liczniki() {
    let tn = 0, piraci = 0, reszta = 0;
    for (const ok of fiz.kukly) {
      if (!ok.dzialajacy || !ok.aiStan?.wl) reszta++;
      else if (ok.strona === 'tn') tn++;
      else if (ok.strona === 'piraci') piraci++;
    }
    pisz(swoi, `Swoi ${tn}`); pisz(wrogowie, `Wrogowie ${piraci}`);
    pisz(inne, ctx.S.pauza ? 'Pauza' : reszta ? `Bierne / wraki ${reszta}` : '');
  }

  function odswiez() {
    el.dataset.tryb = tryb;
    for (const b of el.querySelectorAll('[data-ai]')) b.setAttribute('aria-pressed', String(R.wartosc(b.dataset.ai) === b.dataset.wartosc));
    el.setAttribute('aria-busy', String(czeka));
    for (const b of el.querySelectorAll('button[data-tryb]')) b.setAttribute('aria-pressed', String(b.dataset.tryb === tryb));
    for (const b of el.querySelectorAll('[data-ile]')) b.setAttribute('aria-pressed', String(+b.dataset.ile === rozmiar));
    for (const pole of el.querySelectorAll('[data-strona]')) {
      const lista = floty[pole.dataset.strona], model = pole.closest('[data-model]').dataset.model;
      const n = lista.filter((k) => k === model).length;
      pole.querySelector('output').value = n;
      pole.querySelector('[data-zmien="-1"]').disabled = !n;
      pole.querySelector('[data-zmien="1"]').disabled = lista.length >= LIMIT_FLOT.okrety;
      pole.querySelector('[data-jeden]').disabled = czeka;
    }
    const a = floty.tn.length, b = floty.piraci.length;
    for (const s of STRONY) {
      const dodaj = szukaj(`[data-flota="${s}"]`), n = floty[s].length;
      dodaj.textContent = `${s === 'tn' ? 'Dodaj swoich' : 'Dodaj wrogów'}  +${n}`;
      dodaj.disabled = czeka || !n;
    }
    bitwa.textContent = `Nowa bitwa  ·  ${a} na ${b}`;
    bitwa.disabled = czeka || !a || !b;
    liczniki();
  }

  function przelacz(wl = el.hidden) {
    el.hidden = !wl;
    przycisk.setAttribute('aria-expanded', String(wl));
    if (wl) {
      ctx.hak.przelaczniki?.panel(false);
      if (!czeka) info.textContent = 'Posiłki dołączają do walki i usuwają kukły startowe.';
      odswiez();
    }
  }

  async function przywolaj(sklad) {
    if (czeka) return;
    czeka = true;
    info.textContent = 'Rozmieszczanie okrętów…';
    odswiez();
    try {
      const plan = await F.floty(sklad);
      if (!plan || plan.blad) { info.textContent = plan?.blad || 'Nie udało się rozstawić floty.'; return; }
      info.textContent = `Na polu pojawiły się posiłki (${plan.dodaj.length}).`;
      if (plan.odNowa) {
        ctx.hak.perf?.wyczysc();
        przelacz(false);
      }
    } finally { czeka = false; odswiez(); }
  }

  // Jak F2, bez fokusu przycisków (Enter zostaje dla napędu).
  for (const elem of [przycisk, el]) elem.addEventListener('mousedown', (e) => e.preventDefault());
  przycisk.addEventListener('click', () => przelacz());
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset, k = b.closest('[data-model]')?.dataset.model, s = b.closest('[data-strona]')?.dataset.strona;
    if (d.ai) { R.ustaw(d.ai, d.wartosc); odswiez(); return; }
    if ('zamknij' in d) return przelacz(false);
    if ('reset' in d) { przelacz(false); return F.reset(); }
    if ('perf' in d) { ctx.hak.perf?.pokaz(document.getElementById('perf-gry').hidden); return; }
    if ('jeden' in d) return przywolaj({ [s]: [k] });
    if (d.flota) return przywolaj({ [d.flota]: floty[d.flota] });
    if ('bitwa' in d) return przywolaj({ ...floty, odNowa: true });
    if (d.tryb) tryb = d.tryb;
    if (d.ile) {
      rozmiar = +d.ile;
      for (const strona of STRONY) floty[strona] = gotowaFlota(modele, rozmiar, strona);
      tryb = 'sklad';
    }
    if (d.mars) {
      floty[d.mars] = flotaMarsa(modele);
      rozmiar = null;
      tryb = 'sklad';
    }
    if (d.zmien) {
      const l = floty[s];
      if (+d.zmien > 0) l.push(k); else l.splice(l.lastIndexOf(k), 1);
      rozmiar = null;
    }
    odswiez();
  });
  return { przelacz, liczniki, get otwarty() { return !el.hidden; } };
}
