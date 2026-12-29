// ============================================================
// NOWA GRA — MODUŁ „WNĘTRZNOŚCI” OKRĘTU (rdzeń reaktora, silniki, wybuch i dym przy śmierci). Kontrakt haków:
// `src/gra/moduly.js`. Logika (komora reaktora, ciąg z żywych silników, śmierć, wybuch reaktora w symulacji) — czysty
// rdzeń `src/okrety-szkielet/wnetrznosci/` (worker); tu klej strony: przełącznik → rozkaz, migawka → obraz i HUD.
// PRZEŁĄCZNIK W GRZE (panel F2, na żywo): „Wnętrzności okrętu” włączone / wyłączone — porównanie walki (wył. — rdzenia,
// utraty ciągu i wybuchów śmierci nie ma, jak przed wnętrznościami). Rozkaz `wnetrznosci` przy starcie i po każdym resecie.
// Hak narzędzi `window.__gra.wnetrznosci`: stan(), rdzen(id), silniki(id), ustaw(wl), stats().
// ============================================================
import { ObrazWnetrznosci, OBRAZ_WNETRZNOSCI } from './obraz.js';
import { PRZELACZNIK_SMUGI, SMUGA } from './smugaWyrw.js';
import { wnetrznosciModelu, rodzajStanowiska, TYP_WN, WNETRZNOSCI, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { DT } from '../../okrety-szkielet/stale.js';

/** TYMCZASOWY: czeka na ocenę użytkownika (siła i czy zostaje); potem wpis i dawny wariant znikają. */
export const PRZELACZNIK_LAMANIA = Object.freeze({
  id: 'lamanieOkretow',
  nazwa: 'Łamanie okrętów bronią',
  krotko: 'łamanie',
  opis: 'Ciężkie działa i superlaser wybijają dziury wielkości rany, a osłabiony kadłub pęka na części. „Dawne” zostawia okręt w jednym kawałku.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'jak2d', etykieta: 'jak w starej grze' }), Object.freeze({ wartosc: 'dawne', etykieta: 'dawne' })]),
  domyslna: 'jak2d',
  tryb: 'naZywo'
});

export const PRZELACZNIK_WNETRZNOSCI = Object.freeze({
  id: 'wnetrznosci',
  nazwa: 'Wnętrzności okrętu',
  krotko: 'wnętrzności',
  opis: 'Uszkodzenia płyt i belek obniżają wytrzymałość kadłuba. Przy 0% okręt staje się wrakiem. Trafienie reaktora może zniszczyć go wcześniej. Utrata silników osłabia ciąg i skręt. Po wyłączeniu pasek pokazuje udział pozostałych płyt.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })]),
  domyslna: 'wl',
  tryb: 'naZywo'
});

const S = { wl: true, zderzenia: 'kruche', obraz: null, ctx: null };

function opisStanu(ok) {
  const s = ok.wnStan;
  return { id: ok.id, model: ok.d.klucz, kadlub: s?.kadlub ?? null, rdzen: s ? +s.rdzen.toFixed(3) : 1, rdzenZniszczony: !!s?.rdzenZniszczony, ciag: s ? +s.ciag.toFixed(3) : 1,
    silnikiZywe: s ? s.silnikiZywe : -1, silniki: s ? s.silniki : -1, powietrze: s ? +s.powietrze.toFixed(3) : 1, zniszczony: !!ok.zniszczony,
    dzialajacy: ok.dzialajacy, wrakPowod: ok.wrakPowod || null };
}

export const modulWnetrznosci = {
  nazwa: 'wnetrznosci',

  async start(ctx) {
    S.ctx = ctx;
    const zastosuj = (v) => { S.wl = v !== 'wyl'; ctx.F.wnetrznosci?.(S.wl); };
    const R = ctx.przelaczniki;
    try { zastosuj(R && typeof R.dodaj === 'function' ? (R.ma?.(PRZELACZNIK_WNETRZNOSCI.id) ? R.wartosc(PRZELACZNIK_WNETRZNOSCI.id) : R.dodaj({ ...PRZELACZNIK_WNETRZNOSCI, przyZmianie: zastosuj })) : 'wl'); }
    catch (e) { ctx.zglos?.(`wnętrzności: przełącznik — ${e?.stack || e}`); zastosuj('wl'); }
    ctx.F.zderzenia?.('kruche');
    const lamanie = (v) => ctx.F.lamanie?.(v);
    lamanie(R?.dodaj ? (R.ma?.(PRZELACZNIK_LAMANIA.id) ? R.wartosc(PRZELACZNIK_LAMANIA.id) : R.dodaj({ ...PRZELACZNIK_LAMANIA, przyZmianie: lamanie })) : 'jak2d');
    S.obraz = new ObrazWnetrznosci(ctx);
    ctx.dekompresja = S.obraz.dekompresja;
    const smuga = (v) => S.obraz.smuga.ustaw(v !== 'wyl');
    smuga(R?.dodaj ? (R.ma?.(PRZELACZNIK_SMUGI.id) ? R.wartosc(PRZELACZNIK_SMUGI.id) : R.dodaj({ ...PRZELACZNIK_SMUGI, przyZmianie: smuga })) : 'wl');
    const reaktor = S.obraz.reaktor;
    reaktor.ustawPromienie('zwykle');
    // reset (F9): stan przełącznika do rdzenia, kolejka wybuchów i emitery zniszczeń starych okrętów precz
    ctx.F.naZmianeOkretow.push((co) => { if (co === 'reset') { ctx.F.wnetrznosci?.(S.wl); S.obraz?.poResecie(); } });
    S.obraz.start();
    ctx.wybuch = (o) => S.obraz.wybuch?.(o) ?? false;      // wybuch na gazie gry dla innych modułów (układ gry, `explosionFx.js: spawn`)
    try { await reaktor.start(); } catch (e) { reaktor.ustawWariant('dawny'); ctx.zglos?.(`wnętrzności: wybuch reaktora — ${e?.stack || e}`); }
  },

  poKrokuFizyki() { S.obraz?.poKroku(); },

  przedRenderem(ctx, t) {
    if (!S.obraz) return;
    S.obraz.przedRenderem();
    const czas = ctx.fiz.czas - (t.dtGry > 0 ? (1 - t.alpha) * DT : 0);
    S.obraz.reaktor.przedRenderem(czas, t.cam);
    S.obraz.dekompresja.klatka(czas);
    S.obraz.smuga.klatka(czas, t.cam);
  },

  liniaHud(ctx) {
    const g = ctx.fiz?.gracz;
    if (!g) return '';
    // gracz zniszczony — komunikat zawsze (także po wyłączeniu przełącznika: wrak zostaje wrakiem do F9)
    if (g.zniszczony) return `${(g.d.nazwa || 'okręt').toUpperCase()} ZNISZCZONY (${g.wrakPowod || 'wrak'}) — F9: okręty od nowa`;
    const s = g.wnStan;
    if (!s || !S.wl) return '';
    const cz = [];
    if (s.rdzen < 0.999) cz.push(`rdzeń ${Math.round(s.rdzen * 100)}%`);
    if (s.silniki > 0 && s.silnikiZywe < s.silniki) cz.push(`silniki ${s.silnikiZywe}/${s.silniki} (ciąg ${Math.round(s.ciag * 100)}%${s.ciag < WNETRZNOSCI.progNapedu ? ' — bez skoku i hipercruise\'u' : ''})`);
    return cz.join(' · ');
  },

  hak(ctx) {
    return {
      /** Stan wnętrzności okrętów (lustro): rdzeń (ułamek), ciąg, silniki żywe / wszystkie, zniszczony, powód wraku. */
      stan: () => ctx.fiz.okrety.map(opisStanu),
      /** Komora reaktora okrętu `id`: punkt w ramie M (do `walka.celuj({ okret, lokalny })`), świat fizyki, promień. */
      rdzen: (id) => {
        const ok = ctx.fiz.okrety.find((q) => q.id === id);
        if (!ok) return null;
        const R = wnetrznosciModelu(ok.d, ok.sz, ok.model.P0).rdzen, w = ok.model.zRamy(R.x, R.y, R.z, [0, 0, 0]);
        return { lokalny: [R.x, R.y, R.z], swiat: w, r: R.r, hp: R.hp };
      },
      /** Silniki okrętu `id`: części (rama M, promień), żywe wg lustra płyt. */
      silniki: (id) => {
        const ok = ctx.fiz.okrety.find((q) => q.id === id);
        if (!ok) return null;
        const S2 = wnetrznosciModelu(ok.d, ok.sz, ok.model.P0).silniki, L = [];
        for (let i = 0; i < S2.n; i++) L.push({ o: S2.o[i], lokalny: [S2.x[i], S2.y[i], S2.z[i]], r: S2.r[i], waga: S2.w[i] / S2.wSuma, przypiety: ok.stan.stan[S2.o[i]] === 0 });
        return L;
      },
      /** Wieże okrętu `id`: czop (rama M), broń, rodzaj zawartości (0 naboje, 1 ogniwa, 2 rakiety), żywa (lustro). */
      wieze: (id) => {
        const ok = ctx.fiz.okrety.find((q) => q.id === id);
        if (!ok) return null;
        return wiezeNaOkrecie(ok).map((w, i) => ({ i, bron: w.bron, lokalny: [...w.p], gora: w.gora, rodzaj: rodzajStanowiska(bronOkretu(w.bron)), zyje: ok.walka ? !!ok.walka.zyje[i] : true }));
      },
      /** Narzędzia: rdzeń okrętu `id` w zero (worker) — śmierć od rdzenia w najbliższym kroku. → Promise bool. */
      zniszczRdzen: (id) => ctx.F.zdalna.rozkaz('zniszczRdzen', id),
      /** Narzędzia: sam obraz zdarzenia rdzenia na okręcie `id`, bez szkody: 'smierc' albo 'silnik' (rozerwana dysza na rufie). */
      obrazZdarzenia(id, rodzaj) {
        const ok = ctx.fiz.okrety.find((q) => q.id === id), Z = new Float64Array(ZD_WN);
        if (!ok || !S.obraz) return false;
        const R = ok.model.ramaM.R, p = ok.model.zRamy(ok.d.obrys.x0 * 0.9, 0, 0, [0, 0, 0]);
        Z.set([rodzaj === 'smierc' ? TYP_WN.SMIERC : TYP_WN.SILNIK, id, p[0], p[1], p[2], 0, 0, 0, 60, -R[0], -R[3], -R[6]]);
        S.obraz._zdarzenie(Z, 0, ctx.fiz.czas);
        return true;
      },
      /** Wybuch reaktora (narzędzia): obraz zatrzymany `s` sekund od detonacji (null — czas gry) i trwające wybuchy. */
      reaktor: { zamroz: (s = null) => S.obraz?.reaktor.zamroz(s), stan: () => S.obraz?.reaktor.stan() ?? [], stats: () => S.obraz?.reaktor.stats() ?? null,
        promienie: v => S.obraz?.reaktor.ustawPromienie(v),
        paleta: v => S.obraz?.reaktor.obraz?.ustawPalete(v),
        kadluby: (wl = true) => { if (S.obraz) S.obraz.reaktor.bezKadlubow = !wl; return !!wl; },
        ukryj: (u = true) => { if (S.obraz) S.obraz.reaktor.ukryty = !!u; return !!u; } },
      ustaw: (wl) => { const v = wl ? 'wl' : 'wyl'; if (ctx.przelaczniki?.ma?.('wnetrznosci')) ctx.przelaczniki.ustaw('wnetrznosci', v); else { S.wl = !!wl; ctx.F.wnetrznosci?.(S.wl); } return S.wl; },
      wl: () => S.wl,
      /** Para i dym z rozdarć: strojenie, stan rozdarć (rama modelu), rozdarcie na życzenie bez szkody, ukrycie obrazu (pomiar kosztu). */
      smuga: { strojenie: SMUGA, obiekt: () => S.obraz?.smuga ?? null, strzelM: (id, o, d, bron = 'ciezka') => ctx.F.zdalna.rozkaz('strzelM', bron, ...o, ...d, ctx.fiz.okrety.findIndex((q) => q.id === id)), stats: () => S.obraz?.smuga.stats() ?? null, ukryj: (u = true) => { if (S.obraz) S.obraz.smuga.ukryta = !!u; return !!u; },
        rany: () => S.obraz?.smuga.rany.filter((w) => w.ok).map((w) => ({ okret: w.ok.id, p: [...w.p], nor: [...w.nor], r: w.r, zapas: w.zapas, powietrze: w.powietrze, dysz: w.n, kotwy: [...w.kotwy.slice(0, w.n)] })) ?? [],
        dodaj: (id, p, n, r = 26, moc = 1) => { const ok = ctx.fiz.okrety.find((q) => q.id === id); return !!(ok && S.obraz?.smuga.dodaj(ok, ...p, ...n, r, moc, ctx.fiz.czas)); } },
      zderzenia: () => 'kruche',
      /** A/B kosztu obrazu (narzędzia): { wybuchy, zniszczenia } — wybuchy na gazie / efekty zniszczeń z dema wł. / wył. */
      strojenie: (o = {}) => { for (const k of ['wybuchy', 'zniszczenia']) if (o[k] !== undefined) OBRAZ_WNETRZNOSCI[k] = !!o[k]; return { wybuchy: OBRAZ_WNETRZNOSCI.wybuchy, zniszczenia: OBRAZ_WNETRZNOSCI.zniszczenia }; },
      stats: () => ({ wl: S.wl, rdzen: { ...ctx.fiz.wnetrznosci?.licz }, obraz: S.obraz?.stats() ?? null })
    };
  }
};
