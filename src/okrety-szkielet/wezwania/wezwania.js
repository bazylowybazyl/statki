// ============================================================
// WEZWANIA — REZERWA I PRZEBIEG (moduł czysty rdzenia): ile okrętów czeka, kto leci, kto stoi przy graczu.
//
// Czyta scenę albo jej lustro (tylko odczyt), zmienia ją wyłącznie rozkazami `R` — na stronie to kanał workera, w testach sama scena. Krok idzie
// w czasie GRY (60 Hz), więc w pauzie odliczanie stoi.
// DROGA OKRĘTU: gotowy → leci (odliczanie do chwili, w której STANIE na miejscu) → wychodzi (jest w scenie, hamuje, bez AI) → stoi (z AI, w eskorcie)
//   → odlatuje → gotowy. Zniszczony (`stracony`) nie wraca do rezerwy aż do resetu okrętów (F9).
// MIEJSCE: `punkt` — tam, gdzie gracz upuścił okręt; `przy` — w ramie kursu gracza, jedzie z nim aż do wyjścia z warpa. W obu razach okręt pamięta
// swoje miejsce względem gracza z chwili wezwania i potem je trzyma (`eskorta.js`).
// ============================================================
import { LOT_LOKALNY } from '../../game/planeta21/uklad.js';
import { LIMIT_FLOT } from '../swiat/floty.js';
import { DROGI, biegDolotu, hamowanie, planDolotu } from './dolot.js';
import { ESKORTA } from './eskorta.js';
import { ODSTEP, kola, ksztaltOkretu, przyGraczu, rozsun, wymiary, zachodzi } from './szyk.js';

/** Rezerwa strony: model, ile sztuk, przylot [s]. Bez drugiego okrętu flagowego. */
export const REZERWA = Object.freeze({
  tn: Object.freeze([{ klucz: 'pancernik-tn', ile: 2, przylot: 14 }, { klucz: 'niszczyciel-tn', ile: 4, przylot: 11 }, { klucz: 'fregata-tn', ile: 6, przylot: 8 }]),
  zlomiarze: Object.freeze([{ klucz: 'bellator', ile: 2, przylot: 14 }, { klucz: 'hasta', ile: 4, przylot: 11 }, { klucz: 'custos', ile: 6, przylot: 8 }]),
  mars: Object.freeze([{ klucz: 'pancernik-mars', ile: 2, przylot: 15 }, { klucz: 'niszczyciel-mars', ile: 3, przylot: 11 }, { klucz: 'fregata-mars', ile: 5, przylot: 8 }])
});
/** [s]: odstęp wyjść z warpa (dodanie okrętu kosztuje), ładowanie smugi przed wyjściem i po rozkazie odlotu, przerwa między próbami przy zajętej drodze, co ile sprawdza się zamianę miejsc. */
export const CZASY = Object.freeze({ odstep: 0.7, przed: 0.45, odlot: 0.5, proba: 0.5, zamiana: 1 });
/** Ile razy okręt próbuje znaleźć wolną drogę, zanim zawróci. */
const PROBY = 12;
/** Prędkość, przy której przylot jest skończony [j/s]. */
const STOI = 30;
/** Okręt upuszczony dalej od gracza [j.] czeka tam, gdzie stanął; miejsce w szyku dostaje dopiero zawołany „Przy mnie”. */
const DALEKO = 6000;
/** Miejsca wokół gracza [przed dziobem, w lewą burtę] od najbliższych, bez pasa przed jego dziobem: tu okręt szuka wolnego, gdy jego miejsce w szyku zajmuje ściana ringu. */
const SIATKA = [];
for (let x = -9000; x <= 9000; x += 300) for (let y = -1800; y <= 1800; y += 300) if (x < 0 || Math.abs(y) > 500) SIATKA.push([x, y]);
SIATKA.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);

const obrot = (x, y, kurs) => { const c = Math.cos(kurs), s = Math.sin(kurs); return [c * x - s * y, s * x + c * y]; };

export class Wezwania {
  /**
   * sc — scena albo lustro; frakcja — klucz `REZERWA`; R = { dodaj(klucz, miejsce) → Promise id, usun(id) → Promise, ai(nazwa, id, wartosc),
   * teren() → { kule, ringi } (`planDolotu`), zdarzenie(rodzaj, okret, opis) }. Zdarzenia: 'wyjscie', 'stanal', 'brak' (opis: dlaczego), 'odlot',
   * 'stracony', 'daleko'.
   */
  constructor(sc, frakcja, R) {
    this.sc = sc; this.R = R; this.czas = 0; this.wersja = 0; this._ostatnie = -1e9; this._pokolenie = 0; this._doZamiany = 0; this._g = { x: 0, y: 0, z: 0, kurs: 0, m: 0, szer: 0, vx: 0, vy: 0, cx: 0, cy: 0 };
    this.okrety = [];
    this.zmienFrakcje(frakcja);
  }
  zmienFrakcje(frakcja) {
    if (frakcja === this.frakcja && this.typy) return false;
    this.frakcja = frakcja;
    const sc = this.sc;
    this.typy = (REZERWA[frakcja] || REZERWA.tn).filter((t) => sc.modele[t.klucz]).map((t) => {
      const d = sc.dane(t.klucz); return { ...t, ...wymiary(d), com: d.com, plyty: d.M.n, T: biegDolotu(hamowanie(t.klucz), DROGI[0]).T };
    });
    this.reset();
    return true;
  }
  /** Wszyscy z powrotem w rezerwie (reset okrętów świata: scena już ich nie ma). */
  reset() {
    this._pokolenie++; let nr = 0; this.okrety.length = 0;
    for (const typ of this.typy) for (let i = 1; i <= typ.ile; i++) this.okrety.push({ nr: nr++, typ, klucz: typ.klucz, numer: i, stan: 'gotowy', id: null, za: 0, razem: 0, tryb: 'punkt', x: 0, y: 0, z: 0, kurs: 0, szyk: null, eskorta: null, plan: null, rozkaz: 'przy', t: 0, proby: 0, czeka: 0, blad: '' });
    this.wersja++;
  }
  ile(typ, stan) { let n = 0; for (const q of this.okrety) if (q.typ === typ && q.stan === stan) n++; return n; }
  /** Okręty na polu bitwy, w kolejności rezerwy. */
  get skrzydlo() { return this.okrety.filter((q) => q.stan === 'wychodzi' || q.stan === 'stoi' || q.stan === 'odlatuje'); }
  get wDrodze() { return this.okrety.filter((q) => q.stan === 'leci'); }
  okret(id) { const L = this.sc.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

  /** Gracz: środek i kształt kadłuba, prędkość (obiekt trwały) albo null. */
  gracz() {
    const g = this.sc.gracz; if (!g || g.zniszczony || g.model.bodies[0].dead) return null;
    const G = ksztaltOkretu(g, this._g), v = g.model.bodies[0].vel, o = g.d.obrys;
    G.vx = v.x; G.vy = v.y; G.z = g.model.ramaM.pos[2] - g.d.com[2]; G.cx = (o.x0 + o.x1) / 2; G.cy = (o.y0 + o.y1) / 2;
    return G;
  }
  /** Dlaczego teraz nikt nie doleci: '' | 'zniszczony' | 'skok' | 'hiper' | 'kolej' | 'dok' | 'grunt' (pola lustra z migawki). */
  blokada() {
    const sc = this.sc, N = sc.napedStan;
    if (!sc.gracz || sc.gracz.zniszczony) return 'zniszczony';
    if (N?.tryb === 'hiper') return 'hiper';
    if (N && (N.tryb === 'warp' || N.warp?.state !== 'idle')) return 'skok';
    if (sc.torStan?.trzyma) return 'kolej';
    if (sc.dokStan?.faza) return 'dok';
    return sc.atmosfera?.h < LOT_LOKALNY ? 'grunt' : '';
  }

  // ---- rozstawienie
  /** Lista do szyku z liczby sztuk na typ: [{ klucz, m, szer }]. */
  lista(ile) { const L = []; this.typy.forEach((t, i) => { for (let n = 0; n < (ile[i] || 0); n++) L.push({ klucz: t.klucz, m: t.m, szer: t.szer }); }); return L; }
  /**
   * Miejsca bez nachodzenia na gracza, okręty świata i miejsca tych, które lecą, z kursem i drogą dolotu wolną od ciał i ringu (`blad` — nie da się).
   * `obok` — zajęte przez ścianę zamienia na najbliższe wolne przy graczu (`slot` pamięta pierwsze); `bez` — okręt, który właśnie wychodzi z warpa: jego miejsce się nie liczy, a drogę zasłaniają mu też kadłuby.
   */
  rozstaw(L, obok = false, bez = null) {
    const stale = []; for (const ok of this.sc.okrety) if (!ok.model.bodies[0].dead) stale.push(ksztaltOkretu(ok, {}));
    for (const q of this.okrety) if (q !== bez && (q.stan === 'leci' || q.stan === 'wychodzi')) stale.push({ x: q.x, y: q.y, kurs: q.kurs, m: q.typ.m, szer: q.typ.szer });
    const g = this.gracz(), z = g?.z ?? 0, teren = bez ? { ...this.R.teren(), okrety: this._okrety() } : this.R.teren();
    const w = rozsun(L, stale).map((q) => { const p = planDolotu(q, { x: q.x, y: q.y, z, kurs: q.kurs }, teren); return { ...q, z, kurs: p.blad ? q.kurs : p.kurs, blad: p.blad || '' }; });
    if (obok && g && w.some((q) => q.blad)) this._obok(w, stale, g, teren);
    return w;
  }
  _obok(w, stale, g, teren) {
    const zaj = [...stale, ...w.filter((q) => !q.blad)].map((q) => kola(q, new Float64Array(9))), od = {}, K = new Float64Array(9), kier = [0, 0];
    for (const q of w) if (q.blad) for (let i = od[q.klucz] || 0; i < SIATKA.length; i++) {
      const [x, y] = obrot(SIATKA[i][0], SIATKA[i][1], g.kurs), m = { klucz: q.klucz, m: q.m, szer: q.szer, x: g.x + x, y: g.y + y, z: g.z, kurs: g.kurs }; od[q.klucz] = i + 1; kola(m, K);
      if (zaj.some((Z) => zachodzi(K, Z, ODSTEP, kier) > 0)) continue;
      const p = planDolotu(q, m, teren); if (p.blad) continue;
      q.slot = { x: q.x, y: q.y }; q.x = m.x; q.y = m.y; q.kurs = p.kurs; q.blad = ''; zaj.push(kola(q, new Float64Array(9))); break;
    }
  }
  przyMnie(L) { const g = this.gracz(); return g ? this.rozstaw(przyGraczu(L, g), true) : []; }
  /** Chwile wyjścia z warpa [s od teraz] listy razem z tymi, którzy już lecą: jeden okręt na `CZASY.odstep`. */
  _wyjscia(L) {
    const typ = L.map((q) => this.typy.find((t) => t.klucz === q.klucz)), chce = typ.map((t) => t.przylot - t.T), zaj = this.wDrodze.map((q) => q.za - q.typ.T), w = new Array(L.length);
    for (const i of L.map((_, k) => k).sort((a, b) => chce[a] - chce[b])) {
      let t = chce[i]; for (let ruch = true; ruch;) { ruch = false; for (const z of zaj) if (Math.abs(z - t) < CZASY.odstep - 1e-6) { t = z + CZASY.odstep; ruch = true; } }
      zaj.push(t); w[i] = t;
    }
    return w;
  }
  /** Za ile sekund na miejscu stanie ostatni z listy [{ klucz }]. */
  zaIle(L) { const w = this._wyjscia(L); let t = 0; L.forEach((q, i) => { t = Math.max(t, w[i] + this.typy.find((k) => k.klucz === q.klucz).T); }); return t; }

  // ---- rozkazy gracza
  /**
   * Wezwanie listy miejsc (z `rozstaw`); tryb 'punkt' | 'przy'. Bierze gotowe okręty tych typów. → { ile, brak: { powód: ile } } — ilu leci i czemu reszta nie.
   */
  wezwij(L, tryb = 'punkt') {
    const g = this.gracz(), wynik = { ile: 0, brak: {} }; if (!g || this.blokada()) return wynik;
    let miejsc = LIMIT_FLOT.okrety - (this.sc.okrety.length - 1) - this.wDrodze.length, plyt = LIMIT_FLOT.obiekty; for (const ok of this.sc.okrety) plyt -= ok.d.M.n; for (const q of this.wDrodze) plyt -= q.typ.plyty;
    const dobre = L.filter((q) => { if (q.blad) wynik.brak[q.blad] = (wynik.brak[q.blad] || 0) + 1; return !q.blad; }), wyj = this._wyjscia(dobre);
    dobre.forEach((m, i) => {
      const q = this.okrety.find((o) => o.klucz === m.klucz && o.stan === 'gotowy'); if (!q) return;
      if (miejsc < 1 || plyt < q.typ.plyty) { wynik.brak.limit = (wynik.brak.limit || 0) + 1; return; }
      miejsc--; plyt -= q.typ.plyty;
      const [sx, sy] = obrot(m.x - g.x, m.y - g.y, -g.kurs);
      q.stan = 'leci'; q.tryb = tryb; q.x = m.x; q.y = m.y; q.z = m.z; q.kurs = m.kurs; q.szyk = { x: sx, y: sy, kurs: m.kurs - g.kurs };
      // środek masy okrętu względem środka masy gracza, gdy okręt stoi już dziobem jak gracz; okręt ustawiony obok ściany wraca potem na miejsce z szyku
      const [ex, ey] = m.slot ? obrot(m.slot.x - g.x, m.slot.y - g.y, -g.kurs) : [sx, sy];
      const daleko = tryb === 'punkt' && sx * sx + sy * sy > DALEKO * DALEKO; q.eskorta = daleko ? null : { x: ex - q.typ.cx + g.cx, y: ey - q.typ.cy + g.cy };
      q.za = q.razem = wyj[i] + q.typ.T; q.plan = null; q.proby = 0; q.czeka = 0; q.rozkaz = daleko ? 'zostan' : 'przy'; q.id = null; wynik.ile++;
    });
    if (wynik.ile) this.wersja++;
    return wynik;
  }
  /** Zawraca tych, którzy jeszcze nie wyszli z warpa. */
  odwolaj() { for (const q of this.okrety) if (q.stan === 'leci') this._gotowy(q); }
  /** 'przy' — trzyma miejsce w szyku przy graczu, 'zostan' — stoi tam, gdzie jest. Z wrogiem w zasięgu walczy w obu. */
  rozkaz(q, r) { if (q.stan !== 'stoi') return; q.rozkaz = r; if (r === 'przy') q.eskorta ??= this._wSzyku(q); this.R.ai('eskorta', q.id, r === 'przy' ? q.eskorta : null); this.wersja++; }
  /** Pierwsze wolne miejsce szyku przy graczu, z dala od miejsc reszty eskorty (wszystko w ramie kursu gracza). */
  _wSzyku(q) {
    const g = this.gracz(), t = q.typ; if (!g) return null;
    const zaj = [{ x: 0, y: 0, kurs: 0, m: g.m, szer: g.szer }], ja = { klucz: q.klucz, m: t.m, szer: t.szer }, a = new Float64Array(9), b = new Float64Array(9), kier = [0, 0];
    for (const w of this.okrety) if (w !== q && w.eskorta && w.rozkaz === 'przy' && (w.stan === 'leci' || w.stan === 'wychodzi' || w.stan === 'stoi')) zaj.push({ x: w.eskorta.x + w.typ.cx - g.cx, y: w.eskorta.y + w.typ.cy - g.cy, kurs: 0, m: w.typ.m, szer: w.typ.szer });
    const L = przyGraczu(new Array(14).fill(ja), zaj[0]), m = L.find((p) => zaj.every((z) => zachodzi(kola(p, a), kola(z, b), ODSTEP, kier) <= 0)) || rozsun([L[0]], zaj)[0];
    return { x: m.x - t.cx + g.cx, y: m.y - t.cy + g.cy };
  }
  odeslij(q) { if (q.stan !== 'stoi') return; q.stan = 'odlatuje'; q.t = 0; this.wersja++; this.R.zdarzenie('odlot', q, ''); }

  // ---- krok
  _gotowy(q) { q.stan = 'gotowy'; q.id = null; q.plan = null; this.wersja++; }
  _brak(q, opis) { this._gotowy(q); this.R.zdarzenie('brak', q, opis); }
  krok(dt) {
    this.czas += dt; const g = this.gracz(); if (g && (this._doZamiany -= dt) <= 0) { this._doZamiany = CZASY.zamiana; this._zamien(g); }
    for (const q of this.okrety) {
      if (q.stan === 'leci') this._leci(q, g, dt); else if (q.stan === 'wychodzi') this._hamuje(q, g, dt); else if (q.stan === 'stoi') this._pilnuj(q, g);
      else if (q.stan === 'odlatuje') {
        const przed = q.t, ok = this.okret(q.id); if (przed < CZASY.odlot && ok && !ok.dzialajacy) { this._stracony(q); continue; }      // trafiony w ostatniej chwili już nie odleci
        q.t += dt; if (przed < CZASY.odlot && q.t >= CZASY.odlot) this._usun(q);
      }
    }
  }
  /** Dwa takie same okręty, którym bliżej do miejsc zamienionych, zamieniają się nimi: po zawróceniu albo bitwie nikt nie przecina drogi graczowi. */
  _zamien(g) {
    const L = this.okrety.filter((q) => q.stan === 'stoi' && q.rozkaz === 'przy' && q.eskorta && this.okret(q.id)), P = L.map((q) => { const p = this.okret(q.id).model.bodies[0].pos; return obrot(p.x - g.x, p.y - g.y, -g.kurs); });
    const odl = (i, q) => Math.sqrt((P[i][0] - q.eskorta.x) ** 2 + (P[i][1] - q.eskorta.y) ** 2);
    for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) {
      const a = L[i], b = L[j]; if (a.typ !== b.typ || odl(i, a) + odl(j, b) < odl(i, b) + odl(j, a) + 400) continue;
      [a.eskorta, b.eskorta] = [b.eskorta, a.eskorta]; [a.szyk, b.szyk] = [b.szyk, a.szyk]; for (const q of [a, b]) this.R.ai('eskorta', q.id, q.eskorta);
    }
  }
  _usun(q) { const nr = this._pokolenie, wraca = () => { if (nr === this._pokolenie && q.stan === 'odlatuje') this._gotowy(q); }; Promise.resolve(this.R.usun(q.id)).then(wraca, wraca); }

  _leci(q, g, dt) {
    if (!g) { this._gotowy(q); return; }                                           // gracz zginął: lecący zawracają
    if (q.tryb === 'przy') { const [x, y] = obrot(q.szyk.x, q.szyk.y, g.kurs); q.x = g.x + x; q.y = g.y + y; q.z = g.z; q.kurs = g.kurs + q.szyk.kurs; }
    if (q.za - dt > q.typ.T + CZASY.przed) { q.za -= dt; return; }
    if (q.czeka > 0) { q.czeka -= dt; return; }                                    // zajęta droga albo gracz w skoku: odliczanie stoi
    if (this.blokada()) { q.czeka = CZASY.proba; return; }
    if (q.tryb === 'punkt' && (q.x - g.x) ** 2 + (q.y - g.y) ** 2 > ESKORTA.daleko ** 2) { this._brak(q, 'daleko'); return; }
    const juz = !!q.plan && q.za - dt <= q.plan.T; if (juz && this.czas - this._ostatnie < CZASY.odstep) return;
    if (!q.plan || juz) {
      q.plan = this._plan(q, g, q.za);
      if (q.plan.blad) {
        const co = q.plan.blad; q.plan = null; if (++q.proby >= PROBY) { this._brak(q, co); return; }
        q.czeka = CZASY.proba; if (q.tryb === 'przy' && q.proby % 3 === 2) this._inne(q, g); return;
      }
    }
    if (q.za - dt > q.plan.T) q.za -= dt; else if (juz) this._wyjdz(q);
  }
  /** Miejsce przy graczu zajęte w chwili wyjścia z warpa (wleciał między ściany): najbliższe inne. */
  _inne(q, g) {
    const m = this.rozstaw([{ klucz: q.klucz, m: q.typ.m, szer: q.typ.szer, x: q.x, y: q.y, kurs: q.kurs }], true, q)[0]; if (m.blad) return;
    const [x, y] = obrot(m.x - g.x, m.y - g.y, -g.kurs); q.szyk = { x, y, kurs: m.kurs - g.kurs };
  }
  /** Kadłuby, które teraz są w świecie, w ruchu (`planDolotu`). */
  _okrety() {
    const okrety = []; for (const ok of this.sc.okrety) { const b = ok.model.bodies[0]; if (!b.dead) { const o = ksztaltOkretu(ok, {}); o.vx = b.vel.x; o.vy = b.vel.y; okrety.push(o); } }
    for (const w of this.okrety) if (w.stan === 'wychodzi') okrety.push({ x: w.x, y: w.y, z: w.z, kurs: w.kurs, m: w.typ.m, szer: w.typ.szer, vx: 0, vy: 0 });
    return okrety;
  }
  /** Droga dolotu z tym, co teraz jest w świecie; `za` — za ile okręt ma stanąć (miejsce przy graczu jedzie z nim). */
  _plan(q, g, za) {
    const przy = q.tryb === 'przy';
    return planDolotu({ klucz: q.klucz, m: q.typ.m, szer: q.typ.szer }, { x: q.x + (przy ? g.vx * za : 0), y: q.y + (przy ? g.vy * za : 0), z: q.z, kurs: q.kurs }, { ...this.R.teren(), okrety: this._okrety() });
  }
  _wyjdz(q) {
    const p = q.plan, k = q.typ, nr = this._pokolenie, [ox, oy] = obrot(k.cx + k.com[0], k.cy + k.com[1], p.kurs), c = Math.cos(p.kurs), s = Math.sin(p.kurs);
    this._ostatnie = this.czas; q.stan = 'wychodzi'; q.x = p.x; q.y = p.y; q.kurs = p.kurs; q.za = p.T; q.t = 0; q.id = null; this.wersja++;
    // `miejsce` rdzenia to początek modelu, plan prowadzi środek kadłuba
    Promise.resolve(this.R.dodaj(q.klucz, { x: p.x0 - ox, y: p.y0 - oy, z: p.z, kurs: p.kurs, vx: c * p.v0, vy: s * p.v0, vz: 0, dzialajacy: true, strona: 'tn', ai: false })).then((id) => {
      if (nr !== this._pokolenie) { if (id != null) this.R.usun(id); return; }       // reset okrętów w trakcie: nie należy już do nikogo
      if (id == null) { this._brak(q, 'limit'); return; }
      q.id = id; this.wersja++; this.R.zdarzenie('wyjscie', q, '');
    }).catch(() => { if (nr === this._pokolenie && q.stan === 'wychodzi') this._brak(q, 'limit'); });
  }
  _hamuje(q, g, dt) {
    if (q.id === null) return;
    const ok = this.okret(q.id); if (!ok) { this._gotowy(q); return; } if (!ok.dzialajacy) { this._stracony(q); return; }
    q.t += dt; q.za = Math.max(0, q.plan.T - q.t);
    const v = ok.model.bodies[0].vel, vg = g && q.tryb === 'przy' ? 0.8 * Math.sqrt(g.vx * g.vx + g.vy * g.vy) : 0;
    // przy lecącym graczu okręt nie staje do zera: eskorta przejmuje go, gdy zrówna się z nim prędkością
    if (Math.sqrt(v.x * v.x + v.y * v.y) > Math.max(STOI, vg) && q.t < q.plan.T + 1) return;
    q.stan = 'stoi'; q.za = 0; this.wersja++;
    this.R.ai('wlacz', q.id, true); this.R.ai('eskorta', q.id, q.rozkaz === 'przy' ? q.eskorta : null);
    this.R.zdarzenie('stanal', q, '');
  }
  _pilnuj(q, g) {
    const ok = this.okret(q.id); if (!ok) { this._gotowy(q); return; } if (!ok.dzialajacy) { this._stracony(q); return; }
    if (!g || q.rozkaz !== 'przy') return;
    const p = ok.model.bodies[0].pos; if ((p.x - g.x) ** 2 + (p.y - g.y) ** 2 < ESKORTA.daleko ** 2) return;
    // gracz odleciał w skoku: okręt, który miał być przy nim, wraca do rezerwy i da się go wezwać na nowym miejscu
    q.stan = 'odlatuje'; q.t = CZASY.odlot; this.wersja++; this._usun(q); this.R.zdarzenie('daleko', q, '');
  }
  _stracony(q) { q.stan = 'stracony'; q.plan = null; this.wersja++; this.R.zdarzenie('stracony', q, ''); }
}
