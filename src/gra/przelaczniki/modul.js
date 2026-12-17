// ============================================================
// NOWA GRA — PANEL PRZEŁĄCZNIKÓW W GRZE (decyzja użytkownika 2026-12-14: „żeby nie dawać flag /? bo to niewygodne,
// jak już coś dopracowujemy, to przełącznik w grze”). Kontrakt haków: `src/gra/moduly.js`; rejestr: `src/gra/przelaczniki.js`
// (`ctx.przelaczniki`); reguła `gra-3d`, § „Przełączniki w grze”.
//
// Panel w DOM w LEWYM DOLNYM rogu, otwierany w górę (lewy górny róg — dziennik kokpitu, prawy górny — cele podróży i karta
// celu, środek dołu — kokpit): przycisk „Przełączniki · F2” (z krótkim opisem wartości innych niż domyślne) i lista: nazwa, opis, przyciski opcji z zaznaczoną bieżącą.
// `naZywo` — klik działa od razu; `przeladuj` — klik zaznacza wybór, przycisk „Zastosuj (gra się przeładuje)” zapisuje go
// i przeładowuje stronę (bez parametru adresu tego przełącznika — wybór użytkownika ma wygrać z nadpisaniem narzędzi).
// Panel nie pauzuje gry; mysz nad nim nie trafia do kanwy (strzał, namiar, obrót kamery), przyciski nie biorą fokusu
// (Enter i Spacja zostają grze). Chowa się z `body.bez-hud` (H). Style: blok „PRZEŁĄCZNIKI” w `gra.html`.
// Hak narzędzi `window.__gra.przelaczniki`: lista(), wartosc(id), wybor(id), ustaw(id, v), dodaj(wpis), panel(otworz?),
// stan(), wybierz(id, v) (jak klik opcji w panelu), zastosuj(id) (jak przycisk — przeładowuje).
// ============================================================
import { opisOdchylen, opcjaWpisu } from '../przelaczniki.js';

const TRYB_OPIS = { naZywo: 'od razu', przeladuj: 'po przeładowaniu' };

/** Adres strony bez parametru `id` (nadpisanie narzędzi) — po „Zastosuj” wybór z panelu ma działać. */
export function adresBezParametru(href, id) {
  const u = new URL(href);
  if (!u.searchParams.has(id)) return null;
  u.searchParams.delete(id);
  return u.toString();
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
      + '<div class="lista"></div><div class="stopka">Gra nie stoi, gdy panel jest otwarty. F2 — zamknij.</div>';
    doc.body.append(przycisk, panel);
    // przyciski nie biorą fokusu (Enter / Spacja zostają grze), mysz nie przechodzi do kanwy (zdarzenia są na panelu)
    const bezFokusu = (e) => e.preventDefault();
    przycisk.addEventListener('mousedown', bezFokusu);
    panel.addEventListener('mousedown', bezFokusu);
    przycisk.addEventListener('click', () => this.przelacz());
    panel.querySelector('.zamknij').addEventListener('click', () => this.przelacz(false));
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-akcja]');
      if (!b) return;
      const id = b.dataset.id, ak = b.dataset.akcja;
      if (ak === 'opcja') this.wybierz(id, b.dataset.wartosc);
      else if (ak === 'zastosuj') this.zastosuj(id);
      else if (ak === 'anuluj') { this.oczekujace.delete(id); this._odswiez(); }
    });
    this.dom = { przycisk, panel, lista: panel.querySelector('.lista'), odch: przycisk.querySelector('.odchylenia') };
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
    }
    return true;
  },

  /** „Zastosuj (gra się przeładuje)”: zapis wyboru i przeładowanie (bez parametru adresu tego przełącznika). */
  zastosuj(id) {
    if (!this.oczekujace.has(id)) return false;
    this.R.ustaw(id, this.oczekujace.get(id));
    const bez = adresBezParametru(location.href, id);
    if (bez) location.replace(bez); else location.reload();
    return true;
  },

  _odswiez(caly = false) {
    if (!this.dom) return;
    const lista = this.R.lista();
    const odch = opisOdchylen(lista);
    if (this.dom.odch.textContent !== (odch ? ` · ${odch}` : '')) this.dom.odch.textContent = odch ? ` · ${odch}` : '';
    if (!this.otwarty && !caly) return;
    const L = this.dom.lista;
    L.textContent = '';
    for (const p of lista) {
      const w = document.createElement('div');
      w.className = 'wpis';
      const czeka = this.oczekujace.has(p.id) ? this.oczekujace.get(p.id) : null;
      const opcje = p.opcje.map((o) => {
        const kl = ['opcja'];
        if (String(o.wartosc) === String(p.wartosc)) kl.push('biezaca');
        if (czeka !== null && String(o.wartosc) === String(czeka)) kl.push('wybrana');
        return `<button type="button" tabindex="-1" class="${kl.join(' ')}" data-akcja="opcja" data-id="${p.id}" data-wartosc="${String(o.wartosc)}">${o.etykieta}</button>`;
      }).join('');
      let dol = '';
      if (czeka !== null) {
        dol = `<div class="zastosuj"><button type="button" tabindex="-1" class="glowny" data-akcja="zastosuj" data-id="${p.id}">Zastosuj (gra się przeładuje)</button>`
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
