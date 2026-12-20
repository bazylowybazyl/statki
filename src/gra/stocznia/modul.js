// ============================================================
// NOWA GRA — MODUŁ STOCZNI RINGU Z KLOCKÓW (próba układu stoczni orbitalnej przy ringu Ziemi, 2026-12-14). Kontrakt haków:
// `src/gra/moduly.js`.
//
// KLEJ STRONY: przełącznik w grze „Stocznia ringu — klocki (próba układu)” (`stanStoczni.js`, `przeladuj`, domyślnie
// wyłączony; opcje A / A2 / B / C — warianty układu, `wariantStoczni`). Wyłączony — moduł nic nie buduje i nie wczytuje obrazu (gra jak bez niego). Włączony — przy starcie:
// okręty na starcie z lustra fizyki (gracz i kukły — łuk zaczyna się za nimi) → czysty układ
// `src/game/ringStocznia/ukladStoczni.js` → obraz `src/3d/ringStocznia/klockiStoczni3D.js` (import dynamiczny; wpis
// rozgrzewki przed `Core3D.warmup.flush`). Bez kolizji (świadoma decyzja na etap makiety).
// Hak narzędzi `window.__gra.stocznia`: stan() — łuk, wymiary, punkty (wloty, doki, wąwóz), liczby obrazu; pokaz(wl).
// ============================================================
import { PODEJSCIE_C, PRZELACZNIK_STOCZNI, wejscieStoczni, wariantStoczni } from './stanStoczni.js';
import { przelaczTryb } from '../kamera.js';
import { ukladStoczni } from '../../game/ringStocznia/ukladStoczni.js';
import { przesuniecieSwiatla } from '../../data/kierunekSwiatlaSlonca.js';

// Zakres widoku w jednostkach świata, niezależny od rozdzielczości ekranu.
const KADR_BRAMY = { obrot: 0, kat: 81, wysokosc: 5250, nad: 0 };
const KADRY_STOCZNI = {
  CIEN: { obrot: -4, kat: 78, wysokosc: 3250, nad: 310 },
  R01: { obrot: 0, kat: 81, wysokosc: 4580, nad: 310 },
  D01: { obrot: 13, kat: 81, wysokosc: 1960, nad: 135 },
  KANAL: { obrot: 6, kat: 79, wysokosc: 4130, nad: 264 },
  MIASTO: { obrot: -18, kat: 67, wysokosc: 10200, nad: 0 },
  AURELIA: { obrot: -56, kat: 78, wysokosc: 4750, nad: 920 }
};

function gladko(t) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

// R01, wymiary z r01-suwnice.py. Dziewięć par żeber zastępujemy dwiema
// lampami. Środek światła przechodzi płynnie między sąsiednimi żebrami,
// pod suwnicą przesuwa się ku reflektorom na spodzie belki poprzecznej.
function oswietlPochylnie(dok, kamera, x, y, z) {
  const { p, c, s, ustaw } = dok;
  const dx = x - p.x, dy = y - p.y, u = dx * c + dy * s, v = dy * c - dx * s;
  const os = u > 0 ? 3110 : -3110, bok = Math.abs(u - os);
  if (bok >= 1450 || v <= -1100 || v >= 11700 || Math.abs(z) >= 1280) return ustaw();
  const oko = kamera.matrixWorld.elements;
  const ex = x - oko[12], ey = y - oko[13], ez = z - oko[14];
  const odOka = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (odOka >= 15000) return ustaw();
  const zasieg = gladko((1450 - bok) / 420) * gladko((1280 - Math.abs(z)) / 500)
    * gladko((v + 1100) / 1500) * gladko((11700 - v) / 1940) * gladko((15000 - odOka) / 6000);
  const krok = Math.max(0, Math.min(8, (v - 400) / 1170));
  const i = Math.floor(krok), t = krok - i;
  const zebro = 400 + (i + gladko(t)) * 1170;
  const belka = os > 0 ? 3810 : 6640, pod = gladko(1 - Math.abs(v - belka) / 1050);
  const a = zebro + (belka - zebro) * pod;
  const rozstaw = 1220 - 480 * pod, h = 370 + 835 * pod;
  const miedzy = 4 * t * (1 - t);
  const moc = zasieg * (1.85 - 0.6 * miedzy * miedzy + 0.6 * pod);
  ustaw(kamera, p.x + os * c - a * s, p.y + os * s + a * c, h, rozstaw * c, rozstaw * s, moc);
}

export const modulStoczni = {
  nazwa: 'stocznia',
  wlaczona: false,
  wariant: null,
  uklad: null,
  obraz: null,
  dok: null,

  async start(ctx) {
    this.dok?.ustaw();
    this.dok = null;
    const R = ctx.przelaczniki;
    if (!R || typeof R.dodaj !== 'function') return;
    this.wariant = wariantStoczni(R.ma?.(PRZELACZNIK_STOCZNI.id) ? R.wartosc(PRZELACZNIK_STOCZNI.id) : R.dodaj(PRZELACZNIK_STOCZNI));
    this.wlaczona = !!this.wariant;
    if (!this.wlaczona) return;
    // okręty na starcie (scena = początek fizyki + fizyka); gracz pierwszy
    const omin = [];
    const fiz = ctx.fiz, u = ctx.u;
    for (const ok of [fiz?.gracz, ...(fiz?.kukly || [])]) {
      const b = ok?.model?.bodies?.[0];
      if (!b) continue;
      omin.push({ x: u.X + b.pos.x, y: u.Y + b.pos.y, r: ok.d?.promien || 1000 });
    }
    const we = wejscieStoczni(ctx.uklad, omin, this.wariant);
    if (!we) { ctx.zglos?.('stocznia: brak ringu Ziemi'); return; }
    this.uklad = ukladStoczni(we);
    if (!this.uklad.n) { ctx.zglos?.('stocznia: brak wolnego łuku przy starcie'); return; }
    const { KlockiStoczni3D } = await import('../../3d/ringStocznia/klockiStoczni3D.js');
    let porty = [];
    if (this.wariant === 'C') {
      const { wczytajPortyC } = await import('../../3d/ringStocznia/portyC.js');
      try { porty = await wczytajPortyC(this.uklad.punkty.porty); }
      catch (e) { ctx.zglos?.('stocznia: ' + e.message); }
    }
    this.obraz = new KlockiStoczni3D(this.uklad, { kierunekSlonca: ctx.okr3d?.kierunekSlonca || null, porty });
    if (!this.obraz.dodaj()) { ctx.zglos?.('stocznia: obraz nie wstał (Core3D bez sceny)'); return; }
    if (this.wariant === 'C') {
      const { ustawSwiatloKanalu } = await import('../../3d/swiatloKanalu.js');
      this.kanal = ustawSwiatloKanalu;
      const p = porty.find(port => port.p.id === 'R01')?.p;
      if (p) {
        const { ustawSwiatloDoku } = await import('../../3d/okretySzkielet/swiatloKadluba.js');
        this.dok = { p, c: Math.cos(p.kurs), s: Math.sin(p.kurs), ustaw: ustawSwiatloDoku,
          kierunek: this.obraz.U.slonce.value.clone(), przesuniecie: [0, 0, 0],
          model: this.obraz.grupa.getObjectByName('RingStocznia:R01') };
        this.cienPortu(ctx);
      }
      R.dodaj({ ...PODEJSCIE_C, przyZmianie: () => this.podejscie(ctx) });
      await this.podejscie(ctx);
    }
  },

  podejscie(ctx) {
    this.dok?.ustaw();
    const wybrane = ctx.przelaczniki.wartosc(PODEJSCIE_C.id);
    const p = this.uklad.punkty.podejscia[wybrane];
    // Zablokowana kamera widzi promieniową bramę C03 prawie z boku. Zaczynamy nisko za rufą.
    const k = ctx.kam;
    przelaczTryb(k, 'wolna');
    const widok = KADRY_STOCZNI[wybrane] || KADR_BRAMY;
    k.az = k.azCel = Math.atan2(-Math.cos(p.kurs), Math.sin(p.kurs)) * 180 / Math.PI + widok.obrot;
    k.kat = k.katCel = widok.kat;
    k.zoom = k.zoomCel = k.viewH / widok.wysokosc;
    for (const przes of [k.przes, k.przesCel, k.ofs]) {
      przes.fill(0);
      przes[2] = widok.nad;
    }
    return ctx.F.ustawGracza(p.x - ctx.u.X, p.y - ctx.u.Y, p.z, p.kurs);
  },

  akcja(id, ctx) {
    if (id !== 'scena.reset' || !this.uklad?.punkty.start) return false;
    // Oba rozkazy w jednej kolejce workera. Nie zmieniamy pozy w lustrze fizyki.
    ctx.F.reset();
    this.podejscie(ctx);
    return true;
  },

  poKamerze(ctx, t) {
    if (this.wariant !== 'C' || !this.obraz) return;
    const r = ctx.okr3d.obrazGracza()?.rama, p = r?.pos;
    if (p) this.obraz.przekroj(ctx.u.X + p[0], ctx.u.Y + p[1], p[2], t.cam.position.z, r.R);
    else this.obraz.U.atlas.value.z = 1e6;
  },

  // Słońce widziane z nieruchomego portu. Ruch kamery nie zmienia rzutu
  // i nie wymaga ponownego wypiekania cienia architektury.
  cienPortu(ctx) {
    const d = this.dok, sun = ctx.uklad?.SUN;
    if (!d?.kierunek || !sun) return;
    const v = przesuniecieSwiatla(sun.x - d.p.x, -sun.y - d.p.y, d.przesuniecie);
    d.kierunek.set(v[0], v[1], v[2]).normalize();
    d.model?.material?.aktualizujCienTN?.(d.kierunek);
  },

  przedRenderem(ctx) {
    const widok = this.wlaczona && this.wariant === 'C' && this.obraz?.grupa?.visible;
    this.kanal?.(widok ? ctx.Core3D.cameraPersp : null, this.uklad);
    const d = this.dok;
    if (!d) return;
    if (!widok || !d.model?.visible) return d.ustaw();
    this.cienPortu(ctx);
    const p = ctx.okr3d.obrazGracza()?.rama.pos;
    if (!p) return d.ustaw();
    oswietlPochylnie(d, ctx.Core3D.cameraPersp, ctx.u.X + p[0], ctx.u.Y + p[1], p[2]);
  },

  hak() {
    const m = this;
    return {
      stan: () => {
        const u = m.uklad;
        return {
          wlaczona: m.wlaczona, wariant: m.wariant, n: u ? u.n : 0, luk: u ? u.luk : null, okno: u ? u.okno : null, wymiary: u ? u.wymiary : null,
          przekroj: u ? u.przekroj : null, punkty: u ? u.punkty : null, komorki: u ? u.komorki : null,
          poczatek: u ? u.poczatek : null, srodekRingu: u ? u.srodekRingu : null, rim: u ? u.rim : null,
          obraz: m.obraz ? { ...m.obraz.stats } : null
        };
      },
      pokaz(wl = true, ktora = null) {
        if (!wl && !ktora) m.dok?.ustaw();
        return m.obraz ? m.obraz.pokaz(wl, ktora) : false;
      }
    };
  }
};
