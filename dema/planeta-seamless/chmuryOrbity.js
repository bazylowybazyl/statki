// Ten sam model brył co w planeta-zblizenie. Tutaj promień pochodzi z kamery
// lotu, a pokrycie z tego samego pola frontów, przez które później przelatujemy.
// Odległości w tej części grafu są w promieniach planety.
import {
  Break, If, Loop, ceil, clamp, dot, exp, float, int, length, log, max, min, mix, normalize, pow,
  screenSize, smoothstep, sqrt, texture3D, vec3, vec4
} from 'three/tsl';
import {
  CLOUD_JITTER, CLOUD_LIGHT_FAR, CLOUD_STEP_BIAS, CLOUD_VOLUME_STEPS,
  CLOUD_VOLUME_STEPS_MIN, cloudShape
} from '../../src/3d/planetGen/planetGenCloudVolume.tsl.js';
import { gestoscChmur } from './poleChmur.js';
import { lunaChmury, nocChmur, rzezbaMas } from './swiatloMas.js';

const odw = x => float(1).sub(x);
const masaBazowa = s => max(s.sheet, s.d).mul(s.fade);
const typ = pog => vec4(float(0.55).sub(pog.y.mul(0.44)).add(pog.z.mul(0.45)), 0, 0, 0);
const pokrycie = pog => clamp(pog.x.mul(pog.w.mul(0.15).add(0.96)), 0, 1);
export const DOL_ORBITY = 0.0014, GRUBOSC_ORBITY = 0.012;

function model(p) {
  return {
    r0: float(1 + DOL_ORBITY), thick: float(GRUBOSC_ORBITY), noise: p.n, freq: float(23), towers: float(1),
    // Dryf nakłada już kolumna. Nie ma drugiego układu pasów wiatru.
    time: float(0), wxv: null
  };
}

// Przekrój przy podstawie pomijał rozległe kowadła. Całkujemy całą kolumnę
// raz na teksel mapy frontów. W A zostaje miara grubości optycznej z zapasem
// na różnice między litą wieżą a cieńszą ławą. Bez lokalnych zaburzeń.
export function skupiskaOrbity(szum, dir, pog) {
  const P = model({ n: szum });
  const cov = pokrycie(pog).toVar();
  const tau = float(0).toVar();
  const n = 5;
  If(cov.greaterThan(0.02), () => {
    Loop(n, ({ i }) => {
      const h = float(i).add(0.5).div(n);
      const x = dir.mul(P.r0.add(P.thick.mul(h)));
      const s = cloudShape(x, { ...P, storm: pog.w }, cov, typ(pog), { stepH: float(1 / n), sharp: float(2.4) });
      tau.addAssign(masaBazowa(s));
    });
  });
  return odw(exp(tau.mul(-7 / n)));
}

// Przy zoomie pion rozciąga się w geometrii. Wzór szumu ma zawsze tę samą
// skalę i wysokość w kolumnie, również dla promieni cienia.
function kolumna(P, p, x, pog, opcje) {
  const r = length(x).toVar();
  const h = r.sub(p.r0).div(p.grubosc);
  // Identyczny dryf kierunku jak w odczycie mapy. Niezależne przesunięcie
  // szumu rozsuwało widoczną z orbity bryłę i jej rdzeń po kilku minutach.
  const dir = normalize(p.bezDryfu(x.div(r))).toVar();
  const q = dir.mul(P.r0.add(h.mul(P.thick)));
  const s = cloudShape(q, { ...P, storm: pog.w }, pokrycie(pog), typ(pog), opcje);
  // Nawet w zwartym kowadle lokalna kopuła zanika przed końcem
  // powłoki. Oświetlenie i cienie widzą ten sam przekrój.
  If(h.greaterThan(0.44).and(s.d.greaterThan(0)), () => {
    const wierzch = texture3D(p.n, dir.mul(36), float(0)).rgb.toVar();
    const k = smoothstep(0.31, 0.72, dot(wierzch, vec3(0.58, 0.3, 0.12)));
    const szczyt = k.mul(0.32).add(0.68).toVar();
    s.fade.mulAssign(odw(smoothstep(szczyt.sub(0.24), szczyt, h)));
    s.topUp.assign(min(s.topUp, max(0, szczyt.sub(h))));
  });
  return s;
}

// Trzy przedziały wysokości zamiast jednego rzutu z góry. Każdy zachowuje
// własną grubość optyczną, żeby zmiana kierunku światła i paralaksa działały
// również podczas szybkiego przelotu. Wypiek tylko przy tworzeniu planety.
export function pietraOrbity(p, dir, pog) {
  const P = model(p);
  const suma = vec3(0).toVar();
  If(pokrycie(pog).greaterThan(0.02), () => {
    const n = 12;
    Loop(n, ({ i }) => {
      const h = float(i).add(0.5).div(n).toVar();
      const x = dir.mul(P.r0.add(P.thick.mul(h))).toVar();
      const s = kolumna(P, p, x, pog, { stepH: float(1 / n), sharp: float(1.48),
        detail: { w: vec3(0.82, 0, 0), fine: float(83) } });
      const masa = gestoscChmur(p, x, masaBazowa(s), 'orbita-wypiek', s.hN);
      const w = clamp(float(1).sub(h.mul(3).sub(vec3(0.5, 1.5, 2.5)).abs()), 0, 1);
      suma.addAssign(w.mul(masa.mul(10.2 / n)));
    });
  });
  return odw(exp(suma.negate()));
}

// Trzy wysokości w powłoce, każdy punkt na promieniu ku słońcu. Na skraju
// dnia uwzględniamy krzywiznę planety zamiast dzielić przez niski kąt słońca.
export function cienOrbity(p, start, pogoda) {
  const P = model(p);
  const o = start.div(p.R).toVar();
  const b = dot(o, p.slonce).toVar();
  const c = dot(o, o);
  const tau = float(0).toVar();
  const liczba = mix(3, 2, p.lekko).toVar();
  Loop(int(liczba), ({ i }) => {
    const r = p.r0.add(p.grubosc.mul(float(i).add(0.45).div(liczba)));
    const d = sqrt(max(0, b.pow2().add(r.pow2()).sub(c))).sub(b);
    const x = o.add(p.slonce.mul(d)).toVar();
    const pog = pogoda(p, normalize(x), true);
    const s = kolumna(P, p, x, pog, { stepH: float(1).div(liczba) });
    tau.addAssign(gestoscChmur(p, x, masaBazowa(s), 'orbita-grunt', s.hN));
  });
  return odw(exp(tau.mul(-5.55).div(liczba)));
}

// Dwie próbki blisko wierzchu modelują kształt kłębu. Kolejne sięgają do
// stropu i wychwytują cień wysokiego sąsiada na niższej warstwie.
function cienWierzchu(P, x, podniesienie, sun, mu, detal, p, pogoda) {
  const zageszczenie = (q, opcje) => {
    const lokalna = pogoda(p, normalize(q), true);
    const s = kolumna(P, p, q, lokalna, opcje);
    return gestoscChmur(p, q, masaBazowa(s), 'orbita-slonce', s.hN);
  };
  const szczyt = x.add(normalize(x).mul(podniesienie.mul(p.grubosc))).toVar();
  const tau = float(0).toVar();
  // Bliski cień w dwóch kolejnych przedziałach. Dalej pole bez
  // drobnych kłębów obejmuje pozostałą część drogi do stropu.
  const blisko = 0.08;
  Loop(2, ({ i }) => {
    const q = szczyt.add(sun.mul(p.grubosc.mul(float(i).add(0.5).mul(blisko)))).toVar();
    tau.addAssign(zageszczenie(q, detal).mul(blisko));
  });
  const liczba = mix(CLOUD_LIGHT_FAR, 2, p.lekko).toVar();
  const h = length(szczyt).sub(p.r0).div(p.grubosc);
  const krok = max(0, odw(h).div(max(mu, 0.12)).sub(2 * blisko)).div(liczba).toVar();
  Loop(int(liczba), ({ i }) => {
    const q = szczyt.add(sun.mul(p.grubosc.mul(krok.mul(float(i).add(0.5)).add(2 * blisko)))).toVar();
    tau.addAssign(zageszczenie(q, { puffs: false }).mul(krok));
  });
  return tau.mul(11.6);
}

export function brylaOrbity(p, oKm, ray, bKm, dystans, pogoda) {
  const P = model(p);
  const o = oKm.div(p.R).toVar(), b = bKm.div(p.R).toVar();
  const r1 = p.r0.add(p.grubosc);
  const delta = b.pow2().sub(dot(o, o)).toVar();
  const d = delta.add(r1.pow2()), db = delta.add(p.r0.pow2());
  const blisko = sqrt(max(0, d)).toVar();
  const start = b.negate().sub(blisko).toVar();
  const koniec = b.negate().add(db.greaterThan(0).select(sqrt(max(0, db)).negate(), blisko));
  const odcinek = min(koniec, dystans.div(p.R)).sub(start).toVar();
  const kolor = vec3(0).toVar(), przez = float(1).toVar();
  If(d.greaterThan(0).and(start.greaterThan(0)).and(odcinek.greaterThan(0)), () => {
    const skos = odw(clamp(blisko.div(r1), 0, 1)).pow2().toVar();
    const piksel = start.div(p.wysokoscPx ?? screenSize.y).mul(skos.mul(2.4).add(1.46)).toVar();
    // Najdrobniejszy Worley ma 24 komórki na okres. Tłumimy erozję
    // i połysk wierzchu, zanim pojedyncza komórka stanie się punktem.
    const w = vec3(odw(smoothstep(0.0012, 0.004, piksel)),
      odw(smoothstep(0.00006, 0.00024, piksel)), odw(smoothstep(0.000015, 0.00006, piksel))).toVar();
    const detalSkory = odw(smoothstep(0.00007, 0.00032, piksel)).toVar();
    const detal = {
      lodW: odw(smoothstep(0.004, 0.012, piksel)).toVar(),
      sharp: mix(2.4, 1, smoothstep(0.0001, 0.0006, piksel)).toVar(),
      detail: { w, fine: float(83) }
    };
    const kroki = mix(CLOUD_VOLUME_STEPS_MIN, CLOUD_VOLUME_STEPS,
      smoothstep(1, 4, odcinek.div(p.grubosc))).add(w.x.mul(9)).mul(mix(1, 0.55, p.lekko)).toVar();
    // Faza zależy od miejsca wejścia w powłokę. Przy zmianie kąta
    // ostatni odcinek narasta od zera, pozostałe nie zmieniają się skokowo.
    const poczatek = o.add(ray.mul(start)).toVar();
    const los = texture3D(p.n, p.bezDryfu(normalize(poczatek)).mul(134), float(0)).g;
    const jit = mix(0.5, los, smoothstep(0.012, 0.20, skos).mul(CLOUD_JITTER)).toVar();
    const faza = float(0.96).add(pow(max(0, dot(ray, p.slonce)), 7).mul(0.54)).toVar();
    const powierzchnia = vec3(0).toVar(), bezposrednie = vec3(0).toVar();
    const brzeg = smoothstep(0.26, 0.90, skos).mul(0.69).toVar();
    Loop(int(ceil(kroki)), ({ i }) => {
      const czesc = min(1, kroki.sub(float(i))).toVar();
      const u = float(i).add(jit.mul(czesc)).div(kroki).toVar();
      const podstawa = max(0, odw(u)).toVar();
      const t = odcinek.mul(db.greaterThan(0).select(odw(pow(podstawa, CLOUD_STEP_BIAS)), u)).toVar();
      const dt = odcinek.mul(czesc).div(kroki).mul(db.greaterThan(0)
        .select(pow(podstawa, CLOUD_STEP_BIAS - 1).mul(CLOUD_STEP_BIAS), 1)).toVar();
      const x = poczatek.add(ray.mul(t)).toVar(), pion = normalize(x).toVar();
      const pog = pogoda(p, pion, true);
      const cov = pokrycie(pog).toVar();
      const probka = () => {
        const stepH = dt.mul(dot(ray, pion).abs()).div(p.grubosc);
        const s = kolumna(P, p, x, pog, { ...detal, stepH });
        const erozja = odw(mix(0.48, s.fineS.g.mul(0.62).add(s.fineS.b.mul(0.38)), detalSkory)).mul(w.x).mul(0.55);
        const baza = max(s.sheet, max(0, s.d.sub(erozja)).div(odw(erozja))).mul(s.fade);
        const masa = gestoscChmur(p, x, baza, 'orbita-widok', s.hN).toVar();
        If(masa.greaterThan(0.004), () => {
          const mu = dot(pion, p.slonce).toVar();
          const tr = exp(masa.mul(dt).div(p.grubosc).mul(-10.2)).toVar();
          // Pojedyncza próbka na cienkim strzępie nie powinna decydować
          // o świetle całej kolumny. Środek optyczny ważymy od strony oka.
          const wklad = przez.mul(odw(tr)).toVar();
          powierzchnia.addAssign(vec3(t, s.topUp, 1).mul(wklad.mul(przez)));
          const glebiej = log(max(0.025, przez.mul(sqrt(tr)))).mul(-0.55);
          const tau = glebiej.mul(pog.z.mul(0.35).add(1)).toVar();
          const osw = exp(tau.negate()).mul(0.74).add(exp(tau.mul(-0.14)).mul(0.26));
          const slonce = mix(vec3(1.09, 0.39, 0.13), vec3(0.96, 0.94, 0.93), smoothstep(-0.03, 0.33, mu));
          const dzien = smoothstep(-0.125, 0.14, mu);
          const niebo = vec3(0.15, 0.21, 0.32).mul(s.hN.mul(0.78).add(0.22))
            .mul(odw(pog.z.mul(0.46))).mul(dzien.mul(0.96).add(0.04));
          const swiatlo = slonce.mul(dzien).mul(faza).mul(osw).mul(clamp(s.det.mul(3.2).mul(detalSkory).add(1), 0.65, 1.24));
          bezposrednie.addAssign(swiatlo.mul(wklad));
          kolor.addAssign(mix(niebo, vec3(0.22, 0.50, 0.96).mul(dzien), brzeg).mul(wklad));
          przez.mulAssign(tr);
        });
      };
      // Zmiana może dodać masę również w luce na mapie pokrycia.
      if (p.zmiana && !p.zmiana.obejmuje) probka();
      else If(cov.greaterThan(0.02), probka);
      If(przez.lessThan(0.01), () => { Break(); });
    });
    If(powierzchnia.z.greaterThan(0.0001), () => {
      const srodek = powierzchnia.xy.div(powierzchnia.z).toVar();
      const x = poczatek.add(ray.mul(srodek.x)).toVar();
      const pion = normalize(x).toVar(), mu = dot(pion, p.slonce).toVar();
      If(mu.greaterThan(-0.16), () => {
        const tau = cienWierzchu(P, x, srodek.y, p.slonce, mu, detal, p, pogoda)
          .mul(pogoda(p, pion, true).z.mul(0.35).add(1)).toVar();
        const osw = exp(tau.negate()).mul(0.74).add(exp(tau.mul(-0.14)).mul(0.26));
        kolor.addAssign(bezposrednie.mul(odw(brzeg)).mul(osw));
      });
      const rzezba = rzezbaMas(p, pion, piksel.mul(p.R)), luna = lunaChmury(p, pion, nocChmur(mu), 0.35);
      if (rzezba) kolor.mulAssign(rzezba);
      if (luna) kolor.addAssign(luna.mul(odw(przez)));
    });
  });
  return vec4(kolor, przez).toVar();
}
