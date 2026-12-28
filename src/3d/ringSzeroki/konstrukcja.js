// OBRAZ KONSTRUKCJI RINGU: klamry, dolna ściana z arkadą i wieżami, plecy, brama odnogi. Kształt i układ są w `src/game/ringSzeroki/konstrukcja*.js`,
// siatki powstają raz przy wczytaniu, w kadrze zmienia się tylko lista kawałków (kilkadziesiąt KB). Cztery rysunki: bryły, bryły na progu dwóch
// szczegółowości, linie światła, daleka skorupa całego obwodu (`konstrukcjaSkorupa.js`).
//
// Poziom szczegółów wybiera ODLEGŁOŚĆ PIKSELA, nie modułu: przęsło ma 29 km, więc jego bliski koniec bywa w innym poziomie niż daleki. Moduł na progu
// rysuje się w obu poziomach, a każdy oddaje swoje piksele (`maska`). Progi biorą się z błędu uproszczenia: skok ma być mniejszy niż piksel.
import * as THREE from 'three/webgpu';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { ILE_PRZESEL, rytmKonstrukcji, sasiednieKlamry } from '../../game/ringSzeroki/konstrukcja.js';
import { kluczPrzesla, modulyPrzesla } from '../../game/ringSzeroki/konstrukcjaUklad.js';
import { ATRAPA_POZYCJI, PAS, ZAKLADKA, buforyKonstrukcji, materialBrylKonstrukcji, materialLiniiKonstrukcji, uniformyKonstrukcji } from './konstrukcjaMaterial.js';
import { skorupaRingu } from './konstrukcjaSkorupa.js';
import { KAWALEK, POZIOM_WIEZY, POZIOM_WSTEGI, zbudujPuleKonstrukcji } from './konstrukcjaPula.js';

/** Progi [m] przy polu widzenia 50° i 1080 wierszach: 0…3 moduły, koniec brył; części wież. Wieże kończą się tam, gdzie trzon bierze poziom 3 z własną koroną. */
export const PROGI = Object.freeze({ moduly: [52e3, 210e3, 760e3, 1600e3], wieze: [16e3, 62e3, 760e3] });
/** Oko może się ruszyć [m] i obrócić [rad] tyle, zanim lista kawałków powstanie od nowa. */
const KROK_OKA = 60, KROK_KATA = .012, MAX = { miejsca: 8192, bryly: 24000, prog: 24000, linie: 6000 };
const KULA = new THREE.Sphere(new THREE.Vector3(), 1e9), TAU = 2 * Math.PI;

class Lista {
  constructor(max) { this.d = new Uint32Array(2 * max); this.max = max; this.ile = 0; this.trojkaty = 0; this.brak = 0; }
  wyzeruj() { this.ile = this.trojkaty = 0; }
  dodaj(z, nr) { const n = z[1]; if (!n) return; const c = Math.ceil(n / KAWALEK); if (this.ile + c > this.max) { this.brak += c; return; } const d = this.d; let o = 2 * this.ile; for (let i = 0; i < c; i++) { d[o++] = ((Math.min(KAWALEK, n - i * KAWALEK) - 1) << 24 | (z[0] + i * KAWALEK)) >>> 0; d[o++] = nr; } this.ile += c; this.trojkaty += n; }
}

/**
 * `lad` — { r, kat }, `srodek` — środek Ziemi w scenie { x, y }, `swiatlo` — bajty wypieku, `wieze` — modele wież z portu (null: kolumny bez wież).
 * `stoi(modul)` — czy moduł rysować (testy i kroki budowy). → { siatki, ustaw(oko, cam), stan, … }
 */
export function utworzKonstrukcje({ lad, srodek, swiatlo = null, wieze = null, stoi = () => true }) {
  const R = rytmKonstrukcji(lad.r), r = lad.r, krok = R.krok, B = zbudujPuleKonstrukcji({ krok, swiatlo, wieze }), modele = [...B.model.values()], nrModelu = new Map(modele.map((m, i) => [m.id, i])), daneMiejsc = new Float32Array(16 * MAX.miejsca), Z = buforyKonstrukcji(B, daneMiejsc), U = uniformyKonstrukcji();
  // Szablony przęseł: liczby gotowe do przepisania i kula wokół każdego modułu.
  const szablony = new Map(), nrSzablonu = Array.from({ length: ILE_PRZESEL }, (_, i) => { const k = kluczPrzesla(i); if (!szablony.has(k)) szablony.set(k, szablon(modulyPrzesla(i, krok))); return szablony.get(k); });
  function szablon(lista) {
    const L = lista.filter((q) => stoi(q.modul) && nrModelu.has(q.modul)); if (L.some((q) => q.modul === 'klamra0') && nrModelu.has('klamra-wstega')) L.push({ modul: 'klamra-wstega', q: [0, 0, 0, 1], x: 0, b: 0, z: 0, skala: 1, sz: 1, lustro: 1 });
    const n = L.length, s = { n, d: new Float32Array(13 * n), modul: new Uint16Array(n), kula: new Float64Array(4 * n), wiez: new Uint8Array(n) };
    L.forEach((q, i) => { const m = modele[nrModelu.get(q.modul)], [a, b, c, w] = q.q, x = m.srodek[0] * q.skala * q.lustro, y = m.srodek[1] * q.skala, z = m.srodek[2] * q.skala * q.sz, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); s.d.set([...q.q, q.x, q.b, q.z, q.skala, q.sz, q.lustro, (i * .618) % 1, q.obrot ?? 0, 0], 13 * i); s.modul[i] = nrModelu.get(q.modul); s.kula.set([q.x + x + w * tx + b * tz - c * ty, q.b + y + w * ty + c * tx - a * tz, q.z + z + w * tz + a * ty - b * tx, m.promien * q.skala * Math.max(1, q.sz)], 4 * i); s.wiez[i] = m.id === 'drobnica' ? 3 : m.wieza ? 1 : m.blisko ? 2 : 0; }); return s;
  }
  const mat = { bryly: materialBrylKonstrukcji({ Z, U, r, krok, nazwa: 'Konstrukcja ringu: bryły' }), prog: materialBrylKonstrukcji({ Z, U, r, krok, maska: true, nazwa: 'Konstrukcja ringu: próg' }), linie: materialLiniiKonstrukcji({ Z, U, r, krok, nazwa: 'Konstrukcja ringu: linie' }) }, rysunki = [], siatki = [];
  function rysunek(nazwa, m, max, kolejnosc) {
    const l = new Lista(max), g = new THREE.InstancedBufferGeometry(), para = new THREE.InstancedBufferAttribute(l.d, 2); g.setAttribute('position', ATRAPA_POZYCJI); g.setAttribute('para', para); g.setDrawRange(0, 3 * KAWALEK); g.instanceCount = 0; g.boundingSphere = KULA;
    const mesh = new THREE.Mesh(g, m); mesh.name = 'Terra Nova: konstrukcja, ' + nazwa; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = kolejnosc; siatki.push(mesh); const q = { l, para, mesh }; rysunki.push(q); return q;
  }
  const rBryly = rysunek('bryły', mat.bryly, MAX.bryly, .2), rProg = rysunek('próg', mat.prog, MAX.prog, .6), rLinie = rysunek('linie', mat.linie, MAX.linie, 5), skorupa = stoi('skorupa') ? skorupaRingu({ lad, rytm: R, U }) : null;
  if (skorupa) { skorupa.mesh.position.set(srodek.x, srodek.y, 0); skorupa.mesh.updateMatrix(); }

  // ── Miejsca: przęsła wokół oka, względem osi najbliższego żebra ──
  const kule = new Float64Array(4 * MAX.miejsca), modulM = new Uint16Array(MAX.miejsca), wiezaM = new Uint8Array(MAX.miejsca), zakresy = U.zakresy.array, stan = { rysunki: 0, trojkaty: 0, kawalki: 0, miejsca: 0, przebudowy: 0, listy: 0, brak: 0, bajty: B.bajty + daneMiejsc.byteLength + 8 * (MAX.bryly + MAX.prog + MAX.linie) + (skorupa?.bajty ?? 0), wypiek: B.wypiek };
  /** Jak daleko od oka stawiać przęsła modułów: zwykłych, części wież, bliskich maszyn i drobnicy [m]. */
  const zasieg = new Float64Array([1e12, 0, 0, 0]);
  const E = { i0: NaN, J: 0, q: 0, x: 0, y: 0, z: 0, x0: 0, y0: 0, ox: NaN, oy: NaN, oz: NaN, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, sin: 1, cos: -1, wsz: true, ile: 0, schowana: false, czas: 0 };
  function miejsca() {
    const a0 = lad.kat - (R.s0 + E.i0 * krok) / r; E.x0 = Math.round(r * Math.cos(a0)); E.y0 = Math.round(r * Math.sin(a0)); let n = 0; const q0 = E.q * (1 + PAS + ZAKLADKA); zasieg[1] = PROGI.wieze[2] * q0 + krok; zasieg[2] = PROGI.moduly[1] * q0 + krok; zasieg[3] = PROGI.wieze[0] * q0 + krok;
    for (let j = -E.J; j <= E.J; j++) {
      const i = E.i0 + j, m = i - Math.floor(i / ILE_PRZESEL) * ILE_PRZESEL, s = nrSzablonu[m], a = lad.kat - (R.s0 + i * krok) / r, X = r * Math.cos(a) - E.x0, Y = r * Math.sin(a) - E.y0, th = a - Math.PI / 2, d0 = Math.abs(j) * krok;
      for (let k = 0; k < s.n; k++) {
        if (d0 > zasieg[s.wiez[k]]) continue; if (n >= MAX.miejsca) { stan.brak++; break; }
        const o = 16 * n, q = 13 * k, d = s.d, K = daneMiejsc; K[o] = X; K[o + 1] = Y; K[o + 2] = th; K[o + 3] = m; for (let v = 0; v < 10; v++) K[o + 4 + v] = d[q + v]; K[o + 14] = d[q + 10]; K[o + 15] = d[q + 11];
        const t = s.kula[4 * k] / r, b = s.kula[4 * k + 1], x = (r + b) * Math.sin(t), h = Math.sin(t / 2), y = b * Math.cos(t) - 2 * r * h * h, c = Math.cos(th), sn = Math.sin(th); kule[4 * n] = X + x * c - y * sn; kule[4 * n + 1] = Y + x * sn + y * c; kule[4 * n + 2] = s.kula[4 * k + 2]; kule[4 * n + 3] = s.kula[4 * k + 3]; modulM[n] = s.modul[k]; wiezaM[n] = s.wiez[k]; n++;
      }
    }
    E.ile = n; stan.miejsca = n; stan.przebudowy++; zbierzZakres(Z.miejsca, 0, 16 * n);
    for (const m of siatki) { m.position.set(E.x0 + srodek.x, E.y0 + srodek.y, 0); m.updateMatrix(); if (m.parent) m.updateMatrixWorld(); }
  }
  // ── Kawałki w kadrze ──
  function listy() {
    for (const q of rysunki) q.l.wyzeruj(); const ex = E.x - E.x0, ey = E.y - E.y0, ez = E.z, re = Math.sqrt(E.x * E.x + E.y * E.y), rh = r + 4000, zaHoryzont = re > rh ? Math.acos(rh / re) : -1;
    for (let n = 0; n < E.ile; n++) {
      const dx = kule[4 * n] - ex, dy = kule[4 * n + 1] - ey, dz = kule[4 * n + 2] - ez, R_ = kule[4 * n + 3], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), m = modele[modulM[n]];
      if (!E.wsz && d > R_) { const wz = dx * E.fx + dy * E.fy + dz * E.fz, bok = Math.sqrt(Math.max(0, d2 - wz * wz)); if (bok * E.cos - wz * E.sin > R_ + KROK_OKA + d * KROK_KATA) continue; }
      // Z zewnątrz obręcz zasłania to, co jest za jej własnym horyzontem.
      if (zaHoryzont >= 0 && d > 3e5) { const x = kule[4 * n] + E.x0, y = kule[4 * n + 1] + E.y0, rm = Math.sqrt(x * x + y * y), c = (x * E.x + y * E.y) / (rm * re), wys = Math.max(1, rm + R_ - rh); if (Math.acos(Math.min(1, c)) - R_ / r > zaHoryzont + Math.acos(rh / (rh + wys))) continue; }
      const blisko = d - R_ - KROK_OKA, daleko = d + R_ + KROK_OKA, p0 = m.wieza ? POZIOM_WIEZY : m.zakres.length ? 0 : POZIOM_WSTEGI, ile = Math.max(m.zakres.length, m.linie ? m.linie.length : 0);
      for (let l = 0; l < ile; l++) {
        const z = zakresy[p0 + l], od = z.x, po = z.y; if (daleko < od * (1 - PAS) || blisko > po * (1 + PAS + ZAKLADKA)) continue; const w = ((p0 + l) << 24 | n) >>> 0;
        const g = m.zakres[l]; if (g) (blisko > od * (1 + PAS) && daleko < po * (1 - PAS) || (!od && daleko < po * (1 - PAS)) ? rBryly : rProg).l.dodaj(g, w); const q = m.linie && m.linie[l]; if (q) rLinie.l.dodaj(q, w);
      }
    }
    stan.rysunki = stan.trojkaty = stan.kawalki = 0; for (const q of rysunki) { const n = q.l.ile; q.mesh.geometry.instanceCount = n; q.mesh.visible = n > 0 && !E.schowana; zbierzZakres(q.para, 0, 2 * n); if (n) { stan.rysunki++; stan.trojkaty += q.l.trojkaty; stan.kawalki += n; } stan.brak += q.l.brak; q.l.brak = 0; } if (skorupa) { stan.rysunki++; stan.trojkaty += skorupa.trojkaty; } stan.listy++;
  }
  /** `oko` w scenie, `cam` — { przod: [x, y, z], fov [°], aspect, viewH } albo null (bez odsiewu kadrem), `czas` — sekundy gry: obraca koła, prowadzi impulsy. */
  function ustaw(oko, cam = null, czas = 0) {
    U.czas.value = czas % 20000; if (U.impuls.value.w > 0) { const w = U.impuls.value; w.z += Math.max(0, czas - E.czas); if (w.z > 5) w.w = 0; } E.czas = czas;
    E.x = oko.x - srodek.x; E.y = oko.y - srodek.y; E.z = oko.z; const tg = Math.tan((cam?.fov || 50) * Math.PI / 360), wiersze = Math.min(2160, Math.max(720, cam?.viewH || 1080)), q = Math.exp(Math.round(Math.log(Math.min(1600, Math.max(900, wiersze)) / 1080 * Math.tan(Math.PI * 25 / 180) / tg) / .05) * .05);
    if (cam?.przod) { const [a, b, c] = cam.przod, pol = Math.atan(tg * Math.sqrt(1 + (cam.aspect || 1.78) ** 2)) + .03; E.wsz = pol > 1.5; E.sin = Math.sin(pol); E.cos = Math.cos(pol); E.fx = a; E.fy = b; E.fz = c; } else E.wsz = true;
    let kat = (lad.kat - Math.atan2(E.y, E.x)) / TAU; kat -= Math.floor(kat); const i0 = Math.round((kat * R.obwod - R.s0) / krok); let nowe = false;
    if (q !== E.q) { E.q = q; const P = PROGI.moduly, W = PROGI.wieze; for (let l = 0; l < 4; l++) zakresy[l].set(l ? P[l - 1] * q : 0, P[l] * q, 0, 0); for (let l = 0; l < 3; l++) zakresy[POZIOM_WIEZY + l].set(l ? W[l - 1] * q : 0, W[l] * q, 0, 0); zakresy[POZIOM_WSTEGI].set(P[3] * q, 1e12, 0, 0); E.J = Math.ceil(P[3] * q * (1 + PAS + ZAKLADKA) / krok) + 1; nowe = true; }
    U.piksel.value = 2 * tg / wiersze; if (i0 !== E.i0) { E.i0 = i0; nowe = true; } if (nowe) miejsca(); U.oko.value.set(E.x - E.x0, E.y - E.y0, E.z);
    if (nowe || !((E.x - E.ox) ** 2 + (E.y - E.oy) ** 2 + (E.z - E.oz) ** 2 < KROK_OKA * KROK_OKA) || (!E.wsz && E.fx * E.lx + E.fy * E.ly + E.fz * E.lz < Math.cos(KROK_KATA))) { E.ox = E.x; E.oy = E.y; E.oz = E.z; E.lx = E.fx; E.ly = E.fy; E.lz = E.fz; listy(); }
  }
  return { siatki: skorupa ? [...siatki, skorupa.mesh] : siatki, ustaw,
    /** Okręt przeszedł przez tarczę na drodze `s` [m]: błyskają generatory i głowice obu sąsiednich klamer. */
    impuls(s) { const [a, b] = sasiednieKlamry(Math.floor((s - R.s0) / krok)); U.impuls.value.set(a, b, 0, 1); },
    /** Do pomiaru kosztu na tej samej klatce. */
    pokaz(widac) { E.schowana = !widac; E.i0 = NaN; if (skorupa) skorupa.mesh.visible = widac; }, stan, uniformy: U, materialy: mat, rytm: R, pula: B, dispose() { skorupa?.mesh.geometry.dispose(); skorupa?.mesh.material.dispose(); for (const m of siatki) m.geometry.dispose(); for (const m of Object.values(mat)) m.dispose(); } };
}

// AGENT: adres jako szablon z `import.meta.url` w jednym wyrażeniu: tak rozpoznaje go Vite i pakuje plik do wydania.
const WYPIEK = new URL('../../../assets/terra-nova/konstrukcja/swiatlo.bin', import.meta.url);
/** Konstrukcja w scenie gry: wczytuje wypiek i wieże, dokłada siatki i rozgrzewkę. Bez któregoś pliku ring stoi dalej, tylko uboższy. */
export async function wczytajKonstrukcje(Core3D, lad, srodek) {
  const [swiatlo, wieze] = await Promise.all([fetch(WYPIEK).then((o) => (o.ok ? o.arrayBuffer() : null)).then((b) => b && new Uint8Array(b)).catch(() => null), import('../wieze21/zestaw.js').then((m) => m.wczytajZestawWiez()).then((z) => z.modele).catch((e) => { console.warn('Konstrukcja ringu bez wież: ' + e.message); return null; })]);
  const o = utworzKonstrukcje({ lad, srodek, swiatlo, wieze, stoi: (m) => /^(klamra|sciana|brama$|trzon|tn:|koniec|grodz|komora|obrecz|zyroskop|naciagi|reaktor|wymiennik|rurociagi|suwnica|sterownia|maszyny|drobnica|generator|glowica)/.test(m) }); for (const m of o.siatki) Core3D.scene.add(m);
  Core3D.warmup.add({ name: 'Konstrukcja ringu Terra Novy', objects: () => o.siatki, phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false }); return o;
}
