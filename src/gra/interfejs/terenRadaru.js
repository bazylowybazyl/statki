// ============================================================
// NOWA GRA — PODKŁAD RADARU 3D (moduł czysty: bez three, DOM i okna): kule, ringi i pasy świata jako proste koła i pierścienie
// w układzie GRY (x, y w dół), wspólne dla wariantów radaru (`we.teren` — `src/ui/radar3d/kontrakt.js`).
//
// - kule: Słońce, planety, Planeta 21 (`ctx.kule`) — środek na z = 0;
// - ringi: „Halo” (`haloWorld.entries` — płyta od kadłuba do podłogi) i ring z układu stoczni (`ctx.kam.ring.u` — Terra Nova
//   nad Planetą 21 albo wariant C przy Ziemi; układ podaje SCENĘ, Y na północ → tu ze znakiem minus) z kanałem lotu;
// - pasy: pierścienie pola asteroid wokół Słońca (`beltWorld.field.regions`; bez nakładek i bez pasm bez pola skał).
// Rekordy są trwałe — odświeżanie (co ~1 s, ringi „Halo” dochodzą w biegu) nic nie alokuje po pierwszym razie.
// ============================================================

/** Kadłub ringu Terra Novy względem osi kanału [j.] (przekrój `korpusOrbity21` w `orbita21.js`). */
const RING_21 = Object.freeze({ wew: 22100, zew: 11800 });

const NAZWY_PASOW = Object.freeze({ main: 'PAS ASTEROID', kuiper: 'PAS KUIPERA', hungarias: 'HUNGARIE' });

export function utworzTeren() {
  return { kule: [], pierscienie: [], pasy: [], _k: [], _r: [], _p: [] };
}

function wpis(lista, pula, wzor) {
  let o = pula[lista.length];
  if (!o) { o = wzor(); pula[lista.length] = o; }
  lista.push(o);
  return o;
}
const nowaKula = () => ({ id: '', nazwa: '', rodzaj: 'planeta', x: 0, y: 0, r: 0 });
const nowyPierscien = () => ({ id: '', nazwa: '', x: 0, y: 0, rWew: 0, rZew: 0, kanal: null, _kanal: { r: 0, pol: 0 } });
const nowyPas = () => ({ id: '', nazwa: '', x: 0, y: 0, rWew: 0, rZew: 0 });

/**
 * Podkład ze świata gry. we = { kule: [{ id, nazwa, x, y, R }], halo: [wpisy haloWorld] | null, pas: beltWorld | null,
 * ring: układ stoczni (`ctx.kam.ring.u`) | null }. Zwraca `t`.
 */
export function odswiezTeren(t, we) {
  t.kule.length = t.pierscienie.length = t.pasy.length = 0;
  for (const k of we.kule || []) {
    if (!(k.R > 0)) continue;
    const o = wpis(t.kule, t._k, nowaKula);
    o.id = k.id; o.nazwa = k.nazwa; o.rodzaj = k.id === 'sun' ? 'slonce' : 'planeta';
    o.x = k.x; o.y = k.y; o.r = k.R;
  }
  for (const e of we.halo || []) {
    const c = e?.collider, p = Number.isFinite(e?.planet?.x) ? e.planet : c?.place;
    if (!p || !(c.floorMid > c.back && c.back > 0)) continue;
    const o = wpis(t.pierscienie, t._r, nowyPierscien);
    o.id = `halo-${e.planet?.id ?? t.pierscienie.length}`; o.nazwa = 'RING';
    o.x = p.x; o.y = p.y; o.rWew = c.back; o.rZew = c.floorMid; o.kanal = null;
  }
  const u = we.ring, P = u?.droga?.przekroj;
  if (P && u.srodekRingu) {
    const o = wpis(t.pierscienie, t._r, nowyPierscien);
    const os = u.rim + P.os, orbita = !!u.droga.orbita;
    o.id = orbita ? 'terra-nova' : 'ring-c'; o.nazwa = orbita ? 'RING TERRA NOVY' : 'RING C';
    o.x = u.srodekRingu.x; o.y = -u.srodekRingu.y;
    o.rWew = orbita ? os - RING_21.wew : u.rim;
    o.rZew = orbita ? os + RING_21.zew : u.rim + P.brzeg;
    o._kanal.r = os; o._kanal.pol = P.polKanalu; o.kanal = o._kanal;
  }
  for (const r of we.pas?.field?.regions || []) {
    if (r.kind !== 'ring' || r.overlay || !(r.fieldMul > 0) || !(r.rOuter > r.rInner)) continue;
    const o = wpis(t.pasy, t._p, nowyPas);
    o.id = r.beltId; o.nazwa = NAZWY_PASOW[r.beltId] || 'PAS';
    o.x = r.cx; o.y = r.cy; o.rWew = r.rInner; o.rZew = r.rOuter;
  }
  return t;
}
