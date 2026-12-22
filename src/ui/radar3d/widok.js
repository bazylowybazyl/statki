// ============================================================
// RADAR KOKPITU Z WARIANTAMI OBRAZU (2D / 3D) — stan widoku, wspólny dla wariantów. Bez DOM (magazyn przeglądarki
// za `typeof localStorage`): płótno i mysz — `plotno.js`, gra (przełącznik, kamera, okręt, podkład) — `src/gra/interfejs/radar3d.js`.
//
// `RadarKokpitu` zastępuje `CockpitRadar` w `cockpitUI.radar`. W wariancie `2d` zachowuje się dokładnie jak klasa bazowa.
// W wariancie 3D kokpit dalej woła `render()` ~30 Hz, ale to tylko KROK ŚLEDZENIA (ten sam tracker, zasięg i obrót wiązki
// co w 2D — `CockpitRadar.step`) i zebranie wejścia wariantu; sam rysunek robi `klatka()` wołana w każdej klatce gry:
//  - rysuje po kroku śledzenia (~30 Hz) oraz wtedy, gdy obrócił się widok (kamera, kurs przy H-UP; pochylenie kamery —
//    tylko w wariancie, który z niego korzysta: `zPochyleniem`) albo ruszył kursor nad radarem — obrót jest płynny przy
//    każdym FPS, a między krokami stojący widok nie kosztuje nic;
//  - obrót mniejszy niż ~1/4 px na obwodzie nie przerysowuje.
// Pozycja własnego okrętu jest z chwili KROKU śledzenia, jak pozycje śladów (kontakt lecący obok nie drga), kurs — z tej
// klatki. Warianty i ich wejście — `kontrakt.js`.
// ============================================================
import { CockpitRadar } from '../radar/cockpitRadar.js';
import { angleDelta, radarTheta } from '../radar/radarTracker.js';
import { RADAR_TUNE } from '../radar/radarConfig.js';
import { NAPIS_ORIENTACJI, ORIENTACJE, brakiWariantu, ustawKadr, utworzWejscie } from './kontrakt.js';

const LS_ORIENTACJA = 'hullfall.radar3d.orientacja';
/** Przejście po zmianie orientacji [s]: kąt dochodzi do nowego celu wykładniczo, bez opóźnienia za obrotem kamery. */
const TAU_ORIENTACJI = 0.11;
/** Obrót mniejszy niż tyle px na obwodzie kopuły nie przerysowuje radaru. */
const PROG_OBROTU_PX = 0.25;

const zegar = () => (typeof performance !== 'undefined' ? performance.now() : 0);
const skoncz = (v, d = 0) => (Number.isFinite(v) ? v : d);

function wczytajOrientacje() {
  try {
    const v = localStorage.getItem(LS_ORIENTACJA);
    return ORIENTACJE.includes(v) ? v : ORIENTACJE[0];
  } catch { return ORIENTACJE[0]; }
}

export class RadarKokpitu extends CockpitRadar {
  /** warianty: { '<id wariantu 3D>': fabryka () => obraz } — obraz powstaje przy pierwszym wyborze i zostaje. */
  constructor(warianty = {}, tune = RADAR_TUNE) {
    super(tune);
    this.warianty = warianty;
    this.wariant = '2d';
    /** Obraz 3D w użyciu; null — tarcza 2D. */
    this.obraz = null;
    this._obrazy = new Map();
    this.orientacja = wczytajOrientacje();
    this.we = utworzWejscie();
    this.we.tune = tune;
    this.we.slady = this.tracker.list;
    this.we.zestrzelone = this.tracker.kills;
    this.we.liczniki = this.tracker.counts;
    this.we.fala = this.tracker.ping;
    this._puste = this.we.teren;
    /** Własny okręt (encja interfejsu, żywa) i znaki fabuły (Map klucz → { entity, label }) — ustawia gra. */
    this.encja = null;
    this.znakiFabuly = null;
    this._kursor = { x: 0, y: 0 };
    this._znaki = [];
    this._feed = null;
    this._brudny = false;
    this._odchylka = 0;      // kąt pokazany − kąt docelowy (gaśnie po zmianie orientacji)
    this._thetaRys = NaN;
    this._pochylRys = NaN;
    this._teraz = 0;         // ms — ostatnie wywołanie `klatka` i ostatni rysunek
    this._terazRys = 0;
    this._serialFali = null;
    this.stats.rysunki = 0;  // liczba rysunków 3D (narzędzia: ile klatek rysowało)
  }

  /** Wybór obrazu: id z `warianty` albo '2d'. Nieznany albo zepsuty wariant → 2D (powód w wyniku). */
  ustawWariant(id) {
    this.setHover(null, null);
    this._brudny = true;
    this._thetaRys = NaN;
    if (id === '2d' || !this.warianty[id]) {
      this.wariant = '2d';
      this.obraz = null;
      return id === '2d' ? '' : `radar: nie ma wariantu „${id}”`;
    }
    let o = this._obrazy.get(id);
    if (!o) {
      o = this.warianty[id]();
      const b = brakiWariantu(o);
      if (b.length) { this.wariant = '2d'; this.obraz = null; return `radar: wariant „${id}” niezgodny z kontraktem (${b.join(', ')})`; }
      this._obrazy.set(id, o);
    }
    this.wariant = id;
    this.obraz = o;
    o.zmianaKadru?.();
    return '';
  }

  /** Rozmiar płótna 3D [px] i gęstość ekranu (woła `plotno.js` po zmianie). */
  ustawKadr(W, H, dpr) {
    ustawKadr(this.we.kadr, W, H, dpr);
    for (const o of this._obrazy.values()) o.zmianaKadru?.();
    this._brudny = true;
  }

  // ---- orientacja: 3D ma własny zestaw (kamera gry / H-UP / N-UP) i własny zapis, 2D — jak dotąd ----
  get orientLabel() {
    return this.obraz ? NAPIS_ORIENTACJI[this.orientacja] : super.orientLabel;
  }

  toggleOrient() {
    if (!this.obraz) return super.toggleOrient();
    return this.ustawOrientacje(ORIENTACJE[(ORIENTACJE.indexOf(this.orientacja) + 1) % ORIENTACJE.length]);
  }

  /** Orientacja radaru 3D; kąt przechodzi płynnie z bieżącego. */
  ustawOrientacje(o) {
    if (!ORIENTACJE.includes(o) || o === this.orientacja) return this.orientacja;
    const przed = this._cel() + this._odchylka;
    this.orientacja = o;
    this._odchylka = angleDelta(this._cel(), przed);
    this._brudny = true;
    try { localStorage.setItem(LS_ORIENTACJA, o); } catch { /* prywatne okno */ }
    return o;
  }

  /** Kąt docelowy orientacji [rad]. */
  _cel() {
    if (this.orientacja === 'kamera') return this.we.thetaKamery;
    return this.orientacja === 'head' ? radarTheta(this.we.okret.kurs, 'head') : 0;
  }

  // ---- mysz ----
  setHover(x, y) {
    if (!this.obraz) { super.setHover(x, y); return; }
    const we = this.we;
    if (x == null || y == null) {
      if (we.kursor) this._brudny = true;
      we.kursor = null;
      return;
    }
    if (we.kursor && this._kursor.x === x && this._kursor.y === y) return;
    this._kursor.x = x;
    this._kursor.y = y;
    we.kursor = this._kursor;
    this._brudny = true;
  }

  pick(x, y, promien = 0) {
    return this.obraz ? this.obraz.wskaz(x, y, promien) : super.pick(x, y, promien);
  }

  worldAt(px, py, out) {
    return this.obraz ? null : super.worldAt(px, py, out);
  }

  // ---- krok śledzenia (~30 Hz, z kokpitu) ----
  render(ctx, W, H, feed, opts = {}) {
    if (!this.obraz) return super.render(ctx, W, H, feed, opts);
    if (!feed) return null;
    const f = this.step(feed, Number(opts.now) || zegar());
    f.mode = 'dome';
    f.hover = null;
    this._feed = feed;
    this._zbierz(feed);
    this._brudny = true;
    return f;
  }

  /** Wejście wariantu z kroku śledzenia (pozycje, wyróżnione ślady, fala, zasięg). */
  _zbierz(feed) {
    const we = this.we, tr = this.tracker, e = this.encja, own = feed.own, o = we.okret;
    we.czas = tr.time;
    we.pauza = !!feed.paused;
    o.x = skoncz(e?.x, own.x); o.y = skoncz(e?.y, own.y); o.z = skoncz(e?.z, own.z);
    o.vx = skoncz(e?.vx, own.vx); o.vy = skoncz(e?.vy, own.vy); o.vz = skoncz(e?.vz);
    o.dlugosc = own.length; o.szerokosc = own.width;
    if (!e) o.kurs = skoncz(own.heading);
    we.zasieg = this.rangeShown;
    we.zasiegCel = this.range;
    we.zasiegStaly = this.frame.settled;
    we.podroz = feed.overlay.nav;
    // fala skanu zostaje na wysokości impulsu (jak koło fali w świecie)
    if (tr.ping.serial !== this._serialFali) { this._serialFali = tr.ping.serial; we.falaZ = o.z; }
    we.cel = null;
    const L = tr.list;
    for (let i = 0; i < L.length; i++) if (L[i].locked) { we.cel = L[i]; break; }
    // cele fabuły — także bez śladu (punkt w przestrzeni) i poza zasięgiem
    const Z = we.celeFabuly, znaki = this.znakiFabuly;
    let ile = 0;
    if (znaki && znaki.size) {
      for (const m of znaki.values()) {
        const q = m?.entity;
        if (!q || q.dead || q.destroyed || !Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
        const slad = tr.tracks.get(q) || null;
        let r = this._znaki[ile];
        if (!r) this._znaki[ile] = r = { encja: null, slad: null, etykieta: '', x: 0, y: 0, z: 0 };
        r.encja = q; r.slad = slad; r.etykieta = m.label || 'CEL';
        r.x = slad ? slad.sx : q.x; r.y = slad ? slad.sy : q.y; r.z = slad ? slad.sz : skoncz(q.z);
        Z[ile++] = r;
      }
    }
    if (Z.length !== ile) Z.length = ile;
  }

  /** Podkład (Słońce, planety, ringi, pasy) — obiekt trwały z gry (`terenRadaru.js`); null — bez podkładu. */
  ustawTeren(teren) {
    this.we.teren = teren || this._puste;
  }

  // ---- rysunek (co klatkę gry) ----
  /**
   * Rysuje wariant 3D na `ctx`, gdy jest co zmienić. teraz — ms zegara strony, kamera — `thetaKamery(t.cam.prawo)`,
   * pochylenie — `pochylenieKamery(t.cam.przod)`. Zwraca true, gdy klatka rysowała.
   */
  klatka(ctx, teraz, kamera, pochylenie) {
    if (!this.obraz || !this._feed || !ctx || !(this.we.kadr.W > 0)) return false;
    const we = this.we;
    const dt = this._teraz > 0 ? Math.min(0.1, Math.max(0, (teraz - this._teraz) / 1000)) : 0;
    this._teraz = teraz;
    if (Number.isFinite(kamera)) we.thetaKamery = kamera;
    if (Number.isFinite(pochylenie)) we.pochylenieKamery = pochylenie;
    const e = this.encja;
    if (e && Number.isFinite(e.angle)) we.okret.kurs = e.angle;
    if (this._odchylka !== 0) {
      this._odchylka *= Math.exp(-dt / TAU_ORIENTACJI);
      if (Math.abs(this._odchylka) < 0.002) this._odchylka = 0;
    }
    const theta = this._cel() + this._odchylka;
    if (!this._brudny && Math.abs(angleDelta(this._thetaRys, theta)) * we.kadr.kolo.r < PROG_OBROTU_PX
      && !(this.obraz.zPochyleniem && Math.abs(this._pochylRys - we.pochylenieKamery) * we.kadr.kolo.r >= PROG_OBROTU_PX)) return false;
    const t0 = zegar();
    we.theta = theta;
    we.teraz = teraz;
    we.dt = this._terazRys > 0 ? Math.min(0.1, Math.max(0, (teraz - this._terazRys) / 1000)) : 0;
    we.orientacja = this.orientacja;
    this._terazRys = teraz;
    this._thetaRys = theta;
    this._pochylRys = we.pochylenieKamery;
    this._brudny = false;
    this.obraz.rysuj(ctx, we);
    this.stats.drawMs = zegar() - t0;
    this.stats.rysunki++;
    return true;
  }

  /** Następna klatka rysuje (np. po powrocie z ukrycia). */
  odswiez() {
    this._brudny = true;
  }
}
