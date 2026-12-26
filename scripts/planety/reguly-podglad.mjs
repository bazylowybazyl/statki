// Podgląd reguł planety bez Chrome i bez karty: ten sam wzór co w grze, liczony na procesorze (`scripts/planety/reguly/tslCpu.mjs`).
//
//   node scripts/planety/reguly-podglad.mjs [--out .tmp/bez-map/podglad] [--kadry ring,andy,himalaje] [--width 1280 --height 720] [--skala 1]
//     [--chmury <atlas.bin>]  chmury z `obloki.js` na atlasie pogody zrzuconym z karty (RGBA, 5120 × 2560)
//     [--planeta merkury|luna]  ciało bez powietrza zamiast Ziemi (kadry z `KADRY_CIAL`, dawne mapy: `.tmp/ml/ref/<ciało>-color.rgb`)
//     [--mapa]  ten sam kadr z dawnej mapy (surowe `.tmp/bez-map/ref/*.rgb`), [--watki 6]
//
// Kadr: nazwa z listy albo „lon:lat:wys_km:odchylenie:kurs:fov[:lon_Słońca:lat_Słońca]”. `--skala 0.5` liczy środkowy wycinek z pikselem pełnego obrazu 2560 × 1440.
import { mkdirSync, openSync, readSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const KADRY = { him2: [86, 28.3, 368, 0, 0, 50, 30, 5], row: [-88.6, 12.6, 368, 0, 0, 50, -42, -7], nocUSA: [-84, 38, 900, 0, 0, 50, 60, -10], zmierzch: [-90, 32, 700, 0, 0, 50, -4, 0], start2: [-92.27, 10.8, 368, -9, 17.5, 50, -9, 0], ring: [-92.27, 10.8, 368, -9, 17.5, 50, -42.4, -6.95], andy: [-68, -20, 368, 0, 0, 50, -20, -10], himalaje: [86, 28.5, 368, 0, 0, 50, 40, 5], europa: [12, 44, 700, 0, 0, 50, -30, 10], sahara: [8, 23, 368, 0, 0, 50, -30, 5],
  atlantyk: [-32, 14, 700, 0, 0, 50, -70, 0], amazonia: [-60, -8, 368, 0, 0, 50, -20, 0], tarcza: [-60, 5, 16000, 0, 0, 50, -90, 5], azja: [95, 25, 16000, 0, 0, 50, 60, 5], limb: [-75, 0, 368, 55, 20, 50, -40, 0], grenlandia: [-42, 66, 700, 0, 0, 50, -40, 10] };
// Ciała bez powietrza: promień globu [km], jasność i Słońce z `planet3d.assets.js`, szerokość dawnej mapy. Kadry: cała tarcza, 400 i 140 km, dzień i noc.
const CIALA = { merkury: { R: 2439.4, jasnosc: 0.95 * 1.45, slonce: 1.04, mapa: 8192 }, luna: { R: 1737.4, jasnosc: 1, slonce: 1.1, mapa: 4096 } };
const KADRY_CIAL = {
  merkury: { tarcza: [-85, 8, 4700, 0, 0, 50, -50, 6], tarcza2: [110, 5, 4700, 0, 0, 50, 145, 6], tarczaNoc: [-85, 8, 4700, 0, 0, 50, 60, 0], huta400: [-91.5, 32, 400, 0, 0, 50, -58, 22], kopalnia140: [-30.6, -16.9, 140, 0, 0, 50, 22, -4], trasa140: [-79.65, 19.65, 140, 0, 0, 50, -28, 22], pole140: [6.4, 67, 140, 0, 0, 50, 50, 40], huta140: [-91.8, 33.2, 140, 0, 0, 50, -60, 22],
    kratery140: [-31.3, -11.3, 140, 0, 0, 50, 10, -5], start: [-80.5, 51.87, 400, 0, 0, 50, -20, 30], huta400Noc: [-91.5, 32, 400, 0, 0, 50, 60, 0], trasa140Noc: [-79.65, 19.65, 140, 0, 0, 50, 60, 0], kopalnia140Noc: [-30.6, -16.9, 140, 0, 0, 50, 100, 0], limb: [-60, 10, 400, 55, 30, 50, -25, 0] },
  luna: { tarcza: [0, 5, 3350, 0, 0, 50, 28, 4], tarcza2: [150, -5, 3350, 0, 0, 50, 115, 4], tarczaNoc: [-5, 12, 3350, 0, 0, 50, 175, 0], morze400: [-16, 29, 400, 0, 0, 50, 15, 10], kopernik400: [-20, 9.6, 400, 0, 0, 50, 20, 4], tycho400: [-11.3, -43, 400, 0, 0, 50, 30, -20], start140: [26.64, -10.86, 140, 0, 0, 50, 95, -5],
    stocznia140: [-16, 29, 140, 0, 0, 50, 35, 15], brzeg140: [-3.5, 26, 140, 0, 0, 50, 55, 15], stocznia140Noc: [-16, 29, 140, 0, 0, 50, 170, 0], port400Noc: [1.5, 1, 400, 0, 0, 50, 170, 0], limb: [10, 0, 400, 55, 30, 50, 60, 0] }
};
const WZOR_H = 1440, D = Math.PI / 180, PAS = 48, BLOK = 64, PACZKA = PAS * BLOK;
const wektor = (lon, lat) => { const l = (lon + 180) * D, a = lat * D; return [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)]; };

if (isMainThread) {
  const args = {}; const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) args[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith('--') ? a[++i] : true;
  const out = args.out || '.tmp/bez-map/podglad', W = Number(args.width || 1280), H = Number(args.height || 720), skala = Number(args.skala || 1);
  mkdirSync(out, { recursive: true });
  const cialo = args.planeta || '', tablice = cialo && !args.mapa ? await (await import('./reguly/daneRegolitu.mjs')).tabliceRegolitu(cialo) : null, lista = cialo ? KADRY_CIAL[cialo] : KADRY;
  const kadry = String(args.kadry || 'ring').split(',').map(n => [n.replaceAll(':', '_'), lista[n] ?? (([lon, lat, w, o, k, f, sl = lon + 45, st = lat / 3]) => [lon, lat, w, o || 0, k || 0, f || 50, sl, st])(n.split(':').map(Number))]);
  const piksele = kadry.map(() => new Uint8Array(new SharedArrayBuffer(3 * W * H))), pas = PAS, zadania = [];
  kadry.forEach((_, k) => { for (let y = 0; y < H; y += pas) zadania.push([k, y, Math.min(H, y + pas)]); });
  const t0 = performance.now();
  await Promise.all(Array.from({ length: Number(args.watki || 6) }, () => new Promise((ok, zle) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { kadry: kadry.map(k => k[1]), piksele, W, H, skala, mapa: !!args.mapa, co: args.co || '', atlas: args.chmury || '', cialo, tablice } });
    w.on('message', () => { const z = zadania.shift(); if (z) w.postMessage(z); else { w.terminate(); ok(); } });
    w.on('error', zle);
  })));
  kadry.forEach(([n], k) => writeFileSync(`${out}/${n}${args.mapa ? '-mapa' : ''}.png`, png(piksele[k], W, H)));
  console.log(`${kadry.map(k => k[0]).join(', ')}: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
} else {
  const { kadry, piksele, W, H, skala, mapa, co, atlas, cialo, tablice } = workerData, C = CIALA[cialo] ?? null;
  const T = await import('./reguly/tslCpu.mjs'), { daneZiemiCpu } = await import('./reguly/dane.mjs'), { regulyZiemi } = await import('../../src/3d/ziemiaLot/regulyZiemi.js');
  const { acesGryCpu, linearDoSrgbCpu } = await import('../../src/3d/tsl/kolorGry.js');
  const { gruntPiksela } = await import('../../src/3d/planetaReguly/zDaleka.js'), zCiala = cialo && !mapa ? await import('./reguly/daneRegolitu.mjs') : null;
  const dane = mapa ? {} : Object.assign(zCiala ? await zCiala.daneRegolituCpu(cialo, tablice) : daneZiemiCpu(), { slonce: T.vec3(0, 1, 0) }), zestaw = mapa ? null : (zCiala ? await zCiala.CIALA[cialo].reguly() : regulyZiemi)(T, dane), R = C?.R ?? 6371, obrazy = mapa ? mapy(cialo) : null;
  const chmury = atlas ? (await import('./reguly/chmuryCpu.mjs')).chmuryCpu(atlas) : null, pogoda = chmury && (await import('../../src/3d/planetaReguly/obloki.js')).obloki(T, chmury);
  parentPort.on('message', ([nr, y0, y1]) => {
    const [lon, lat, wys, odch, kurs, fov, slon, slat] = kadry[nr], c = wektor(lon, lat), cl = Math.hypot(c[0], c[2]), E = [c[2] / cl, 0, -c[0] / cl], N = [-c[1] * c[0] / cl, cl, -c[1] * c[2] / cl];
    const s = wektor(slon, slat), r = R + wys, sk = Math.sin(kurs * D), ck = Math.cos(kurs * D), st = Math.sin(odch * D), ct = Math.cos(odch * D);
    const przod = [0, 1, 2].map(i => (E[i] * sk + N[i] * ck) * st - c[i] * ct), gora = [0, 1, 2].map(i => (E[i] * sk + N[i] * ck) * ct + c[i] * st), prawo = [0, 1, 2].map(i => E[i] * ck - N[i] * sk);
    const tg = Math.tan(fov * D / 2) * 2 / WZOR_H / skala * (WZOR_H / H > 1 && skala === 1 ? WZOR_H / H : 1), kier = [[], [], []], wzrok = [[], [], []], pikseli = [], gdzie = [], oko = [];
    // Kolejność kwadratami: w paczce leżą sąsiedzi, więc gałęzie, których tam nie ma (kopalnia, huta), nie liczą się wcale.
    for (let xb = 0; xb < W; xb += BLOK) for (let y = y0; y < y1; y++) for (let x = xb; x < Math.min(W, xb + BLOK); x++) {
      const a = (x + 0.5 - W / 2) * tg, b = (H / 2 - y - 0.5) * tg, d = [0, 1, 2].map(i => przod[i] + prawo[i] * a + gora[i] * b), l = Math.hypot(...d), p = d.map(v => v / l);
      const cp = r * (c[0] * p[0] + c[1] * p[1] + c[2] * p[2]), delta = cp * cp - r * r + R * R;
      if (delta <= 0) continue;
      const t = -cp - Math.sqrt(delta), q = [0, 1, 2].map(i => (c[i] * r + p[i] * t) / R), kat = -(q[0] * p[0] + q[1] * p[1] + q[2] * p[2]);
      for (let i = 0; i < 3; i++) { kier[i].push(q[i]); wzrok[i].push(p[i]); }
      pikseli.push(t * 1000 * tg / Math.sqrt(Math.max(kat, 0.05))); gdzie.push(y * W + x); oko.push(kat);
    }
    for (let od = 0; od < gdzie.length; od += PACZKA) {
      const ile = Math.min(PACZKA, gdzie.length - od), wez = t => Float32Array.from(t.slice(od, od + ile));
      T.paczka(ile); dane.slonce = T.vec3(...s);
      // Przesunięcie o piksel w płaszczyźnie stycznej: na wschód i na północ (na karcie to pochodne ekranu).
      const dir = new T.V(kier.map(wez)), px = new T.V([wez(pikseli)]), bok = px.div(R * 1000), wsch = T.vec3(dir.z, 0, dir.x.negate()).div(T.max(T.length(dir.xz), 0.01));
      const w = mapa ? zMapy(obrazy, kier, od, ile, pikseli, C) : gruntPiksela(T, zestaw, dir, wsch.mul(bok), T.cross(dir, wsch).mul(bok), px);
      let obl = null;
      if (pogoda) { chmury.slonce = T.vec3(...s); obl = pogoda(dir, new T.V(wzrok.map(wez)), new T.V([wez(oko)]), px, T.dot(dir, chmury.slonce)); }
      const kol = [0, 1, 2].map(k => w.barwa.c[k]), [gE, gN] = w.nachylenie.c, woda = w.woda.c[0], swiatla = mapa ? w.noc : w.noc.c, liczba = (t, i) => typeof t === 'number' ? t : t[i];
      for (let i = 0; i < ile; i++) {
        const q = [kier[0][od + i], kier[1][od + i], kier[2][od + i]], cL = Math.max(1e-4, Math.hypot(q[0], q[2])), Ei = [q[2] / cL, 0, -q[0] / cL], Ni = [-q[1] * q[0] / cL, cL, -q[1] * q[2] / cL];
        // Pochylenie jak na dzisiejszym globie: rzeźba przewyższona 3,2 raza, normalna z mapy × 0,8.
        const a = liczba(gE, i) * -1, b = liczba(gN, i) * -1, n = [0, 1, 2].map(j => q[j] + Ei[j] * a + Ni[j] * b), l = Math.hypot(...n);
        const mu = q[0] * s[0] + q[1] * s[1] + q[2] * s[2], lam = Math.max(0, (n[0] * s[0] + n[1] * s[1] + n[2] * s[2]) / l);
        const m0 = Math.max(mu, 0), am = Math.max(1 / (m0 + Math.exp(m0 * -11) * 0.025) - 1.8, 0), beta = C ? [0, 0, 0] : [0.06, 0.085, 0.12], masa = 0.8 / (oko[od + i] * 0.95 + 0.05);
        for (let k = 0; k < 3; k++) {
          const sun = Math.exp(-beta[k] * 0.8 * 2.15 * am), g = Math.exp(-masa * beta[k]);
          let v = liczba(kol[k], i) * (C?.jasnosc ?? 1.2) * Math.min(lam * (C?.slonce ?? 1), 1.2) * sun * g + [0.8, 0.72, 0.6][k] * 0.6 * sun * Math.min(1, Math.max(0, mu * 4 + 0.2)) * (1 - g);
          const n = [0, 1, 2].map(j => liczba(swiatla[j], i)), jas = 0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2], prog = Math.min(1, Math.max(0, (jas - 0.006) / 0.019)), zm = Math.min(1, Math.max(0, (mu + 0.1) / 0.16));
          v += (n[k] * 0.55 * prog + n[k] * jas * jas * 5) * (1 - zm * zm * (3 - 2 * zm)) * g;
          if (obl) v = v * liczba(obl.cien.c[0], i) * liczba(obl.przez.c[0], i) + liczba(obl.kolor.c[k], i) * 1.05;
          if (co === 'albedo') v = liczba(kol[k], i);
          piksele[nr][3 * gdzie[od + i] + k] = Math.round(255 * linearDoSrgbCpu(co === 'albedo' ? v : acesGryCpu(v)));
        }
      }
    }
    parentPort.postMessage(1);
  });
  parentPort.postMessage(0);
}

function mapy(cialo) {
  const w = CIALA[cialo]?.mapa ?? 8192, wczytaj = n => { const plik = openSync(cialo ? `.tmp/ml/ref/${cialo}-${n}.rgb` : `.tmp/bez-map/ref/${n}.rgb`, 'r'), b = Buffer.alloc(w * w / 2 * 3); readSync(plik, b, 0, b.length, 0); return b; };
  return { barwa: wczytaj('color'), normalna: wczytaj('normal'), noc: wczytaj('night') };
}
function zMapy({ barwa, normalna, noc }, kier, od, ile, pikseli, C) {
  const MW = C?.mapa ?? 8192, MH = MW / 2, teksel = (C?.R ?? 6371) * 1000 * Math.PI / MH;
  const wy = Array.from({ length: 8 }, () => new Float32Array(ile)), lin = v => (v /= 255, v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (let i = 0; i < ile; i++) {
    const x = kier[0][od + i], y = kier[1][od + i], z = kier[2][od + i], u = ((Math.atan2(z, -x) / (2 * Math.PI) + 1) % 1) * MW - 0.5, v = (0.5 - Math.asin(y) / Math.PI) * MH - 0.5;
    const probek = Math.min(6, Math.max(1, Math.round(pikseli[od + i] / teksel))), suma = Array(8).fill(0);
    for (let p = 0; p < probek * probek; p++) {
      const U = u + ((p % probek + 0.5) / probek - 0.5) * pikseli[od + i] / teksel, V = v + ((Math.floor(p / probek) + 0.5) / probek - 0.5) * pikseli[od + i] / teksel, x0 = Math.floor(U), y0 = Math.floor(V), a = U - x0, b = V - y0;
      for (const [dx, dy, w] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) {
        const j = 3 * (Math.min(MH - 1, Math.max(0, y0 + dy)) * MW + (x0 + dx + MW) % MW);
        for (let k = 0; k < 3; k++) { suma[k] += w * lin(barwa[j + k]); suma[5 + k] += w * lin(noc[j + k]); }
        suma[3] += w * (normalna[j] / 127.5 - 1); suma[4] += w * (normalna[j + 1] / 127.5 - 1);
      }
    }
    for (let k = 0; k < 8; k++) wy[k][i] = suma[k] / probek / probek * (k === 3 || k === 4 ? -0.8 : 1);
  }
  const V = c => ({ c });
  return { barwa: V(wy.slice(0, 3)), nachylenie: V(wy.slice(3, 5)), noc: wy.slice(5), woda: V([0]) };
}

function png(rgb, w, h) {
  const surowe = Buffer.alloc(h * (3 * w + 1)); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * 3 * w, 3 * w).copy(surowe, y * (3 * w + 1) + 1);
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const blok = (typ, d) => { const b = Buffer.concat([Buffer.from(typ), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), blok('IHDR', ihdr), blok('IDAT', deflateSync(surowe, { level: 3 })), blok('IEND', Buffer.alloc(0))]);
}
