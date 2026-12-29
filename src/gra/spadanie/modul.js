// NOWA GRA — SPADANIE NA PLANETĘ (strona). Rdzeń: `src/okrety-szkielet/spadanie.js` w workerze. Tu są przełącznik, próba z panelu
// F2 i linia w HUD. Wybuchy pęknięć rysuje moduł wnętrzności ze zdarzeń `PEKNIECIE`. Reguła: `grunt-i-woda`, „Spadanie”.
import { KRES } from '../../game/planeta21/uklad.js';
import { OgienOdpadkow } from '../../3d/okretySzkielet/ogienWejscia/odpadki.js';

// TYMCZASOWY (2026-12-25): czeka na ocenę użytkownika, potem wpis, `F.spadanie` i wariant 'dawne' znikają z gry.
export const PRZELACZNIK_SPADANIA = {
  id: 'spadanie', nazwa: 'Zestrzelony okręt nad planetą', krotko: 'spadanie', tryb: 'naZywo', domyslna: 'rozpad',
  opis: 'Spada i rozpada się: każdy okręt zniszczony poniżej 310 km spada na planetę, powietrze zrywa z niego poszycie i łamie go na części, a szczątki uderzają w ziemię albo wodę. Dawne: spada tylko Twój okręt, w całości, a inne wraki wiszą.',
  opcje: [{ wartosc: 'rozpad', etykieta: 'Spada i rozpada się' }, { wartosc: 'dawne', etykieta: 'Dawne' }]
};
// Próba działa jak przycisk: wybór robi swoje i wraca na „nic”. TYMCZASOWA, znika razem z przełącznikiem powyżej.
export const PROBA_SPADANIA = {
  id: 'probaSpadania', nazwa: 'Próba spadania (nad planetą)', krotko: 'próba spadania', tryb: 'naZywo', domyslna: 'nic',
  opis: 'Poleć nad planetę, poniżej 300 km. „Zestrzel okręt przede mną” stawia półtora kilometra przed Tobą wrogi okręt i wysadza mu reaktor. „Zniszcz mój okręt” robi to z Twoim, a F9 oddaje go z powrotem.',
  opcje: [{ wartosc: 'nic', etykieta: 'Nic' }, { wartosc: 'wrogi', etykieta: 'Zestrzel okręt przede mną' }, { wartosc: 'moj', etykieta: 'Zniszcz mój okręt' }]
};

const MODEL_PROBY = 'bellator', PRZED = 1500, OBOK = 500;
const S = { ctx: null, uwaga: '', uwagaDo: 0, ogien: null };
const uwaga = t => { S.uwaga = t; S.uwagaDo = performance.now() + 6000; return null; };

/** Wrogi okręt przed graczem, z jego prędkością, albo sam gracz: reaktor w zero. → id zniszczonego okrętu albo null. */
export async function proba(ctx, kto) {
  const F = ctx.F, g = ctx.fiz.gracz, a = ctx.fiz.atmosfera;
  if (!g || g.zniszczony) return uwaga('Próba spadania: Twój okręt jest zniszczony, najpierw F9');
  if (!a || a.h > KRES - 10000 || a.naGruncie) return uwaga('Próba spadania: poleć najpierw nad planetę, poniżej 300 km');
  let id = g.id;
  if (kto !== 'moj') {
    const r = g.model.ramaM, v = g.model.bodies[0].vel, R = r.R, p = i => r.pos[i] + PRZED*R[3*i] + OBOK*R[3*i + 1];
    id = await F.dodajOkret(MODEL_PROBY, { x: p(0), y: p(1), z: p(2), kurs: Math.atan2(R[3], R[0]), vx: v.x, vy: v.y, vz: v.z, dzialajacy: true });
    if (id === null) return uwaga('Próba spadania: brak modelu okrętu');
  }
  await F.zdalna.rozkaz('zniszczRdzen', id);
  return id;
}

// Ogień spadających części (`ogienWejscia/odpadki.js`): oko i pion planety w układzie fizyki, ramy z obrazu okrętów.
const KAM = { x: 0, y: 0, z: 0, px: 1, skala: 1 }, GORA = { x: 0, y: 0, z: 1 };
let obrazy = null;
function ogienCzesci(ctx, t) {
  const O = S.ogien, L = ctx.fiz.spadki, c = t.cam;
  if (!O || !c) return;
  if (L) {
    // pion w miejscu pierwszego wraku, od środka najbliższego ciała
    const p = L[0].c, x = p[0] + ctx.u.X, y = p[1] + ctx.u.Y, z = p[2];
    let naj = Infinity;
    for (const k of ctx.kule) { const a = x - k.x, b = y + k.y, r = Math.sqrt(a*a + b*b + z*z); if (r - k.R < naj && r > 0) { naj = r - k.R; GORA.x = a/r; GORA.y = b/r; GORA.z = z/r; } }
  }
  KAM.x = c.position.x - ctx.u.X; KAM.y = c.position.y - ctx.u.Y; KAM.z = c.position.z; KAM.px = c.viewH/2/Math.tan(c.fov*Math.PI/360); KAM.skala = ctx.Core3D.pxScale || 1;
  O.klatka(ctx.fiz, obrazy, t.dtGry, KAM, ctx.okr3d.kierunekSlonca, GORA);
}

const km = h => (h < 10000 ? (h/1000).toFixed(1).replace('.', ',') : Math.round(h/1000)) + ' km';

export const modulSpadania = {
  nazwa: 'spadanie',

  start(ctx) {
    S.ctx = ctx;
    if (ctx.okr3d?.grupa && ctx.Core3D) {
      obrazy = ok => ctx.okr3d.obrazOkretu(ok);
      try { S.ogien = new OgienOdpadkow(ctx.Core3D, ctx.okr3d.grupa); } catch (e) { ctx.zglos?.(`Ogień odpadków — ${e?.stack || e}`); }
    }
    const R = ctx.przelaczniki, wybierz = v => ctx.F.spadanie(v);
    wybierz(R?.dodaj ? R.dodaj({ ...PRZELACZNIK_SPADANIA, przyZmianie: wybierz }) : PRZELACZNIK_SPADANIA.domyslna);
    if (!R?.dodaj) return;
    R.dodaj({ ...PROBA_SPADANIA, przyZmianie: v => {
      if (v === 'nic') return;
      proba(ctx, v).catch(e => ctx.zglos?.(`Próba spadania — ${e?.stack || e}`));
      setTimeout(() => R.ustaw(PROBA_SPADANIA.id, 'nic'), 0);
    } });
    if (R.wartosc?.(PROBA_SPADANIA.id) !== 'nic') R.ustaw(PROBA_SPADANIA.id, 'nic');
  },

  przedRenderem(ctx, t) { ogienCzesci(ctx, t); },

  liniaHud(ctx) {
    if (S.uwaga && performance.now() < S.uwagaDo) return S.uwaga;
    S.uwaga = '';
    const L = ctx.fiz.spadki, g = ctx.fiz.gracz;
    if (!L) return '';
    let t = '';
    for (const s of L) {
      if (s.id === g?.id || s.lezy) continue;
      const ok = ctx.fiz.okrety.find(o => o.id === s.id);
      t += (t ? ', ' : 'SPADA: ') + (ok?.d.nazwa || 'okręt') + ' ' + km(Math.max(0, s.nad));
    }
    return t;
  },

  hak(ctx) {
    return {
      stan: () => ctx.fiz.spadki?.map(s => ({ ...s, c: Array.from(s.c) })) ?? [],
      proba: (kto = 'wrogi') => proba(ctx, kto),
      ogien: () => S.ogien?.stan() ?? null,
      ogienUkryj: tak => { if (S.ogien) S.ogien.ukryty = !!tak; },
      /** Punkt fizyki względem środka ciała `id`, jak przyjmuje `__gra.ustawGracza`. */
      wzgledem: (id, p) => { const k = ctx.kule.find(q => q.id === id); return [p[0] + ctx.u.X - k.x, p[1] + ctx.u.Y + k.y, p[2]]; }
    };
  }
};
