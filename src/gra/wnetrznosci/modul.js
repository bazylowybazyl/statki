// ============================================================
// NOWA GRA — MODUŁ „WNĘTRZNOŚCI” OKRĘTU (rdzeń reaktora, silniki, wybuch i dym przy śmierci). Kontrakt haków:
// `src/gra/moduly.js`. Logika (komora reaktora, ciąg z żywych silników, śmierć, wybuch reaktora w symulacji) — czysty
// rdzeń `src/okrety-szkielet/wnetrznosci/` (worker); tu klej strony: przełącznik → rozkaz, migawka → obraz i HUD.
// PRZEŁĄCZNIK W GRZE (panel F2, na żywo): „Wnętrzności okrętu” włączone / wyłączone — porównanie walki (wył. — rdzenia,
// utraty ciągu i wybuchów śmierci nie ma, jak przed wnętrznościami). Rozkaz `wnetrznosci` przy starcie i po każdym resecie.
// Hak narzędzi `window.__gra.wnetrznosci`: stan(), rdzen(id), silniki(id), ustaw(wl), stats().
// ============================================================
import { ObrazWnetrznosci, OBRAZ_WNETRZNOSCI } from './obraz.js';
import { PRZELACZNIK_BARWY_REAKTORA, PRZELACZNIK_PROMIENI_WYBUCHU, PRZELACZNIK_WYBUCHU_REAKTORA } from './wybuchReaktora.js';
import { wnetrznosciModelu, rodzajStanowiska, TYP_WN, WNETRZNOSCI, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { DT } from '../../okrety-szkielet/stale.js';

export const PRZELACZNIK_WNETRZNOSCI = Object.freeze({
  id: 'wnetrznosci',
  nazwa: 'Wnętrzności okrętu',
  krotko: 'wnętrzności',
  opis: 'Uszkodzenia płyt i belek obniżają wytrzymałość kadłuba. Przy 0% okręt staje się wrakiem. Trafienie reaktora może zniszczyć go wcześniej. Utrata silników osłabia ciąg i skręt. Po wyłączeniu pasek pokazuje udział pozostałych płyt.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })]),
  domyslna: 'wl',
  tryb: 'naZywo'
});

// PRZEŁĄCZNIK TYMCZASOWY (2026-12-21) — czeka na ocenę użytkownika: czy „kruche” zostają (wtedy wpis i dawny wariant
// znikają) i jak mocno mają się łamać superokręty (`ZDERZENIA_KRUCHE` w `scena.js`, `ROZBICIE_KRUCHE` w `wrakPlanety.js`).
export const PRZELACZNIK_ZDERZEN = Object.freeze({
  id: 'zderzenia',
  nazwa: 'Zderzenia dużych okrętów',
  krotko: 'zderzenia',
  opis: 'Kruche: Atlas i okręty jego klasy łamią się o siebie nawzajem, a okręt rozbity o planetę wbija się w grunt z pełną prędkością i kruszy; reaktor wybucha, gdy dojdzie do ziemi. Sztywne: dawne zachowanie do porównania. Małe okręty Atlas niszczy tak samo w obu.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'kruche', etykieta: 'kruche (nowe)' }), Object.freeze({ wartosc: 'sztywne', etykieta: 'sztywne (dawne)' })]),
  domyslna: 'kruche',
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
    // zderzenia dużych okrętów (rdzeń: `ScenaSzkieletu.ustawZderzenia` — wariant przeżywa reset w workerze)
    const zderzenia = (v) => { S.zderzenia = v === 'sztywne' ? 'sztywne' : 'kruche'; ctx.F.zderzenia?.(S.zderzenia); };
    try { zderzenia(R && typeof R.dodaj === 'function' ? R.dodaj({ ...PRZELACZNIK_ZDERZEN, przyZmianie: zderzenia }) : PRZELACZNIK_ZDERZEN.domyslna); }
    catch (e) { ctx.zglos?.(`wnętrzności: przełącznik zderzeń — ${e?.stack || e}`); zderzenia(PRZELACZNIK_ZDERZEN.domyslna); }
    S.obraz = new ObrazWnetrznosci(ctx);
    ctx.dekompresja = S.obraz.dekompresja;
    const reaktor = S.obraz.reaktor, barwa = (v) => reaktor.ustawBarwe(v), wariant = (v) => reaktor.ustawWariant(v);
    barwa(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_BARWY_REAKTORA, przyZmianie: barwa }) : PRZELACZNIK_BARWY_REAKTORA.domyslna);
    const promienie = (v) => reaktor.ustawPromienie(v);
    promienie(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_PROMIENI_WYBUCHU, przyZmianie: promienie }) : PRZELACZNIK_PROMIENI_WYBUCHU.domyslna);
    wariant(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_WYBUCHU_REAKTORA, przyZmianie: wariant }) : PRZELACZNIK_WYBUCHU_REAKTORA.domyslna);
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
        kadluby: (wl = true) => { if (S.obraz) S.obraz.reaktor.bezKadlubow = !wl; return !!wl; },
        ukryj: (u = true) => { if (S.obraz) S.obraz.reaktor.ukryty = !!u; return !!u; } },
      ustaw: (wl) => { const v = wl ? 'wl' : 'wyl'; if (ctx.przelaczniki?.ma?.('wnetrznosci')) ctx.przelaczniki.ustaw('wnetrznosci', v); else { S.wl = !!wl; ctx.F.wnetrznosci?.(S.wl); } return S.wl; },
      wl: () => S.wl,
      /** Zderzenia dużych okrętów: bez argumentu — bieżący wariant, 'kruche' | 'sztywne' — ustaw (przez rejestr przełączników). */
      zderzenia: (t) => { if (t !== undefined) { if (ctx.przelaczniki?.ma?.('zderzenia')) ctx.przelaczniki.ustaw('zderzenia', t === 'sztywne' ? 'sztywne' : 'kruche'); else { S.zderzenia = t === 'sztywne' ? 'sztywne' : 'kruche'; ctx.F.zderzenia?.(S.zderzenia); } } return S.zderzenia; },
      /** A/B kosztu obrazu (narzędzia): { wybuchy, zniszczenia } — wybuchy na gazie / efekty zniszczeń z dema wł. / wył. */
      strojenie: (o = {}) => { for (const k of ['wybuchy', 'zniszczenia']) if (o[k] !== undefined) OBRAZ_WNETRZNOSCI[k] = !!o[k]; return { wybuchy: OBRAZ_WNETRZNOSCI.wybuchy, zniszczenia: OBRAZ_WNETRZNOSCI.zniszczenia }; },
      stats: () => ({ wl: S.wl, rdzen: { ...ctx.fiz.wnetrznosci?.licz }, obraz: S.obraz?.stats() ?? null })
    };
  }
};
