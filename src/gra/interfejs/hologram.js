// ============================================================
// NOWA GRA — HOLOGRAM OKRĘTU W KOKPICIE (klej strony): okręt gracza w powłoce tarczy po lewej stronie kopuły zamiast łuków
// KADŁUB / TARCZA (decyzja użytkownika 2026-12-22: „Jeden hologram”). Rysuje `src/3d/hologram/` (renderer Core3D, po poście,
// pod DOM-em kokpitu); tu są: wczytanie bryły (LOD 1 i 2 okrętu gracza), miejsce na ekranie, zdarzenia trafień, rytm.
//
// DANE: lustro okrętu (`fiz.gracz` — `uszkodzenia` z migawki, stan płyt, zerwane belki, `wnStan`, `tarcza`), wygładzone
// odczyty kokpitu (`kokpit.vitals` — te same co łuki) i zdarzenia walki `fiz.walka.zd` (pakiet raz, po tożsamości).
// RYTM: ruch hologramu 60 Hz (`RYTM`), kwad z ostatnim obrazem — w każdej klatce, bo kanwa jest co klatkę malowana od nowa.
// CZAS: czas gry strony — w pauzie hologram stoi. ROZGRZEWKA: po pierwszym renderze strony, pod kurtyną (`Core3D.warmup.run`).
// Brak plików LOD, tarczy modelu albo błąd → zostają łuki na kopule.
// PRZEŁĄCZNIK TYMCZASOWY (F2, na żywo) — czeka na decyzję użytkownika, czy łuki znikają z gry (reguła `interfejs-gry`).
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

export const PRZELACZNIK_HOLOGRAMU = Object.freeze({
  id: 'hologramOkretu',
  nazwa: 'Kadłub i tarcza w kokpicie',
  krotko: 'kadłub i tarcza',
  opis: 'Hologram: model okrętu w powłoce tarczy pokazuje, gdzie oberwał, a dwa łuki leżą pod nim. Łuki: dawny kokpit, bez modelu.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'hologram', etykieta: 'hologram okrętu' }),
    Object.freeze({ wartosc: 'luki', etykieta: 'dwa łuki' })
  ]),
  domyslna: 'hologram',
  tryb: 'naZywo'
});

/** Miejsce hologramu w jednostkach kokpitu (`kokpit.scale` px): środek od środka okna, dół od dołu okna, wymiary, odstęp liczb. */
export const UKLAD_HOLOGRAMU = Object.freeze({ odSrodka: 436, odDolu: 78, sz: 380, wy: 226, odstep: 5, liczby: 24 });
/** [s] odstęp między rysunkami okrętu (kwad z ostatnim obrazem idzie w każdej klatce). */
const RYTM = 1 / 60;
/** [s] po ostatnim trafieniu hologram świeci pełną mocą, potem przygasa. */
const CZUWANIE = 4;
/** Trafienie pola uznawane za ciężkie [HP]. */
const CIEZKIE = 200;
/** Kierunek od okrętu do kamery (z prawej burty, od rufy i z góry — dziób w prawo) i góra kadru w ramie okrętu. */
const KAMERA = new Vector3(-0.32, -0.80, 0.56), GORA = new Vector3(0, 0, 1);

export class HologramKokpitu {
  constructor(kokpit) {
    this.kokpit = kokpit;
    this.holo = null; this.widok = null; this.wl = false; this.okret = null;
    this.rytm = RYTM;                                        // [s] 0 — okręt rysowany w każdej klatce (narzędzia: pomiar kosztu)
    this.czas = 0; this._doRysunku = 0; this._uwaga = 1; this._ostTraf = -1e9; this._ostZd = null;
    this._uk = { W: 0, H: 0, s: 0, pr: 0 };
    this._z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 };
    this._q = [0, 0, 0]; this._l = { x: 0, y: 0 }; this._p = { x: 0, y: 0 };
    this._rozgrzany = false; this._przerwa = true;
    /** (powód) — hologram zgasł po błędzie i oddał łuki; ustawia moduł interfejsu. */
    this.naBlad = null;
    this.stat = { budowaMs: 0, ms: 0, trafienPola: 0, trafienKadluba: 0, blad: '' };
  }

  /** Bryła i linie z LOD okrętu gracza; false — zostają łuki (`stat.blad` mówi, czego brakuje). */
  async zbuduj(fiz, uwagi) {
    const ok = fiz.gracz, K = ok ? ksztaltTarczy(ok.d) : null, lod = {};
    if (!K) { this.stat.blad = 'brak okrętu gracza albo tarczy modelu'; return false; }
    await wczytajLod([ok.d.klucz], (k, l, ab) => { lod[l] = ab; }, uwagi, [1, 2]);
    if (!lod[1] || !lod[2]) { this.stat.blad = `brak LOD 1 / 2 (${ok.d.klucz})`; return false; }
    const t0 = performance.now(), P0 = ok.model.P0;
    let bryla, linie;
    try { bryla = odczytajLod(lod[1], ok.d, OBJ_MAT); linie = odczytajLod(lod[2], ok.d, OBJ_MAT); } catch (e) {
      this.stat.blad = `LOD 1 / 2 (${ok.d.klucz}): ${e.message}`; return false;
    }
    this.holo = new HologramOkretu({ renderer: Core3D.renderer, d: ok.d, sz: ok.sz, P0, lod: bryla, lodLinii: linie, objMat: OBJ_MAT, K,
      wn: wnetrznosciModelu(ok.d, ok.sz, P0), los: prng(0x401067) });
    this.widok = this.holo.dodajWidok({ nazwa: 'kokpit', fov: 18, margines: 0.10, okret: true, tarcza: true, pierscien: true, pasmo: 0.55, tryb: PIERSCIEN.oba });
    this.stat.budowaMs = Math.round(performance.now() - t0);
    return true;
  }

  /** Hologram (true) albo łuki na kopule (false) — na żywo. */
  ustaw(wl) {
    this.wl = !!wl && !!this.holo;
    this.kokpit.ustawLuki(!this.wl);
    this.kokpit.ustawOdczyty(this.wl ? 'obok' : 'barki');
    this._uk.W = 0;                                          // układ i miejsce liczb od nowa
    this._doRysunku = 0;
  }

  /** Błąd obrazu hologramu: gaśnie do przeładowania strony, na kopułę wracają łuki. */
  zgas(powod) {
    this.holo = null; this.stat.blad = powod;
    this.ustaw(false);
    this.naBlad?.(powod);
  }

  /** Miejsce hologramu, liczb i strefy interfejsu — po zmianie okna, skali kokpitu albo gęstości kanwy. */
  _uloz(W, H, s, pr, strefa) {
    const U = this._uk, h = this.holo, w = this.widok, m = UKLAD_HOLOGRAMU, k = this.kokpit;
    U.W = W; U.H = H; U.s = s; U.pr = pr;
    const x = W / 2 - (m.odSrodka + m.sz / 2) * s, y = H - (m.odDolu + m.wy) * s;
    h.ustawProstokat(w, x, y, m.sz * s, m.wy * s, W, H);
    h.ustawKamere(w, KAMERA, GORA);
    const yl = h.dolPierscienia(w) + m.odstep * s;
    h.lukNaEkranie(w, -0.5, this._l); h.lukNaEkranie(w, 0.5, this._p);
    k.polozOdczyt('hp', this._l.x, yl, 0.5); k.polozOdczyt('tarcza', this._p.x, yl, 0.5);
    strefa.x0 = x; strefa.y0 = y; strefa.x1 = x + m.sz * s; strefa.y1 = yl + m.liczby * s;
  }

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
      h.trafieniePola(Z[o + 1], Z[o + 2], Z[o + 3], ciezki ? Math.min(1.3, 0.75 + obr / 2400) : 0.38, ciezki ? 150 : 85);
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
   * Klatka po `Core3D.render()` i po kokpicie. o: { fiz, dt (czas gry klatki, 0 w pauzie), dtK (czas klatki), W, H, widac (interfejs
   * na ekranie), strefa (prostokąt interfejsu hologramu, px CSS) }.
   */
  klatka(o) {
    const h = this.holo;
    if (!h) return;
    const t0 = performance.now(), { fiz, strefa } = o, ok = fiz.gracz;
    if (!this._rozgrzany) {
      this._rozgrzany = true;
      Core3D.warmup.run('hologram okrętu', () => h.rozgrzej()).catch((e) => this.zgas(`rozgrzewka — ${e?.stack || e}`));
    }
    this.czas += o.dt;
    if (!this.wl || !o.widac || !ok) {
      this._przerwa = true; this._doRysunku = 0; this._uk.W = 0;
      strefa.x0 = strefa.y0 = strefa.x1 = strefa.y1 = 0;
      return;
    }
    // okręt od nowa (reset) albo powrót po przerwie: to, co już zniszczone, znika bez odlotów (`przywiaz`)
    if (this._przerwa || ok !== this.okret) { this._przerwa = false; this.okret = ok; this._ostTraf = -1e9; h.przywiaz(ok); }
    this.zdarzenia(fiz);
    const k = this.kokpit, U = this._uk, pr = Core3D.renderer.getPixelRatio();
    if (U.W !== o.W || U.H !== o.H || U.s !== k.scale || U.pr !== pr) { this._uloz(o.W, o.H, k.scale, pr, strefa); this._doRysunku = 0; }
    const v = k.vitals, z = this._z, w = this.widok;
    // spokój (pole pełne, nic nie trafia) — hologram przygasa jak reszta odczytów kokpitu, trafienie zapala go od razu
    if (v.hull.hit > 0 || v.shield.hit > 0) this._ostTraf = this.czas;
    const cel = this.czas - this._ostTraf < CZUWANIE || v.hull.shown < 0.35 || v.shield.shown < 0.995 ? 1 : 0;
    this._uwaga += (cel - this._uwaga) * (1 - Math.exp(-o.dtK * (cel > this._uwaga ? 14 : 1.6)));
    this._doRysunku -= o.dtK;
    const nowy = this._doRysunku <= 0;
    if (nowy) {
      this._doRysunku = Math.max(-this.rytm, this._doRysunku) + this.rytm;
      z.kadlub = v.hull.shown; z.kadlubDuch = v.hull.ghost; z.kadlubTraf = Math.min(1, v.hull.hit * 3);
      z.tarcza = v.shield.shown; z.tarczaDuch = v.shield.ghost; z.tarczaTraf = Math.min(1, v.shield.hit * 3);
      w.jasnosc = 0.70 + 0.30 * this._uwaga;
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
