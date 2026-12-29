// ============================================================
// NOWA GRA — REJESTR PRZEŁĄCZNIKÓW W GRZE (moduł czysty: bez DOM i `window`; magazyn i adres wstrzykuje strona).
//
// Decyzja użytkownika 2026-12-14: „żeby nie dawać flag /? bo to niewygodne, jak już coś dopracowujemy, to przełącznik
// w grze”. Wariant do oceny użytkownika = wpis tutaj + panel w grze (F2, `src/gra/przelaczniki/modul.js`), nie `?x=`.
//
// WPIS: { id, nazwa, krotko?, opis, opcje: [{ wartosc, etykieta }], domyslna, tryb: 'naZywo' | 'przeladuj', przyZmianie?, zAdresu? }
//   naZywo    — zmiana działa od razu: `ustaw` zapisuje wybór i woła słuchaczy (oraz `przyZmianie(wartosc)` wpisu);
//   przeladuj — wartość czyta start gry (przebudowa świata): `ustaw` tylko ZAPISUJE wybór (`wybor`), gra działa dalej
//               z wartością startu (`wartosc`), panel przeładowuje stronę.
//   zAdresu(tekst) → wartość | null — opcjonalnie: odczyt parametru adresu spoza opcji (narzędzia, np. `?orbity=3`).
//   poleZapisu — opcjonalna nazwa pola w magazynie, niezależna od id panelu i parametru adresu.
// WARTOŚĆ: nadpisanie z adresu (`?<id>=<wartość>` — TYLKO narzędzia i testy; wygrywa z zapisem, sam się nie zapisuje)
//   → zapis (jeden klucz magazynu, JSON { id: wartość }) → domyślna. Wartość spoza opcji (zapis, adres) — pomijana.
// Opcje porównuje się po tekście (`String(wartosc)`), wynik ma typ z opcji (adres '5' → liczba 5).
// ============================================================

export const KLUCZ_ZAPISU = 'hullfall.gra.przelaczniki';
const TRYBY = new Set(['naZywo', 'przeladuj']);

/** Magazyn bez wyjątków (localStorage potrafi rzucić: tryb prywatny, pełny dysk, file://). */
function bezpieczny(m) {
  return {
    get(k) { try { return m ? m.getItem(k) : null; } catch { return null; } },
    set(k, v) { try { if (m) m.setItem(k, v); return true; } catch { return false; } }
  };
}

function czytajParametry(adres) {
  const s = String(adres || '').replace(/^[?#]/, '');
  const wynik = new Map();
  if (!s) return wynik;
  for (const para of s.split('&')) {
    if (!para) continue;
    const i = para.indexOf('=');
    const k = i < 0 ? para : para.slice(0, i), v = i < 0 ? '' : para.slice(i + 1);
    try { wynik.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' '))); } catch { /* zepsuty kod % — pomiń */ }
  }
  return wynik;
}

/** Opcja wpisu pasująca do wartości (po tekście) albo null. */
export function opcjaWpisu(wpis, v) {
  if (v === undefined || v === null) return null;
  const s = String(v);
  for (const o of wpis.opcje) if (String(o.wartosc) === s) return o;
  return null;
}

function sprawdzWpis(w) {
  if (!w || typeof w.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]*$/.test(w.id)) throw new Error(`przełącznik: złe id ${w && w.id}`);
  if (!Array.isArray(w.opcje) || w.opcje.length < 2) throw new Error(`przełącznik ${w.id}: potrzeba co najmniej dwóch opcji`);
  if (!TRYBY.has(w.tryb)) throw new Error(`przełącznik ${w.id}: tryb ${w.tryb} (naZywo | przeladuj)`);
  const teksty = new Set(w.opcje.map((o) => String(o.wartosc)));
  if (teksty.size !== w.opcje.length) throw new Error(`przełącznik ${w.id}: powtórzone wartości opcji`);
  if (!opcjaWpisu(w, w.domyslna)) throw new Error(`przełącznik ${w.id}: domyślna ${w.domyslna} spoza opcji`);
}

/**
 * Rejestr: `magazyn` — obiekt z getItem / setItem (strona: `localStorage`; testy: atrapa; null — bez zapisu),
 * `adres` — `location.search` strony (nadpisania narzędzi), `klucz` — klucz zapisu.
 */
export function utworzRejestr({ magazyn = null, adres = '', start = null, klucz = KLUCZ_ZAPISU } = {}) {
  const mag = bezpieczny(magazyn);
  const parametry = czytajParametry(adres);
  let zapis = {};
  {
    const t = mag.get(klucz);
    if (t) { try { const o = JSON.parse(t); if (o && typeof o === 'object' && !Array.isArray(o)) zapis = o; } catch { zapis = {}; } }
  }
  const wpisy = new Map();          // id → { wpis, aktywna, nadpisana }
  const sluchacze = new Set();

  const zapiszWszystko = () => mag.set(klucz, JSON.stringify(zapis));
  const pobierz = (id) => { const r = wpisy.get(id); if (!r) throw new Error(`przełącznik ${id}: nie ma takiego`); return r; };
  /** Wybór z zapisu (wartość opcji) albo domyślna. */
  const zZapisu = (w) => { const o = opcjaWpisu(w, zapis[w.poleZapisu ?? w.id]); return o ? o.wartosc : w.domyslna; };
  const zAdresu = (w) => {
    if (!parametry.has(w.id)) return null;
    const t = parametry.get(w.id);
    if (typeof w.zAdresu === 'function') { const v = w.zAdresu(t); if (v !== null && v !== undefined) return v; }
    const o = opcjaWpisu(w, t);
    return o ? o.wartosc : null;
  };
  const powiadom = (zd) => {
    for (const f of sluchacze) { try { f(zd); } catch { /* słuchacz nie zatrzymuje reszty */ } }
  };

  const R = {
    klucz,
    /** Rejestruje przełącznik i zwraca jego wartość (adres → zapis → domyślna). Ten sam id drugi raz — błąd. */
    dodaj(wpis) {
      sprawdzWpis(wpis);
      if (wpisy.has(wpis.id)) throw new Error(`przełącznik ${wpis.id}: już jest`);
      const w = Object.freeze({ ...wpis, opcje: Object.freeze(wpis.opcje.map((o) => Object.freeze({ ...o }))) });
      const nad = zAdresu(w);
      wpisy.set(w.id, { wpis: w, aktywna: nad ?? opcjaWpisu(w, start?.[w.id])?.wartosc ?? zZapisu(w), nadpisana: nad !== null });
      return wpisy.get(w.id).aktywna;
    },
    ma: (id) => wpisy.has(id),
    /** Wartość, z którą gra DZIAŁA (przeladuj — ta ze startu strony). */
    wartosc: (id) => pobierz(id).aktywna,
    /** Zapisany wybór użytkownika (albo domyślna) — dla `przeladuj` może się różnić od `wartosc` do przeładowania. */
    wybor: (id) => zZapisu(pobierz(id).wpis),
    /** Czy wartość przyszła z parametru adresu (narzędzia). */
    nadpisana: (id) => pobierz(id).nadpisana,
    wpis: (id) => pobierz(id).wpis,
    /**
     * Zmiana wyboru: wartość spoza opcji → false. Zapisuje wybór; `naZywo` — od razu nowa wartość, `przyZmianie`
     * i słuchacze; `przeladuj` — tylko zapis i słuchacze (wartość działa po przeładowaniu). Zwraca true.
     */
    ustaw(id, v) {
      const r = pobierz(id), w = r.wpis, o = opcjaWpisu(w, v);
      if (!o) return false;
      zapis[w.poleZapisu ?? id] = o.wartosc;
      zapiszWszystko();
      const poprzednia = r.aktywna;
      if (w.tryb === 'naZywo') {
        r.aktywna = o.wartosc;
        r.nadpisana = false;
        if (typeof w.przyZmianie === 'function' && poprzednia !== o.wartosc) {
          try { w.przyZmianie(o.wartosc, poprzednia); } catch (e) { powiadom({ id, blad: e }); }
        }
      }
      powiadom({ id, wartosc: r.aktywna, wybor: o.wartosc, poprzednia, tryb: w.tryb, przeladuj: w.tryb === 'przeladuj' && o.wartosc !== r.aktywna });
      return true;
    },
    /** Słuchacz zmian `f({ id, wartosc, wybor, poprzednia, tryb, przeladuj })` → funkcja odpinająca. */
    sluchaj(f) { sluchacze.add(f); return () => sluchacze.delete(f); },
    /** Stan przełączników danego panelu — kopie, w kolejności rejestracji. */
    lista(panel = 'F2') {
      const t = [];
      for (const [id, r] of wpisy) {
        const w = r.wpis;
        if ((w.panel ?? 'F2') !== panel) continue;
        t.push({ id, rozwijana: !!w.rozwijana, nazwa: w.nazwa, krotko: w.krotko || '', opis: w.opis || '', tryb: w.tryb, domyslna: w.domyslna, opcje: w.opcje.map((o) => ({ ...o })),
          wartosc: r.aktywna, wybor: zZapisu(w), nadpisana: r.nadpisana });
      }
      return t;
    }
  };
  return R;
}

/**
 * Krótki opis wartości różnych od domyślnej (przycisk panelu, linia HUD): „Skala układu ×5”. Etykieta opcji z polem
 * `krotko` ma pierwszeństwo przed pełną.
 */
export function opisOdchylen(lista) {
  const t = [];
  for (const p of lista) {
    if (String(p.wartosc) === String(p.domyslna)) continue;
    const o = p.opcje.find((q) => String(q.wartosc) === String(p.wartosc));
    t.push(`${p.krotko || p.nazwa} ${o ? (o.krotko || o.etykieta) : p.wartosc}`);
  }
  return t.join(' · ');
}
