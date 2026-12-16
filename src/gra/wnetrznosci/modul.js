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
import { wnetrznosciModelu, rodzajStanowiska, WNETRZNOSCI } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { DT } from '../../okrety-szkielet/stale.js';

export const PRZELACZNIK_WNETRZNOSCI = Object.freeze({
  id: 'wnetrznosci',
  nazwa: 'Wnętrzności okrętu',
  krotko: 'wnętrzności',
  opis: 'Rdzeń reaktora (przebicie do komory albo zerwany szkielet wokół niej — okręt ginie z wybuchem reaktora), silniki (odstrzelony silnik nie daje ciągu: okręt znosi i gorzej skręca), wybuchy i dym przy śmierci okrętu. Wyłączone — walka jak przed wnętrznościami.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })]),
  domyslna: 'wl',
  tryb: 'naZywo'
});

const S = { wl: true, obraz: null, ctx: null };

function opisStanu(ok) {
  const s = ok.wnStan;
  return { id: ok.id, model: ok.d.klucz, rdzen: s ? +s.rdzen.toFixed(3) : 1, rdzenZniszczony: !!s?.rdzenZniszczony, ciag: s ? +s.ciag.toFixed(3) : 1,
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
    S.obraz = new ObrazWnetrznosci(ctx);
    const reaktor = S.obraz.reaktor, barwa = (v) => reaktor.ustawBarwe(v), wariant = (v) => reaktor.ustawWariant(v);
    barwa(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_BARWY_REAKTORA, przyZmianie: barwa }) : PRZELACZNIK_BARWY_REAKTORA.domyslna);
    const promienie = (v) => reaktor.ustawPromienie(v);
    promienie(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_PROMIENI_WYBUCHU, przyZmianie: promienie }) : PRZELACZNIK_PROMIENI_WYBUCHU.domyslna);
    wariant(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_WYBUCHU_REAKTORA, przyZmianie: wariant }) : PRZELACZNIK_WYBUCHU_REAKTORA.domyslna);
    // reset (F9): stan przełącznika do rdzenia, kolejka wybuchów i emitery zniszczeń starych okrętów precz
    ctx.F.naZmianeOkretow.push((co) => { if (co === 'reset') { ctx.F.wnetrznosci?.(S.wl); S.obraz?.poResecie(); } });
    S.obraz.start();
    try { await reaktor.start(); } catch (e) { reaktor.ustawWariant('dawny'); ctx.zglos?.(`wnętrzności: wybuch reaktora — ${e?.stack || e}`); }
  },

  poKrokuFizyki() { S.obraz?.poKroku(); },

  przedRenderem(ctx, t) {
    if (!S.obraz) return;
    S.obraz.przedRenderem();
    S.obraz.reaktor.przedRenderem(ctx.fiz.czas - (t.dtGry > 0 ? (1 - t.alpha) * DT : 0), t.cam);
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
        return wiezeModelu(ok.d).map((w, i) => ({ i, bron: w.bron, lokalny: [...w.p], gora: w.gora, rodzaj: rodzajStanowiska(bronOkretu(w.bron)), zyje: ok.walka ? !!ok.walka.zyje[i] : true }));
      },
      /** Narzędzia: rdzeń okrętu `id` w zero (worker) — śmierć od rdzenia w najbliższym kroku. → Promise bool. */
      zniszczRdzen: (id) => ctx.F.zdalna.rozkaz('zniszczRdzen', id),
      /** Wybuch reaktora (narzędzia): obraz zatrzymany `s` sekund od detonacji (null — czas gry) i trwające wybuchy. */
      reaktor: { zamroz: (s = null) => S.obraz?.reaktor.zamroz(s), stan: () => S.obraz?.reaktor.stan() ?? [], stats: () => S.obraz?.reaktor.stats() ?? null,
        kadluby: (wl = true) => { if (S.obraz) S.obraz.reaktor.bezKadlubow = !wl; return !!wl; },
        ukryj: (u = true) => { if (S.obraz) S.obraz.reaktor.ukryty = !!u; return !!u; } },
      ustaw: (wl) => { const v = wl ? 'wl' : 'wyl'; if (ctx.przelaczniki?.ma?.('wnetrznosci')) ctx.przelaczniki.ustaw('wnetrznosci', v); else { S.wl = !!wl; ctx.F.wnetrznosci?.(S.wl); } return S.wl; },
      wl: () => S.wl,
      /** A/B kosztu obrazu (narzędzia): { wybuchy, zniszczenia } — wybuchy na gazie / efekty zniszczeń z dema wł. / wył. */
      strojenie: (o = {}) => { for (const k of ['wybuchy', 'zniszczenia']) if (o[k] !== undefined) OBRAZ_WNETRZNOSCI[k] = !!o[k]; return { wybuchy: OBRAZ_WNETRZNOSCI.wybuchy, zniszczenia: OBRAZ_WNETRZNOSCI.zniszczenia }; },
      stats: () => ({ wl: S.wl, rdzen: { ...ctx.fiz.wnetrznosci?.licz }, obraz: S.obraz?.stats() ?? null })
    };
  }
};
