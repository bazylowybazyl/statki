// KAMERA NA OBWODZIE toru szybkiego ruchu (`src/gra/tor/kadrObwodu.js`): kładzie się na burtę razem z okrętem, trzyma go w tym samym miejscu kadru,
// nie wychodzi ze skrajni i nigdzie nie szarpie, od zwrotnicy po wlot do kanału miasta A.
import test from 'node:test';
import assert from 'node:assert/strict';
import { krokKamery, kolko, przelaczTryb, rzutNaEkran, utworzKamere } from '../src/gra/kamera.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { zerujKadrObwodu } from '../src/gra/tor/kadrObwodu.js';
import { utworzKadrToru } from '../src/gra/tor/kadrToru.js';
import { krokPedu, utworzPed } from '../src/gra/tor/pedToru.js';
import { S_OBWODU, S_POWROTU, naObwodzie, naPowrocie, utworzTrase21 } from '../src/game/tor21/trasa21.js';
import { macierzToru } from '../src/okrety-szkielet/naped/torPrzechyl.js';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';

const DEG = Math.PI / 180, M = wymiaryStoczni(undefined, 'C');
/** Najmniejszy układ ringu, jakiego potrzebuje kamera: orbita z przerwą, środek i porty daleko stąd. */
function ringKamery(R) {
  const p = planOrbity21({ R, x: 1.2e8, y: 3e7 }, { x: 2.7e8, y: 4e7, R: 7e6 }, M), o = p.orbita; ustawPrzerwe21(o);
  return { srodekRingu: p.srodek, rim: 0, wymiary: M, droga: { orbita: o, przekroj: { os: o.r, polKanalu: 1540 }, montaz: { obecny: () => false, adres: () => 0, pola: { zaklad: 0 } } }, punkty: { porty: [], srodek: { x: 0, y: 0, kurs: 0 } } };
}

function przejazd({ fps = 60, kolo = 0, W = 1920, H = 1080, od = 760, alt = null, ped = true, R = 6371000 }, co) {
  const u0 = ringKamery(R), T = utworzTrase21(u0.droga.orbita, { rozjazdy: true }), O = T.obwod, S = u0.srodekRingu, K = u0.kadrToru = utworzKadrToru(T, { dl: 1700, nad: 0 }), k = utworzKamere(W, H), u = { X: S.x + 6.1e6, Y: S.y + 1.3e6 }, dt = 1 / fps, P = utworzPed();
  k.ring = utworzKadrRingu(u0); k.zoom = k.zoomCel = H / 5600; if (kolo) kolko(k, kolo); K.ped = P; P.sila = ped ? 1 : 0;
  const st = { s: od * T.o.krok, v: 60000, trzyma: true, hamuje: false, a: 0 }, p = {}, we = { u, dt, poza: [0, 0, 0], v: [0, 0], R: null }; let koniec = false, n = 0; K.trzyma = true;
  for (let i = 0; i < fps * 80; i++) {
    const v0 = st.v; if (!koniec) koniec = T.krok(st, dt); else { st.s += 500 * dt; st.trzyma = K.trzyma = false; if (st.s > S_OBWODU + O.koniec + 11000) break; }
    st.a = (st.v - v0) / dt; krokPedu(P, st, T, dt); T.poza(st.s, 0, 0, p); we.R = macierzToru(p); we.poza[0] = p.x + S.x - u.X; we.poza[1] = p.y + S.y - u.Y; we.poza[2] = p.z; we.v[0] = st.v * Math.cos(p.kurs); we.v[1] = st.v * Math.sin(p.kurs);
    K.droga = st.trzyma ? st.s : NaN; if (alt && n === alt[0]) przelaczTryb(k, 'wolna'); if (alt && n === alt[1]) przelaczTryb(k, 'zablokowana');
    const cam = krokKamery(k, we); co({ cam, k, K, T, O, st, p, n: n++, okret: { x: p.x + S.x, y: p.y + S.y, z: p.z }, oko: { x: cam.position.x - S.x, y: cam.position.y - S.y, z: cam.position.z } });
  }
  return { T, K, k };
}
/** Oko w ramie toru w swoim miejscu: { nad, bok }. */
function wRamie(O, u, e) {
  const P = {}, A = {}, B = {}; for (let i = 0; i < 5; i++) { O.poza(Math.max(0, u), 0, 0, P); const c = Math.cos(P.kat); u += (e.x - P.x) * Math.cos(P.kurs) * c + (e.y - P.y) * Math.sin(P.kurs) * c + (e.z - P.z) * Math.sin(P.kat); }
  u = Math.max(0, u); O.poza(u, 0, 0, P); O.poza(u, 1, 0, A); O.poza(u, 0, 1, B); const r = (q) => (e.x - P.x) * (q.x - P.x) + (e.y - P.y) * (q.y - P.y) + (e.z - P.z) * (q.z - P.z); return { nad: r(B), bok: r(A), u };
}
const kat3 = (a, b) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / DEG;

for (const [opis, o] of Object.entries({ '60 kl./s': {}, '240 kl./s': { fps: 240 }, 'kółko najbliżej': { kolo: -3000 }, 'bez efektu pędu, 32:9': { ped: false, W: 5120, H: 1440 }, 'Planeta 21': { R: 5675000 } })) {
  test(`obwód, ${opis}: okręt stoi w kadrze, oko jest w skrajni, kamera obraca się płynnie i kładzie na prawą burtę`, () => {
    let nadMin = 1e9, nadMaks = -1e9, bok = 0, tempoG = 0, tempoP = 0, skokG = 0, g0 = null, f0 = null, t0 = 0, przech = 0, ile = 0, poPuszczeniu = 0, e0 = null; const fps = o.fps ?? 60;
    przejazd(o, (q) => {
      const { cam } = q, na = naObwodzie(q.st.s), e = rzutNaEkran(cam, q.okret.x, q.okret.y, q.okret.z);
      assert.ok(cam.przod.every(Number.isFinite) && Math.abs(cam.przod[0] * cam.gora[0] + cam.przod[1] * cam.gora[1] + cam.przod[2] * cam.gora[2]) < 1e-9);
      if (q.n > fps) assert.ok(e.przed && Math.abs(e.x / cam.viewW - .5) < .02 && e.y > cam.viewH * .5 && e.y < cam.viewH * .67, `okręt w kadrze ${(e.x / cam.viewW).toFixed(3)}, ${(e.y / cam.viewH).toFixed(3)} przy ${q.st.s}`);
      if (g0 && q.n > fps) { const a = kat3(cam.gora, g0) * fps, b = kat3(cam.przod, f0) * fps; tempoG = Math.max(tempoG, a); tempoP = Math.max(tempoP, b); skokG = Math.max(skokG, Math.abs(a - t0)); t0 = a; if (e0) assert.ok(Math.hypot(e.x - e0.x, e.y - e0.y) * fps < cam.viewH * .9, `okręt nie skacze po kadrze: ${Math.hypot(e.x - e0.x, e.y - e0.y)} px przy ${q.st.s}`); }
      g0 = [...cam.gora]; f0 = [...cam.przod]; e0 = { x: e.x, y: e.y };
      if (na && q.st.trzyma) { const w = wRamie(q.O, q.st.s - S_OBWODU - 3249, q.oko); if (w.u > 0) { nadMin = Math.min(nadMin, w.nad); nadMaks = Math.max(nadMaks, w.nad); bok = Math.max(bok, Math.abs(w.bok)); } if (q.st.s - S_OBWODU > 150000 && q.st.s - S_OBWODU < 300000) { przech = Math.max(przech, Math.abs(cam.gora[2])); ile++; const r = Math.hypot(q.oko.x, q.oko.y); assert.ok(cam.gora[0] * cam.przod[1] - cam.gora[1] * cam.przod[0] > .9, 'góra kadru patrzy tam, dokąd skręca tor'); assert.ok(r < q.T.o.r); } assert.ok(cam.naObwodzie); }
      if (!q.st.trzyma) poPuszczeniu++;
    });
    assert.ok(nadMin > 60 && nadMaks < 690, `oko nad osią ${nadMin.toFixed(0)}…${nadMaks.toFixed(0)}`); assert.ok(bok < 200, `w bok ${bok.toFixed(0)}`);
    assert.ok(ile > 100 && przech < .15, `na łuku góra kadru leży w poziomie: ${przech}`); assert.ok(tempoG < 75 && tempoP < 45, `obrót góry ${tempoG.toFixed(0)}°/s, kierunku ${tempoP.toFixed(0)}°/s`); assert.ok(skokG < 9, `skok tempa ${skokG.toFixed(1)}°/s`); assert.ok(poPuszczeniu > 100);
  });
}

/** Jazda z miasta B: `co` dostaje klatkę jak w `przejazd`. Kamera stoi najpierw w zwykłym kadrze kanału przy Koronie. */
function powrot({ fps = 60, R = 6371000, dl = 1700, nad = 0, wysokosc = 5600 }, co) {
  const u0 = ringKamery(R), T = utworzTrase21(u0.droga.orbita, { rozjazdy: true }), S = u0.srodekRingu, K = u0.kadrToru = utworzKadrToru(T, { dl, nad }), k = utworzKamere(1920, 1080), u = { X: S.x + 6.1e6, Y: S.y + 1.3e6 }, dt = 1 / fps, P = utworzPed(), p = {}, we = { u, dt, poza: [0, 0, 0], v: [0, 0], R: null };
  k.ring = utworzKadrRingu(u0); k.zoom = k.zoomCel = 1080 / wysokosc; K.ped = P; P.sila = 1; const st = { s: S_POWROTU, v: 0, trzyma: true, hamuje: false, a: 0, wybor: 'prosto' }; let n = 0;
  for (let i = 0; i < fps * 62; i++) {
    const v0 = st.v; K.trzyma = i > fps * 2; K.uchwyt = Math.min(1, Math.max(0, (i / fps - 2) / 1.1)); if (i > fps * 8 && T.krok(st, dt)) break;
    st.a = (st.v - v0) / dt; krokPedu(P, st, T, dt); T.poza(st.s, 0, nad, p); we.R = macierzToru(p); we.poza[0] = p.x + S.x - u.X; we.poza[1] = p.y + S.y - u.Y; we.poza[2] = p.z; we.v[0] = st.v * Math.cos(p.kurs); we.v[1] = st.v * Math.sin(p.kurs); K.droga = K.trzyma ? st.s : NaN;
    const cam = krokKamery(k, we); co({ cam, k, K, T, st, p, n: n++, t: i / fps, okret: { x: p.x + S.x, y: p.y + S.y, z: p.z }, oko: { x: cam.position.x - S.x, y: cam.position.y - S.y, z: cam.position.z } });
  }
}
for (const [opis, o] of Object.entries({ 'Atlas, 60 kl./s': {}, 'Atlas, 240 kl./s': { fps: 240 }, 'jacht': { dl: 437, nad: -321, wysokosc: 1835 }, 'Planeta 21': { R: 5675000 } })) test(`powrót z miasta B, ${opis}: oko za rufą mieści się nad rampą, w tunelu i na moście, a kamera nie szarpie`, () => {
  const fps = o.fps ?? 60; let g0 = null, f0 = null, tempo = 0, skok = 0, t0 = 0, tunel = -1e9, dol = 1e9, bok = 0, most = 0;
  powrot(o, (q) => {
    const { cam, T, st } = q, e = rzutNaEkran(cam, q.okret.x, q.okret.y, q.okret.z), w = st.s - S_POWROTU; assert.ok(cam.przod.every(Number.isFinite));
    if (q.t > 5) { assert.ok(e.przed && Math.abs(e.x / cam.viewW - .5) < .03 && e.y > cam.viewH * .42 && e.y < cam.viewH * .7, `okręt w kadrze ${(e.x / cam.viewW).toFixed(3)}, ${(e.y / cam.viewH).toFixed(3)} przy ${w | 0}`); const c = Math.cos(q.p.kurs) * cam.przod[0] + Math.sin(q.p.kurs) * cam.przod[1]; assert.ok(c > .5, 'kamera patrzy w stronę jazdy'); }
    if (f0 && q.t > 5) { const a = Math.max(kat3(cam.przod, f0), kat3(cam.gora, g0)) * fps; tempo = Math.max(tempo, a); skok = Math.max(skok, Math.abs(a - t0)); t0 = a; } f0 = [...cam.przod]; g0 = [...cam.gora];
    if (!naPowrocie(st.s) || w < 3400) return;
    // oko w osiach toru w swoim miejscu
    const s = (T.o.kat - Math.atan2(q.oko.y, q.oko.x)) * T.o.r, wo = T.sKorony - (s + T.o.obwod * Math.round((T.sKorony - s) / T.o.obwod)), P = {}, G = {}; T.poza(S_POWROTU + wo, 0, 0, P); T.poza(S_POWROTU + wo, 0, 1, G); const nadOsia = (q.oko.x - P.x) * (G.x - P.x) + (q.oko.y - P.y) * (G.y - P.y) + (q.oko.z - P.z) * (G.z - P.z);
    if (wo > 3400) { tunel = Math.max(tunel, nadOsia - (wo < T.sKorony - T.sB ? 0 : 75)); dol = Math.min(dol, nadOsia); } bok = Math.max(bok, Math.abs(Math.hypot(q.oko.x, q.oko.y) - Math.hypot(P.x, P.y))); if (w > T.powrot.wMostu && w < T.powrot.wPasa) most++;
    // pod obwodem najniższe żebra wiszą 665 m nad osią pasa powrotnego (siatki `wiraz-strzalki`), a bliska płaszczyzna kamery sięga 160 m nad oko
    if (wo > T.powrot.wMostu + 48000 && wo < T.powrot.wPasa + 12000) assert.ok(nadOsia + 160 < 660, `oko ${nadOsia.toFixed(0)} m nad osią pod żebrami obwodu, ${((wo - T.powrot.wMostu) / 1000).toFixed(0)} km mostu`);
  });
  assert.ok(tunel < 600 && dol > -330, `oko nad osią ${dol.toFixed(0)}…${tunel.toFixed(0)}`); assert.ok(bok < 420, `w bok ${bok.toFixed(0)}`); assert.ok(most > fps); assert.ok(tempo < 75, `obrót kamery ${tempo.toFixed(0)}°/s`); assert.ok(skok < 12, `skok tempa ${skok.toFixed(1)}°/s`);
});

test('w mieście B okręt puszczony na rampie zawraca do stacji i siada na platformie: kamera idzie za rufą i nie przeskakuje', () => {
  const u0 = ringKamery(6371000), T = utworzTrase21(u0.droga.orbita, { rozjazdy: true }), S = u0.srodekRingu, o = T.o;
  for (const { dl, nad, wysokosc } of [{ dl: 1700, nad: 0, wysokosc: 5600 }, { dl: 437, nad: -321, wysokosc: 1835 }]) {
    const K = u0.kadrToru = utworzKadrToru(T, { dl, nad }), k = utworzKamere(1920, 1080), u = { X: S.x + 6.1e6, Y: S.y + 1.3e6 }, dt = 1 / 60, P = utworzPed(), p = {}, we = { u, dt, poza: [0, 0, 0], v: [0, 0], R: null }; k.ring = utworzKadrRingu(u0); k.zoom = k.zoomCel = 1080 / wysokosc; K.ped = P; P.sila = 1;
    const st = { s: T.sKorony - 9000, v: 2000, wybor: 'zjazd', trzyma: true, a: 0 }; let psi = 0, om = 0, faza = 0, tF = 0, f0 = null, tempo = 0, gdzie = '', s = st.s, v = 0;
    for (let i = 0; i < 60 * 75; i++) {
      tF += dt; if (faza === 0) { const koniec = T.krok(st, dt); s = st.s; v = st.v; if (koniec) { faza = 1; tF = 0; st.trzyma = false; } }
      else if (faza === 1) { v = Math.max(0, v - 55 * dt); s += v * dt; if (v === 0) { faza = 2; tF = 0; } }                        // hamuje 2,3 km za Koroną
      else if (faza === 2) { om += Math.max(-9 * dt, Math.min(9 * dt, Math.min(14, Math.sqrt(18 * Math.max(0, 180 - psi))) - om)); psi = Math.min(180, psi + om * dt); v = Math.min(300, v + 60 * dt) * (s > T.sKorony + 1 ? 1 : 0); s = Math.max(T.sKorony, s - Math.min(v, .8 * (s - T.sKorony) + 2) * dt); if (psi > 179.9 && s <= T.sKorony + 2) { faza = 3; tF = 0; s = T.sKorony; } }
      else if (tF > 6) break;
      const siada = faza === 3; K.trzyma = faza === 0 || siada; K.droga = siada ? S_POWROTU : faza === 0 ? st.s : NaN; K.uchwyt = siada ? Math.min(1, tF) : 1; st.trzyma = K.trzyma; T.poza(s, 0, nad, p); const kurs = p.kurs + psi / 180 * Math.PI, c = Math.cos(kurs), n = Math.sin(kurs);
      krokPedu(P, { ...st, s: siada ? S_POWROTU : s, v: faza === 0 ? st.v : 0 }, T, dt); we.R = [c, -n, 0, n, c, 0, 0, 0, 1]; we.poza[0] = p.x + S.x - u.X; we.poza[1] = p.y + S.y - u.Y; we.poza[2] = p.z; we.v[0] = 0; we.v[1] = 0;
      const cam = krokKamery(k, we), f = cam.przod; if (f0 && i > 60) { const a = kat3(f, f0) * 60; if (a > tempo) { tempo = a; gdzie = `faza ${faza}, ${tF.toFixed(1)} s, dziób ${psi.toFixed(0)}°`; } } f0 = [...f]; if (siada) assert.ok(f[0] * c + f[1] * n > .6, 'kamera za rufą, dziób w stronę rampy');
    }
    assert.equal(faza, 3); assert.ok(tempo < 60, `obrót kamery ${tempo.toFixed(0)}°/s (${gdzie})`);
  }
});

test('za końcem obwodu niski kadr przechodzi w zwykły, bez skoku, a kamera dalej patrzy za rufą', () => {
  let kat = null, tempo = 0, kurs = 0; przejazd({ od: 790 }, (q) => { if (q.st.trzyma) return; const c = q.cam; if (kat !== null) tempo = Math.max(tempo, Math.abs(q.k.kat - kat) * 60); kat = q.k.kat; kurs = Math.max(kurs, kat3([Math.cos(q.p.kurs), Math.sin(q.p.kurs), 0], [c.przod[0], c.przod[1], c.przod[2]])); });
  assert.ok(tempo < 6, `kąt ${tempo.toFixed(1)}°/s`); assert.ok(kurs < 35, `odchyłka od dzioba ${kurs.toFixed(0)}°`);
});

test('Alt na łuku: kamera przechodzi do wolnej i z powrotem bez skoku, okręt zostaje w kadrze', () => {
  let wzor = null; przejazd({}, (q) => { if (q.n === 1000) wzor = [[...q.cam.gora], [...q.cam.przod]]; });
  let po = null, koniec = null, g0 = null, f0 = null, skok = 0, wolna = 1; przejazd({ alt: [700, 900] }, (q) => {
    if (q.n > 640 && q.n < 1100) { if (g0) skok = Math.max(skok, kat3(q.cam.gora, g0), kat3(q.cam.przod, f0)); g0 = [...q.cam.gora]; f0 = [...q.cam.przod]; } if (q.n === 800) wolna = q.K.obwod.wolna; if (q.n === 760) po = rzutNaEkran(q.cam, q.okret.x, q.okret.y, q.okret.z, {}); if (q.n === 1000) koniec = [q.cam.naObwodzie, kat3(q.cam.gora, wzor[0]) + kat3(q.cam.przod, wzor[1])]; });
  assert.ok(po.przed); assert.ok(koniec[0] && koniec[1] < .5, `kadr toru wraca: ${koniec[1]}°`); assert.equal(wolna, 1, 'w wolnej kamerze rama toru już nie rządzi'); assert.ok(skok < 5.5, `skok ${skok.toFixed(1)}° w klatce`);
});

test('F9 na łuku: po przestawieniu na start kadr obwodu nie miesza się już do kamery', () => {
  let Q = null; przejazd({}, (q) => { if (q.n === 700) Q = { ...q.K.obwod }; }); assert.ok(Q.waga === 1 && Q.jest); zerujKadrObwodu(Q); assert.ok(Q.waga === 0 && Q.wolna === 0 && !Q.jest && !Q.poObwodzie);
});
