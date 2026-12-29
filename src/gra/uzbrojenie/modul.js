// ============================================================
// NOWA GRA — MODUŁ UZBROJENIA W DOKU: ekran zbrojowni nad stojącym okrętem. KLEJ STRONY: panel doku otwiera ekran (`ctx.zbrojownia`), plan
// (`plan.js`) zbiera zmiany, okręt 3D (`scena.js`) i panele (`ekran.js`) je pokazują, a po ZAMONTUJ ekran się zamyka i rozkazy idą do doku
// jeden po drugim (`KolejkaMontazu`), bo sam montaż pokazuje świat gry: barka, suwnica i drony.
//
// Ekran działa tylko w fazie `stoi`; każda inna go zamyka i kasuje kolejkę. Scena powstaje, gdy okręt siada w uchwytach, a do końca jej
// rozgrzewki ekran mówi „Wczytuję okręt”. Plan żyje do odlotu: zamknięcie ekranu ani przerwany montaż go nie gubią.
// ============================================================
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { BARWA_KLASY, biezaceBarwy, scena3d } from '../interfejs/barwy.js';
import { ekran, otworzEkran, zamknijEkran } from '../interfejs/ekran.js';
import { EkranUzbrojenia } from './ekran.js';
import { KolejkaMontazu, PlanUzbrojenia, klasaGrupy } from './plan.js';
import { ScenaZbrojowni } from './scena.js';

const ID = 'uzbrojenie', STAN_MS = 250;
/** Długość okrętu [m] z pudeł jego części: obrys z mapy wysokości jest o oczko za duży. */
function dlugosc(d) { let a = Infinity, b = -Infinity; for (const { pudlo: p } of d.pj.obiekty) { a = Math.min(a, p.min[0]); b = Math.max(b, p.max[0]); } return Math.round((b - a) * (d.uklad?.s ?? 1)); }

export const modulUzbrojenia = {
  nazwa: ID, ctx: null,

  start(ctx) {
    this.ctx = ctx; this.czeka = false; this.faza = this.plan = this.scena = this.ekran = this.przygotowanie = this.kadr = null; this.blad = this.barwyIkon = this.kluczStanu = ''; this.stanT = -1e9; this.kolejka = new KolejkaMontazu();
    this.lot = (B) => ctx.fiz.walka.lot(B);
    this.wyslij = (r) => ctx.F.zdalna.rozkaz('dok', 'bron', { gniazda: r.gniazda, bron: r.bron });
    // Enter należy na tym ekranie do ZAMONTUJ; bez przejęcia gra ruszyłaby w podróż
    this.klawisz = (e) => { if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.montuj(); };
    /** Dla panelu doku: wejście na ekran i kolejka montażu. */
    ctx.zbrojownia = { otworz: () => this.otworz(), kolejka: this.kolejka };
  },

  /** Wszystkie bronie, które mogą stanąć na okręcie gracza. */
  bronie() { return this.plan.magazyn().flatMap((g) => g.bronie.map((b) => b.id)); },
  _plan() { const ok = this.ctx.fiz.gracz; if (this.plan?.ok === ok) this.plan.odswiez(); else this.plan = new PlanUzbrojenia(ok, this.lot); return this.plan; },
  _naOkrecie() { const { ctx } = this; this.scena.ustawOkret(ctx.fiz.gracz, ctx.okr3d.obrazGracza(), this.bronie()); this.scena.ustawNastroj(scena3d()); },

  /** Gra może zacząć się w uchwytach doku, zanim wstaną haki narzędzi, a z nich ekran bierze obraz wież. */
  graGotowa() { return !!this.ctx.hak?.walka?.wiezeObrazu; },
  _scena() { const { ctx } = this; return new ScenaZbrojowni({ core: ctx.Core3D, okr3d: ctx.okr3d, wieze: ctx.hak.walka.wiezeObrazu(), barwaKlasy: (g) => BARWA_KLASY[klasaGrupy(g).id] }); },
  /** Scena, jej pipeline'y i ikony broni, raz na grę. Nieudana próba się nie zapamiętuje: następne wejście do doku albo na ekran zaczyna od nowa. */
  przygotuj() {
    if (this.przygotowanie || !this.graGotowa()) return this.przygotowanie;
    this.blad = ''; const p = this._przygotuj(); if (!this.blad) this.przygotowanie = p; return p;
  },
  async _przygotuj() {
    const { ctx } = this;
    try {
      this._plan(); this.ekran ??= new EkranUzbrojenia({ montuj: () => this.montuj(), wroc: () => zamknijEkran(ID) });
      this.scena = this._scena();
      // okręt może odlecieć w trakcie rozgrzewki, a wtedy planu już nie ma: lista broni powstaje przed nią
      this._naOkrecie(); const bronie = this.bronie(); this.kadr = { scena: this.scena.scena, kamera: this.scena.kam }; await this.scena.rozgrzewka(); this._ikony(bronie);
    } catch (e) { this.blad = 'Nie udało się wczytać okrętu'; this.przygotowanie = this.scena = this.kadr = null; ctx.zglos?.(`uzbrojenie: ${e?.stack || e}`); }
  },
  /** Ikony w barwach okrętu, jedna po drugiej i poza klatką gry. */
  async _ikony(bronie = this.bronie()) {
    const barwy = this.barwyIkon = biezaceBarwy(), c = document.createElement('canvas');
    try { for (const id of bronie) { const k = await this.scena.ikona(id); if (this.barwyIkon !== barwy) return; if (!k) continue; c.width = k.w; c.height = k.h; c.getContext('2d').putImageData(new ImageData(k.dane, k.w, k.h), 0, 0); this.ekran.ustawIkone(id, c.toDataURL()); } }
    catch (e) { this.ctx.zglos?.(`uzbrojenie: ikony — ${e?.stack || e}`); }
  },

  /** `bezDoku` — tylko narzędzia: ekran do obejrzenia, gdy okręt nie stoi w doku (ZAMONTUJ wtedy nic nie wysyła). */
  otworz(bezDoku = false) {
    const { ctx } = this, st = ctx.fiz.dokStan, ok = ctx.fiz.gracz; if ((!bezDoku && st?.faza !== 'stoi') || st?.wymiana || this.kolejka.trwa || ekran() === ID || !this.graGotowa()) return false;
    const P = this._plan(), gotowe = this.przygotuj(), S = this.blad ? null : this.scena; if (!this.ekran) return false;
    otworzEkran(ID, () => this._zamknij()); window.addEventListener('keydown', this.klawisz, true); this.kolejka.odmowa = '';
    if (S) { this._naOkrecie(); P.plan.forEach((b, i) => S.ustaw(i, b, false)); }
    this.ekran.pokaz(P, S, { nazwa: ok.d.nazwa, klasa: MODELE_SZKIELETU[ok.d.klucz].klasa, dlugosc: dlugosc(ok.d), dok: st?.nazwa ?? '', naprawa: () => !!ctx.fiz.dokStan?.naprawa?.trwa });
    gotowe.then(() => { if (ekran() !== ID) return; this.ekran.gotowy(this.blad); if (!this.blad) { ctx.scenaEkranu = this.kadr; if (this.barwyIkon !== biezaceBarwy()) this._ikony(); } });
    return true;
  },
  _zamknij() { const { ctx } = this; window.removeEventListener('keydown', this.klawisz, true); this.ekran.ukryj(); if (this.kadr && ctx.scenaEkranu === this.kadr) ctx.scenaEkranu = null; },
  /** ZAMONTUJ: rozkazy do kolejki, ekran się zamyka. */
  montuj() {
    const st = this.ctx.fiz.dokStan; if (!this.plan || st?.faza !== 'stoi' || st.naprawa?.trwa || this.kolejka.trwa) return false;
    this.plan.odswiez(); const R = this.plan.rozkazy(); if (!R.length) return false;
    this.kolejka.zacznij(R); zamknijEkran(ID); return true;
  },

  poKrokuFizyki(ctx) {
    const st = ctx.fiz.dokStan, f = st?.faza ?? null;
    if (f !== this.faza) { this.faza = f; this.czeka = f === 'osiada' || f === 'stoi'; if (f !== 'stoi') zamknijEkran(ID); if (!f) this.plan = null; }
    if (this.czeka && this.graGotowa()) { this.czeka = false; this.przygotuj(); }
    if (this.plan && this.plan.ok !== ctx.fiz.gracz) { this.kolejka.przerwij(); zamknijEkran(ID); this.plan = null; }      // okręty od nowa: plan był dla tamtego
    this.kolejka.krok(st, this.wyslij);
  },
  poKamerze(ctx, t) { if (this.kadr && ctx.scenaEkranu === this.kadr) this.scena.krok(t.dtK); },
  poRenderze(ctx, t) {
    if (ekran() !== ID) return; this.ekran.klatka(t.dtK);
    // naprawa biegnie dalej pod ekranem: prostuje kadłub, a jej koniec i naprawione gniazda odblokowują wymianę
    if (t.teraz - this.stanT < STAN_MS || this.ekran.ruch) return; this.stanT = t.teraz; const naprawa = !!ctx.fiz.dokStan?.naprawa?.trwa, k = `${naprawa}/${this.plan.zniszczone}/${ctx.fiz.gracz.walka?.wersjaBroni ?? 0}`; if (naprawa || k !== this.kluczStanu) this.scena?.przelicz(); if (k === this.kluczStanu) return; this.kluczStanu = k; this.plan.odswiez(); this.ekran.naOkret();
  },

  hak() {
    const m = this;
    return { otworz: (bezDoku = false) => m.otworz(bezDoku), zamknij: () => zamknijEkran(ID), montuj: () => m.montuj(), wnetrze: () => ({ plan: m.plan, scena: m.scena, ekran: m.ekran, kolejka: m.kolejka }),
      /** Broń `id` na gniazdo `i` w planie, jak upuszczenie z listy; `naraz` 'jedno' | 'para' | 'klasa' → gniazda, które ją dostały. */
      zaloz: (i, id, naraz = 'jedno') => { const L = m._plan().zaloz(i, id, naraz); if (ekran() === ID) m.ekran.naOkret(L); return L; },
      stan: () => ({ otwarty: ekran() === ID, gotowa: !!m.scena?.gotowa, blad: m.blad, ikony: m.ekran?.ikony.size ?? 0, zmiany: m.plan?.zmiany ?? [], koszt: m.plan?.koszt ?? 0, czas: m.plan?.czas ?? 0, kolejka: m.kolejka.opis(), gniazda: m.scena?.gotowa ? Array.from(m.scena.rzuty.x, (x, i) => ({ i, x, y: m.scena.rzuty.y[i], przod: m.scena.rzuty.przod[i] })) : [] }) };
  }
};
