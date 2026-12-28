// ============================================================
// NOWA GRA — UKŁAD INTERFEJSU GRACZA (moduł czysty: bez three, DOM i okna): gdzie stoi i jak duży jest każdy element. Prośba użytkownika
// 2026-12-27: „zrób możliwość resizowania ui w opcjach. Wyświetl po kliknięciu makietę i pozwól graczowi przenosić poszczególne elementy oraz
// zmieniać ich rozmiar”. Makieta: `edytorUkladu.js`, wejście z pauzy.
//
// Element bez wpisu stoi tam, gdzie go zaprojektowano (układ wybrany przez użytkownika 2026-12-25). Wpis trzyma odstęp od najbliższej krawędzi albo
// środka ekranu w jednostkach projektu, więc radar w rogu zostaje w rogu także w innym oknie. Element nigdy nie wychodzi poza ekran.
//
// `miejsca[id]` (obiekty trwałe): prostokąt x0…y1 [px CSS] i układ rysunku x, y, s: punkt projektu (a, b) leży na ekranie w (x + a·s, y + b·s).
// Elementy pasa i hologram celu mają początek projektu w środku dolnej krawędzi ekranu (`pas.js`), panele DOM w lewym górnym rogu.
// ============================================================
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Elementy: nazwa dla gracza i pole w układzie projektu [x0, y0, x1, y1] (pas — w jednostkach pasa, DOM — w px przy skali 1). `lewa` — lewy skraj taśmy broni. */
export const ELEMENTY = Object.freeze({
  radar: { nazwa: 'Radar', pole: () => [-250, -210, 250, 0] },
  bron: { nazwa: 'Broń', pole: (E, lewa) => [lewa - 2, -156, -217, 0] },
  lot: { nazwa: 'Lot', pole: () => [214, -192, 478, -42] },
  okret: { nazwa: 'Mój okręt', pole: () => [482, -198, 950, -46] },
  systemy: { nazwa: 'Systemy', pole: () => [256, -33, 946, 0] },
  komunikaty: { nazwa: 'Komunikaty', pole: () => [-905, -200, -480, -136] },
  // nad okrętem zostaje miejsce na menu części (dwa rzędy kafli)
  cel: { nazwa: 'Namierzony okręt', pole: () => [400, -614, 940, -232] },
  kolej: { nazwa: 'Szybka kolej', dom: '#kolej-ringu', pole: ({ s }) => { const y = Math.max(44, 48 * s); return [0, y, 460 * s, y + 300 * s]; } },
  przyrzady: { nazwa: 'Przyrządy przy planecie', dom: '#lot-planetarny', pole: ({ W, H }) => { const x = ogranicz(0.016 * W, 10, 30), y = H <= 620 ? 6 : ogranicz(0.075 * H, 52, 84); return [x, y, x + Math.min(430, 0.96 * W), y + 262]; } }
});
export const IDY = Object.freeze(Object.keys(ELEMENTY));
/** Rozmiar elementu, całości oraz znaków w świecie i kursora: najmniejszy i największy. */
export const ROZMIAR = Object.freeze({ min: 0.5, max: 2.5 });
export const CALOSC = Object.freeze({ min: 0.6, max: 1.6 });
export const ZNAKI = Object.freeze({ min: 0.6, max: 2 });
const KLUCZ = 'hullfall.gra.ukladInterfejsu', WERSJA = 1;
/** Odcinek ekranu, w którym leży środek elementu → krawędź, od której liczy się odstęp. */
const zaczep = (srodek, bok) => (srodek < bok / 3 ? 0 : srodek > bok * 2 / 3 ? 2 : 1);

export class UkladGracza {
  /** magazyn — `localStorage` albo null (bez zapisu). */
  constructor(magazyn = null) {
    this.magazyn = magazyn; this.calosc = 1; this.znaki = 1;
    /** Wpisy gracza: id → { k, x, y (0 — lewa albo góra, 1 — środek, 2 — prawa albo dół), dx, dy [jednostki projektu] }. */
    this.el = {};
    this.miejsca = Object.fromEntries(IDY.map((id) => [id, { x: 0, y: 0, s: 1, x0: 0, y0: 0, x1: 0, y1: 0, wlasne: false, gora: false, prawo: false }]));
    /** Układ rysunku elementów z projektu, w skali całości, i ten sam w skali 1: przy otwartych wezwaniach karty stoją wokół wieżyczki, więc radar i komunikaty wracają wtedy między nie. */
    this.wspolne = { x: 0, y: 0, s: 1, wlasne: false, gora: false, prawo: false }; this.wezwania = { ...this.wspolne };
    /** Rośnie przy każdej zmianie miejsc. */
    this.wersja = 0; this.E = null; this.lewa = -948;
    try { this.wczytaj(JSON.parse(magazyn?.getItem(KLUCZ) || 'null')); } catch { /* zepsuty zapis: układ zaprojektowany */ }
  }

  /** Czy cokolwiek różni się od układu zaprojektowanego. */
  get zmieniony() { return this.calosc !== 1 || this.znaki !== 1 || Object.keys(this.el).length > 0; }
  /** Największa całość, przy której pas mieści się w oknie. */
  get maksCalosc() { const { W, s } = this.E; return ogranicz(Math.floor(W / (1904 * s) * 20) / 20, 1, CALOSC.max); }
  /** Elementy stoją razem w miejscach z projektu: wtedy mają wspólny cień i wspólną strefę. */
  razem(...idy) { return idy.every((id) => !this.miejsca[id].wlasne); }

  /** Dane do zapisu i cofnięcia zmian. */
  kopia() { return { v: WERSJA, calosc: this.calosc, znaki: this.znaki, el: Object.fromEntries(Object.entries(this.el).map(([id, z]) => [id, { ...z }])) }; }
  /** Dane z zapisu; to, co zepsute albo nieznane, pomija. */
  wczytaj(o) {
    const l = (v, a, b, brak) => (Number.isFinite(v) ? ogranicz(v, a, b) : brak);
    this.calosc = l(o?.calosc, CALOSC.min, CALOSC.max, 1); this.znaki = l(o?.znaki, ZNAKI.min, ZNAKI.max, 1); this.el = {};
    for (const id of IDY) {
      const z = o?.el?.[id];
      if (z && [z.k, z.dx, z.dy].every(Number.isFinite) && [z.x, z.y].every((q) => q === 0 || q === 1 || q === 2)) this.el[id] = { k: ogranicz(z.k, ROZMIAR.min, ROZMIAR.max), x: z.x, y: z.y, dx: z.dx, dy: z.dy };
    }
    if (this.E) this.przelicz();
  }
  zapisz() { try { if (this.zmieniony) this.magazyn?.setItem(KLUCZ, JSON.stringify(this.kopia())); else this.magazyn?.removeItem(KLUCZ); return true; } catch { return false; } }
  /** Układ zaprojektowany: jednego elementu albo wszystkiego. */
  przywroc(id) { if (id) delete this.el[id]; else { this.el = {}; this.calosc = this.znaki = 1; } this.przelicz(); }

  /** Miejsca z okna `E` (`rysik.js`, `ustawEkran`) i długości taśmy. Po zmianie okna, okrętu i układu. */
  przelicz(E = this.E, lewa = this.lewa) {
    this.E = E; this.lewa = lewa; this.wersja++;
    const c = Math.min(this.calosc, this.maksCalosc), { wspolne: P, wezwania: Z } = this;
    P.x = Z.x = E.W / 2; P.y = Z.y = E.H; Z.s = E.s; P.s = E.s * c;
    for (const id of IDY) this._licz(id, c);
  }
  _licz(id, calosc) {
    const { E } = this, D = ELEMENTY[id], M = this.miejsca[id], z = this.el[id], p = D.pole(E, this.lewa), j = (D.dom ? 1 : E.s) * calosc;
    let s = j * (z ? z.k : 1);
    M.wlasne = !!z; M.gora = !!z && z.y === 0; M.prawo = !!z && z.x === 2;
    if (!z) { M.x = D.dom ? 0 : E.W / 2; M.y = D.dom ? 0 : E.H; } else {
      s = Math.min(s, E.W / (p[2] - p[0]), E.H / (p[3] - p[1]));
      const w = (p[2] - p[0]) * s, h = (p[3] - p[1]) * s, od = (kraw, d, bok, a) => ogranicz(kraw === 0 ? d * E.s : kraw === 2 ? bok - d * E.s - a : bok / 2 + d * E.s - a / 2, 0, Math.max(0, bok - a));
      M.x = od(z.x, z.dx, E.W, w) - p[0] * s; M.y = od(z.y, z.dy, E.H, h) - p[1] * s;
    }
    M.s = s; M.x0 = M.x + p[0] * s; M.y0 = M.y + p[1] * s; M.x1 = M.x + p[2] * s; M.y1 = M.y + p[3] * s;
  }

  /** Miejsce z projektu [x0, y0, x1, y1] w px, przy bieżącej całości. */
  projekt(id) {
    const { E } = this, D = ELEMENTY[id], c = Math.min(this.calosc, this.maksCalosc), s = (D.dom ? 1 : E.s) * c, x = D.dom ? 0 : E.W / 2, y = D.dom ? 0 : E.H, p = D.pole(E, this.lewa);
    return [x + p[0] * s, y + p[1] * s, x + p[2] * s, y + p[3] * s];
  }
  /** Lewy górny róg [px] i rozmiar (1 — jak w projekcie). Postawiony dokładnie na miejscu z projektu wraca do niego. */
  ustaw(id, x0, y0, k = this.el[id]?.k ?? 1) {
    const { E } = this, P = this.projekt(id), w1 = P[2] - P[0], h1 = P[3] - P[1];
    k = ogranicz(k, ROZMIAR.min, Math.min(ROZMIAR.max, E.W / w1, E.H / h1));
    const w = w1 * k, h = h1 * k; x0 = ogranicz(x0, 0, E.W - w); y0 = ogranicz(y0, 0, E.H - h);
    if (Math.abs(k - 1) < 0.004 && Math.abs(x0 - P[0]) < 1 && Math.abs(y0 - P[1]) < 1) delete this.el[id];
    else {
      const x = zaczep(x0 + w / 2, E.W), y = zaczep(y0 + h / 2, E.H), od = (kraw, a, b, bok) => (kraw === 0 ? a : kraw === 2 ? bok - a - b : a + b / 2 - bok / 2) / E.s;
      this.el[id] = { k, x, y, dx: od(x, x0, w, E.W), dy: od(y, y0, h, E.H) };
    }
    this.przelicz();
  }
  /** Rozmiar elementu; (px, py) — punkt ekranu, który zostaje na miejscu (domyślnie środek). */
  rozmiar(id, k, px, py) {
    const M = this.miejsca[id], P = this.projekt(id), w = M.x1 - M.x0, h = M.y1 - M.y0; k = ogranicz(k, ROZMIAR.min, ROZMIAR.max);
    const q = (P[2] - P[0]) * k / w; px ??= (M.x0 + M.x1) / 2; py ??= (M.y0 + M.y1) / 2;
    this.ustaw(id, px - (px - M.x0) * q, py - (py - M.y0) * ((P[3] - P[1]) * k / h), k);
  }
}

/**
 * Przyciąganie: przesunięcie prostokąta [x0, y0, x1, y1] o najwyżej `prog` px tak, żeby brzeg trafił w linię brzegów (`linie.x`, `linie.y`) albo środek w linię środka
 * (`linie.sx`, `linie.sy`). → { dx, dy, lx, ly } (linie, w które trafił, albo null).
 */
export function przyciagnij(r, linie, prog) {
  const os = (a, b, brzegi, srodki) => {
    let d = prog, l = null; const proba = (q, v) => { if (Math.abs(q - v) < Math.abs(d)) { d = q - v; l = q; } };
    for (const q of brzegi) { proba(q, a); proba(q, b); }
    for (const q of srodki) proba(q, (a + b) / 2);
    return [l === null ? 0 : d, l];
  };
  const [dx, lx] = os(r[0], r[2], linie.x, linie.sx), [dy, ly] = os(r[1], r[3], linie.y, linie.sy);
  return { dx, dy, lx, ly };
}

/** Arkusz paneli DOM (kolej, przyrządy): ich treść zmienia wysokość, więc trzymają się tej krawędzi, przy której postawił je gracz. */
export function arkuszPaneli(U) {
  const { W, H } = U.E; let css = '';
  for (const id of IDY) {
    const { dom } = ELEMENTY[id]; if (!dom) continue;
    const M = U.miejsca[id], z = U.el[id]; if (!z && M.s === 1) continue;
    const x = z?.x ?? 0, y = z?.y ?? 0, px = (v) => `${v.toFixed(1)}px`;
    const poziom = x === 2 ? `right:${px(W - M.x1)}!important;left:auto` : `left:${px(x ? (M.x0 + M.x1) / 2 : M.x0)}!important;right:auto`, pion = y === 2 ? `bottom:${px(H - M.y1)}!important;top:auto` : `top:${px(y ? (M.y0 + M.y1) / 2 : M.y0)}!important;bottom:auto`;
    css += `${dom}:not(#_){${poziom}!important;${pion}!important;transform-origin:${['0', '50%', '100%'][x]} ${['0', '50%', '100%'][y]};transform:translate(${x === 1 ? '-50%' : '0'},${y === 1 ? '-50%' : '0'}) scale(${M.s.toFixed(4)})}\n`;
  }
  return css;
}
