// Wartość szumu uśredniona w czterech skalach. Ten sam filtr dla promienia
// widoku i cienia. Wszystkie skale mieszczą się w jednym odczycie 3D.
import { Data3DTexture, LinearFilter, RepeatWrapping } from 'three/webgpu';
import { If, float, mix, smoothstep, texture3D } from 'three/tsl';

// Dwa sploty prostokątne tworzą filtr trójkątny. Koszt stały na woksel,
// okresowe brzegi jak w źródłowej teksturze kłębów.
function wygladz(a, b, n, r) {
  const N = a.length;
  function filtr(z, doPola, krok) {
    for (let blok = 0; blok < N; blok += krok * n) {
      for (let linia = blok; linia < blok + krok; linia++) {
        let suma = 0;
        for (let j = -r; j <= r; j++) suma += z[linia + (j + n) % n * krok];
        for (let j = 0; j < n; j++) {
          doPola[linia + j * krok] = suma / (2 * r + 1);
          suma += z[linia + (j + r + 1) % n * krok] - z[linia + (j - r + n) % n * krok];
        }
      }
    }
  }
  for (const krok of [1, n, n * n]) {
    filtr(a, b, krok);
    filtr(b, a, krok);
  }
}

export function usrednijSzum(dane, n) {
  const N = n ** 3, wynik = new Uint8Array(N * 4);
  const a = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = dane[i * 4];
  for (const [kanal, r] of [1, 3, 7, 14].entries()) {
    wygladz(a, b, n, r);
    for (let i = 0; i < N; i++) wynik[4 * i + kanal] = Math.round(a[i]);
  }
  return wynik;
}

function tekstura(dane, n, nazwa) {
  const t = new Data3DTexture(dane, n, n, n);
  t.name = nazwa;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

let wspolna, przeplyw;
export function skaleKlebow(szum) {
  const { data, width: n } = szum.image;
  return wspolna ??= tekstura(usrednijSzum(data, n), n, 'Planeta 21 — średnie kłębów');
}

// RGB przesuwa skupiska w trzech osiach, A zmienia lokalne pokrycie.
// Cztery niezależne, łagodne pola w jednym odczycie. Zapas amplitudy
// utrzymuje odchylenie po filtracji na poziomie ok. 0,15 w każdym kanale.
export function polePrzeplywu() {
  if (przeplyw) return przeplyw;
  const n = 64, N = n ** 3, dane = new Uint8Array(N * 4);
  const a = new Float32Array(N), b = new Float32Array(N);
  let seed = 0x20b1a3;
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < N; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      a[i] = seed / 4294967296 - 0.5;
    }
    wygladz(a, b, n, 2);
    for (let i = 0; i < N; i++) dane[4 * i + k] = Math.round(Math.max(0, Math.min(255, 127.5 + 2640 * a[i])));
  }
  przeplyw = tekstura(dane, n, 'Planeta 21 — przepływ kłębów');
  return przeplyw;
}

// Szerokość piksela na sferze w km. Powiększenie filtra usuwa tylko
// szczegół. Wartość oczekiwana pozostaje również poniżej jednego piksela.
export function srednia(p, q, r, piksel) {
  // Przy ziemi i na bardzo dalekiej orbicie wagi filtra są dokładnie
  // zerowe. Nie pobieraj czterech kanałów dla każdej próbki cienia.
  const wynik = float(0).toVar();
  wynik.assign(r); // pozostałe kanały szumu są czytane także po gałęzi
  If(piksel.greaterThanEqual(3.6), () => {
    wynik.assign(0.5125);
  }).ElseIf(piksel.greaterThan(0.018), () => {
    const t = texture3D(p.skale, q, float(0)).toVar();
    const a = mix(r, t.r, smoothstep(0.018, 0.135, piksel));
    const b = mix(a, t.g, smoothstep(0.09, 0.40, piksel));
    const c = mix(b, t.b, smoothstep(0.30, 0.92, piksel));
    const d = mix(c, t.a, smoothstep(0.72, 1.96, piksel));
    wynik.assign(mix(d, 0.5125, smoothstep(1.7, 3.6, piksel)));
  });
  return wynik;
}
