// NOWA GRA — MODUŁ KOLIZJI W RINGU: ściany ringu Terra Novy w fizyce. Kontrakt haków: `src/gra/moduly.js`, reguła `kolizje-ringu`.
//
// KLEJ STRONY, nic więcej: wypieki pola (`assets/terra-nova/bryly21/`) wczytane raz i oddane workerowi bez kopii (rozkaz `ringPlik`), opis ringu
// (`ring`), przełącznik F2 na żywo (`ringWl`; ruch statków włącza i wyłącza razem ze ścianami) i zdarzenia z migawki: dźwięk i wstrząs kadru (`odczucia.js`) oraz lista dla narzędzi. Strona pola nie
// trzyma: to 120 MB, z torem 220, a pyta o nie tylko fizyka. Na liście `MODULY_GRY` stoi PO stoczni, torze, mieście, dworcach i ruchu, bo bierze z nich układ.
// Dźwięk i wstrząs biorą też zderzenia okręt–okręt (`fiz.zdarzeniaStyku`), wszędzie, nie tylko w ringu.
// Hak narzędzi `window.__gra.kolizje`: stan(), odstep(x, y, z), przeswit(id), uderzenia(n), gdzie(), postaw({ luk, bok, z, kurs, v }), ustaw(wl).
import { PLIKI_RINGU, daneRingu, plikiRingu } from '../../okrety-szkielet/ring/dane.js';
import { ZD_RINGU } from '../../okrety-szkielet/ring/stan.js';
import { ZD_STYKU } from '../../okrety-szkielet/fizyka/zdarzeniaStyku.js';
import { punktOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { modulStoczni } from '../stocznia/modul.js';
import { modulDworca } from '../dworzec/modul.js';
import { modulRuchuRingu } from '../ruchRingu/modul.js';
import { rozjazdyWlaczone } from '../tor/rozjazd.js';
import { rozpakuj } from '../miastoB/stanMiasta.js';
import { noteCameraHit, noteCameraRub } from '../../game/cameraRig.js';
import { Odczucia } from './odczucia.js';
import { utworzDzwiekKolizji } from './dzwiekKolizji.js';
import { PRZELACZNIK_KOLIZJI, kolizjeWlaczone, opisZdarzenia } from './stanKolizji.js';

const URLE = { kanal: new URL('../../../assets/terra-nova/bryly21/kanal21.bin', import.meta.url), miasto: new URL('../../../assets/terra-nova/bryly21/miasto21.bin', import.meta.url), tor: new URL('../../../assets/terra-nova/bryly21/tor21.bin', import.meta.url), lewa: new URL('../../../assets/terra-nova/bryly21/lewa21.bin', import.meta.url),
  dworce: new URL('../../../assets/terra-nova/bryly21/dworce21.bin', import.meta.url), rozrywka: new URL('../../../assets/terra-nova/bryly21/rozrywka21.bin', import.meta.url), stocznia: new URL('../../../assets/terra-nova/bryly21/stocznia21.bin', import.meta.url) };
const PAMIEC = 60;

export const modulKolizji = {
  nazwa: 'kolizje',
  /** Skąd bierze bajty pliku (test podstawia własne). */
  async pobierz(nazwa) { const w = await fetch(URLE[nazwa]); if (!w.ok) throw new Error(`${PLIKI_RINGU[nazwa]}: ${w.status}`); return rozpakuj(await w.arrayBuffer()); },
  ctx: null, uklad: null, wl: false, dziala: false, zbudowany: false, blad: '', ladowanie: null, czasy: null, uderzenia: [], ile: null, odczucia: null, dzwiek: null, okretow: { n: 0, maks: 0 },

  async start(ctx) {
    this.ctx = ctx; this.uklad = modulStoczni.uklad; this.wl = this.dziala = this.zbudowany = false; this.blad = ''; this.ladowanie = null; this.uderzenia = []; this.ile = { udar: 0, tarcie: 0, zgniot: 0, pocisk: 0 };
    this.czasy = { pobranie: 0, odczyt: 0, budowa: 0 };
    // Dźwięk i wstrząs także bez ringu: zderzają się też okręty ze sobą.
    const dz = this.dzwiek = utworzDzwiekKolizji(ctx, globalThis), W = ctx.kam?.wstrzas;
    this.odczucia = new Odczucia({
      zagraj: (...a) => dz?.zagraj(...a), szarpnij: (dv, masa) => { if (W) noteCameraHit(W, dv, masa); },
      ociera: (slizg, x, y, z, sila) => { if (W) noteCameraRub(W, slizg); dz?.ociera(x, y, z, sila); }
    });
    ctx.F.naZmianeOkretow?.push?.((co) => { if (co === 'reset') { this.odczucia.reset(); dz?.reset(); } });
    const o = this.uklad?.droga?.orbita, R = ctx.przelaczniki; if (!o) return;
    this.wl = kolizjeWlaczone(R);
    R?.sluchaj?.((z) => { if (z.id === PRZELACZNIK_KOLIZJI.id && !z.blad) this.ustaw(z.wartosc !== 'wylaczone'); });
    // Kurtyna czeka na ściany: okręt, który stoi przy starcie między nimi, nie dostaje ich w locie.
    if (this.wl) { const p = this.wczytaj(); ctx.Core3D?.warmup?.track?.(p); }
  },

  rozkaz(nazwa, ...a) { return this.ctx.F.zdalna.rozkaz(nazwa, ...a); },

  /** Pliki → worker → pole. Raz na stronę: wyłączone i włączone z powrotem ściany są już w workerze. */
  wczytaj() {
    return this.ladowanie ??= (async () => {
      this.blad = '';
      const { ctx, uklad } = this, o = uklad.droga.orbita, dworce = !!modulDworca.obraz, Z = ctx.F.zdalna;
      try {
        for (const n of plikiRingu(o, dworce)) {      // po jednym: strona trzyma naraz najwyżej jeden rozpakowany plik, a worker między nimi liczy kroki
          const t = performance.now(), b = await this.pobierz(n); this.czasy.pobranie += performance.now() - t;
          const ms = await Z.rozkazZBuforami([b.buffer], 'ringPlik', n, b); if (ms === null) throw new Error('worker nie przyjął pliku ' + n);
          this.czasy.odczyt += ms;
        }
        await this.rozkaz('ringWl', this.wl);
        const w = await this.rozkaz('ring', daneRingu(o, uklad.srodekRingu, ctx.u, { dworce, rozjazdy: !!o.przerwa && rozjazdyWlaczone(ctx.przelaczniki) }));
        if (!w?.ok) throw new Error('worker nie zbudował pola');
        this.czasy.budowa = w.ms; this.zbudowany = true; this.dziala = this.wl;
      } catch (e) {
        // bez ścian także statki przenikają: połowa kolizji wyglądałaby na zepsutą. Następne włączenie przełącznika próbuje od nowa.
        this.dziala = false; this.ladowanie = null; this.blad = String(e?.message ?? e); ctx.zglos?.('kolizje w ringu: ' + this.blad);
        await modulRuchuRingu.wlacz(ctx, false);
      }
      return this.zbudowany;
    })();
  },

  /** Przełącznik na żywo: ściany i statki razem. Pierwsze włączenie dociąga pliki, świat czeka wtedy ułamki sekund. */
  async ustaw(wl) {
    this.wl = wl; if (!this.uklad?.droga?.orbita) return false;
    modulRuchuRingu.wlacz(this.ctx, wl);
    if (wl && !this.zbudowany && !(await this.wczytaj())) return false;
    this.dziala = !!(await this.rozkaz('ringWl', this.wl));
    return this.dziala;
  },

  poKrokuFizyki(ctx) {
    this.odczucia?.krok(ctx.fiz);
    const P = ctx.fiz?.zdarzeniaStyku; if (P) for (let o = 0; o < P.length; o += ZD_STYKU) { this.okretow.n++; this.okretow.maks = Math.max(this.okretow.maks, P[o + 6]); }
    const Z = ctx.fiz?.zdarzeniaRingu; if (!Z) return;
    for (let i = 0; i < Z.length / ZD_RINGU; i++) { const q = opisZdarzenia(Z, i, ctx.fiz.czas); if (q.rodzaj in this.ile) this.ile[q.rodzaj]++; this.uderzenia.push(q); }
    if (this.uderzenia.length > 2 * PAMIEC) this.uderzenia.splice(0, this.uderzenia.length - PAMIEC);
  },

  poKamerze(ctx, t) { this.dzwiek?.klatka(t.cam); },

  liniaHud() { return !this.wl || !this.uklad?.droga?.orbita || this.dziala ? '' : this.blad ? 'ściany ringu: brak danych' : 'ściany ringu: wczytywanie'; },

  hak(ctx) {
    const m = this, poza = () => ctx.fiz.gracz?.model.bodies[0].pos;
    const naRingu = (p) => { const o = m.uklad.droga.orbita, S = m.uklad.srodekRingu, x = p.x + ctx.u.X - S.x, y = p.y + ctx.u.Y - S.y; let a = o.kat - Math.atan2(y, x); a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI) + .5); return { luk: a * o.r, bok: Math.sqrt(x * x + y * y) - o.r, z: p.z }; };
    return {
      /** Czy ściany działają, ile trwało wczytanie, koszt kroku, liczniki rdzenia i uderzeń. */
      stan: async () => { const st = ctx.fiz.stat; return { wl: m.wl, dziala: m.dziala, zbudowany: m.zbudowany, czasy: { ...m.czasy }, ringMs: st.ringMs ?? 0, ruchMs: st.ruchRinguMs ?? 0, krokMs: st.fizMs ?? 0, uderzen: { ...m.ile }, rdzen: m.ctx ? await m.rozkaz('ringStan') : null }; },
      /** Wstrząs kadru tej klatki [px], liczniki dźwięku zderzeń i zderzeń okręt–okręt (ile, najszybsze zbliżanie). */
      odczucia: () => { const W = ctx.kam?.wstrzas; return { px: W ? Math.round(W.amp * 100) / 100 : 0, audio: m.dzwiek?.stat ?? null, okretow: { ...m.okretow } }; },
      /** Ściana najbliżej punktu układu fizyki, domyślnie środka okrętu gracza: { odstep, sciana, n, luk, bok, z }. */
      odstep: (x = poza()?.x, y = poza()?.y, z = poza()?.z) => m.rozkaz('ringOdstep', x, y, z),
      /** Najmniejszy prześwit kadłuba okrętu (domyślnie gracza) i miejsce, w którym jest najciaśniej. */
      przeswit: (id = ctx.fiz.gracz?.id) => m.rozkaz('ringPrzeswit', id),
      uderzenia: (n = 10) => m.uderzenia.slice(-n),
      wyczysc() { m.uderzenia.length = 0; m.okretow.n = m.okretow.maks = 0; for (const k in m.ile) m.ile[k] = 0; return true; },
      gdzie: () => (m.uklad?.droga?.orbita && poza() ? naRingu(poza()) : null),
      /** Okręt gracza w osiach ringu: kurs [°] od kierunku lotu ku kosmosowi, prędkość wzdłuż dziobu [m/s]. */
      postaw({ luk = 0, bok = 0, z = 0, kurs = 0, v = 0 } = {}) {
        const p = punktOrbity21(m.uklad.srodekRingu, m.uklad.droga.orbita, luk, bok, z), k = p.kurs + kurs * Math.PI / 180, r = ctx.kam?.ring; if (r) { r.podglad = false; r.start = { x: p.x, y: p.y }; }      // kamera ringu czeka na okręt tam, a nie w dawnym miejscu startu
        return ctx.F.ustawGracza(p.x - ctx.u.X, p.y - ctx.u.Y, z, k, Math.cos(k) * v, Math.sin(k) * v, 0);
      },
      ustaw: (wl) => { const R = ctx.przelaczniki; return R?.ma?.(PRZELACZNIK_KOLIZJI.id) ? R.ustaw(PRZELACZNIK_KOLIZJI.id, wl ? 'wlaczone' : 'wylaczone') : m.ustaw(!!wl); }
    };
  }
};
