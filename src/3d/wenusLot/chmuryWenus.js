// Wierzch pokrywy Wenus. Glob, ekran M i marsz przez chmury czytają tę samą barwę liniową.
// Jasność wyznacza też wysokość i ewentualne luki (profilWenus.js). Wiatr obraca całą pokrywę,
// więc pasma wystarczy policzyć na karcie raz. Kłęby poniżej 9 km daje w locie oslonaTSL.js.
import { LinearMipmapLinearFilter, RepeatWrapping, StorageTexture } from 'three/webgpu';
import {
  Fn, clamp, cos, dot, exp, float, fract, hash, instanceIndex, mix, sin, smoothstep, sqrt, textureStore,
  uint, uvec2, vec2, vec3, vec4
} from 'three/tsl';

const W = 4096, H = W / 2, TAU = 2 * Math.PI, RAD = Math.PI / 180;
const warianty = [];

// Pasma zamykają się na południku 180° na każdej skali. nx, ny to liczby komórek na obwód i od bieguna
// do bieguna. Po interpolacji sześciennej odchylenie wynosi 26 / (35 √12), poniżej sprowadzone do 1.
function szum(uv, nx, ny, ziarno) {
  const q = vec2(fract(uv.x), uv.y.add(1)).mul(vec2(nx, ny)).toVar();
  const i = uvec2(q).toVar(), t = smoothstep(0, 1, fract(q)).toVar();
  const j = i.x.add(uint(1)).mod(uint(nx)).toVar(), rzad = i.y.mul(uint(1024)).add(uint(ziarno * 2097152)).toVar();
  const wiersz = r => mix(hash(r.add(i.x)), hash(r.add(j)), t.x);
  return mix(wiersz(rzad), wiersz(rzad.add(uint(1024))), t.y).sub(0.5).mul(4.66).toVar();
}

function pokrywa(uv, luki) {
  // Szerokość od −π/2 do π/2 (v = 0 na południu). Wiatr rozciąga chmury wzdłuż równoleżników.
  // Fala w kształcie Y ma ciemne ramiona, jasne brzegi i wspólny pas w pobliżu równika.
  const lat = uv.y.sub(0.5).mul(Math.PI).toVar(), b = lat.abs().toVar(), lon = uv.x.sub(0.5).mul(TAU).toVar();
  const wiatr = szum(uv, 7, 9, 1), fala = szum(uv, 15, 17, 2);
  const szer = lat.add(wiatr.mul(0.037)).add(fala.mul(0.017)).toVar();
  const faza = lon.add(sqrt(szer.mul(szer).add(0.006)).mul(1.95)).add(wiatr.mul(0.11)).toVar();
  const ramiona = exp(cos(faza.sub(0.4)).sub(1).mul(8)).sub(exp(cos(faza).sub(1).mul(15)).mul(1.6));
  const pas = exp(szer.mul(szer).mul(-43)).mul(smoothstep(-0.4, 0.6, sin(lon)));
  const litera = ramiona.sub(pas).mul(smoothstep(42 * RAD, 68 * RAD, b).oneMinus()).toVar();

  // Każda mniejsza skala płynie z większą. Na równiku drobne komórki konwekcji przełamują kierunek wiatru.
  const skret = b.mul(sqrt(b)).mul(0.092).add(wiatr.mul(0.014)).add(fala.mul(0.007));
  const prad = vec2(uv.x.add(skret), szer.div(Math.PI).add(0.5)).toVar();
  const front = szum(prad, 12, 24, 3), wstegi = szum(prad, 26, 47, 4);
  const duze = wiatr.mul(0.46).add(front.mul(0.52)).add(fala.mul(0.32)).add(wstegi.mul(0.38)).add(litera.mul(1.34)).toVar();
  const wir = szum(prad, 103, 83, 9);
  const p = prad.add(duze.mul(vec2(0.008, 0.0044))).add(wir.mul(vec2(-0.0018, 0.0014))).toVar();
  const a = szum(p, 26, 91, 5), q = p.add(a.mul(vec2(0.0016, -0.0011))).toVar();
  const smugi = a.mul(0.62).add(szum(q, 89, 217, 6).mul(0.42)).add(szum(q, 331, 541, 7).mul(0.27));
  const komorki = szum(q, 581, 317, 8).mul(exp(lat.mul(lat).mul(-3.3)));
  const masa = duze.mul(0.62).add(smugi.mul(0.4)).add(komorki.mul(0.16)).toVar();
  const czapa = smoothstep(72 * RAD, 82 * RAD, b).toVar(), zanik = smoothstep(76 * RAD, 89 * RAD, b).oneMinus();

  if (luki) {
    // Pokrywa rzadsza przy równiku. Od 0,13 do 0,34 marsz stopniowo wypełnia kolumnę kroplami.
    const gestosc = masa.mul(1.13).add(wstegi.mul(0.38)).add(front.mul(0.19)).mul(zanik);
    const krycie = smoothstep(-1.08, 3.2, gestosc).mul(0.85).add(0.04).mul(mix(0.7, 1, smoothstep(0, 25 * RAD, b)));
    const odcien = mix(vec3(1, 0.6, 0.21), vec3(1, 0.73, 0.37), smoothstep(-1.6, 1.8, masa.mul(zanik)));
    return odcien.mul(krycie);
  }

  // Pełna pokrywa. Kremowa czapa ma ciemniejszy kołnierz przy 66°. Na samym biegunie wszystkie długości
  // prowadzą do jednego punktu. Paleta i zakres jasności zachowują barwy wierzchu z wenus-lot.py.
  const od = b.sub(66 * RAD).div(6 * RAD).toVar(), kolnierz = exp(od.mul(od).negate());
  const jasnosc = float(0.4).div(exp(masa.mul(zanik).mul(-1.55)).add(1)).add(0.54).add(czapa.mul(0.05)).sub(kolnierz.mul(0.055)).toVar();
  const odcien = mix(vec3(1, 0.71, 0.385), vec3(1, 0.835, 0.55), clamp(jasnosc.sub(0.52).div(0.26), 0, 1)).toVar();
  return clamp(odcien.mul(jasnosc.div(dot(odcien, vec3(0.299, 0.587, 0.114)))), 0, 1);
}

function wypiek(luki) {
  const tekstura = new StorageTexture(W, H);
  tekstura.name = luki ? 'Wenus — chmury z przerwami' : 'Wenus — pełna pokrywa';
  tekstura.wrapS = RepeatWrapping;
  tekstura.minFilter = LinearMipmapLinearFilter;
  tekstura.generateMipmaps = true;
  tekstura.mipmapsAutoUpdate = false;
  const jadro = Fn(() => {
    const id = uvec2(instanceIndex.mod(uint(W)), instanceIndex.div(uint(W))).toVar();
    const uv = vec2(id).add(0.5).div(vec2(W, H)).toVar();
    textureStore(tekstura, id, vec4(pokrywa(uv, luki), 1));
  })().compute(W * H, [256]).setName('chmuryWenus');

  const gotowe = new WeakSet();
  return { tekstura, warm(renderer) {
    if (gotowe.has(renderer)) return;
    renderer.compute(jadro);
    // Mipy też w rozgrzewce. W trybie automatycznym three tworzy je dopiero przy pierwszym odczycie.
    renderer.backend.generateMipmaps(tekstura);
    gotowe.add(renderer);
  } };
}

/** Jeden wypiek na wybrany w F2 wariant pokrywy. warm(renderer) woła rozgrzewka globu. */
export function chmuryWenus(luki = false) {
  return warianty[luki ? 1 : 0] ??= wypiek(luki);
}
