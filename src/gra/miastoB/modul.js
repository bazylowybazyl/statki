// NOWA GRA — MODUŁ MIASTA ROZRYWKI „PALMA NOVA” na ringu Terra Novy. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md.
//
// KLEJ STRONY. Układ i wycięcia w ringu otwiera moduł stoczni jeszcze przed budową ringu (`stanMiasta.js: otworzMiasto`), tutaj stoi
// obraz: grupa w ramie miasta, wspólne uniformy (`ramaB.js`) i części, które są w `src/3d/miastoB/`. Brak pliku części albo jej błąd
// nie zatrzymuje reszty. Na liście `MODULY_GRY` stoi po stoczni i torze (bierze z nich ring), przed propagandą i rozmyciem ruchu.
// Hak narzędzi `window.__gra.miastoB`: stan(), noc(wl), czesci(nazwa, wl), start(id), uklad().
import * as THREE from 'three/webgpu';
import { daneLotu } from '../../game/miastoB/lot.js';
import { ZASIEG_MIASTA } from '../../game/miastoB/uklad.js';
import { utworzRameB } from '../../3d/miastoB/ramaB.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { zwolnijSiatke } from '../../3d/miastoB/zwolnijPamiec.js';
import { cienCialUniforms } from '../../3d/slonce/cienCial.js';
import { przesuniecieSwiatla } from '../../data/kierunekSwiatlaSlonca.js';
import { modulStoczni } from '../stocznia/modul.js';
import { PODEJSCIE_C } from '../stocznia/stanStoczni.js';
import { STARTY_MIASTA } from './stanMiasta.js';

/** Części w kolejności budowy: [plik, funkcja, podpis, zasięg]. Zestaw pierwszy: jego mapę cienia czytają pozostałe. Morze i grunt zastępują płytę tarasu, więc widać je z każdej odległości. */
export const CZESCI = Object.freeze([
  ['zestaw', 'wczytajZestaw', 'budowle'], ['laguna', 'wczytajLagune', 'morze i grunt', Infinity], ['podlogi', 'wczytajPodlogi', 'podłogi świetlne'],
  ['kolejka', 'wczytajKolejke', 'wielka kolejka'], ['hologramy', 'wczytajHologramy', 'hologramy'], ['zielen', 'wczytajZielen', 'zieleń'], ['ruch', 'wczytajRuch', 'statki i łodzie']
]);
/**
 * Wielkie nieruchome siatki spoza miasta (ok. 175 MB kopii). Ich właściciele czytają tablice tylko przy budowie. Bez tego gra z Palmą Nova stoi przy
 * pułapie pamięci V8 i odśmieca bez przerwy: 47 razy w 3 s, po 7 ms. Nowa siatka na tej liście: najpierw sprawdź, że nikt nie czyta jej w biegu.
 */
export const NIERUCHOME = Object.freeze(['Ziemia — bryły Terra Novy', 'Ziemia — roboty gryzu', 'RingStocznia:R01:kanal', 'RingStocznia:korpus', 'RingStocznia:M03:przeladunek']);
// Vite zna listę plików przy starcie serwera: brakująca część nie daje błędu 404. W Node (testy) funkcji nie ma.
// Vite podmienia samo wywołanie, więc warunek `import.meta.glob ? …` byłby w przeglądarce fałszem.
let PLIKI = {};
try { PLIKI = import.meta.glob('../../3d/miastoB/{laguna,zestaw,podlogi,kolejka,hologramy,zielen,ruch}.js'); } catch { /* poza Vite */ }

/**
 * Noc na próbę (narzędzia i ocena świateł): miasto stoi po dziennej stronie ringu, więc cień planety zastępuje ciemna kula tuż przed
 * Słońcem. Podmienia zapis trzech uniformów cienia ciał, bo gra liczy je od nowa w każdej klatce; `false` oddaje je z powrotem.
 */
function nocNaProbe(wl) {
  const { slonce, cialo: [b], atm: [a], zasieg: [z] } = cienCialUniforms, V = [b, a, z].map((q) => q.value);
  for (const v of V) delete v.set;
  if (!wl) return;
  const { set } = Object.getPrototypeOf(V[0]), set2 = Object.getPrototypeOf(V[2]).set;
  V[0].set = function () { const s = slonce.value; return set.call(this, s.x * .5, s.y * .5, s.z * .5, Math.sqrt(s.x * s.x + s.y * s.y + s.z * s.z) * .3); };
  V[1].set = function () { return set.call(this, 0, 1, 1, 1); };
  V[2].set = function () { return set2.call(this, 1e30, 2e30); };
  for (const v of V) v.set();
}

export const modulMiasta = {
  nazwa: 'miastoB',
  /** Pliki części (test podstawia własne). */
  pliki: PLIKI,
  ctx: null, uklad: null, W: null, grupa: null, czesci: [], ekrany: [], braki: [],
  /** Wymuszona noc do zrzutów i oceny świateł: null — prawdziwa, 0 albo 1. */
  wymusNoc: null,

  async start(ctx) {
    this.ctx = ctx; this.uklad = this.W = this.grupa = null; this.czesci = []; this.ekrany = []; this.braki = []; this.wymusNoc = null; this.zwolnione = 0; this.klatek = 0; this.nieruchome = null;
    const S = modulStoczni.uklad, B = S?.droga?.orbita?.miastoB, ring = modulStoczni.obraz?.grupa;
    if (!B || !ring) return;
    const U = this.uklad = B.uklad.wScenie(S.srodekRingu, S.poczatek), W = this.W = utworzRameB(U), g = this.grupa = new THREE.Group();
    g.name = 'RingStocznia:B'; g.position.set(U.zero.x, U.zero.y, 0); g.rotation.z = U.kurs0; g.updateMatrix(); g.matrixAutoUpdate = false; g.visible = false;
    ring.add(g); g.updateMatrixWorld(true);
    this.promienPlanety = S.droga.orbita.r - S.droga.orbita.wysokosc;
    const sun = ctx.uklad.SUN, m = U.naRing(U.X0, 0, 0, {}), dx = sun.x - S.srodekRingu.x - m.x, dy = -sun.y - S.srodekRingu.y - m.y, l = Math.sqrt(dx * dx + dy * dy);
    this.kuSloncu = [dx / l, dy / l]; this._s = [0, 0, 0];
    this.oko = { x: 0, y: 0, z: 0, px: 0, g: 0, h: 0 }; this._p = { x: 0, y: 0, z: 0, g: 0, h: 0 };
    this.widok = { przod: [1, 0, 0], fov: 50, aspect: 1, wiersze: 1080, gotowe: false, noc: 0, odleglosc: 0 };
    ctx.miastoB = this;
    // Pole nad wodą i przy murach Zapadliska liczy rdzeń; przy odmowie okręt lata jak nad resztą ringu.
    ctx.F?.zdalna?.rozkaz('miastoB', daneLotu(U, S.srodekRingu, ctx.u, U.bryly ?? null)).catch?.((e) => ctx.zglos?.('Palma Nova, lot: ' + e.message));
    this.klatkaUkladu(ctx, ctx.kam?.cam);      // części czytają Słońce i oko już przy budowie (mapa cienia)
    for (const [plik, funkcja, nazwa, zasieg] of CZESCI) {
      const wczytaj = this.pliki[`../../3d/miastoB/${plik}.js`];
      if (!wczytaj) { this.braki.push(plik); continue; }
      try {
        const m = await wczytaj();
        if (typeof m[funkcja] !== 'function') { this.braki.push(plik); continue; }
        const O = await m[funkcja]({ uklad: U, slonce: modulStoczni.obraz.U.slonce, ctx, W });
        if (O) this.wlacz(ctx, plik, nazwa, O, zasieg);
      } catch (e) { this.braki.push(plik); ctx.zglos?.(`Palma Nova, ${nazwa}: ${e?.message ?? e}`); }
    }
  },

  wlacz(ctx, id, nazwa, O, zasieg = ZASIEG_MIASTA) {
    const C = { id, O, gotowe: false, wl: true, zasieg: O.zasieg ?? zasieg };
    for (const m of O.siatki) { m.visible = false; m.updateMatrix(); m.matrixAutoUpdate = false; this.grupa.add(m); }
    this.grupa.updateMatrixWorld(true);
    for (const k of O.kroki ?? []) ctx.Core3D.addFxStep(k);
    if (O.ekrany) this.ekrany.push(...O.ekrany);
    this.czesci.push(C);
    const gotowe = () => { C.gotowe = true; }, naKarcie = () => { C.gotowe = C.naKarcie = true; };
    if (!O.siatki.length) return gotowe();
    const wpis = ctx.Core3D.warmup?.add?.({ name: 'Palma Nova: ' + nazwa, objects: () => O.siatki, ortho: false, variant: WARIANT_INSTANCJI });
    if (wpis?.promise) wpis.promise.then(naKarcie, gotowe); else gotowe();
  },

  /** Oko, Słońce i zegar w ramie miasta. Zwraca odległość oka od miasta [m]. */
  klatkaUkladu(ctx, cam) {
    const U = this.uklad, W = this.W, S = U.srodekRingu, E = this.oko, p = this._p, c = cam?.position;
    if (c) { U.zRingu(c.x - S.x, c.y - S.y, c.z, E); U.zRamy(E.x, E.y, E.z, p); E.px = p.x; E.g = p.g; E.h = p.h; }
    W.oko.value.set(E.x, E.y, E.z);
    // Słońce widziane ze środka miasta, nie z kamery: jest znane już przy budowie i nie zależy od oka (mapa cienia miasta).
    const L = przesuniecieSwiatla(this.kuSloncu[0], this.kuSloncu[1], this._s), C = Math.cos(U.kurs0), T = Math.sin(U.kurs0);
    W.slonce.value.set(L[0] * C + L[1] * T, L[1] * C - L[0] * T, L[2]).normalize();
    // Noc na ringu to cień planety: Słońce stoi za jej tarczą widzianą z miasta.
    const kuPlanecie = -(this.kuSloncu[0] * Math.cos(U.kat0) + this.kuSloncu[1] * Math.sin(U.kat0)), prog = Math.cos(Math.asin(this.promienPlanety / U.r)), d = (kuPlanecie - prog + .012) / .024;
    const noc = d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d);
    this.widok.noc = W.noc.value = this.wymusNoc ?? noc;
    const wzdluz = Math.max(0, Math.abs(E.x) - 19300);
    return Math.sqrt(wzdluz * wzdluz + E.y * E.y + E.z * E.z);
  },

  poKamerze(ctx, t) {
    if (!this.grupa) return;
    // część siatek trafia na kartę później (Ziemia dopiero w kadrze), a zmiana gryzu buduje je od nowa: stąd powtórka co kilka
    // sekund. Także z dala od miasta: inaczej gra odśmieca bez przerwy od samego startu
    if (this.czesci.length && ++this.klatek % 600 === 90 && this.czesci.every((q) => q.gotowe)) this.zwolnijKopie(ctx);
    const c = t.cam, V = this.widok, U = this.uklad, od = V.odleglosc = this.klatkaUkladu(ctx, c);
    // Dalej niż przęsła ringu (335 km) wraca dawna płyta tarasu (`nawierzchnia21.js`), więc miasto znika w całości.
    // W szybkim tunelu toru miasta nie widać, tak samo jak reszty ringu.
    const widac = od < 177 * U.orbita.krok && !ctx.tor?.podMiastem?.();
    this.grupa.visible = widac;
    if (!widac) return;
    const C = Math.cos(U.kurs0), T = Math.sin(U.kurs0), f = c.przod;
    if (f) { V.przod[0] = f[0] * C + f[1] * T; V.przod[1] = f[1] * C - f[0] * T; V.przod[2] = f[2]; }
    V.fov = c.fov; V.aspect = c.aspect; V.wiersze = ctx.okno.H * (ctx.Core3D.pxScale || 1);
    const czas = ctx.Core3D.frameNowMs() / 1000;
    this.W.czas.value = czas % 3600;
    for (let i = 0; i < this.czesci.length; i++) {
      const q = this.czesci[i], jest = q.gotowe && q.wl && od < q.zasieg;
      V.gotowe = jest;
      // część poza zasięgiem dostaje jedną klatkę z `gotowe` = false, żeby schowała siatki
      if (!jest && !q.widac) continue;
      q.widac = jest;
      try { q.O.klatka(this.oko, czas, V); } catch (e) { q.wl = q.widac = false; ctx.zglos?.(`Palma Nova, ${q.id}: ${e?.stack ?? e}`); }
      if (!q.widac) for (const m of q.O.siatki) m.visible = false;
    }
  },

  /** Kopie wierzchołków i obrazów, które są już na karcie, znikają z pamięci strony (`zwolnijPamiec.js`), gdy wszystkie części stoją. */
  zwolnijKopie(ctx) {
    if (!this.nieruchome) { this.nieruchome = []; ctx.Core3D.scene?.traverse?.((m) => { if (NIERUCHOME.includes(m.name)) this.nieruchome.push(m); }); }
    for (const m of this.nieruchome) this.zwolnione += zwolnijSiatke(ctx.Core3D.renderer, m);
    for (const q of this.czesci) if (q.naKarcie) try { this.zwolnione += q.O.zwolnij?.(ctx.Core3D.renderer) ?? 0; } catch (e) { q.naKarcie = false; ctx.zglos?.(`Palma Nova, pamięć, ${q.id}: ${e?.message ?? e}`); }
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => (m.uklad ? { przesuniecie: m.uklad.przesuniecie, noc: m.W.noc.value, slonce: m.W.slonce.value.toArray(), oko: { ...m.oko }, odleglosc: m.widok.odleglosc, zwolnioneMB: Math.round(m.zwolnione / 1e6), widac: m.grupa.visible, braki: [...m.braki], osiedla: m.uklad.granica.zmiany,
        czesci: m.czesci.map((q) => ({ id: q.id, gotowe: q.gotowe, wl: q.wl, siatki: q.O.siatki.length, stan: { ...q.O.stan } })) } : null),
      /** Noc albo dzień na życzenie narzędzi (`true`, `false`, bez argumentu prawdziwa pora). */
      noc: (wl) => { m.wymusNoc = wl === undefined ? null : wl ? 1 : 0; nocNaProbe(wl === true); return m.wymusNoc; },
      /** Włącza albo chowa jedną część (pomiar kosztu, zrzuty „bez”). */
      czesc(id, wl = true) { const q = m.czesci.find((c) => c.id === id); if (q) q.wl = !!wl; return !!q; },
      pokaz(wl = true) { for (const q of m.czesci) q.wl = !!wl; return m.czesci.length; },
      /** Okręt w dowolnym miejscu planu, kurs w stopniach od kierunku lotu ku planecie. */
      postaw(x, g, h, kurs = 0) {
        const p = m.uklad.naRing(x, g, h, {}), S = m.uklad.srodekRingu;
        return ctx.F.ustawGracza(S.x + p.x - ctx.u.X, S.y + p.y - ctx.u.Y, p.z, p.kurs - kurs * Math.PI / 180);
      },
      starty: () => Object.keys(STARTY_MIASTA), podejscie: PODEJSCIE_C.id, wnetrze: () => m
    };
  }
};
