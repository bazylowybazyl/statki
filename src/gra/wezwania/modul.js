// ============================================================
// NOWA GRA — MODUŁ WEZWAŃ (klawisz G): okręty z rezerwy przeciągane na pole walki albo na radar, cała flota przy graczu, szyk rysowany linią. Prośba użytkownika 2026-12-25:
// „w stylu empire at war - ikonki/sylwetki statkow przeciagane do gry - tam gdzie przeciagniesz tam sie pojawia statek. Przyzwanie calej floty albo na pozycje gracza albo rysowane na mapie”.
//
// To tylko KLEJ STRONY: rezerwę, odliczanie, dolot i eskortę liczy rdzeń (`src/okrety-szkielet/wezwania/`) na lustrze fizyki, a świat zmieniają rozkazy `ctx.F`. Panel (`panel.js`) to DOM,
// zapowiedzi rysuje `pole.js`, światło przylotu `przylot.js`. Rezerwa idzie za frakcją okrętu gracza; wezwane okręty są zawsze po stronie `tn`, czyli moje.
// Panel bitew testowych (`[`) jest osobny i rezerwy nie rusza.
// ============================================================
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { Wezwania } from '../../okrety-szkielet/wezwania/wezwania.js';
import { barwyOkretu } from '../interfejs/barwy.js';
import { ekran, otworzWarstwe, warstwa, zamknijWarstwe } from '../interfejs/ekran.js';
import { ustawEkran, utworzEkran } from '../interfejs/rysik.js';
import { kuleFizyki } from '../naped/kule.js';
import { graNaFizyke } from '../uklad.js';
import { PanelWezwan, okretow } from './panel.js';
import { PoleWezwan } from './pole.js';
import { ObrazPrzylotu } from './przylot.js';
import { OPIS, wczytajSylwetki } from './sylwetki.js';
import { plytaRingu } from './teren.js';

const ID = 'wezwania';
/** [s] tyle samo zdarzeń naraz idzie jednym komunikatem; [ms] tyle nad wieżyczką stoi nowo wybrany cel podróży. */
const RAZEM = 0.5, CEL_PODROZY = 6200;

export const modulWezwan = {
  nazwa: ID, W: null,

  start(ctx) {
    const g = ctx.fiz.gracz; if (!g) return; this.ctx = ctx; this.E = utworzEkran(); this.zbiorcze = []; this.wybrany = undefined; this.celDo = 0;
    const teren = { kule: kuleFizyki(ctx.uklad, ctx.u), ringi: [] }; let ring = null, prz = null;
    const W = this.W = new Wezwania(ctx.fiz, barwyOkretu(MODELE_SZKIELETU[g.d.klucz]), {
      dodaj: (klucz, m) => ctx.F.dodajOkret(klucz, m), usun: (id) => ctx.F.usunOkret(id), ai: (co, id, v) => ctx.F.ai(co, id, v),
      // ściany ringu zna dokładnie prześwit reżysera kadru (`stocznia/przeswitOka.js`)
      teren: () => { const r = ctx.kam.ring?.u || null, P = ctx.kam.ring?.rezyser?.P || null; if (r !== ring || P !== prz) { ring = r; prz = P; teren.ringi = r ? [plytaRingu(r, ctx.u, P)] : []; } return teren; },
      zdarzenie: (co, q, opis) => this._zdarzenie(co, q, opis)
    });
    wczytajSylwetki(W.typy.map((t) => t.klucz)); this.pole = new PoleWezwan(); this.obraz = new ObrazPrzylotu(ctx);
    const _p = { x: 0, y: 0 }, _f = [0, 0], I = () => ctx.hak.interfejs, fizyka = (q) => { graNaFizyke(ctx.u, q.x, q.y, _f); return { x: _f[0], y: _f[1] }; };
    this.panel = new PanelWezwan(W, {
      pole: (x, y) => this.pole.naSwiat(x, y, _p), radar: (x, y) => { const q = I().radar3d.naSwiat(x, y); return q && fizyka(q); }, cel: () => { const q = I().celNamiaru(); return q && fizyka(q); },
      encja: (id) => I().swiat().npcs.find((e) => e._ok?.id === id) || null, gracz: () => I().swiat().gracz, podroz: () => !!ctx.fiz.napedStan?.podroz || performance.now() < this.celDo,
      wejscieRadaru: () => I().radar3d.widok().we, pole2d: this.pole, komunikat: (txt, ton) => ctx.komunikat?.(txt, ton), zamknij: () => zamknijWarstwe(ID), kanwa: ctx.kanwa
    });
    ctx.F.naZmianeOkretow.push(co => {
      if (co === 'reset') W.reset();
      else if (co === 'gracz' && W.zmienFrakcje(barwyOkretu(MODELE_SZKIELETU[ctx.fiz.kluczGracza]))) {
        wczytajSylwetki(W.typy.map(t => t.klucz));
        this.panel.odswiezKarty();
      } else return;
      this.panel.odNowa(); this.obraz.wyczysc(); this.zbiorcze.length = 0;
    });
  },

  akcja(id) {
    if (!this.W) return false;
    if (id === 'interfejs.zamknij') return this.panel.przerwij();      // Esc: najpierw niesione okręty albo rysowanie, potem cała warstwa
    if (id !== 'wezwania.otworz') return false; if (zamknijWarstwe(ID)) return true;
    const k = document.body.classList; if (ekran() || k.contains('bez-hud') || k.contains('w-doku')) return true;
    otworzWarstwe(ID, () => this.panel.pokaz(false)); this.panel.pokaz(true); return true;
  },

  _zdarzenie(co, q, opis) {
    const mowi = this.ctx.komunikat, nazwa = `${OPIS[q.klucz].nazwa} ${q.numer}`;
    if (co === 'wyjscie') this.obraz.dodaj(q, false); else if (co === 'odlot') { this.obraz.dodaj(q, true); mowi?.(`${nazwa} wraca do rezerwy`); }
    else if (co === 'stanal') mowi?.(`${nazwa} ${OPIS[q.klucz].dolaczyl} do floty`, 'ok'); else if (co === 'stracony') mowi?.(`Stracony okręt: ${nazwa}`, 'warn');
    else if (co === 'daleko' || opis === 'daleko') this._razem('daleko', `${nazwa} wraca do rezerwy, jesteś za daleko`, (n) => `${okretow(n)} wraca do rezerwy, jesteś za daleko`, 'warn');
    else if (co === 'brak') { const t = opis === 'limit' ? 'Więcej okrętów naraz nie wejdzie do walki' : `Brak miejsca na przylot: ${opis}`; this._razem(opis, t, (n) => `${t} (${okretow(n)})`, 'warn'); }
  },
  _razem(klucz, jeden, wiele, ton) { const z = this.zbiorcze.find((q) => q.klucz === klucz); if (z) z.n++; else this.zbiorcze.push({ klucz, jeden, wiele, ton, n: 1, t: this.W.czas }); },

  poKrokuFizyki(ctx) {
    const W = this.W, Z = this.zbiorcze; if (!W) return; W.krok(DT);
    for (let i = Z.length - 1; i >= 0; i--) if (W.czas - Z[i].t >= RAZEM) { const z = Z[i]; Z.splice(i, 1); ctx.komunikat?.(z.n === 1 ? z.jeden : z.wiele(z.n), z.ton); }
  },
  przedRenderem(ctx, t) { if (this.W) this.obraz.klatka(this.W.okrety, t.dtGry, t.cam); },
  poRenderze(ctx, t) {
    if (!this.W) return; const w = ctx.hak.naped?.wybrany?.() ?? null; if (w !== this.wybrany) { if (this.wybrany !== undefined) this.celDo = performance.now() + CEL_PODROZY; this.wybrany = w; }
    this.pole.ustaw(ctx); this.panel.klatka(t.teraz); this.pole.klatka(ustawEkran(this.E, ctx.okno.W, ctx.okno.H, devicePixelRatio || 1), this.W.okrety, this.panel.otwarty ? this.panel.P : null, t.dtGry);
  },

  hak() {
    const m = this;
    return {
      otworz: () => warstwa() === ID || m.akcja('wezwania.otworz'), zamknij: () => zamknijWarstwe(ID), wnetrze: () => ({ W: m.W, panel: m.panel, pole: m.pole, obraz: m.obraz }),
      /** Wezwanie bez myszy: ile sztuk na typ (kolejność kart) przy graczu albo w punkcie fizyki (klin wokół niego). */
      wezwij: (ile, punkt = null) => m.panel.wezwij(ile, punkt), rozkaz: (nr, r) => (r === 'odeslij' ? m.W.odeslij(m.W.okrety[nr]) : m.W.rozkaz(m.W.okrety[nr], r)),
      /** Miejsca zajęte przez karty i przez prawą część ze skrzydłem [px CSS] → podane obiekty { x0, y0, x1, y1 }; zera, gdy warstwa jest zamknięta. */
      strefy: (lewa, prawa) => m.panel.strefy(lewa, prawa),
      stan: () => ({ otwarte: warstwa() === ID, blokada: m.W.blokada(), okrety: m.W.okrety.map((q) => ({ nr: q.nr, klucz: q.klucz, numer: q.numer, stan: q.stan, id: q.id, za: +q.za.toFixed(2), rozkaz: q.rozkaz, x: q.x, y: q.y })) })
    };
  }
};
