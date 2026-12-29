// MIASTO WOJSKOWE W OBRAZIE: cztery rysunki na całe miasto. Siatka stała (ulice, tarasy, nabrzeża) jest zawsze ta sama. Domy, wieże, doki i statki idą z jednej puli modeli kawałkami po
// 64 trójkąty, a dalej jako pudła z bloków po 64 domy. Kwartały wokół oka liczy z ziarna worker (`src/gra/ringSzeroki/miastoWorker.js`), do puli wchodzą najwyżej dwa na klatkę.
import * as THREE from 'three/webgpu';
import { scalZakresy, zbierzZakres, zbierzZakresy } from '../../zakresyWysylki.js';
import { LICO } from '../../../game/ringSzeroki/wymiary.js';
import { BLOK, PUSTE, miejscaStale, modeleMiasta, pudlaModeli } from '../../../game/ringSzeroki/miastoDomy.js';
import { tabelaKwartalow } from '../../../game/ringSzeroki/miastoBarwy.js';
import { CIEZKI, STATKI_DOKOW, WYSOKIE } from '../../../game/ringSzeroki/miastoModele.js';
import { siatkaStala, szczytKwartalu } from '../../../game/ringSzeroki/miastoStale.js';
import { tabelaOsi } from '../../../game/ringSzeroki/miastoOsie.js';
import { uliceKwartalu } from '../../../game/ringSzeroki/miastoKwartal.js';
import { KAWALEK, buforyMiasta, geometriaPudel, materialModeli, materialPudel, materialStaly } from './material.js';
import { uniformyMiasta } from './swiatlo.js';
import { wiezePrzyPlacu } from './woda.js';

/** Zasięgi [m] przy polu widzenia 50° i 1080 wierszach: domy stoją do `domy`, kwartał zamawia się o `zapas` wcześniej. */
export const ZASIEG = Object.freeze({ domy: 22000, zapas: 1500, zwolnij: 2600 });
export const MAX = Object.freeze({ bloki: 6200, wysokie: 2600, para: 64000, pudla: 4096 });
const KROK_OKA = 40, KROK_KATA = .04, KULA = new THREE.Sphere(new THREE.Vector3(), 1e9), { sqrt, max, min, abs } = Math;

/** Scala modele w jedną pulę: wierzchołki, indeksy, pudła modeli i zakresy trójkątów. */
function pula(lista) {
  let nv = 0, ni = 0; for (const m of lista) for (const p of m.poziomy) { nv += p.v.length; ni += p.i.length; } const v = new Uint32Array(nv), idx = new Uint32Array(ni), tab = new Float32Array(16 * lista.length), tri = new Uint32Array(4 * lista.length), rm = new Float32Array(lista.length); let a = 0, b = 0;
  lista.forEach((m, n) => m.poziomy.forEach((p, l) => { const q = p.pudlo, o = 16 * n + 8 * l; v.set(p.v, a); const baza = a / 4; for (let i = 0; i < p.i.length; i++) idx[b + i] = baza + p.i[i]; for (let k = 0; k < 3; k++) { tab[o + k] = q[k]; tab[o + 4 + k] = (q[k + 3] - q[k]) / 65535; } tri[4 * n + 2 * l] = b / 3; tri[4 * n + 2 * l + 1] = p.i.length / 3; if (!l) rm[n] = sqrt(max(abs(q[0]), abs(q[3])) ** 2 + max(abs(q[1]), abs(q[4])) ** 2 + ((q[5] - q[2]) / 2) ** 2); a += p.v.length; b += p.i.length; }));
  return { v, idx, tab, tri, rm };
}

/** `lad` — generator lądu (r, kat, jednostka), `s0` — środek miasta [m od R01], `srodek` — oś obręczy w scenie, `M` — `miastoNaLadzie`, `domy` — `czytajPlik`. */
export function utworzMiasto({ lad, s0, srodek, M, domy, dziura = null }) {
  const r = lad.r, Z = modeleMiasta(domy, M), P = pula(Z.lista), S = siatkaStala(M), st = miejscaStale(M, Z.nr), osie = tabelaOsi(lad.jednostka, s0), nDuze = st.duze.length / (4 * BLOK), nStale = nDuze + (st.stale.length + st.zielen.length) / (4 * BLOK), ileB = nStale + MAX.bloki + MAX.wysokie, miejsca = new Float32Array(4 * BLOK * ileB), bloki = new Uint32Array(ileB), U = uniformyMiasta(), drzewa = Z.nr.get('drzewa-0'), nm = Z.lista.length;
  for (let i = 2; i < miejsca.length; i += 4) miejsca[i] = PUSTE; miejsca.set(st.duze, 0); miejsca.set(st.stale, st.duze.length); miejsca.set(st.zielen, st.duze.length + st.stale.length); U.stale = nStale;
  // Zasięg pełnego i średniego modelu rośnie z jego wielkością, więc wieża i pirs trzymają kształt z daleka, a dom oddaje go szybciej.
  const blisko = new Float32Array(nm), srednio = new Float32Array(nm), zasiegS = new Float32Array(nm); for (let n = 0; n < nm; n++) { const R = P.rm[n], d = n >= drzewa && n < drzewa + 3; blisko[n] = d ? 700 : STATKI_DOKOW.includes(Z.lista[n].nazwa) ? max(2000, 8 * R) : max(1500, min(24 * R, 30000)); srednio[n] = d ? 6500 : /^(pylon|latarnia|d-)/.test(Z.lista[n].nazwa) ? 170 * R : /^tn-(?!bo)/.test(Z.lista[n].nazwa) && !WYSOKIE.test(Z.lista[n].nazwa) ? blisko[n] : max(3800, 70 * R);      // smukłe znaki nigdy nie zamieniają się w pudła, a zwykły dom robi to od razu: uproszczony z setek płyt wyglądał jak strzępy
    for (let l = 0; l < 2; l++) P.tab[16 * n + 8 * l + 3] = d ? 1e9 : srednio[n];
    // [1] zmienność: 0 — bryła stała, 1 — dom ma własną wysokość, 2 — drzewo własną wielkość; [2] ciężka bryła; [3] dalej niż tyle sprzęt i statki znikają
    const { nazwa } = Z.lista[n], b = Z.lista[n].poziomy[0].pudlo; zasiegS[n] = min(420 * R, srednio[n] > 160 * R ? srednio[n] : 1e9); P.tab[16 * n + 7] = d ? 2 : /^(tn-(?!bo)|fala|zespol|wieza-terra)/.test(nazwa) ? 1 : 0; P.tab[16 * n + 11] = (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - max(0, b[2])) > CIEZKI ? 1 : 0; P.tab[16 * n + 15] = zasiegS[n]; }
  const A = buforyMiasta({ v: P.v, idx: P.idx, tab: P.tab, pudla: pudlaModeli(Z.lista), miejsca, bloki, kwartaly: tabelaKwartalow(M.kwartaly, uliceKwartalu, szczytKwartalu), osie: osie.t });

  const a0 = lad.kat - s0 / r, rho = r + LICO, X0 = Math.round(rho * Math.cos(a0)), Y0 = Math.round(rho * Math.sin(a0)), ax = Math.cos(a0), ay = Math.sin(a0); U.baza.value.set(ax, ay);
  const siatka = (nazwa, g, m, kolejnosc) => { const s = new THREE.Mesh(g, m); s.name = 'Miasto wojskowe: ' + nazwa; s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = kolejnosc; s.position.set(srodek.x + X0, srodek.y + Y0, 0); s.updateMatrix(); return s; };
  const gS = new THREE.BufferGeometry(); gS.setAttribute('position', new THREE.BufferAttribute(S.p, 3)); gS.setAttribute('dane', new THREE.BufferAttribute(S.d, 2)); gS.setIndex(new THREE.BufferAttribute(S.idx, 1)); gS.boundingSphere = KULA;
  const stala = siatka('tarasy i ulice', gS, materialStaly({ A, U, r, osie, jednostka: lad.jednostka, s0, wieze: wiezePrzyPlacu(M, (k) => szczytKwartalu(k.stopnie)), dziura }), 2);
  const gM = new THREE.InstancedBufferGeometry(), para = new THREE.InstancedBufferAttribute(new Uint32Array(2 * MAX.para), 2); gM.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * KAWALEK), 3)); gM.setAttribute('para', para); gM.setDrawRange(0, 3 * KAWALEK); gM.instanceCount = 0; gM.boundingSphere = KULA;
  const modele = siatka('domy i doki', gM, materialModeli({ A, U, r }), 1); const gP = geometriaPudel(), pud = new THREE.InstancedBufferAttribute(new Uint32Array(MAX.pudla), 1); gP.setAttribute('blok', pud); gP.instanceCount = 0; const pudla = siatka('domy z daleka', gP, materialPudel({ A, U, r }), 1.5), gW = geometriaPudel([3]), pudW = new THREE.InstancedBufferAttribute(new Uint32Array(MAX.wysokie), 1); gW.setAttribute('blok', pudW); gW.instanceCount = 0; const dalekie = siatka('najwyższe bryły', gW, pudla.material, 1.6), siatki = [modele, pudla, dalekie, stala];

  // ── Bloki: kula wokół każdego i najdalszy zasięg modeli, które w nim stoją ──
  const kula = new Float32Array(4 * ileB), dalej = new Float32Array(ileB), blizej = new Float32Array(ileB), kres = new Float32Array(ileB), ile = new Uint8Array(ileB), czynne = new Int32Array(ileB), stan = { rysunki: 4, dalekie: 0, kawalki: 0, pudla: 0, trojkaty: 0, kwartaly: 0, bloki: 0, wysokie: 0, listy: 0, brak: 0, bajty: S.bajty + P.v.byteLength + P.idx.byteLength + P.tab.byteLength + miejsca.byteLength + bloki.byteLength + A.kwartaly.array.byteLength + A.osie.array.byteLength + A.pudla.array.byteLength + 8 * MAX.para + 4 * MAX.pudla }; let nCzynne = 0;
  function opisz(b) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, R = 0, d = 0, c = 1e9, n = 0, zs = 0; for (let i = 0; i < BLOK; i++) { const o = 4 * (b * BLOK + i), z = miejsca[o + 2]; if (z <= PUSTE / 2) break; const x = miejsca[o], y = miejsca[o + 1], m = miejsca[o + 3] >> 10 & 255; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); z0 = min(z0, z); z1 = max(z1, z); R = max(R, 2 * P.rm[m]); d = max(d, srednio[m]); if (m < drzewa || m >= drzewa + 3) zs = max(zs, zasiegS[m]); c = min(c, m >= drzewa && m < drzewa + 3 ? 1e9 : srednio[m]); n++; }
    kula[4 * b] = (x0 + x1) / 2; kula[4 * b + 1] = (y0 + y1) / 2; kula[4 * b + 2] = (z0 + z1) / 2; kula[4 * b + 3] = sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2 + (z1 - z0) ** 2) / 2 + R; dalej[b] = d; blizej[b] = c; ile[b] = n; kres[b] = zs;
  }
  for (let b = 0; b < nStale; b++) { opisz(b); czynne[nCzynne++] = b; }
  const wolne = Int32Array.from({ length: MAX.bloki }, (_, i) => nStale + MAX.bloki - 1 - i); let nWolnych = MAX.bloki, nWysokie = 0, nowe = true;

  // ── Kwartały wokół oka ──
  const nk = M.kwartaly.length, stanK = new Uint8Array(nk), blokiK = Array.from({ length: nk }, () => null), promienK = new Float32Array(nk), kolejka = []; M.kwartaly.forEach((k) => { let q = 0; for (const p of k.p) q = max(q, sqrt((p[0] - k.c[0]) ** 2 + (p[1] - k.c[1]) ** 2)); promienK[k.id] = q; });
  /** Gotowe domy kwartału z workera czekają na swoją klatkę. */
  function przyjmij(id, w) { kolejka.push({ id, w }); }
  function wstaw({ id, w }) {
    const n = w.length / (4 * BLOK); if (stanK[id] !== 1) return; if (n > nWolnych) { stan.brak++; stanK[id] = 0; return; } const L = new Int32Array(n); for (let i = 0; i < n; i++) { const b = wolne[--nWolnych]; L[i] = b; miejsca.set(w.subarray(4 * BLOK * i, 4 * BLOK * (i + 1)), 4 * BLOK * b); bloki[b] = id + 1; opisz(b); czynne[nCzynne++] = b; zbierzZakresy(A.miejsca, 4 * BLOK * b, 4 * BLOK); zbierzZakresy(A.bloki, b, 1); } blokiK[id] = L; stanK[id] = 2; stan.kwartaly++; nowe = true;
  }
  function zwolnij(id) { const L = blokiK[id]; for (let i = 0; i < L.length; i++) wolne[nWolnych++] = L[i]; blokiK[id] = null; stanK[id] = 0; stan.kwartaly--; let n = nStale; for (let j = nStale; j < nCzynne; j++) { let jest = false; for (let i = 0; i < L.length; i++) if (L[i] === czynne[j]) { jest = true; break; } if (!jest) czynne[n++] = czynne[j]; } nCzynne = n; nowe = true; }
  /** Najwyższe i największe bryły całego miasta: pudła widoczne dalej, niż stoją zwykłe domy. */
  function przyjmijWysokie(w) { const n = min(w.length / (4 * BLOK), MAX.wysokie - nWysokie), b0 = nStale + MAX.bloki + nWysokie; if (!w.length) return; if (n <= 0) { stan.brak++; return; } miejsca.set(w.subarray(0, 4 * BLOK * n), 4 * BLOK * b0); for (let i = 0; i < n; i++) opisz(b0 + i); zbierzZakresy(A.miejsca, 4 * BLOK * b0, 4 * BLOK * n); nWysokie += n; stan.wysokie = nWysokie; nowe = true; }

  const E = { x: 0, y: 0, z: 1e7, ox: NaN, oy: 0, oz: 0, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, sin: 0, cos: -1, wsz: true, q: 1, widac: true, zadanie: null };
  /** Zamawia brakujące kwartały od najbliższego, zwalnia dalekie. `licz(id)` — zlecenie dla workera, najwyżej `naraz` w drodze. */
  let wDrodze = 0, rx = NaN, ry = 0, rz = 0;
  function kwartaly(naraz) {
    const D = ZASIEG.domy * E.q, wysoko = max(0, E.z - 1200); if (wysoko > D) { for (let id = 0; id < nk; id++) if (stanK[id] === 2) zwolnij(id); return; }
    if ((E.x - rx) ** 2 + (E.y - ry) ** 2 + (E.z - rz) ** 2 < 250 ** 2 && wDrodze) return; rx = E.x; ry = E.y; rz = E.z;
    while (wDrodze < naraz) { let naj = Infinity, kto = -1; for (let id = 0; id < nk; id++) { const c = M.kwartaly[id].c, dx = c[0] - E.x, dy = c[1] - E.y, d = sqrt(dx * dx + dy * dy + wysoko * wysoko) - promienK[id]; if (stanK[id] === 2 && d > D + ZASIEG.zwolnij) zwolnij(id); else if (stanK[id] === 0 && d < D + ZASIEG.zapas && d < naj) { naj = d; kto = id; } } if (kto < 0) return; stanK[kto] = 1; wDrodze++; E.zadanie?.(kto); }
  }
  const licz = { n: 0, p: 0, t: 0, w: 0 };
  // Gdy kawałków jest za dużo, pełne modele stoją bliżej oka, a dalej bierze się średnie: nic nie znika.
  let gesto = 1;
  function listy() {
    const D = para.array, B = pud.array; licz.n = licz.p = licz.t = licz.w = 0; const domyD = ZASIEG.domy * E.q; U.okoL.value.set(E.x, E.y, E.z);
    for (let j = 0; j < nCzynne; j++) blok(czynne[j], D, B, domyD, false); for (let i = 0; i < nWysokie; i++) blok(nStale + MAX.bloki + i, D, B, domyD, true);
    gM.instanceCount = licz.n; gP.instanceCount = licz.p; modele.visible = E.widac && licz.n > 0; pudla.visible = E.widac && licz.p > 0; if (licz.n) zbierzZakres(para, 0, 2 * licz.n); if (licz.p) zbierzZakres(pud, 0, licz.p); gW.instanceCount = licz.w; dalekie.visible = E.widac && licz.w > 0; if (licz.w) zbierzZakres(pudW, 0, licz.w); stan.dalekie = licz.w; stan.kawalki = licz.n; stan.pudla = licz.p; stan.trojkaty = licz.t; stan.bloki = nCzynne; stan.listy++; const pelna = licz.n > MAX.para * .9; if (pelna && gesto > .4) { gesto *= .8; nowe = true; } else if (licz.n < MAX.para * .5 && gesto < 1) { gesto = min(1, gesto * 1.1); nowe = true; }
  }
  function blok(b, D, B, domyD, wysokie) {
    const dx = kula[4 * b] - E.x, dy = kula[4 * b + 1] - E.y, dz = kula[4 * b + 2] - E.z, R = kula[4 * b + 3], d2 = dx * dx + dy * dy + dz * dz, d = sqrt(d2);
    if (!E.wsz && d > R) { const wz = dx * E.fx + dy * E.fy + dz * E.fz, bok = sqrt(max(0, d2 - wz * wz)); if (bok * E.cos - wz * E.sin > R + KROK_OKA + d * KROK_KATA) return; }
    if (wysokie) { if (d + R > domyD) pudW.array[licz.w++] = (b | 0x80000000) >>> 0; return; }
    if (d + R > blizej[b] * E.q && d - R < (b < nStale ? kres[b] : domyD) && licz.p < MAX.pudla) B[licz.p++] = b;
    if (d - R > dalej[b] * E.q) return;
    for (let i = 0, n = ile[b]; i < n; i++) {
      const nr = b * BLOK + i, o = 4 * nr, m = miejsca[o + 3] >> 10 & 255, ex = miejsca[o] - E.x, ey = miejsca[o + 1] - E.y, ez = miejsca[o + 2] - E.z, e = sqrt(ex * ex + ey * ey + ez * ez); if (e > srednio[m] * E.q) continue;
      const rm = 2 * P.rm[m]; if (!E.wsz && e > rm) { const wz = ex * E.fx + ey * E.fy + ez * E.fz, bok = sqrt(max(0, e * e - wz * wz)); if (bok * E.cos - wz * E.sin > rm + KROK_OKA + e * KROK_KATA) continue; }
      const l = e < blisko[m] * E.q * gesto || srednio[m] <= blisko[m] ? 0 : 1; let t = P.tri[4 * m + 2 * l], z = P.tri[4 * m + 2 * l + 1]; licz.t += z; for (; z > 0; z -= KAWALEK, t += KAWALEK) { if (licz.n >= MAX.para) { stan.brak++; return; } D[2 * licz.n] = (t | min(z, KAWALEK) - 1 << 24) >>> 0; D[2 * licz.n + 1] = (nr | l << 24) >>> 0; licz.n++; }
    }
  }
  /** `oko` w scenie, `cam` — { przod, fov, aspect, viewH }, `czas` — sekundy gry. `naKlatke` — ile gotowych kwartałów wchodzi teraz do puli. */
  function ustaw(oko, cam = null, czas = 0, naKlatke = 2) {
    const X = oko.x - srodek.x, Y = oko.y - srodek.y, rh = sqrt(X * X + Y * Y); let t = a0 - Math.atan2(Y, X); t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI; const ex = t * r, ey = oko.z, ez = rho - rh; E.x = ex; E.y = ey; E.z = ez; U.oko.value.set(ex, ey, ez); U.czas.value = czas % 3600;
    const daleko = abs(ex) > 1.2e6 || rh > r + 20000; E.widac = E.pokaz !== false && !daleko; stala.visible = E.widac; if (!E.widac) { modele.visible = pudla.visible = dalekie.visible = false; return; }
    const tg = Math.tan((cam?.fov || 50) * Math.PI / 360), wiersze = min(2160, max(720, cam?.viewH || 1080)), q = Math.exp(Math.round(Math.log(min(1600, max(900, wiersze)) / 1080 * .4663 / tg) / .05) * .05); if (q !== E.q) { E.q = min(q, 2.2); nowe = true; } U.progi.value.set(E.q, ZASIEG.domy * E.q, 0);
    if (cam?.przod) { const [a, b, c] = cam.przod, ca = Math.cos(a0 - t), sa = Math.sin(a0 - t), pol = Math.atan(tg * sqrt(1 + (cam.aspect || 1.78) ** 2)) + .03; E.wsz = pol > 1.5; E.sin = Math.sin(pol); E.cos = Math.cos(pol); E.fx = sa * a - ca * b; E.fz = -(ca * a + sa * b); E.fy = c; } else E.wsz = true;
    const bylo = kolejka.length; for (let i = 0; i < naKlatke && kolejka.length; i++) { wDrodze--; wstaw(kolejka.shift()); } if (bylo || nowe) { scalZakresy(A.miejsca, 4 * BLOK); scalZakresy(A.bloki, 64); } kwartaly(4);
    if (nowe || !((ex - E.ox) ** 2 + (ey - E.oy) ** 2 + (ez - E.oz) ** 2 < KROK_OKA * KROK_OKA) || (!E.wsz && E.fx * E.lx + E.fy * E.ly + E.fz * E.lz < Math.cos(KROK_KATA * .8))) { nowe = false; E.ox = ex; E.oy = ey; E.oz = ez; E.lx = E.fx; E.ly = E.fy; E.lz = E.fz; listy(); }
  }
  return { siatki, ustaw, przyjmij, przyjmijWysokie, U, A, M, stan, front: Z.lista.map((m) => m.front), drzewa, modele: Z, /** Worker albo funkcja, która policzy kwartał `id` i odda go przez `przyjmij`. */ naZadanie(f) { E.zadanie = f; }, wDrodze: () => wDrodze + kolejka.length, pokaz(wl) { E.pokaz = wl; nowe = true; }, dispose() { for (const s of siatki) { s.geometry.dispose(); s.material.dispose(); } } };
}

