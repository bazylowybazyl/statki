// ============================================================
// NOWA GRA — PANEL PRZEŁĄCZNIKÓW W GRZE (decyzja użytkownika 2026-12-14: „żeby nie dawać flag /? bo to niewygodne,
// jak już coś dopracowujemy, to przełącznik w grze”). Kontrakt haków: `src/gra/moduly.js`; rejestr: `src/gra/przelaczniki.js`
// (`ctx.przelaczniki`); reguła `gra-3d`, § „Przełączniki w grze”.
//
// Panel w DOM w LEWYM DOLNYM rogu, otwierany w górę (lewy górny róg — dziennik kokpitu, prawy górny — cele podróży i karta
// celu, środek dołu — kokpit): przycisk „Przełączniki · F2” (z krótkim opisem wartości innych niż domyślne) i lista: nazwa, opis, przyciski opcji z zaznaczoną bieżącą.
// `naZywo` — klik działa od razu; `przeladuj` — klik zaznacza wybór (można zaznaczyć kilka przełączników), JEDEN pasek
// u dołu panelu „Zastosuj wszystkie (gra się przeładuje)” zapisuje wszystkie zaznaczone i przeładowuje stronę RAZ (bez
// parametrów adresu tych przełączników — wybór użytkownika ma wygrać z nadpisaniem narzędzi; prośba użytkownika
// 2026-12-21: „żebym mógł wybrać kilka rzeczy naraz i przeładować”). Zaznaczenia czekają też przy zamkniętym panelu.
// Panel nie pauzuje gry; mysz nad nim nie trafia do kanwy (strzał, namiar, obrót kamery), przyciski nie biorą fokusu
// (Enter i Spacja zostają grze). Chowa się z `body.bez-hud` (H). Style: blok „PRZEŁĄCZNIKI” w `gra.html`.
// Hak narzędzi `window.__gra.przelaczniki`: lista(), wartosc(id), wybor(id), ustaw(id, v), dodaj(wpis), panel(otworz?),
// stan(), wybierz(id, v) (jak klik opcji w panelu), zastosuj(id?) (jak przycisk — wszystkie zaznaczone, przeładowuje;
// z `id`, którego nie ma wśród zaznaczonych — false), anuluj(id?) (bez `id` — wszystkie).
// ============================================================
import { opisOdchylen, opcjaWpisu } from '../przelaczniki.js';

const TRYB_OPIS = { naZywo: 'od razu', przeladuj: 'po przeładowaniu' };

/**
 * Adres strony bez parametrów `id` (jeden id albo lista — nadpisania narzędzi) — po „Zastosuj” wybór z panelu ma działać.
 * Żadnego z nich nie ma w adresie → null.
 */
export function adresBezParametru(href, id) {
  const u = new URL(href);
  let zmiana = false;
  for (const k of Array.isArray(id) ? id : [id]) if (u.searchParams.has(k)) { u.searchParams.delete(k); zmiana = true; }
  return zmiana ? u.toString() : null;
}

export const modulPrzelacznikow = {
  nazwa: 'przelaczniki',

  start(ctx) {
    this.ctx = ctx;
    this.R = ctx.przelaczniki;
    this.otwarty = false;
    this.oczekujace = new Map();     // id → wybór czekający na „Zastosuj” (tryb przeladuj)
    if (!this.R || typeof document === 'undefined') return;
    this._budujDom(document);
    this.R.sluchaj(() => this._odswiez());
    this._odswiez();
  },

  _budujDom(doc) {
    const przycisk = doc.createElement('button');
    przycisk.id = 'przelaczniki-przycisk';
    przycisk.type = 'button';
    przycisk.tabIndex = -1;
    przycisk.innerHTML = '<span class="ikona">☰</span> Przełączniki <b>F2</b><span class="odchylenia"></span>';
    const panel = doc.createElement('div');
    panel.id = 'przelaczniki-panel';
    panel.hidden = true;
    panel.innerHTML = '<div class="naglowek"><span>PRZEŁĄCZNIKI — warianty do oceny</span><button type="button" class="zamknij" tabindex="-1" title="Zamknij (F2)">✕</button></div>'
      + '<div class="lista"></div>'
      + '<div class="do-przeladowania" hidden><div class="ile"></div><div class="zastosuj">'
      + '<button type="button" tabindex="-1" class="glowny" data-akcja="zastosuj"></button>'
      + '<button type="button" tabindex="-1" data-akcja="anulujWszystkie" title="Zdejmij wszystkie zaznaczenia">Anuluj</button></div></div>'
      + '<div class="stopka">Gra nie stoi, gdy panel jest otwarty. Zaznacz kilka wyborów „po przeładowaniu” — przeładowanie jedno. F2 — zamknij.</div>';
    doc.body.append(przycisk, panel);
    // przyciski nie biorą fokusu (Enter / Spacja zostają grze), mysz nie przechodzi do kanwy (zdarzenia są na panelu)
    const bezFokusu = (e) => e.preventDefault();
    przycisk.addEventListener('mousedown', bezFokusu);
    panel.addEventListener('mousedown', (e) => { if (!e.target.closest('select')) bezFokusu(e); });
    panel.addEventListener('change', (e) => {
      const lista = e.target.closest('select[data-id]');
      if (lista) { lista.blur(); this.wybierz(lista.dataset.id, lista.value); }
    });
    przycisk.addEventListener('click', () => this.przelacz());
    panel.querySelector('.zamknij').addEventListener('click', () => this.przelacz(false));
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-akcja]');
      if (!b) return;
      const id = b.dataset.id, ak = b.dataset.akcja;
      if (ak === 'opcja') this.wybierz(id, b.dataset.wartosc);
      else if (ak === 'zastosuj') this.zastosuj();
      else if (ak === 'anuluj') this.anuluj(id);
      else if (ak === 'anulujWszystkie') this.anuluj();
    });
    const pasek = panel.querySelector('.do-przeladowania');
    this.dom = { przycisk, panel, lista: panel.querySelector('.lista'), odch: przycisk.querySelector('.odchylenia'),
      pasek, pasekIle: pasek.querySelector('.ile'), pasekZastosuj: pasek.querySelector('[data-akcja="zastosuj"]') };
  },

  /** Otwórz / zamknij (bez argumentu — przełącz). */
  przelacz(otworz) {
    this.otwarty = otworz === undefined ? !this.otwarty : !!otworz;
    if (this.dom) { this.dom.panel.hidden = !this.otwarty; this.dom.przycisk.classList.toggle('otwarty', this.otwarty); }
    if (this.otwarty) { this.ctx.hak?.ai?.panel(false); this._odswiez(true); }
    return this.otwarty;
  },

  /** Klik opcji: `naZywo` — od razu; `przeladuj` — wybór czeka na „Zastosuj” (ta sama co bieżąca — bez oczekiwania). */
  wybierz(id, v) {
    const p = this.R.wpis(id), o = opcjaWpisu(p, v);
    if (!o) return false;
    if (p.tryb === 'naZywo') this.R.ustaw(id, o.wartosc);
    else {
      if (String(o.wartosc) === String(this.R.wartosc(id)) && !this.R.nadpisana(id)) this.oczekujace.delete(id);
      else this.oczekujace.set(id, o.wartosc);
      this._odswiez();
      // pasek „Zastosuj” rośnie, wpis dostaje wiersz „czeka” — kliknięty wpis zostaje cały nad paskiem
      this.dom?.lista.querySelector(`.wpis[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    return true;
  },

  /**
   * „Zastosuj wszystkie (gra się przeładuje)”: zapis WSZYSTKICH zaznaczonych wyborów i JEDNO przeładowanie (bez parametrów
   * adresu tych przełączników). `id` spoza zaznaczonych (hak narzędzi) albo brak zaznaczeń → false, bez przeładowania.
   */
  zastosuj(id) {
    if (!this.oczekujace.size || (id !== undefined && id !== null && !this.oczekujace.has(id))) return false;
    const wybory = [...this.oczekujace];
    this.oczekujace.clear();
    for (const [i, v] of wybory) this.R.ustaw(i, v);
    this._przeladuj(wybory.map(([i]) => i));
    return true;
  },

  /** Zdjęcie zaznaczenia jednego przełącznika (bez `id` — wszystkich). */
  anuluj(id) {
    if (id === undefined || id === null) this.oczekujace.clear(); else this.oczekujace.delete(id);
    this._odswiez();
  },

  /** Przeładowanie strony bez parametrów adresu `ids` (testy podmieniają tę metodę). */
  _przeladuj(ids) {
    const bez = adresBezParametru(location.href, ids);
    if (bez) location.replace(bez); else location.reload();
  },

  _odswiez(caly = false) {
    if (!this.dom) return;
    const lista = this.R.lista();
    const n = this.oczekujace.size;
    const odch = opisOdchylen(lista);
    // licznik zaznaczeń przed odchyleniami — przycisk ucina koniec tekstu
    const tekst = (n ? ` · do przeładowania: ${n}` : '') + (odch ? ` · ${odch}` : '');
    if (this.dom.odch.textContent !== tekst) this.dom.odch.textContent = tekst;
    // wspólny pasek „Zastosuj wszystkie” (u dołu panelu, przyklejony przy przewijaniu listy)
    this.dom.pasek.hidden = n === 0;
    if (n) {
      const co = [];
      for (const p of lista) {
        if (!this.oczekujace.has(p.id)) continue;
        const o = opcjaWpisu(p, this.oczekujace.get(p.id));
        co.push(`${p.nazwa} → ${o ? o.etykieta : this.oczekujace.get(p.id)}`);
      }
      this.dom.pasekIle.textContent = `Do przeładowania (${n}): ${co.join(' · ')}`;
      this.dom.pasekZastosuj.textContent = n === 1 ? 'Zastosuj i przeładuj grę' : `Zastosuj ${n} i przeładuj grę`;
    }
    // przewinięcie do wpisu (scrollIntoView, fokus) nie chowa go pod przyklejonym paskiem — inaczej klik w opcję ostatniego
    // wpisu trafia w „Zastosuj” (złapane w scenie `przelaczniki` narzędzia zrzutów)
    const odstep = n && this.otwarty ? `${this.dom.pasek.offsetHeight + 8}px` : '';
    if (this.dom.panel.style.scrollPaddingBottom !== odstep) this.dom.panel.style.scrollPaddingBottom = odstep;
    if (!this.otwarty && !caly) return;
    const L = this.dom.lista;
    L.textContent = '';
    for (const p of lista) {
      const w = document.createElement('div');
      w.className = 'wpis';
      w.dataset.id = p.id;
      const czeka = this.oczekujace.has(p.id) ? this.oczekujace.get(p.id) : null;
      const opcje = p.rozwijana
        ? `<select data-id="${p.id}" aria-label="${p.nazwa}">${p.opcje.map(o =>
          `<option value="${o.wartosc}"${String(o.wartosc) === String(czeka ?? p.wartosc) ? ' selected' : ''}>${o.etykieta}</option>`).join('')}</select>`
        : p.opcje.map((o) => {
        const kl = ['opcja'];
        if (String(o.wartosc) === String(p.wartosc)) kl.push('biezaca');
        if (czeka !== null && String(o.wartosc) === String(czeka)) kl.push('wybrana');
        return `<button type="button" tabindex="-1" class="${kl.join(' ')}" data-akcja="opcja" data-id="${p.id}" data-wartosc="${String(o.wartosc)}">${o.etykieta}</button>`;
      }).join('');
      let dol = '';
      if (czeka !== null) {
        dol = `<div class="czeka">czeka na „Zastosuj” u dołu panelu`
          + `<button type="button" tabindex="-1" data-akcja="anuluj" data-id="${p.id}">Anuluj</button></div>`;
      }
      const uwaga = p.nadpisana ? '<div class="uwaga">Wartość z adresu strony (narzędzia) — „Zastosuj” ją zastąpi.</div>' : '';
      w.innerHTML = `<div class="nazwa">${p.nazwa}<span class="tryb">${TRYB_OPIS[p.tryb] || p.tryb}</span></div>`
        + `<div class="opis">${p.opis}</div><div class="opcje">${opcje}</div>${dol}${uwaga}`;
      L.appendChild(w);
    }
  },

  akcja(id) {
    if (id !== 'przelaczniki.panel') return false;
    this.przelacz();
    return true;
  },

  liniaHud() { return this.R ? opisOdchylen(this.R.lista()) : ''; },

  hak() {
    const m = this, R = this.R;
    return {
      lista: () => R.lista(),
      wartosc: (id) => R.wartosc(id),
      wybor: (id) => R.wybor(id),
      ustaw: (id, v) => R.ustaw(id, v),
      /** Rejestracja z narzędzi (np. przełącznik próbny `naZywo` sceny zrzutów) — panel od razu ją pokazuje. */
      dodaj: (wpis) => { const v = R.dodaj(wpis); m._odswiez(); return v; },
      panel: (otworz) => m.przelacz(otworz),
      wybierz: (id, v) => m.wybierz(id, v),
      zastosuj: (id) => m.zastosuj(id),
      anuluj: (id) => m.anuluj(id),
      stan: () => {
        const el = m.dom?.panel, r = el && !el.hidden ? el.getBoundingClientRect() : null;
        const b = m.dom?.przycisk?.getBoundingClientRect();
        return { otwarty: m.otwarty, oczekujace: Object.fromEntries(m.oczekujace), odchylenia: m.dom?.odch.textContent || '',
          prostokat: r ? { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom } : null,
          przycisk: b ? { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom } : null };
      }
    };
  }
};
