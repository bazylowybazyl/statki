// ============================================================
// NOWA GRA — HOLOGRAM OKRĘTU NA PASIE WALKI (klej strony): okręt gracza widziany z góry, dziobem w prawo. Pokazuje, gdzie
// oberwał (decyzja użytkownika 2026-12-22: „Jeden hologram”; od 2026-12-25 leży na pasie, a tarczę rysuje obrys — `powloka.js`,
// `pas.js`). Rysuje `src/3d/hologram/` (renderer Core3D, po poście, pod kanwą pasa); tu są: wczytanie bryły (LOD 1 i 2 okrętu
// gracza), miejsce na ekranie, zdarzenia trafień, rytm.
//
// DANE: lustro okrętu (`fiz.gracz` — `uszkodzenia` z migawki, stan płyt, zerwane belki, `wnStan`, `tarcza`), wygładzone
// odczyty pasa (`kokpit.vitals`) i zdarzenia walki `fiz.walka.zd` (pakiet raz, po tożsamości).
// RYTM: ruch hologramu 60 Hz (`RYTM`), kwad z ostatnim obrazem — w każdej klatce, bo kanwa jest co klatkę malowana od nowa.
// CZAS: czas gry strony — w pauzie hologram stoi. ROZGRZEWKA: po pierwszym renderze strony, pod kurtyną (`Core3D.warmup.run`).
// Brak plików LOD, tarczy modelu albo błąd → na pasie zostają same liczby.
// ============================================================
import { Vector3 } from 'three/webgpu';
import { Core3D } from '../../3d/core3d.js';
import { wyslijZgloszenia } from '../../3d/zbieraczZgloszen.js';
import { HologramOkretu, PIERSCIEN } from '../../3d/hologram/hologram.js';
import { odczytajLod } from '../../3d/okretySzkielet/lod.js';
import { OBJ_MAT } from '../../3d/okretySzkielet/partia.js';
import { ksztaltTarczy } from '../../okrety-szkielet/tarcze/ksztalt.js';
import { wnetrznosciModelu } from '../../okrety-szkielet/wnetrznosci/dane.js';
import { ZD_ROZDZIAL, ZD_TARCZA, ZD_TRAF, ZD_ZESTRZELENIE } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { prng } from '../../okrety-szkielet/stale.js';
import { wczytajLod } from '../lod.js';
import { OKRET } from './pas.js';
import { wypieczPowloke } from './powloka.js';

/** [s] odstęp między rysunkami okrętu (kwad z ostatnim obrazem idzie w każdej klatce). */
const RYTM = 1 / 60;
/** [s] po ostatnim trafieniu hologram świeci pełną mocą, potem przygasa. */
const CZUWANIE = 4;
/** Trafienie pola uznawane za ciężkie [HP]. */
const CIEZKIE = 200;
/** Kierunek od okrętu do kamery (z góry) i góra kadru w ramie okrętu (lewa burta): dziób w prawo. */
const KAMERA = new Vector3(0, 0, 1), GORA = new Vector3(0, 1, 0);

export class HologramKokpitu {
  constructor(kokpit) {
    this.kokpit = kokpit;
    this.holo = null; this.widok = null; this.wl = false; this.okret = null;
    this.rytm = RYTM;                                        // [s] 0 — okręt rysowany w każdej klatce (narzędzia: pomiar kosztu)
    this.czas = 0; this._doRysunku = 0; this._uwaga = 1; this._ostTraf = -1e9; this._ostZd = null;
    this._uk = { W: 0, H: 0, x: 0, y: 0, s: 0, pr: 0, obrys: 0 };
    this._z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 };
    this._q = [0, 0, 0]; this._p = { x: 0, y: 0 }; this._lod = null; this._miejsce = { x: 0, y: 0, w: 0, h: 0 };
    this._rozgrzany = false; this._przerwa = true;
    /** (powód) — hologram zgasł po błędzie; ustawia moduł interfejsu. */
    this.naBlad = null;
    this.stat = { budowaMs: 0, ms: 0, trafienPola: 0, trafienKadluba: 0, blad: '' };
  }

  /** Bryła i linie z LOD okrętu gracza; false — zostają same liczby (`stat.blad` mówi, czego brakuje). */
  async zbuduj(fiz, uwagi, grodzieBellatora = false) {
    const ok = fiz.gracz, K = ok ? ksztaltTarczy(ok.d) : null, lod = {};
    if (!K) { this.stat.blad = 'brak okrętu gracza albo tarczy modelu'; return false; }
    await wczytajLod([ok.d.klucz], (k, l, ab) => { lod[l] = ab; }, uwagi, [1, 2], grodzieBellatora);
    if (!lod[1] || !lod[2]) { this.stat.blad = `brak LOD 1 / 2 (${ok.d.klucz})`; return false; }
    const t0 = performance.now(), P0 = ok.model.P0;
    let bryla, linie;
    try { bryla = odczytajLod(lod[1], ok.d, OBJ_MAT); linie = odczytajLod(lod[2], ok.d, OBJ_MAT); } catch (e) {
      this.stat.blad = `LOD 1 / 2 (${ok.d.klucz}): ${e.message}`; return false;
    }
    this.holo = new HologramOkretu({ renderer: Core3D.renderer, d: ok.d, sz: ok.sz, P0, lod: bryla, lodLinii: linie, objMat: OBJ_MAT, K,
      wn: wnetrznosciModelu(ok.d, ok.sz, P0), los: prng(0x401067) });
    this.widok = this.holo.dodajWidok({ nazwa: 'pas', fov: 10, margines: 0.13, okret: true, tarcza: false, pierscien: false, tryb: PIERSCIEN.oba });
    this._lod = { pos: linie.pos, idx: linie.idx };
    this.stat.budowaMs = Math.round(performance.now() - t0);
    this.wl = true;
    return true;
  }

  async zwolnij() {
    const h = this.holo;
    this.wl = false;
    this.okret = null;
    await this._rozgrzewka;
    h?.zwolnij();
    this.holo = null;
  }

  /** Błąd obrazu hologramu: gaśnie do przeładowania strony, na pasie zostają liczby. */
  zgas(powod) {
    this.holo = null; this.wl = false; this.stat.blad = powod;
    this.kokpit.pas.ustawObrys(null);
    this.naBlad?.(powod);
  }

  /** Miejsce hologramu — po zmianie okna, układu gracza albo gęstości kanwy. M — układ rysunku okrętu (`ukladGracza.js`). */
  _uloz(W, H, M, pr) {
    const U = this._uk, h = this.holo, w = this.widok, m = this._miejsce, { s } = M;
    U.W = W; U.H = H; U.x = M.x; U.y = M.y; U.s = s; U.pr = pr;
    m.x = M.x + OKRET.x * s; m.y = M.y + OKRET.y * s; m.w = OKRET.w * s; m.h = OKRET.h * s;
    h.ustawProstokat(w, m.x, m.y, m.w, m.h, W, H);
    h.ustawKamere(w, KAMERA, GORA);
  }
  /** Obrys tarczy w nowej skali. W trakcie zmiany rozmiaru na makiecie pas rozciąga dotychczasowy, bo wypiek trwa kilkanaście ms. */
  _obrys() {
    const U = this._uk, k = U.s * this.kokpit.ekran.dpr; if (k === U.obrys || (U.obrys && this.kokpit.ciagnie)) return;
    U.obrys = k; this.kokpit.pas.ustawObrys(wypieczPowloke(this.holo, this.widok, this._lod, this._miejsce, U.s, this.kokpit.ekran.dpr));
  }
  /** Punkt ramy okrętu → jednostki okna okrętu na pasie (błysk obrysu w miejscu trafienia). */
  _naPas(x, y, z) { const p = this.holo.naEkran(this.widok, x, y, z, this._p), m = this._miejsce, s = this._uk.s || 1; p.x = (p.x - m.x) / s; p.y = (p.y - m.y) / s; return p; }

  /** Trafienia gracza z pakietu walki: błysk pola (rama okrętu) i rozbłysk płyt w miejscu trafienia. */
  zdarzenia(fiz) {
    const zd = fiz.walka?.zd;
    if (!zd || zd === this._ostZd) return;
    this._ostZd = zd;
    const ok = fiz.gracz, h = this.holo;
    if (!ok || !h || ok !== this.okret || this._przerwa) return;
    for (let i = 0; i < zd.nTarcz; i++) {
      const Z = zd.tarcze, o = i * ZD_TARCZA;
      if (Z[o] !== ok.id) continue;
      const obr = Z[o + 7], ciezki = obr > CIEZKIE;
      const p = this._naPas(Z[o + 1], Z[o + 2], Z[o + 3]);
      this.kokpit.pas.trafienieTarczy(p.x, p.y, ciezki ? 1 : 0.55);
      this._ostTraf = this.czas; this.stat.trafienPola++;
    }
    for (let i = 0; i < zd.nTrafien; i++) {
      const Z = zd.trafienia, o = i * ZD_TRAF, rodzaj = Z[o + 12];
      if (Z[o + 10] !== ok.id || rodzaj === ZD_ZESTRZELENIE || rodzaj === ZD_ROZDZIAL) continue;
      ok.model.doRamy(Z[o], Z[o + 1], Z[o + 2], this._q);
      h.trafienieKadluba(this._q[0], this._q[1], this._q[2], rodzaj === RODZAJ.RAKIETA ? 130 : Z[o + 11] > 0 ? 80 : 55);
      this._ostTraf = this.czas; this.stat.trafienKadluba++;
    }
  }

  /**
   * Klatka po `Core3D.render()` i po pasie. o: { fiz, dt (czas gry klatki, 0 w pauzie), dtK (czas klatki), W, H, widac (interfejs
   * na ekranie) }.
   */
  klatka(o) {
    const h = this.holo;
    if (!h) return;
    const t0 = performance.now(), { fiz } = o, ok = fiz.gracz;
    if (!this._rozgrzany) {
      this._rozgrzany = true;
      this._rozgrzewka = Core3D.warmup.run('hologram okrętu', () => h.rozgrzej()).catch((e) => this.zgas(`rozgrzewka — ${e?.stack || e}`));
    }
    this.czas += o.dt;
    if (!this.wl || !o.widac || !ok) {
      this._przerwa = true; this._doRysunku = 0;
      return;
    }
    // okręt od nowa (reset) albo powrót po przerwie: to, co już zniszczone, znika bez odlotów (`przywiaz`)
    if (this._przerwa || ok !== this.okret) { this._przerwa = false; this.okret = ok; this._ostTraf = -1e9; h.przywiaz(ok); }
    this.zdarzenia(fiz);
    const k = this.kokpit, U = this._uk, M = k.uklad.miejsca.okret, pr = Core3D.renderer.getPixelRatio();
    if (U.W !== o.W || U.H !== o.H || U.x !== M.x || U.y !== M.y || U.s !== M.s || U.pr !== pr) { this._uloz(o.W, o.H, M, pr); this._doRysunku = 0; }
    this._obrys();
    const v = k.vitals, z = this._z, w = this.widok;
    // spokój (pole pełne, nic nie trafia) — hologram przygasa, trafienie zapala go od razu
    if (v.hull.hit > 0 || v.shield.hit > 0) this._ostTraf = this.czas;
    const cel = this.czas - this._ostTraf < CZUWANIE || v.hull.shown < 0.35 || v.shield.shown < 0.995 ? 1 : 0;
    this._uwaga += (cel - this._uwaga) * (1 - Math.exp(-o.dtK * (cel > this._uwaga ? 14 : 1.6)));
    this._doRysunku -= o.dtK;
    const nowy = this._doRysunku <= 0;
    if (nowy) {
      this._doRysunku = Math.max(-this.rytm, this._doRysunku) + this.rytm;
      z.kadlub = v.hull.shown; z.kadlubDuch = v.hull.ghost; z.kadlubTraf = Math.min(1, v.hull.hit * 3);
      z.tarcza = v.shield.shown; z.tarczaDuch = v.shield.ghost; z.tarczaTraf = Math.min(1, v.shield.hit * 3);
      w.jasnosc = 0.82 + 0.18 * this._uwaga;
      h.klatka(this.czas, z);
    }
    w.wl = true;
    h.rysuj(nowy);
    wyslijZgloszenia();
    this.stat.ms += (performance.now() - t0 - this.stat.ms) * 0.05;
  }

  /** Stan dla narzędzi. */
  stan() {
    const h = this.holo, w = this.widok;
    return { jest: !!h, wl: this.wl, gotowy: !!h?.gotowy, ...this.stat, ms: +this.stat.ms.toFixed(3), uwaga: +this._uwaga.toFixed(2),
      model: h ? h.d.klucz : null, trojkatow: h?.nTrojkatow || 0, plytek: h?.nPlytek || 0, rysunki: h?.stat.rysunki || 0, wysylki: h?.stat.wysylki || 0,
      prostokat: w ? { ...w.px } : null, cel: w ? [w.rt.width, w.rt.height] : null, uszkodzenia: this.okret?.uszkodzenia ? this.okret.uszkodzenia.length : 0 };
  }
}
