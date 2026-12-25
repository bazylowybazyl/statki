// OBRAZ WIEŻ RINGU: baszty z koronami u góry i u dołu, jarzma, kule i działka obu miast przy starcie. Trzy rysunki na wszystko: bryły, bryły w pasie progu i linie światła.
//
//   const O = await wczytajWieze({ orbita, wieze: wiezeOrbity21(o), uklad, slonce, alfa, arkusz, technika });
//   grupa.add(...O.siatki);                                    // rozgrzewka z `WARIANT_INSTANCJI`
//   O.krok(stan, czas)                                         // po kroku gry: kąty i żar kul na kartę
//   O.pozycja(oko, ulamek, czas, gotowe, cam)                  // raz na klatkę
//
// Co gdzie stoi, wie `src/game/ringStocznia/wieze21.js`, w którą stronę patrzy kula, wie `src/game/wieze21/stan.js`. Tu nie ma żadnej decyzji gry.
//
// Miejsca części leżą w buforze, który zapisuje się raz, przy zmianie początku siatek (co ok. 50 km). Kąty idą na kartę raz na krok gry, a w klatce zmienia się
// jeden uniform. Lista tego, co widać i w którym poziomie, powstaje od nowa, gdy oko odjedzie o `KROK_OKA` albo kamera obróci się o 3°.
import * as THREE from 'three/webgpu';
import { oddajKopieCpu } from '../tsl/kopiaCpu.js';
import { zbierzCaly, zbierzZakres } from '../zakresyWysylki.js';
import { KAWALEK, ListaKawalkow, zbudujBiblioteke } from '../lewa21/pula.js';
import { ATRAPA_POZYCJI, PAS } from '../lewa21/material.js';
import { CZESC, MODELE_WIEZ, POLA_CZESCI, czesciWiez, zapiszCzesc } from './czesci.js';
import { PAS_KONCA, buforyWiez, materialLiniiWiez, materialWiez, uniformyWiez } from './material.js';
import { wczytajZestawWiez } from './zestaw.js';

/** Odległości [m] przy kadrze 1080 wierszy i kącie 50°: do kiedy pełny model, uproszczony, koniec wież i koniec działek. Mniejsze części mają progi bliżej (`KROTNOSC`). */
export const PROGI_WIEZ = Object.freeze({ blisko: 3000, srednio: 16000, koniec: 335000, dzialka: 120000 });
/** Żar szczeliny według stanu kuli (`TRYB`): śpi, patroluje, naprowadza, na celu; ile na sekundę może się zmienić. */
export const ZAR = Object.freeze({ stany: Object.freeze([.55, .85, 1.35, 2.1]), tempo: 1.6 });
const NAZWA = 'RingStocznia:21:wieze:', KROK_OKA = 80, KROK_KATA = Math.cos(3 * Math.PI / 180), ZAPAS = KROK_OKA + 8, KROK_POCZATKU = 25000, MAX = Object.freeze({ bryly: 7000, prog: 3600, linie: 2600 });

/** `wieze` — układ (`wiezeOrbity21`), `uklad` — { srodekRingu, poczatek } w scenie, `slonce` — węzeł vec3 z kierunkiem ku Słońcu, `alfa` — promień kątowy Słońca, `zestaw` — gotowy wynik `wczytajZestawWiez` (testy). */
export async function wczytajWieze({ orbita: o, wieze: W, uklad, slonce, alfa = .0032, arkusz, technika, zestaw = undefined }) {
  const Zs = zestaw ?? await wczytajZestawWiez(), modele = Zs.modele, braki = MODELE_WIEZ.filter((id) => !modele.has(id)), r = o.r, srodek = uklad.srodekRingu, poczatek = uklad.poczatek ?? { x: 0, y: 0 }, cx = srodek.x - poczatek.x, cy = srodek.y - poczatek.y;
  const { czesci, zakresy } = czesciWiez(W, (id) => modele.has(id)), nC = czesci.length, nK = W.kule.length;

  // ── Biblioteka: wszystkie siatki w jednej puli ──
  let lista = []; for (const [id, m] of modele) for (const [w, l] of [['z', m.poziomy], ['l', m.linie]]) l.forEach((g, i) => { if (g?.idx.length) lista.push({ klucz: id + w + i, g }); });
  const B = zbudujBiblioteke(lista), puste = [0, 0], opisy = new Map(); lista = null;
  for (const [id, m] of modele) { const p = m.poziomy[0].pudlo; opisy.set(id, { z: [0, 1, 2].map((i) => B.zakres.get(id + 'z' + i) ?? puste), l: [0, 1, 2].map((i) => B.zakres.get(id + 'l' + i) ?? puste), promien: Math.hypot(Math.max(-p[0], p[3]), Math.max(-p[1], p[4]), Math.max(-p[2], p[5])), srodek: [(p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2], pol: Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 2 }); }

  // ── Części: środek i promień kuli, w której się mieszczą (część obrotowa: w każdym położeniu), oraz środek wieży ──
  const POL = 5, C = new Float64Array(nC * POL), OP = czesci.map((q) => opisy.get(q.model)), WY = new Float64Array(3 * zakresy.length), wS = Float64Array.from(W.wieze, (w) => w.s);
  czesci.forEach((q, i) => {
    const m = OP[i], stoi = q.kula < 0, c = Math.cos(q.kurs), s = Math.sin(q.kurs), [mx, my, mz] = m.srodek, ds = stoi ? mx * c + my * s : 0, db = stoi ? my * c - mx * s : 0, a = o.kat - (q.s + ds) / r, R = r + q.bok + db, j = POL * i;
    C[j] = R * Math.cos(a); C[j + 1] = R * Math.sin(a); C[j + 2] = q.z + (stoi ? mz : 0); C[j + 3] = stoi ? m.pol : m.promien * q.skala; C[j + 4] = q.f;
  });
  W.wieze.forEach((w, i) => { const a = o.kat - w.s / r; WY[3 * i] = (r + w.bok) * Math.cos(a); WY[3 * i + 1] = (r + w.bok) * Math.sin(a); WY[3 * i + 2] = -2371; });

  // ── Bufory, materiały, siatki ──
  const daneCzesci = new Float32Array(Math.max(1, nC) * POLA_CZESCI), attrCzesci = new THREE.StorageBufferAttribute(daneCzesci, 4), KATY = new Float32Array(Math.max(1, nK) * 8), attrKaty = new THREE.StorageBufferAttribute(KATY, 4);
  const Z = buforyWiez(B, attrCzesci, attrKaty), U = uniformyWiez(Math.tan(alfa)), KULA = new THREE.Sphere(new THREE.Vector3(), 1e7), wspolne = { Z, U, slonce, technika, arkusz };
  const mat = { bryly: materialWiez({ ...wspolne, nazwa: 'Wieże ringu / bryły' }), prog: materialWiez({ ...wspolne, maska: true, nazwa: 'Wieże ringu / bryły, próg' }), linie: materialLiniiWiez({ Z, U, slonce, nazwa: 'Wieże ringu / linie światła' }) }, siatki = [], rysunki = [];
  function rysunek(nazwa, material, max, kolejnosc) {
    const l = new ListaKawalkow(max), g = new THREE.InstancedBufferGeometry(), para = new THREE.InstancedBufferAttribute(l.d, 2); g.setAttribute('position', ATRAPA_POZYCJI); g.setAttribute('para', para); g.setDrawRange(0, 3 * KAWALEK); g.instanceCount = 0; g.boundingSphere = KULA;
    const mesh = new THREE.Mesh(g, material); mesh.name = NAZWA + nazwa; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = kolejnosc; siatki.push(mesh); const q = { mesh, l, para }; rysunki.push(q); return q;
  }
  const rBryly = rysunek('bryły', mat.bryly, MAX.bryly, 0), rProg = rysunek('próg', mat.prog, MAX.prog, .4), rLinie = rysunek('linie', mat.linie, MAX.linie, .55);

  // ── Stan ──
  const stan = { widoczny: false, rysunki: 0, trojkaty: 0, kawalki: 0, brak: 0, czesci: nC, wieze: W.wieze.length, przebudowy: 0, bajty: B.bajty + daneCzesci.byteLength + KATY.byteLength, odDanych: false, braki };
  const E = { x: 0, y: 0, z: 0, x0: NaN, y0: NaN, s: 0, s0: NaN, px: NaN, py: NaN, pz: NaN, lx: 0, ly: 0, lz: 0, fx: 0, fy: 0, fz: 0, q: 1, lq: NaN, sin: 1, cos: 0, wsz: true }, zar = new Float32Array(nK).fill(ZAR.stany[0]); let czasKroku = NaN, pierwszy = true;
  const wStozku = (dx, dy, dz, rr) => { if (E.wsz) return true; const w = dx * E.fx + dy * E.fy + dz * E.fz, k2 = dx * dx + dy * dy + dz * dz - w * w; return w * E.sin - Math.sqrt(Math.max(0, k2)) * E.cos > -rr; };

  /** Część `i` w tylu poziomach, ile ich obejmuje jej bryła: w pasie progu dwa naraz, a piksele dzielą się między nie szumem. */
  function dodajCzesc(i) {
    const j = POL * i, dx = C[j] - E.x, dy = C[j + 1] - E.y, dz = C[j + 2] - E.z, rr = C[j + 3]; if (!wStozku(dx, dy, dz, rr + ZAPAS)) return;
    const odl = Math.sqrt(dx * dx + dy * dy + dz * dz), dMin = Math.max(0, odl - rr - ZAPAS), dMax = odl + rr + ZAPAS, m = OP[i], bl = PROGI_WIEZ.blisko * E.q * C[j + 4], sr = PROGI_WIEZ.srednio * E.q * C[j + 4], kon = czesci[i].rodzaj === CZESC.dzialko ? PROGI_WIEZ.dzialka : PROGI_WIEZ.koniec; if (dMin > kon) return;
    const w0 = dMin < bl * (1 + PAS), w1 = dMax > bl * (1 - PAS) && dMin < sr * (1 + PAS), w2 = dMax > sr * (1 - PAS), szum = w0 + w1 + w2 > 1 || dMax > kon * (1 - 2 * PAS_KONCA);
    if (w0) poziom(m, 0, i, szum); if (w1) poziom(m, 1, i, szum); if (w2) poziom(m, 2, i, szum);
  }
  function poziom(m, p, i, szum) { const nr = i | p << 16; if (m.z[p][1]) (szum ? rProg : rBryly).l.model(m.z[p], nr); if (m.l[p][1]) rLinie.l.model(m.l[p], nr); }
  function budujListy() {
    for (const q of rysunki) q.l.wyzeruj(); stan.przebudowy++;
    // od najbliższej wieży na boki: bliższe piksele zapisują głębię pierwsze, a karta odrzuca zasłonięte
    let p = 0; while (p < wS.length && wS[p] < E.s) p++; let l = p - 1;
    while (l >= 0 || p < wS.length) { const lewa = p >= wS.length || (l >= 0 && E.s - wS[l] < wS[p] - E.s), w = lewa ? l-- : p++, j = 3 * w; if (!wStozku(WY[j] - E.x, WY[j + 1] - E.y, WY[j + 2] - E.z, 3600 + ZAPAS)) continue; for (let i = zakresy[w][0]; i < zakresy[w][1]; i++) dodajCzesc(i); }
    stan.brak = stan.trojkaty = stan.kawalki = 0; for (const q of rysunki) { const n = q.l.ile; q.mesh.geometry.instanceCount = n; zbierzZakres(q.para, 0, 2 * n); stan.brak += q.l.brak; stan.trojkaty += q.l.trojkaty; stan.kawalki += n; }
  }
  /** Początek siatek blisko oka: na karcie zostają małe liczby, więc wieża z bliska nie drży. */
  function przesun(s) {
    const a = o.kat - s / r; E.s0 = s; E.x0 = Math.round(r * Math.cos(a)); E.y0 = Math.round(r * Math.sin(a)); for (let i = 0; i < nC; i++) zapiszCzesc(daneCzesci, i * POLA_CZESCI, czesci[i], o, E.x0, E.y0); zbierzCaly(attrCzesci);
    for (const m of siatki) { m.position.set(E.x0 + cx, E.y0 + cy, 0); m.updateMatrix(); if (m.parent) m.updateMatrixWorld(); }
  }

  const DWA_PI = 2 * Math.PI, krotka = (d) => d - DWA_PI * Math.round(d / DWA_PI);
  /** Po kroku gry: kąty kul z początku i końca kroku (krótszą drogą) oraz żar szczelin na kartę. Śpiące kule stan przestawia co sekundę: stoją dalej niż 60 km, więc skok to ułamek piksela. */
  function krok(S, czas) {
    const dt = Number.isFinite(czasKroku) ? Math.min(.25, Math.max(0, czas - czasKroku)) : 0, skok = pierwszy ? 10 : ZAR.tempo * dt; czasKroku = czas;
    for (let i = 0; i < nK; i++) {
      const j = 8 * i, z = zar[i], d = ZAR.stany[S.TRYB[i]] - z, zm = d > skok ? skok : d < -skok ? -skok : d; zar[i] = z + zm;
      KATY[j] = S.KAT0[i]; KATY[j + 1] = krotka(S.KAT[i] - S.KAT0[i]); KATY[j + 2] = S.POCHYL0[i]; KATY[j + 3] = S.POCHYL[i] - S.POCHYL0[i]; KATY[j + 4] = pierwszy ? z + zm : z; KATY[j + 5] = pierwszy ? 0 : zm;
    }
    pierwszy = false; zbierzCaly(attrKaty);
  }

  /** `oko` — kamera w scenie, `ulamek` — część kroku gry, w której jest obraz, `cam` — { przod: [x, y, z], fov, aspect, viewH }; bez niego bez odsiewu kadrem. */
  function pozycja(oko, ulamek, czas, gotowe, cam = null) {
    E.x = oko.x - srodek.x; E.y = oko.y - srodek.y; E.z = oko.z; const kat = Math.atan2(E.y, E.x), luk = (o.kat - kat) * r; E.s = luk - o.obwod * Math.floor(luk / o.obwod + .5);
    // Druga strona planety i daleka orbita: żadnej wieży nie widać, więc klatka kończy się tutaj.
    const bok = Math.sqrt(E.x * E.x + E.y * E.y) - r, doMiasta = nC ? Math.max(0, wS[0] - E.s, E.s - wS[wS.length - 1]) : Infinity, blisko = doMiasta < Math.PI / 2 * r && Math.abs(E.z) < PROGI_WIEZ.koniec + 5000 && Math.abs(bok) < PROGI_WIEZ.koniec + 20000 && doMiasta < 1.3 * PROGI_WIEZ.koniec;
    stan.widoczny = gotowe && blisko; if (!stan.widoczny) { for (const m of siatki) m.visible = false; stan.rysunki = 0; E.px = NaN; return; }
    const wiersze = Math.min(1600, Math.max(900, cam?.viewH || 1080)), tg = Math.tan((cam?.fov || 50) * Math.PI / 360); E.q = Math.exp(Math.round(Math.log(wiersze / 1080 * Math.tan(Math.PI * 25 / 180) / tg) / .04) * .04);      // skoki co 4%: kop pola widzenia nie przebudowuje list co klatkę
    if (cam?.przod) { const pol = Math.atan(tg * Math.sqrt(1 + (cam.aspect || 1.78) ** 2)) + .07; E.wsz = pol > 1.5; E.sin = Math.sin(pol); E.cos = Math.cos(pol); E.fx = cam.przod[0]; E.fy = cam.przod[1]; E.fz = cam.przod[2]; } else E.wsz = true;
    if (!(Math.abs(E.s - E.s0) < KROK_POCZATKU)) przesun(E.s);
    const ruszyl = !((E.x - E.px) ** 2 + (E.y - E.py) ** 2 + (E.z - E.pz) ** 2 < KROK_OKA * KROK_OKA), obrocil = !E.wsz && !(E.fx * E.lx + E.fy * E.ly + E.fz * E.lz > KROK_KATA);
    if (ruszyl || obrocil || E.q !== E.lq) { E.px = E.x; E.py = E.y; E.pz = E.z; E.lx = E.fx; E.ly = E.fy; E.lz = E.fz; E.lq = E.q; budujListy(); }
    U.alfa.value = ulamek; U.czas.value = czas % 2416.61; U.piksel.value = 2 * tg / wiersze; U.progi.value.set(PROGI_WIEZ.blisko * E.q, PROGI_WIEZ.srednio * E.q, PROGI_WIEZ.koniec, PROGI_WIEZ.dzialka);      // 2416,61 s to tysiąc okresów fali w szczelinie
    stan.rysunki = 0; for (const q of rysunki) if (q.mesh.visible = q.l.ile > 0) stan.rysunki++;
  }

  const bufory = { a: B.a, idx: B.idx, katy: KATY, czesci: daneCzesci };
  /** Siatki są na karcie: strona oddaje ich kopie. Wołać co klatkę, dopóki nie zwróci true. */
  function oddajKopie(renderer) {
    if (stan.odDanych) return true; if (!renderer || oddajKopieCpu(renderer, [Z.a, Z.b, Z.idx]) !== 0) return false; stan.odDanych = true; bufory.a = bufory.idx = B.a = B.b = B.idx = null;
    if (zestaw === undefined) for (const m of modele.values()) for (const g of [...m.poziomy, ...m.linie]) if (g) g.pos = g.nor = g.kol = g.uv = g.idx = null; return true;
  }
  return { siatki, pozycja, krok, stan, oddajKopie, wczytane: modele, uniformy: U, materialy: mat, bufory, czesci, zakresy, listy: { rBryly, rProg, rLinie }, biblioteka: { zakres: B.zakres, trojkatow: B.trojkatow, wierzcholkow: B.wierzcholkow, bajty: B.bajty }, oko: E,
    dispose() { for (const q of rysunki) q.mesh.geometry.dispose(); for (const m of Object.values(mat)) m.dispose(); } };
}
