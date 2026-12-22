// Jeden szkielet liściastego drzewa w obu odległościach. Z bliska widać
// rozwidlenia i mniejsze kępy na końcach gałęzi. W dali zostaje obrys
// sześciu konarów i przewodnika. Środek podstawy pnia jest w (0, 0, 0).
import { BufferGeometry, Float32BufferAttribute } from 'three/webgpu';
import {
  Discard, If, attribute, clamp, dFdx, dFdy, dot, floor, fract, length, min, mix,
  smoothstep, vec2, vec3, vec4
} from 'three/tsl';
import { haloHash12 } from '../haloRingTSL.js';

const { cos, sin, sqrt, PI } = Math;
const OBROT = 2 * PI;

export function geometriaDrzewa(blisko) {
  const p = [], n = [], korona = [], trojkaty = [];
  function punkt(x, y, z, nx, ny, nz, lisc, swiatlo, ton, nasiono) {
    p.push(x, y, z);
    const r = 1 / sqrt(nx * nx + ny * ny + nz * nz);
    n.push(nx * r, ny * r, nz * r);
    korona.push(lisc, swiatlo, ton, nasiono);
  }

  // Pień i konary stykają się wewnątrz drewna. Ostatni pierścień
  // każdego z nich ukrywa się wewnątrz własnej kępy.
  function konar(boki, wezly) {
    for (let k = 0; k < wezly.length; k++) {
      const [x, y, z, r] = wezly[k], start = p.length / 3;
      const od = wezly[Math.max(0, k - 1)], doK = wezly[Math.min(wezly.length - 1, k + 1)];
      for (let i = 0; i < boki; i++) {
        const a = i * OBROT / boki, c = cos(a), s = sin(a);
        const nz = ((od[0] - doK[0]) * c + (od[1] - doK[1]) * s + od[3] - doK[3]) / (doK[2] - od[2]);
        punkt(x + c * r, y + s * r, z, c, s, nz, 0, 0.62 + 0.31 * z, 0, 0);
        if (k === 0) continue;
        const j = start + i, l = start + (i + 1) % boki;
        trojkaty.push(j - boki, l - boki, j, j, l - boki, l);
      }
    }
  }

  // Każda kępa ma własną oś wzrostu, odcień i półcień wewnątrz
  // korony. Normalne liści łagodnie przechodzą w kierunek całej kopuły.
  function kepa(x, y, z, r, h, a, id) {
    const ton = 0.5 + 0.5 * sin(id * 19.23);
    const nasiono = 0.5 + 0.5 * cos(id * 7.42);
    function lisc(u, v, w) {
      const px = x + r * (u + 0.12 * w * cos(a));
      const py = y + r * (v + 0.12 * w * sin(a));
      const pz = z + h * w;
      const ao = 0.45 + 0.56 * pz + 0.15 * w + 0.6 * (px * px + py * py);
      punkt(px, py, pz, u + px * 1.65, v + py * 1.65, w * 0.68 + pz - 0.47,
        1, ao, ton, nasiono);
    }
    const dol = p.length / 3;
    lisc(0, 0, -1);
    const gora = dol + 1;
    lisc(0, 0, 1);
    const boki = blisko ? 5 : 4;
    const start = gora + 1, koniec = blisko ? start + boki : start;
    for (let j = 0; j <= (blisko ? 1 : 0); j++) {
      for (let i = 0; i < boki; i++) {
        const kierunek = a + (i + j * 0.5) * OBROT / boki;
        const faza = 3.19 * i + 17.27 * id + j * 2.34;
        const promien = blisko ? 0.88 + 0.12 * sin(faza) : 1;
        const poziom = (blisko ? j * 0.84 - 0.42 : 0) + 0.14 * cos(faza * 0.46);
        lisc(cos(kierunek) * promien, sin(kierunek) * promien, poziom);
      }
    }
    for (let i = 0; i < boki; i++) {
      const j = (i + 1) % boki;
      trojkaty.push(dol, start + j, start + i, gora, koniec + i, koniec + j);
      if (blisko) trojkaty.push(start + i, start + j, koniec + i, koniec + i, start + j, koniec + j);
    }
  }

  if (blisko) konar(6, [[0, 0, 0, 0.056], [0, 0, 0.09, 0.036], [0, 0, 0.29, 0.026],
    [0.026, -0.02, 0.42, 0.022], [-0.025, 0.02, 0.72, 0.011]]);
  else konar(4, [[0, 0, 0, 0.052], [0, 0, 0.6, 0.022]]);

  kepa(-0.02, 0.017, 0.753, 0.265, 0.247, 0.15, 0);
  for (let i = 0; i < 6; i++) {
    const a = i * OBROT / 6 + 0.14 * sin(i * 23.8), c = cos(a), s = sin(a);
    const z = 0.532 + (i % 2) * 0.11 + 0.054 * sin(i * 8.86);
    const d = 0.235 + 0.021 * cos(i * 5.38);
    kepa(c * d, s * d, z, blisko ? 0.212 : 0.232, 0.216, a, i + 1);
    if (!blisko) continue;
    const boczny = a + 0.29;
    konar(4, [[0, 0, 0.178 + i * 0.021, 0.019],
      [0.16 * cos(boczny), 0.16 * sin(boczny), z * 0.66, 0.014],
      [d * c, d * s, z, 0.007]]);
    kepa(0.33 * cos(boczny), 0.33 * sin(boczny), z - 0.065, 0.149, 0.129, a, i + 7);
    if (i % 2) kepa(0.172 * c, 0.172 * s, z + 0.132, 0.165, 0.167, a, i + 13);
  }
  const geo = new BufferGeometry();
  geo.setIndex(trojkaty);
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(n, 3));
  geo.setAttribute('iKorona', new Float32BufferAttribute(korona, 4));
  return geo;
}

export function wierzcholekDrzewa(g, normalna, a, b) {
  const k = attribute('iKorona', 'vec4');
  // Kąt sadzenia jest stały przy zmianie szczegółowości. Od niego zależy
  // pokrój (od smukłego do rozłożystego) i nachylenie przewodnika.
  const los = fract(vec3(9.73, 1.83, 4.31).mul(a.w)).toVar();
  const rozrost = fract(k.w.mul(6.7).add(los.z)).sub(0.5).mul(k.x).toVar();
  // Smukła topola ma nisko osadzone gałęzie i wąski czubek. U rozłożystych
  // drzew rozwidlenia wypadają wyżej, a czubek zaokrągla się nad konarami.
  // Przesuwamy całe piętra razem z pniem i zachowujemy oba końce osi z.
  const pokroj = smoothstep(0.03, 0.83, los.x).toVar();
  const wzrost = pokroj.mul(0.85).sub(0.26).add(los.y.sub(0.5).mul(0.31));
  const z = g.z.add(g.z.mul(g.z.oneMinus()).mul(wzrost.add(rozrost.mul(0.32))));
  const szer = mix(g.z.mul(-0.41).add(0.91), g.z.mul(0.39).add(0.84), pokroj)
    .add(rozrost.mul(0.18));
  const os = los.yz.sub(0.5).mul(g.z.mul(g.z)).mul(0.19);
  const galaz = g.xy.mul(szer).add(os).toVar();
  const xy = galaz.div(length(galaz).mul(2).max(1));
  const p = vec3(xy, z).mul(b.xyz);
  const dane = vec4(k.xy, k.z.mul(0.65).add(los.x.mul(0.35)), k.w.add(los.z));
  return { p, n: normalna, dane };
}

// `odChodnika` — siła udawanego odblasku od chodnika; miasto, które liczy światło odbite, gasi go do zera.
export function powierzchniaDrzewa(p, normalna, rozmiar, dane, k, N, oko, L, dzien, noc = dzien.oneMinus(), odChodnika = null) {
  const c = dane.yzw.div(255).toVar();
  // Najjaśniejsze żółcienie i limonki z palety w słońcu mają zostać
  // oliwkowe. Ciemna zieleń zachowuje większą część pierwotnego odbicia.
  const rgb = c.mul(c).mul(c.mul(0.26).add(0.74)).toVar();
  const jasnosc = dot(rgb, vec3(0.27, 0.63, 0.1)).toVar();
  const kolor = mix(rgb, vec3(jasnosc), 0.225).div(jasnosc.mul(2.55).add(1)).toVar();
  // Dwie skale rysunku liści w lokalnych metrach. Po zmniejszeniu drzewa
  // do kilkunastu pikseli znikają najpierw prześwity, potem plamki światła.
  // Jak przy mipmapach kartek w drzewaLiscie3D, mniejsza pochodna
  // zachowuje szczegóły nawet na powierzchniach niemal stycznych do oka.
  const slad = min(length(dFdx(p)), length(dFdy(p))).toVar();
  const detal = smoothstep(0.083, 0.34, slad).oneMinus().toVar();
  const komorka = clamp(rozmiar.x.mul(0.034), 0.18, 0.42);
  const q = p.div(komorka).add(k.w.mul(71)).toVar();
  const uv = q.yz.add(q.x.mul(vec2(-0.83, 0.72))).mul(2.46).toVar();
  const drobne = haloHash12(floor(uv)).toVar();
  const plama = haloHash12(floor(q.xy.add(q.z.mul(vec2(0.54, -0.91))).add(drobne.mul(0.53)))).toVar();
  const brzeg = smoothstep(0, 0.57, dot(N, oko)).oneMinus().toVar();
  const otwor = length(fract(uv).sub(0.5)).mul(0.17);
  const prog = brzeg.mul(0.34).add(0.062).add(otwor).mul(k.x).mul(detal);
  If(plama.mul(0.62).add(drobne.mul(0.38)).lessThan(prog), () => { Discard(); });
  const szum = mix(0.5, plama.mul(0.55).add(drobne.mul(0.45)), detal).toVar();
  const cieplo = k.z.mul(0.58).add(szum.mul(0.42));
  const odcien = mix(vec3(0.79, 0.83, 1.03), vec3(1.22, 1.08, 0.88), cieplo);
  const liscie = kolor.mul(odcien).mul(szum.mul(0.66).add(0.67)).toVar();
  const kora = vec3(0.111, 0.069, 0.043).mul(szum.mul(0.56).add(0.72));
  const albedo = mix(kora, liscie, k.x).mul(k.y).toVar();
  // Ciepłe światło przechodzące przez listowie oglądane pod słońce.
  const tyl = smoothstep(0.27, 1, dot(oko, L).negate());
  const cien = clamp(dot(N, L).negate(), 0, 1);
  const rozproszone = normalna.z.mul(0.046).add(0.069).add(tyl.mul(0.25)).add(cien.mul(0.105));
  const przejscie = albedo.mul(vec3(1.12, 1.03, 0.69)).mul(rozproszone).mul(k.x).mul(dzien);
  // Światło odbite od chodnika. Spód konarów i niskie kępy zbierają
  // ciepły odblask, korona od strony nieba nadal pozostaje ciemna.
  const dol = smoothstep(-0.41, 0.66, normalna.z).oneMinus().mul(smoothstep(0.5, 14, p.z).oneMinus());
  const odbicie = vec3(0.018, 0.012, 0.0076).mul(dol).mul(noc).mul(mix(1, 0.54, k.x));
  return { albedo, emisja: przejscie.add(odChodnika ? odbicie.mul(odChodnika) : odbicie) };
}
