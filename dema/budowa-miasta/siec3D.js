// Budowa miasta — WIDOK SIECI prądu i wody w obrazie: miasto przygasa, a ulice i połączenia świecą (`widokSieci.js` mówi, co i jak). Rysuje się nad
// wszystkim, bez testu głębi, więc sieć widać przez budynki i las. Trzy siatki: ciemna płachta na cały kadr, wstęgi nitek i znaki.
// Wstęga ma stałą szerokość w metrach, a z daleka najmniejszą w pikselach. Fala biegnie od źródła; nitka bez źródła stoi i jest przerywana.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, float, fract, fwidth, length, max, mix, positionGeometry, smoothstep, step, uniform, varying, vec3, vec4, cameraProjectionMatrix, modelViewMatrix } from 'three/tsl';

export const WIDOK_SIECI = Object.freeze({
  /** Barwy: prąd, woda, za mało, brak. */
  prad: [1.0, 0.72, 0.16], woda: [0.10, 0.62, 1.0], malo: [1.0, 0.30, 0.04], brak: [0.95, 0.05, 0.05],
  /** Przygaszenie miasta 0…1, najmniejsza szerokość wstęgi i promień znaku [px], fala: długość [m] i tempo [m/s], wejście widoku [s]. */
  przygas: 0.6, px: 3, znakPx: { zrodlo: 13, brak: 6 }, fala: 150, tempo: 110, wejscie: 0.25,
  nad: 1.2
});
const STAN = { jest: 0, malo: 1, brak: 2 };
/** Mieszanie, które nie rusza alfy celu. */
const mieszaj = (m) => { m.transparent = true; m.depthTest = m.depthWrite = false; m.fog = false; m.toneMapped = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.side = THREE.DoubleSide; m.forceSinglePass = true; return m; };

/** `wysokosc(x, y)` — grunt pod nitką, `doRozmiaru` — uniformy { uOko, uPx } jak w `polaczenia3D.js`. */
export function utworzSiec3D({ wysokosc = () => 0, uOko = uniform(new THREE.Vector3()), uPx = uniform(0.001) } = {}) {
  const V = WIDOK_SIECI, uMoc = uniform(0), uCzas = uniform(0), uBarwa = uniform(new THREE.Color(...V.prad)), grupa = new THREE.Group();
  grupa.name = 'budowa: widok sieci'; grupa.visible = false;
  const barwaStanu = (s) => mix(mix(vec3(uBarwa), vec3(...V.malo), step(0.5, s)), vec3(...V.brak), step(1.5, s));

  const mP = mieszaj(new THREE.MeshBasicNodeMaterial()); mP.name = 'budowa: przygaszenie miasta';
  mP.vertexNode = vec4(positionGeometry.xy, 0.5, 1.0); mP.colorNode = vec3(0.004, 0.008, 0.013); mP.opacityNode = uMoc.mul(V.przygas);

  const mN = mieszaj(new THREE.MeshBasicNodeMaterial()); mN.name = 'budowa: nitki sieci';
  const bok = attribute('bok', 'vec4'), dane = attribute('dane', 'vec2');       // bok: kierunek w bok (xyz) i pół szerokości [m]; dane: droga od źródła, stan
  mN.positionNode = Fn(() => { const d = length(positionGeometry.sub(uOko)); return positionGeometry.add(bok.xyz.mul(max(bok.w, d.mul(uPx).mul(V.px * 0.5)))); })();
  {
    const s = varying(dane.y, 'vSiStan').setInterpolation('flat'), d = varying(dane.x, 'vSiDroga'), w = varying(attribute('strona', 'float'), 'vSiBok');
    const brak = step(1.5, s), brzeg = smoothstep(1.0, 0.55, abs(w)), rdzen = smoothstep(0.5, 0.0, abs(w));
    const faza = fract(d.sub(uCzas.mul(V.tempo)).div(V.fala)), rozmyta = smoothstep(0.9, 0.35, fwidth(d).div(V.fala)), fala = smoothstep(0.62, 0.98, faza).mul(smoothstep(1.0, 0.98, faza)).mul(rozmyta);
    const kreski = mix(float(1.0), smoothstep(0.45, 0.55, abs(fract(d.div(16.0)).sub(0.5)).mul(2.0)), brak);
    mN.colorNode = barwaStanu(s).mul(mix(float(0.75).add(rdzen.mul(0.35)).add(fala.mul(1.9)), float(1.1), brak));
    mN.opacityNode = brzeg.mul(kreski).mul(mix(float(0.62).add(fala.mul(0.38)), float(0.9), brak)).mul(uMoc);
  }
  const mZ = mieszaj(new THREE.MeshBasicNodeMaterial()); mZ.name = 'budowa: znaki sieci';
  const rog = attribute('rog', 'vec4');                                         // róg (−1…1), promień [px], stan (0 źródło, 2 brak)
  mZ.vertexNode = Fn(() => {
    const p = modelViewMatrix.mul(vec4(positionGeometry, 1.0)).toVar();
    p.xy.addAssign(rog.xy.mul(rog.z).mul(uPx).mul(length(p.xyz)));
    return cameraProjectionMatrix.mul(p);
  })();
  {
    const r = varying(rog.xy, 'vZnRog'), s = varying(rog.w, 'vZnStan').setInterpolation('flat'), d = length(r), a = max(fwidth(d), 0.02), kolo = smoothstep(float(1.0), float(1.0).sub(a.mul(1.5)), d);
    const srodek = smoothstep(float(0.62), float(0.62).sub(a.mul(1.5)), d), otoczka = smoothstep(float(0.82).sub(a), float(0.82), d);
    mZ.colorNode = mix(mix(barwaStanu(s).mul(1.5), vec3(0.01, 0.014, 0.02), float(1.0).sub(srodek).mul(float(1.0).sub(otoczka))), barwaStanu(s).mul(1.2), step(1.5, s).mul(float(1.0).sub(otoczka)));
    mZ.opacityNode = kolo.mul(uMoc);
  }

  const siatka = (g, m, kolej) => { const q = new THREE.Mesh(g, m); q.name = m.name; q.renderOrder = kolej; q.frustumCulled = false; q.castShadow = q.receiveShadow = false; grupa.add(q); return q; };
  const geo = (pola, idx) => { const g = new THREE.BufferGeometry(); for (const [n, [t, k]] of Object.entries(pola)) g.setAttribute(n, new THREE.BufferAttribute(Float32Array.from(t), k)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1)); return g; };
  const daleko = [9e3, 9e3, 0, 9e3, 9e3, 0, 9e3, 9e3, 0], T = [0, 1, 2], zera = (n) => new Array(n).fill(0);
  const plachta = geo({ position: [[-1, -1, 0, 3, -1, 0, -1, 3, 0], 3] }, T), pustaN = () => geo({ position: [daleko, 3], bok: [zera(12), 4], dane: [zera(6), 2], strona: [zera(3), 1] }, T), pustaZ = () => geo({ position: [daleko, 3], rog: [zera(12), 4] }, T);
  siatka(plachta, mP, 60); const nitki = siatka(pustaN(), mN, 61), znaki = siatka(pustaZ(), mZ, 62);
  let podpis = '', chce = false;

  /** Rysunek `W` z `widokSieci`; `trasy(id)` — punkty [x, y, z] połączenia w terenie (przewód, rura) albo null. */
  function ustaw(W, trasy = () => null, wersja = 0) {
    const p = `${wersja}/${W.podpis}`; if (p === podpis) return false; podpis = p;
    const P = [], B = [], D = [], S = [], I = [];
    for (const n of W.nitki) {
      const t = n.id ? trasy(n.id) : null, pkt = t ? t.map((q) => [q[0], q[1], q[2]]) : [];
      if (!t) for (let i = 1; i < n.p.length; i++) { const [ax, ay] = n.p[i - 1], [bx, by] = n.p[i], k = Math.max(1, Math.ceil(Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) / 24)); for (let j = i > 1 ? 1 : 0; j <= k; j++) { const x = ax + ((bx - ax) * j) / k, y = ay + ((by - ay) * j) / k; pkt.push([x, y, wysokosc(x, y) + V.nad]); } }
      if (pkt.length < 2) continue;
      const c = [0]; for (let i = 1; i < pkt.length; i++) c.push(c[i - 1] + Math.sqrt((pkt[i][0] - pkt[i - 1][0]) ** 2 + (pkt[i][1] - pkt[i - 1][1]) ** 2));
      const L = c[c.length - 1] || 1, pusta = !Number.isFinite(n.d0) || !Number.isFinite(n.d1), b0 = P.length / 3;
      pkt.forEach((q, i) => {
        const a = pkt[Math.max(0, i - 1)], b = pkt[Math.min(pkt.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, d = pusta ? c[i] : n.d0 + ((n.d1 - n.d0) * c[i]) / L;
        for (const z of [-1, 1]) { P.push(...q); B.push((-dy / l) * z, (dx / l) * z, 0, n.pol); D.push(d, STAN[n.stan]); S.push(z); }
        if (i) { const k = b0 + i * 2; I.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }
      });
    }
    nitki.geometry.dispose(); nitki.geometry = I.length ? geo({ position: [P, 3], bok: [B, 4], dane: [D, 2], strona: [S, 1] }, I) : pustaN();
    const ZP = [], R = [], J = [];
    // źródła na końcu listy, czyli na wierzchu
    for (const q of [...W.znaki].sort((a, b) => (a.typ === 'zrodlo') - (b.typ === 'zrodlo'))) {
      const b = ZP.length / 3, z = wysokosc(q.x, q.y) + (q.typ === 'zrodlo' ? 10 : 6);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ZP.push(q.x, q.y, z); R.push(x, y, V.znakPx[q.typ], q.typ === 'zrodlo' ? 0 : 2); }
      J.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    znaki.geometry.dispose(); znaki.geometry = J.length ? geo({ position: [ZP, 3], rog: [R, 4] }, J) : pustaZ();
    return true;
  }
  return {
    grupa, materialy: [mP, mN, mZ], ustaw,
    get wlaczony() { return chce; },
    /** `co` — 'prad' | 'woda' albo null (widok gaśnie). */
    pokaz(co) { chce = !!co; if (co) uBarwa.value.setRGB(...V[co]); },
    klatka(czas, dt) { uCzas.value = czas; const cel = chce ? 1 : 0; uMoc.value += Math.max(-dt / V.wejscie, Math.min(dt / V.wejscie, cel - uMoc.value)); grupa.visible = uMoc.value > 0.001; },
    stats: () => ({ wlaczony: chce, moc: uMoc.value, trojkaty: (nitki.geometry.index.count + znaki.geometry.index.count) / 3 })
  };
}
