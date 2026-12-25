// PALMA NOVA: ZIELEŃ I ŻYCIE. Palmy promenad, latarnie, donice, kioski, food trucki, bary na plaży, fontanny, kolejka alejowa, auta i ludzie.
// Miejsca liczy `src/game/miastoB/{zycie,tlum}.js` z rastra gruntu, razem z laguną (`laguna.js: rozstaw`), modele wypieka
// `scripts/blender/tor21/miasto-b/zielen/wypiek.py`. Drzewa parków, dżungli i kęp na atolach rysuje dalej `drzewaMorza.js`, parasole `parasole.js`.
//   · Mała architektura: materiał i rekordy zestawu miasta na własnych buforach (dwa rysunki), listy w oczkach 320 m (`zycieListy.js`).
//   · Palma promenady to do 700 m bryła z pierzastymi liśćmi, dalej obrazek; w pasie progu dzielą piksele tym samym szumem.
//   · Na postoju nic się nie liczy poza pojazdami bliżej niż `ZASIEG_POJAZDOW`; daleko od promenad część nie robi nic.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, dot, float, fwidth, instanceIndex, length, max, mix, normalize, renderGroup, sin, step, uint, uniform, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WAGONY, pojazd, przygotujTrase, skladMiejsca } from '../../game/miastoB/pojazdyB.js';
import { daneMorza } from './laguna.js';
import { cienMiasta } from './cienMiastaB.js';
import { dzienZ, gladko, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { wzgledemOka } from './ramaB.js';
import { utworzTlum, wezPostacie } from './tlum.js';
import { utworzUlice } from './uliceB.js';
import { tabelaWzorow } from './zestaw.js';
import { obrazkiDrzew, utworzDrzewaModeli } from './zestawDrzewa.js';
import { BITY_NUMERU, PAS } from './zestawListy.js';
import { buforyZestawu, materialZestawu } from './zestawMaterial.js';
import { wczytajPlikiZestawu } from './zestawPliki.js';
import { OBROT_ZYCIA, SKOK_ZYCIA, ustawZycie, utworzListyZycia } from './zycieListy.js';
import { zwolnijAtrybut, zwolnijSiatke } from './zwolnijPamiec.js';

const NAZWA = 'RingStocznia:B:zielen:', RUCHOMYCH = 260, ZASIEG_POJAZDOW = 1500, NAJ_CIENI = 1400, SKOK_DRZEW = 45, KOLYSZE = 9, PROG_PALMY = 700;
/** Szpalery promenad mają być widoczne z kanału (3,6–6 km), dlatego sięgają dalej niż drzewa modeli. */
const ZASIEG_SZPALEROW = Object.freeze({ naMetr: 460, od: 3000, do: 6500 });
const adres = (n) => ({ 'miasto-b.json': new URL('../../../assets/terra-nova/miasto-b/zielen.json', import.meta.url), 'zielen.bin': new URL('../../../assets/terra-nova/miasto-b/zielen.bin', import.meta.url), 'postacie.bin': new URL('../../../assets/ludzie/postacie.bin', import.meta.url) })[n];
const plik = async (u) => fetch(adres(String(u).split('/').pop().split('?')[0]) ?? u), oddech = () => new Promise((ok) => { setTimeout(ok); }), u1 = (v, n) => uniform(v).setName(n).setGroup(renderGroup);

/** Wiatr: korony palm i proporce wychylają się tym mocniej, im wyżej (miejsca z ruchem `KOLYSZE`). Pojedynczy płatek liścia zwraca normalną do oka: od spodu jest ciemny, a nie świeci odbiciem nieba. */
function zWiatrem(mat, B, W) {
  const poz = mat.positionNode, vp = varyingProperty('vec4', 'vMbP'), vNr = varyingProperty('vec3', 'vMbNr'); mat.positionNode = Fn(() => { const P = vec3(poz).toVar(), nr = B.lista.element(instanceIndex).bitAnd(uint((1 << BITY_NUMERU) - 1)), jest = step(KOLYSZE - .5, B.miejsca.element(nr.mul(uint(4)).add(uint(3))).w), h = max(vp.z, 0).div(14), f = W.czas.mul(.85).add(P.x.mul(.031)).add(P.y.mul(.023)), sila = h.mul(h).mul(jest); P.addAssign(vec3(sin(f).mul(.34).add(sin(f.mul(2.7).add(vp.x)).mul(.09)), cos(f.mul(.83)).mul(.24).add(sin(f.mul(3.1).add(vp.y)).mul(.08)), sin(f.mul(2.2).add(vp.x.mul(.9)).add(vp.y)).mul(.07)).mul(sila)); const tylem = step(dot(vNr, W.oko.sub(P)), 0).mul(jest); vNr.assign(mix(vNr, normalize(vec3(vNr.x.negate(), vNr.y.negate(), abs(vNr.z).mul(-.12))), tylem)); return P; })(); return mat;
}

/** Cienie na ziemi: elipsa pod meblem, a pod palmą pień i gwiazda liści, odsunięte od Słońca. Jeden rysunek, tylko w dzień. */
function utworzCienie(W) {
  const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(NAJ_CIENI * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(NAJ_CIENI * 4), 4); g.setAttribute('cienA', a); g.setAttribute('cienB', b); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)); g.setDrawRange(0, 6); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), cienB = cienMiasta(W), vU = varyingProperty('vec4', 'vCzU'), vB = varyingProperty('vec4', 'vCzB'), vR = varyingProperty('vec3', 'vCzR'), vW = varyingProperty('vec3', 'vCzW'); mat.name = 'Palma Nova / cienie drobnych rzeczy'; mat.map = mat.alphaMap = null;
  mat.positionNode = Fn(() => {
    const A = attribute('cienA', 'vec4'), Q = attribute('cienB', 'vec4'), r = z1(float(vertexIndex)), cx = z1(step(.5, r).mul(step(r, 2.5)).add(step(3.5, r).mul(step(r, 4.5)))), cy = z1(step(1.5, r).mul(step(r, 2.5)).add(step(3.5, r)).mul(2).sub(1)), L = z2(W.slonce.xy.div(max(W.slonce.z, .3)).negate()), dl = z1(max(length(L), .02)), k = z2(L.div(dl)), palma = step(.5, Q.x), ku = z3(W.oko.sub(A.xyz)), odl = z1(max(length(ku), 1));
    const dlugosc = z1(Q.y.mul(dl)), R = A.w, od = z1(R.negate()), po = z1(dlugosc.add(R)), u = z1(mix(od, po, cx)), v = z1(cy.mul(R)), p = z3(A.xyz.add(vec3(k.mul(u).add(vec2(k.y.negate(), k.x).mul(v)), .05))); p.addAssign(ku.div(odl).mul(odl.mul(.006).add(.05)));
    vU.assign(vec4(u, v, dlugosc, R)); vB.assign(vec4(palma, Q.z, Q.w, gladko(420, 260, odl))); vR.assign(A.xyz); vW.assign(widocznosc(wzgledemOka(W, p))); return p;
  })();
  mat.colorNode = Fn(() => {
    const u = vU.x, v = vU.y, D = vU.z, R = vU.w, w = z1(max(fwidth(v), .03)), pal = step(.5, vB.x), t = z1(clamp(u.div(max(D, .01)), 0, 1)), srodek_ = z1(length(vec2(u.sub(clamp(u, 0, D)), v)).div(R)), zwykly = z1(gladko(1, .55, srodek_));
    // korona: 13 liści, każdy zwęża się ku końcowi
    const c = z2(vec2(u.sub(D), v)), rr = z1(length(c)), kat = z1(c.y.atan(c.x).add(vB.y)), lisc = z1(abs(cos(kat.mul(6.5)))), zasieg = z1(R.mul(lisc.mul(.46).add(.50))), korona = z1(gladko(zasieg, zasieg.sub(max(w.mul(1.5), R.mul(.10))), rr).mul(mix(float(1), gladko(.05, .55, lisc), gladko(.25, .7, rr.div(R))))), pien = z1(clamp(float(.20).sub(abs(v)).div(w).add(.5), 0, 1).mul(step(0, u)).mul(step(u, D)));
    const ksz = z1(mix(zwykly, max(korona, pien), pal)), wid = z3(clamp(vW, 0, 1)), dzien = z1(dzienZ(wid)), cien = z1(cienB(vR, vec3(0, 0, 1))); return vec4(vec3(.012, .014, .020), ksz.mul(vB.w).mul(vB.z).mul(dzien).mul(W.noc.oneMinus()).mul(cien).mul(.66));
  })();
  const m = new THREE.Mesh(g, mat); m.name = NAZWA + 'cienie'; m.renderOrder = 1.15; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; let n = 0;
  return { m, zeruj() { n = 0; }, dodaj(x, y, z, r, palma, wys, kat, sila) { if (n >= NAJ_CIENI) return; const o = n++ * 4; a.array[o] = x; a.array[o + 1] = y; a.array[o + 2] = z; a.array[o + 3] = r; b.array[o] = palma; b.array[o + 1] = wys; b.array[o + 2] = kat; b.array[o + 3] = sila; }, wyslij() { g.instanceCount = Math.max(1, n); if (n) { zbierzZakres(a, 0, n * 4); zbierzZakres(b, 0, n * 4); } return n; }, get ile() { return n; }, dispose() { g.dispose(); mat.dispose(); } };
}

/** Cień rzeczy: [promień, wysokość środka bryły, siła]; czego tu nie ma, stoi bez cienia (ławka, rabata). */
const CIENIE = { stragan_b: [2.9, 2.4, 1], food_truck: [2.7, 1.6, 1], stolik: [1.7, 2.4, .9], namiot_0: [6.6, 3.2, 1], namiot_1: [6.4, 3.4, 1], ratownik: [1.7, 3.6, 1], altana: [3.8, 4, 1], fontanna_1: [2.6, 1.6, .8], donica: [1.7, .5, .9], lawka: [.9, .4, .7], zywoplot_1: [.8, 1.2, .9], auto_b: [1.7, .6, 1], meleks: [1.2, 1.4, 1], kolejka_: [2.1, 1.5, 1], maszt: [.5, 6, .7], latarnia_b: [.28, 6.4, .8] };
const PALMA_H = [14.5, 17, 12];

export async function wczytajZielen({ uklad, slonce, W, ctx = null, postacie: gotowe = undefined }) {
  const wsp = await daneMorza(), { D, T, zycie: Z } = wsp; if (!T || !Z) throw new Error('zieleń: najpierw laguna');
  const P = await wczytajPlikiZestawu(plik), modele = P.modele, nrM = new Map(modele.map((m, i) => [m.id, i])), braki = [...P.braki]; await oddech();
  // ── Miejsca: meble, a palmy promenady jako bryły i jako obrazki ──
  const miejsca = new Map([...Z.meble].map(([id, t]) => [id, t.map((q) => [...q, id.startsWith('maszt') ? KOLYSZE : 0])])), dr = Z.drzewa, n10 = new Float32Array(dr.length * 10), wy = { x: .5, y: .5, z: .5, kat: .5 };
  dr.forEach((q, i) => { if (q.blisko) { const k = Math.floor(q.los * 293) % 3, id = `palma_${k}`; (miejsca.get(id) ?? miejsca.set(id, []).get(id)).push([q.x, q.g, q.h, q.los * 7200, q.wys / PALMA_H[k], KOLYSZE]); } });
  const E = ustawZycie(modele, miejsca, uklad, RUCHOMYCH); await oddech();
  // ── Cienie i listy ──
  const cienie = utworzCienie(W), opisCienia = modele.map((m) => Object.entries(CIENIE).find(([k]) => m.id.startsWith(k))?.[1] ?? null), palma0 = nrM.get('palma_0'), jestPalma = (m) => m >= palma0 && m < palma0 + 3;
  const cien = (i) => { const m = E.model[i], o = i * 16, D_ = E.dane, s = D_[o + 8]; if (jestPalma(m)) { cienie.dodaj(D_[o], D_[o + 1], D_[o + 2], 4.7 * s, 1, PALMA_H[m - palma0] * s, i * 1.7, 1); return; } const c = opisCienia[m]; if (c) cienie.dodaj(D_[o], D_[o + 1], D_[o + 2], c[0] * s, 0, c[1] * s, 0, c[2]); };
  const { L, przebuduj } = utworzListyZycia(modele, E, { cien, najwiecej: 12000 });
  const aLista = new THREE.StorageBufferAttribute(L.lista, 1), aM = new THREE.StorageBufferAttribute(E.dane, 4), aW = new THREE.StorageBufferAttribute(tabelaWzorow(modele), 4), aR = new THREE.IndirectStorageBufferAttribute(L.rekordy, 1), B = buforyZestawu({ lista: aLista, szkloLista: aLista, miejsca: aM, wzory: aW }), U = { czas: u1(0, 'mbZycieCzas'), progi: u1(1, 'mbZycieProgi'), wzorySzkla: 0 };
  const b16 = new THREE.InterleavedBuffer(new Uint16Array(P.wierzcholki.buffer, P.wierzcholki.byteOffset, P.wierzcholki.byteLength / 2), 8), geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b16, 4, 0, true)); g.setAttribute('mbA', g.attributes.position); g.setAttribute('mbB', new THREE.InterleavedBufferAttribute(b16, 4, 4, true)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); g.setIndirect(aR, []); g.indirectOffset.push(0); return g; }, idx = new THREE.BufferAttribute(P.indeksy, 1);
  const mat = [false, true].map((maska) => { const m = zWiatrem(materialZestawu({ B, U, W, slonce: slonce ?? W.slonce, maska, nazwa: 'Palma Nova / mała architektura' + (maska ? ', próg' : '') }), B, W); m.side = THREE.DoubleSide; return m; });      // liście palm to pojedyncze płatki
  const siatka = (nazwa, m, k) => { const g = geo(); g.setIndex(idx); const s = new THREE.Mesh(g, m); s.name = NAZWA + nazwa; s.renderOrder = k; s.frustumCulled = false; s.matrixAutoUpdate = false; s.visible = false; return s; }, bryly = siatka('rzeczy', mat[0], .4), prog = siatka('rzeczy, próg', mat[1], .6);
  await oddech();
  // ── Obrazki palm i drzew alej ──
  let las = null; try {
    const G = (await obrazkiDrzew()).opis.gatunki; dr.forEach((q, i) => { uklad.rama(q.x, q.g, q.h, wy); const t = .84 + .34 * (q.los * 31 % 1); n10.set([wy.x, wy.y, wy.z, q.wys, q.wys * (G[q.gat].promien ?? .4), q.los * 6.28, q.gat, t * 1.02, t, t * .92], i * 10); });
    las = await utworzDrzewaModeli({ drzewa: { n: dr.length, dane: n10, grupy: [[0, dr.length]] }, W, slonce: slonce ?? W.slonce, progi: U.progi, blisko: { prog: float(PROG_PALMY), pas: PAS, r: 9 }, zasieg: ZASIEG_SZPALEROW, nazwa: 'zielen:drzewa', najwiecej: Math.max(1, dr.length) }); dr.forEach((q, i) => { if (q.blisko) las.dane.b[i * 4 + 3] += 2; });
  } catch (e) { braki.push('drzewa: ' + (e?.message ?? e)); }
  await oddech();
  // ── Ulice i ludzie ──
  const ulice = Z.jezdnie.length ? utworzUlice({ jezdnie: Z.jezdnie, uklad, W }) : null; await oddech();
  let postacie = gotowe ?? null; if (gotowe === undefined) try { const r = await fetch(adres('postacie.bin')); if (!r.ok) throw new Error('postacie.bin ' + r.status); postacie = wezPostacie(await r.arrayBuffer()); } catch (e) { braki.push('ludzie: ' + (e?.message ?? e)); }
  const spis = wsp.ludzie, tlum = utworzTlum({ Q: spis, postacie, uklad, W, T, D });
  const siatki = [bryly, prog, cienie.m, ...(las ? [las.siatka] : []), ...(ulice?.siatki ?? []), ...tlum.siatki];

  // ── Pojazdy ──
  const trasy = Z.trasy.map((q, i) => { let x0 = 1e9, x1 = -1e9, g0_ = 1e9, g1 = -1e9; for (const p of q.c.p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); g0_ = Math.min(g0_, p[1]); g1 = Math.max(g1, p[1]); } return { ...przygotujTrase(q, i), pudlo: [x0, x1, g0_, g1] }; }), jada = [], poz = new Float64Array(5); let ruchomych = 0;
  for (const t of trasy) t.sklady = Array.from({ length: t.ile }, (_, nr) => skladMiejsca(t.rodzaj, t.i, nr)?.map((id) => nrM.get(id)) ?? null);
  function wybierzPojazdy(oko, czas) {
    ruchomych = 0; if (oko.h > ZASIEG_POJAZDOW) return; const Zs = ZASIEG_POJAZDOW;
    for (const t of trasy) { const b = t.pudlo; if (oko.px < b[0] - Zs || oko.px > b[1] + Zs || oko.g < b[2] - Zs || oko.g > b[3] + Zs) continue; for (let nr = 0; nr < t.ile; nr++) { const s = t.sklady[nr]; if (!s) continue; pojazd(t, nr, czas, 0, poz); const dx = poz[0] - oko.px, dg = poz[1] - oko.g, dh = poz[2] - oko.h; if (dx * dx + dg * dg + dh * dh > Zs * Zs) continue; for (let q = 0; q < s.length; q++) { if (ruchomych >= RUCHOMYCH) return; const J = jada[ruchomych] ??= { t: null, nr: 0, cof: 0, m: 0 }; J.t = t; J.nr = nr; J.cof = WAGONY[q]; J.m = s[q]; ruchomych++; } } }
  }
  // ten sam wzór co `uklad.rama` i `srodek`, rozpisany na miejscu: ułamek podany funkcji ląduje na stercie, a to idzie co klatkę
  const pierwszy = uklad.rama(uklad.X0, 0, 0, {}), YB = pierwszy.y, ZB = pierwszy.z, rR = uklad.r, xR = uklad.X0;
  function ruszPojazdy(czas) {
    const F = E.dane, C = E.poz; for (let i = 0; i < ruchomych; i++) {
      const J = jada[i], k = E.stale + i, o = k * 16, q = k * 3, m = modele[J.m], sr = m.srodek; pojazd(J.t, J.nr, czas, J.cof, poz); const a = (poz[0] - xR) / rR, R = rR + YB - poz[1], p = Math.sin(a / 2), x = R * Math.sin(a), y = YB - poz[1] - 2 * R * p * p, zz = ZB + poz[2], kat = -a - poz[3], c = Math.cos(kat / 2), s = Math.sin(kat / 2), pch = -poz[4] / 2, cy = Math.cos(pch), sy = Math.sin(pch), ck = c * c - s * s, sk = 2 * s * c;
      F[o] = x; F[o + 1] = y; F[o + 2] = zz; F[o + 3] = J.m; F[o + 4] = -sy * s; F[o + 5] = sy * c; F[o + 6] = cy * s; F[o + 7] = cy * c; F[o + 8] = F[o + 9] = F[o + 10] = 1; C[q] = x + sr[0] * ck - sr[1] * sk; C[q + 1] = y + sr[0] * sk + sr[1] * ck; C[q + 2] = zz + sr[2]; E.r[k] = m.r; E.skala[k] = 1; E.model[k] = J.m;
    }
    if (ruchomych) zbierzZakres(aM, E.stale * 16, ruchomych * 16);
  }

  const stan = { trojkaty: 0, rysunki: 0, instancje: 0, rzeczy: E.stale, drzewa: dr.length, osob: spis.n, pojazdow: 0, cieni: 0, przebudowy: 0, brak: 0, braki, km: ulice?.stan.km ?? 0 };
  const przepisz = (m, lista) => { const o = m.geometry.indirectOffset, R = L.rekordy; let n = 0; o.length = lista.length; for (let i = 0; i < lista.length; i++) { const b = lista[i] >> 2; o[i] = lista[i]; n += R[b] * R[b + 1]; } m.geometry.setDrawRange(0, Math.max(3, n)); }, ukryj = () => { for (const m of siatki) m.visible = false; stan.rysunki = 0; };
  const bylo = { x: 1e12, y: 0, z: 0, f: [0, 0, 0], czas: 0, skala: 0, aspect: 0 }, drz = { x: 1e12, y: 0, z: 0, f: [0, 0, 0], skala: 0 }; let widacDrzew = 0;
  const ruszone = (b, oko, f, skok, skala) => (oko.x - b.x) ** 2 + (oko.y - b.y) ** 2 + (oko.z - b.z) ** 2 > skok * skok || f[0] * b.f[0] + f[1] * b.f[1] + f[2] * b.f[2] < 1 - OBROT_ZYCIA * OBROT_ZYCIA / 2 || skala !== b.skala, zapisz = (b, oko, f, skala) => { b.x = oko.x; b.y = oko.y; b.z = oko.z; b.f[0] = f[0]; b.f[1] = f[1]; b.f[2] = f[2]; b.skala = skala; };
  function klatka(oko, czas, widok) {
    if (!widok.gotowe) return ukryj(); U.czas.value = czas % 86400;
    const wiersze = Math.min(1600, Math.max(900, widok.wiersze || 1080)), skala = wiersze / 1080 * .46631 / Math.tan(widok.fov * Math.PI / 360), f = widok.przod, nowe = ruszone(bylo, oko, f, SKOK_ZYCIA, skala) || widok.aspect !== bylo.aspect || ruchomych > 0 && Math.abs(czas - bylo.czas) > .7;
    if (nowe) wybierzPojazdy(oko, czas); if (ruchomych) ruszPojazdy(czas);
    if (nowe) {
      zapisz(bylo, oko, f, skala); bylo.czas = czas; bylo.aspect = widok.aspect; U.progi.value = skala; cienie.zeruj(); przebuduj(oko, widok, skala, ruchomych); przepisz(bryly, L.pelne); przepisz(prog, L.zProgiem); if (L.ileListy) zbierzZakres(aLista, 0, L.ileListy); aR.needsUpdate = true; stan.cieni = cienie.wyslij(); stan.przebudowy = L.przebudowy; stan.brak = L.brak; stan.pojazdow = ruchomych; stan.instancje = L.egzemplarze;
    }
    if (las && ruszone(drz, oko, f, SKOK_DRZEW, skala)) { zapisz(drz, oko, f, skala); widacDrzew = las.przebuduj(oko, widok, skala); }
    bryly.visible = L.pelne.length > 0; prog.visible = L.zProgiem.length > 0; cienie.m.visible = cienie.ile > 0 && W.noc.value < .98; if (las) las.siatka.visible = widacDrzew > 0; ulice?.klatka(oko, widok); tlum.klatka(oko, widok);
    stan.trojkaty = L.trojkaty + widacDrzew * 2 + cienie.ile * 2 + (ulice?.siatki[0].visible ? ulice.stan.trojkaty : 0) + tlum.stan.trojkaty; stan.rysunki = 0; for (let i = 0; i < siatki.length; i++) if (siatki[i].visible) stan.rysunki++; stan.ludzi = tlum.stan.blisko + tlum.stan.figurek; stan.porcjiLudzi = tlum.stan.porcji;
  }
  return { siatki, klatka, kroki: [], ekrany: [], stan, modele, egzemplarze: E, tlum, trasy,
    /** Po rozgrzewce: wierzchołki, ulice, spis ludzi i postacie zostają na karcie. Miejsca rzeczy zostają też tutaj, bo ich koniec to pojazdy. → bajty. */
    zwolnij(renderer) { let n = zwolnijSiatke(renderer, bryly); P.wierzcholki = P.indeksy = null; for (const m of ulice?.siatki ?? []) n += zwolnijSiatke(renderer, m); for (const a of tlum.bufory) n += zwolnijAtrybut(renderer, a); return n; },
    dispose() { for (const m of [bryly, prog]) m.geometry.dispose(); for (const m of mat) m.dispose(); cienie.dispose(); las?.dispose(); ulice?.dispose(); tlum.dispose(); } };
}
