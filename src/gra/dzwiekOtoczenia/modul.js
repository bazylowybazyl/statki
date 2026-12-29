// NOWA GRA — MODUŁ DŹWIĘKU OTOCZENIA (klej strony): przelot obcych statków z efektem Dopplera (`src/audio/przelot3d.js`), echo ścian ringu i gruntu
// (`src/audio/echo3d.js`), blacha i szkło (`src/audio/blachy3d.js`, co słychać — `blachy.js`). Kontrakt haków: `src/gra/moduly.js`, reguła `dzwiek`.
// Na liście `MODULY_GRY` stoi zaraz po walce, PRZED wnętrznościami: te zdejmują pakiet zdarzeń kroku (`wnetrznosci.zdKroku`) po przeczytaniu.
// `ctx.blachy` — odbiorca zderzeń: `kolizje/modul.js` podaje mu to samo, co gra dotychczasowe uderzenia.
// Hak narzędzi `window.__gra.dzwiekOtoczenia`: stan().
import { echoKontekstu, miejsceEcha } from '../../audio/echo3d.js';
import { mikserPrzelotu } from '../../audio/przelot3d.js';
import { mikserBlach } from '../../audio/blachy3d.js';
import { torWalki } from '../walka/torWalki.js';
import { fxRandomGame } from '../../game/fxRandomGame.js';
import { STATKI_RUCHU } from '../../game/ringStocznia/ruchRingu21.js';
import { wPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { gestoscPowietrza } from '../../game/planeta21/uklad.js';
import { POLA_MASZYNY } from '../../okrety-szkielet/mysliwce/mysliwce.js';
import { modulStoczni } from '../stocznia/modul.js';
import { SluchBlach } from './blachy.js';

const opcje = Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })]);
/** TYMCZASOWE: oba czekają na ocenę użytkownika w grze, potem wybór zostaje na stałe, a wpis znika. */
export const PRZELACZNIK_PRZELOTU = Object.freeze({ id: 'dzwiekPrzelotu', nazwa: 'Dźwięk przelotu i echo', krotko: 'przelot', opcje, domyslna: 'wl', tryb: 'naZywo',
  opis: 'Mijane okręty, myśliwce i statki kanału słychać, a ich ton opada w chwili minięcia. Ściany ringu i grunt planety odbijają silniki i strzały.' });
export const PRZELACZNIK_BLACH = Object.freeze({ id: 'dzwiekBlach', nazwa: 'Dźwięki blachy i szkła', krotko: 'blacha', opcje, domyslna: 'wl', tryb: 'naZywo',
  opis: 'Gnąca się i rwana blacha, tłukące się szyby, syk powietrza z wyrw i szorowanie kadłubem. Dochodzą do dotychczasowych uderzeń.' });

/** Głośność z bliska i ton nagrania silnika według długości [j.] statku: mały jest cichszy i wyższy. */
export const silnikStatku = (dl) => ({ ton: Math.min(1.7, Math.max(.62, Math.pow(900 / Math.max(20, dl), .3))), g: Math.min(.95, .2 + .16 * Math.sqrt(dl / 60)) });
const SILNIKI_RUCHU = STATKI_RUCHU.map((q) => Object.freeze(silnikStatku(2 * q.pol))), MYSLIWIEC = Object.freeze({ ton: 1.62, g: .5 });
/** Kanał ringu [m]: skąd odbijają się ściany (`PRZEKROJ_KADLUBA21`), do jakiej wysokości i jak daleko od osi zanika. */
const KANAL = Object.freeze({ polowa: 1540, dno: -2700, strop: 2400, zapas: 1400 }), RUCH_DO = 4500 * 4500;
const pas = (od, pol, zapas) => { const t = Math.max(0, Math.min(1, (pol + zapas - Math.abs(od)) / zapas)); return t * t * (3 - 2 * t); };

export const modulDzwiekuOtoczenia = {
  nazwa: 'dzwiekOtoczenia', przelot: null, blachy: null, sluch: null, wlPrzelot: true, wlBlachy: true,

  start(ctx) {
    this.przelot = this.blachy = this.sluch = null; ctx.blachy = null; if (!ctx.kontekstAudio || typeof document === 'undefined') return;
    const R = ctx.przelaczniki, okno = globalThis, u = ctx.u;
    this.ucho = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; this.oko = { x: 0, y: 0, z: 0 }; this.ring = { x: 0, y: 0, r: 1, polowa: KANAL.polowa, dno: KANAL.dno, strop: KANAL.strop, krok: 1, wKanale: 0, ciasno: 0 };
    this.we = { x: 0, y: 0, z: 0, prawo: null, ring: null, nad: NaN, powietrze: 0 }; this.miejsce = {}; this.dlugosci = new Map(); this.cicho = false;
    this.przelot = torWalki(ctx, okno, null, 'silniki', ['main', 'dopalacz'], mikserPrzelotu);
    this.blachy = torWalki(ctx, okno, null, 'zderzenia', [], (audio, bufory) => mikserBlach(audio, bufory, okno));
    const petle = { wlecze: 0, grunt: 1, syk1: 2, syk2: 3 }, T = this.trwale = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0, moc: 0, tempo: 1, do: -1 }));
    const S = this.sluch = new SluchBlach({
      zagraj: (b, x, y, z, ton, sila) => { if (this.slychacBlachy) this.blachy.miks.dodaj(b, x + u.X, y + u.Y, z, ton, sila, ctx.kam.cam); },
      trwa: (co, x, y, z, moc, tempo) => { const q = T[petle[co]]; q.x = x; q.y = y; q.z = z; q.moc = moc; q.tempo = tempo; q.do = ctx.fiz.czas + .12; }      // zgłoszenia z kroku fizyki trzymają pętlę do następnego
    }, () => fxRandomGame.next());
    ctx.blachy = {
      zderzenie: (b, x, y, z, ton, sila) => { const v = ctx.fiz.gracz?.model?.bodies?.[0]?.vel; S.zderzenie(b, x, y, z, ton, sila, v?.x || 0, v?.y || 0, v?.z || 0); },
      ociera: (x, y, z, sila) => S.odb.trwa('wlecze', x, y, z, sila, .85 + .3 * sila)
    };
    const przelot = (v) => { this.wlPrzelot = v !== 'wyl'; if (!this.wlPrzelot) { this.przelot.stop(); this._echo(ctx, null, false); } }, blacha = (v) => { this.wlBlachy = v !== 'wyl'; if (!this.wlBlachy) this.blachy.stop(); };
    przelot(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_PRZELOTU, przyZmianie: przelot }) : 'wl'); blacha(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_BLACH, przyZmianie: blacha }) : 'wl');
    ctx.F?.naZmianeOkretow?.push?.((co) => { if (co !== 'reset') return; S.reset(); for (const q of T) q.do = -1; this.przelot.stop(); this.blachy.stop(); });
  },

  /** Czy blachy grają w tej chwili: przełącznik, tor (pauza, skok, ukryta karta) i wczytane nagrania. */
  get slychacBlachy() { return this.wlBlachy && this.blachy.aktywny(); },

  poKrokuFizyki(ctx) { if (this.sluch) this.sluch.krok(ctx.fiz); },

  poKamerze(ctx, t) {
    if (!this.przelot) return; const cam = t.cam, u = ctx.u;
    const gra = this.wlPrzelot && this.przelot.aktywny(); if (gra) { this._ucho(ctx, cam); this._okrety(ctx, cam); this._mysliwce(ctx, cam); this._statkiRingu(ctx, cam); this.przelot.miks.klatka(t.teraz / 1000, cam, this.ucho); }
    this._echo(ctx, cam, gra);
    if (!this.slychacBlachy) return; const o = this.oko, B = this.blachy.miks; o.x = cam.position.x - u.X; o.y = cam.position.y - u.Y; o.z = cam.position.z; this.sluch.klatka(ctx.fiz, o);
    for (let i = 0; i < 4; i++) { const q = this.trwale[i]; if (q.do >= ctx.fiz.czas && q.do < ctx.fiz.czas + .2) B.trwa(i, q.x + u.X, q.y + u.Y, q.z, q.moc, q.tempo); }
    B.klatka(cam);
  },

  /** Ucho: okręt gracza, a bez niego punkt, na który patrzy kamera. */
  _ucho(ctx, cam) {
    const E = this.ucho, b = ctx.fiz.gracz?.model?.bodies?.[0]; if (b && !ctx.fiz.gracz.zniszczony) { E.x = b.pos.x + ctx.u.X; E.y = b.pos.y + ctx.u.Y; E.z = b.pos.z; E.vx = b.vel.x; E.vy = b.vel.y; E.vz = b.vel.z; return; }
    E.x = cam.cel[0]; E.y = cam.cel[1]; E.z = cam.cel[2]; E.vx = E.vy = E.vz = 0;
  },

  _okrety(ctx, cam) {
    const L = ctx.fiz.okrety, u = ctx.u, g = ctx.fiz.gracz, M = this.przelot.miks; if (!L) return;
    for (let i = 0; i < L.length; i++) {
      const ok = L[i]; if (ok === g || ok.zniszczony || ok.dzialajacy === false) continue; const b = ok.model?.bodies?.[0], ob = ok.d?.obrys; if (!b || !ob) continue;
      let q = this.dlugosci.get(ok.d); if (!q) this.dlugosci.set(ok.d, q = silnikStatku(ob.x1 - ob.x0));
      const v = Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z), moc = (ok.wnStan?.ciag ?? 1) * (.3 + .7 * Math.min(1, v / 420)), R = ok.model.ramaM.R;
      M.zglos(ok.id, b.pos.x + u.X, b.pos.y + u.Y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, -R[0], -R[3], -R[6], moc, q.ton, q.g, cam, this.ucho);
    }
  },
  _mysliwce(ctx, cam) {
    const L = ctx.fiz.mysliwce?.lustro, D = L?.dane, u = ctx.u, M = this.przelot.miks; if (!D) return;
    for (let i = 0; i < L.n; i++) { const o = i * POLA_MASZYNY, k = D[o + 7]; M.zglos(1e6 + D[o], D[o + 1] + u.X, D[o + 2] + u.Y, D[o + 3], D[o + 4], D[o + 5], D[o + 6], -Math.cos(k), -Math.sin(k), 0, D[o + 16], MYSLIWIEC.ton, MYSLIWIEC.g, cam, this.ucho); }
  },
  /** Statki kanału, bram i promy z ostatniej klatki obrazu ringu. Zaparkowane milczą. */
  _statkiRingu(ctx, cam) {
    const s = modulStoczni.obraz?.przesla?.tabor?.statki, o = modulStoczni.uklad?.droga?.orbita, S = modulStoczni.uklad?.srodekRingu, M = this.przelot.miks; if (!s || !o || !s.stan.n) return;
    for (let i = 0; i < s.stan.n; i++) {
      const v = s.V[i]; if (s.D2[i] > RUCH_DO || !(v > 20)) continue;
      const a = o.kat - s.S[i] / o.r, r = o.r + s.BOK[i], k = a - Math.PI / 2 + s.KAT[i], c = Math.cos(k), n = Math.sin(k), q = SILNIKI_RUCHU[s.TYP[i]];
      M.zglos(-1 - s.KLUCZ[i], S.x + r * Math.cos(a), S.y + r * Math.sin(a), s.Z[i], c * v, n * v, s.VZ[i], -c, -n, 0, .75, q.ton, q.g, cam, this.ucho);
    }
  },

  _echo(ctx, cam, gra) {
    const audio = ctx.kontekstAudio(), e = audio && echoKontekstu(audio); if (!e) return; const cicho = !!ctx.S?.pauza || document.hidden; if (cicho !== this.cicho) e.ucisz(this.cicho = cicho); if (cicho) return;
    if (!gra || !cam) { e.ustaw(null); return; }
    const w = this.we, k = ctx.lot21?.k, a = ctx.fiz.atmosfera; w.x = this.ucho.x; w.y = this.ucho.y; w.z = this.ucho.z; w.prawo = cam.prawo; w.ring = this._kanal(ctx);
    w.powietrze = a && !a.gaz && k ? gestoscPowietrza(k) : 0; w.nad = w.powietrze > 0 ? a.nad : NaN; e.ustaw(miejsceEcha(w, this.miejsce));
  },
  _kanal(ctx) {
    const u = modulStoczni.uklad, o = u?.droga?.orbita, r = ctx.kam?.ring; if (!o) return null; const E = this.ucho, dx = E.x - u.srodekRingu.x, dy = E.y - u.srodekRingu.y, bok = Math.sqrt(dx * dx + dy * dy) - o.r;
    if (Math.abs(bok) > KANAL.polowa + KANAL.zapas || o.przerwa && wPrzerwie21(o, (o.kat - Math.atan2(dy, dx)) * o.r)) return null;
    const R = this.ring; R.x = u.srodekRingu.x; R.y = u.srodekRingu.y; R.r = o.r; R.krok = o.krok; R.wKanale = pas(bok, KANAL.polowa, KANAL.zapas); R.ciasno = r?.ciasno || 0; return R;
  },

  hak(ctx) {
    const m = this;
    return { stan: () => ({ przelot: m.przelot?.miks ? { wl: m.wlPrzelot, ...m.przelot.miks.stat } : null, echo: m.przelot ? { ...(echoKontekstu(ctx.kontekstAudio())?.stat ?? {}), ...m.miejsce } : null,
      blachy: m.blachy?.miks ? { wl: m.wlBlachy, ...m.blachy.miks.stat, ...m.sluch.stat } : null }) };
  }
};
