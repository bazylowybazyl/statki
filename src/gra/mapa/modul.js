// ============================================================
// NOWA GRA — MODUŁ MAPY UKŁADU (M): układ w skali 1:1 na całym oknie, wybór celu podróży i TRAVEL TO. Kontrakt haków: `src/gra/moduly.js`.
//
// Klej strony: dane (`dane.js`), kamera i kadry (`kamera.js`, `widoki.js`), rozstaw i scena (`rozstaw.js`, `scena.js`), ekran (`ekran.js`).
// Mapa niczego nie liczy za napęd: cel to `naped.wybrany()` (zmieniają go też N / B i kursor w świecie), rozkazy idą tą samą drogą co Enter,
// a powód odmowy przychodzi migawką. Gra pod mapą biegnie dalej, tylko stery gracza milczą, bo przerwałyby podróż.
// RYSOWANIE: `ctx.scenaEkranu` — pętla rysuje scenę mapy przez `Core3D.renderZone` zamiast świata.
// PEŁNE MAPY (8K) ma najwyżej jedno ciało: to, które zajmuje duży kawałek ekranu (`mapyPlanet.trzymaj`).
// ============================================================
import { ORBITA } from '../../game/planeta21/uklad.js';
import { MALA, mapyPlanet, potrzebnaSzerokosc } from '../../3d/mapyPlanet.js';
import { scena3d } from '../interfejs/barwy.js';
import { ekran, otworzEkran, zamknijEkran } from '../interfejs/ekran.js';
import { komunikatNapedu } from '../interfejs/stanPasa.js';
import { ZAPAS_KUL } from '../naped/kule.js';
import { CeleMapy, SladPodrozy, grupyOkretow, odlegloscTekst, postepPodrozy, przyCiele, zPrzecinkiem, zbudujMape } from './dane.js';
import { EkranMapy } from './ekran.js';
import { KameraMapy } from './kamera.js';
import { Rozstaw } from './rozstaw.js';
import { ScenaMapy } from './scena.js';
import { KadrPodrozy, graniceKolka, widokCalosci, widokCelu, widokMoj } from './widoki.js';

const CELE_MS = 100;
/** Stan mapy (jeden na stronę). tryb — na co patrzy kamera: 'ja' | 'cel' | 'caly' | 'podroz'. */
const S = {
  gotowa: false, otwarta: false, M: null, K: null, R: null, cele: null, scena: null, ekran: null, tryb: 'ja', cel: null, ja: [0, 0, 0], dom: null,
  podroz: null, trasa: [], slad: new SladPodrozy(), postep: { zostalo: 0, u: 0 }, doCelu: '', grupy: [], ileGrup: 0, uwaga: '', nisko: 0,
  poza: { cel: [0, 0, 0], odl: 1, az: 0, el: 0 }, kadr: new KadrPodrozy(), tCele: -1e9, nrTrasy: '', pelna: null, czeka: false, pusc: null, wPodrozy: false
};
const _p = [0, 0, 0];

/** Tekstury i obrót ciała z obiektów gry (`planet3d.assets.js`); null, gdy gra go nie rysuje. */
function zGry(id) {
  const E = window._entities || [], e = E.find((q) => q.data?.id === id && q.uniforms?.dayTexture);
  if (e) {
    const u = e.uniforms, noc = u.hasNightTexture?.value > 0.5, q = e.mesh?.quaternion;
    // kula, która nigdy nie była w kadrze gry, nie ma jeszcze obrotu
    const obrot = q && Math.abs(q.w) === 1 && typeof e._spinQuat === 'function' ? e._spinQuat(e._spinY, q.clone()) : q;
    return { dzien: u.dayTexture.value, noc: noc ? u.nightTexture.value : null, woda: noc ? u.specularTexture.value : null, chmury: e.cloudUniforms?.cloudTexture.value ?? null, obrot };
  }
  const k = E.find((q) => q.tune?.mapId === id); return k?.mesh?.material?.map ? { dzien: k.mesh.material.map } : null;
}

function miejsceOkretu(ctx) {
  const r = ctx.okr3d.obrazGracza()?.rama.pos; S.podroz = r ? ctx.fiz.napedStan?.podroz ?? null : null; if (!r) return;
  S.M.naMape(r[0], r[1], r[2], S.ja); S.slad.krok(S.podroz, S.ja);
  if (S.podroz) postepPodrozy(S.podroz, r[0], r[1], r[2], S.postep);
}

/** Cele, odległości, okręty i powody odmowy: tyle razy na sekundę, ile liczy je napęd. */
function odswiezDane(ctx) {
  const N = ctx.hak.naped, P = S.podroz, a = ctx.fiz.atmosfera, k = ctx.lot21?.k;
  S.cele.odswiez(N.celeSwiata(), S.ja, P); S.dom = przyCiele(S.M, S.ja);
  const kom = zPrzecinkiem(komunikatNapedu(ctx.fiz.napedStan?.komunikat || '')); S.uwaga = P && kom === `Podróż: ${P.cel.nazwa}` ? '' : kom;
  const minSkok = (k?.atm ?? ORBITA) + ZAPAS_KUL.planeta; S.nisko = a && a.h < minSkok ? Math.round(minSkok / 1000) : 0;
  S.ileGrup = grupyOkretow(S.M, ctx.hak.interfejs?.swiat?.()?.npcs ?? [], Math.max(8, 400 * S.M.skala.ciala), S.grupy);
  if (P) { S.doCelu = `do celu ${odlegloscTekst(S.postep.zostalo, P.cel.id)}`; const T = P.trasa || [], nr = `${P.cel.id}|${P.n}|${T[0]?.x}`; if (nr !== S.nrTrasy) { S.nrTrasy = nr; S.trasa = T.map((q) => S.M.naMape(q.x, q.y, q.z || 0, [0, 0, 0])); } }
}

// ---- kadry
const wybranyCel = () => S.cele.poId[S.cel];
const pokazCel = () => { S.tryb = 'cel'; S.K.lec(widokCelu(S.M, S.K, wybranyCel())); };
function pokazMoj() { const w = S.podroz && S.wPodrozy; S.tryb = w ? 'podroz' : 'ja'; S.kadr.kolko = 1; S.kadr.reka = false; S.K.lec(w ? S.kadr.krok(S.postep.u, S.ja) : widokMoj(S.M, S.K, S.ja, wybranyCel())); }
/** Kadr podróży od początku trasy; kamera, która patrzyła gdzie indziej, najpierw wraca do okrętu i staje tam, skąd go widać. */
function zacznijPodroz() {
  const { M, K } = S, P = S.podroz, c = S.cele.poId[P.cel.id]; if (!c) return; const od = S.slad.punkty[0] ?? S.ja, dom = przyCiele(M, od), T = S.trasa[S.trasa.length - 1] ?? c.p, w = S.tryb === 'ja' || !dom ? K : widokMoj(M, K, od, c);
  S.kadr.zacznij(c.id, od, widokCelu(M, K, c, 0.8), dom ? dom.R * 4.2 : 9e4 * M.skala.ciala, w.az, w.el, T); S.tryb = 'podroz'; S.wPodrozy = true;
}
function koniecPodrozy() {
  S.wPodrozy = false; if (S.tryb !== 'podroz') return; const c = S.cele.poId[S.kadr.id];
  // na miejscu kamera zostaje przy celu, po przerwaniu przy okręcie
  if (c && S.cele.naMiejscu(c)) { S.tryb = 'cel'; S.K.lec({ ...S.kadr.cel, az: S.K.az, el: S.K.el }, 1.4); } else S.tryb = 'ja';
}

function otworz(ctx) {
  otworzEkran('mapa', () => zamknij(ctx)); const { M, K } = S, W = innerWidth, H = innerHeight;
  S.otwarta = true; miejsceOkretu(ctx); S.nrTrasy = ''; odswiezDane(ctx); S.tCele = -1e9; S.cel = ctx.hak.naped.wybrany(); S.wPodrozy = false;
  S.scena.odswiez(scena3d().mgla); S.ekran.pokaz(true); K.okno(W, H); S.scena.trzymajKafle(true); ctx.scenaEkranu = { scena: S.scena.scena, kamera: S.scena.kamera };
  S.tryb = 'cel'; if (S.podroz) { zacznijPodroz(); if (S.wPodrozy) K.ustaw(S.kadr.krok(S.postep.u, S.ja)); return; }
  // start tuż przy okręcie, potem kamera odlatuje i pokazuje jego planetę
  const w = widokMoj(M, K, S.ja, wybranyCel()); K.ustaw({ cel: S.ja, odl: Math.min(900 * M.skala.ciala, w.odl), az: w.az + 0.5, el: 0.1 }); K.lec(w, 2.6); S.tryb = 'ja';
}
function zamknij(ctx) { S.otwarta = false; S.scena.trzymajKafle(false); ctx.scenaEkranu = null; S.ekran.pokaz(false); S.pelna = null; pusc(); }

/** Pełna mapa ciała przy oku. Następna dopiero, gdy poprzednia weszła i została puszczona. */
function pusc() { S.pusc?.(); S.pusc = null; }
function pelneMapy(ctx) {
  const pxNaRadian = S.K.f * ctx.Core3D.composerTarget.height / S.K.H; let id = null, h = 1e9;
  for (const c of S.M.ciala) { const q = c.dal / c.R - 1; if (q < h && potrzebnaSzerokosc(c.id === S.pelna ? q / 1.3 : q, pxNaRadian) > MALA) { h = q; id = c.id; } }
  if (id === S.pelna || S.czeka || S.K.lot) return;
  pusc(); S.pelna = id; if (!id) return; S.czeka = true;
  mapyPlanet.trzymaj(id).then((f) => { S.czeka = false; if (S.pelna === id) S.pusc = f; else f(); });
}

export const modulMapy = {
  nazwa: 'mapa',

  async start(ctx) {
    const M = S.M = zbudujMape(ctx.uklad, ctx.u); S.K = new KameraMapy(); S.R = new Rozstaw(M); S.cele = new CeleMapy(M); S.scena = new ScenaMapy(M, S.R, zGry); S.scena.odswiez(scena3d().mgla);
    ctx.Core3D.warmup.add({ name: 'mapa układu', objects: () => S.scena.siatki(), camera: S.scena.kamera, scene: S.scena.scena, phase: 'loading' });
    const naped = () => ctx.hak.naped;
    S.ekran = new EkranMapy(S, {
      wybierz(id) { if (S.cel !== id) naped().wybierz(id); else if (S.tryb !== 'cel') pokazCel(); },
      obok(o) { naped().wybierz(S.cele.obok(S.cel, o)); }, lec() { naped().lecDoWybranego(); }, przerwij() { ctx.F.zdalna.rozkaz('naped', 'przerwij', 'przerwane'); },
      ja: pokazMoj, caly() { S.tryb = 'caly'; S.K.lec(widokCalosci(M, S.K, S.ekran.E.s, S.ekran.margines)); }, zamknij: () => zamknijEkran('mapa'),
      obroc(dx, dy) { S.K.obroc(dx, dy); S.kadr.reka = true; S.kadr.poza.az = S.K.az; S.kadr.poza.el = S.K.el; },
      kolko(d) {
        const g = graniceKolka(M, S.K); if (S.tryb !== 'podroz') { S.K.kolko(d, ...g); return; }
        S.K.lot = null; S.kadr.kolko *= Math.max(g[0], Math.min(g[1], S.K.odl * Math.exp(d * 0.0013))) / S.K.odl;
      }
    });
    S.gotowa = true;
  },

  akcja(id, ctx) {
    if (id !== 'mapa.otworz' || !S.gotowa) return false;
    if (ekran() === 'mapa') zamknijEkran('mapa'); else otworz(ctx);
    return true;
  },

  przedKrokiem(ctx, t) { if (S.otwarta) for (const k in t.wej) t.wej[k] = false; },

  przedRenderem(ctx, t) {
    if (!S.gotowa) return; miejsceOkretu(ctx); if (!S.otwarta) return;
    const { M, K, R } = S, E = S.ekran.E; K.okno(E.W, E.H);
    if (t.teraz - S.tCele >= CELE_MS) { S.tCele = t.teraz; odswiezDane(ctx); S.ekran.karta(); }
    const cel = ctx.hak.naped.wybrany(); if (cel !== S.cel) { S.cel = cel; if (S.tryb !== 'podroz') pokazCel(); S.ekran.karta(); }
    if (S.podroz && S.wPodrozy && S.podroz.cel.id !== S.kadr.id) S.wPodrozy = false;      // od razu następna podróż
    if (S.podroz && !S.wPodrozy && S.cele.poId[S.podroz.cel.id]) { odswiezDane(ctx); zacznijPodroz(); K.lec(S.kadr.krok(S.postep.u, S.ja)); S.ekran.karta(); } else if (!S.podroz && S.wPodrozy) { odswiezDane(ctx); koniecPodrozy(); S.ekran.karta(); }
    if (S.tryb === 'podroz') { const p = S.kadr.krok(S.postep.u, S.ja); if (!K.lot) K.ustaw(p); } else if (S.tryb === 'ja' && !S.dom && !K.lot) for (let i = 0; i < 3; i++) K.cel[i] = S.ja[i];
    K.krok(t.dtK, przyCiele(M, K.cel)); const b = S.cele.poId.pas; if (b) for (let i = 0; i < 3; i++) R.skaly.p[i] = b.p[i];
    R.krok(K, E.s); S.scena.klatka(K, E.s, ctx.Core3D.composerTarget?.height); pelneMapy(ctx);
  },

  poRenderze(ctx, t) { if (S.otwarta) S.ekran.rysuj(t.dtK); },

  hak(ctx) {
    return {
      otworz: () => { if (!S.otwarta) otworz(ctx); return S.otwarta; }, zamknij: () => zamknijEkran('mapa'),
      stan: () => ({ otwarta: S.otwarta, tryb: S.tryb, cel: S.cel, ja: S.ja.slice(), dom: S.dom?.id ?? null, uwaga: S.uwaga, nisko: S.nisko, postep: { ...S.postep }, pelna: S.pelna, okrety: S.grupy.slice(0, S.ileGrup),
        kamera: S.K && { cel: S.K.cel.slice(), odl: S.K.odl, az: S.K.az, el: S.K.el, lot: !!S.K.lot, near: S.R.near, far: S.R.far }, ciala: S.M?.ciala.map((c) => ({ id: c.id, px: +c.px.toFixed(1), k: c.k, x: c.e?.x, y: c.e?.y })) }),
      /** Kadr bez lotu kamery (narzędzia zrzutów): { cel [km], odl, az, el }. */
      kadr(p) { S.tryb = 'caly'; S.K.ustaw({ cel: S.K.cel, odl: S.K.odl, az: S.K.az, el: S.K.el, ...p }); }
    };
  }
};
