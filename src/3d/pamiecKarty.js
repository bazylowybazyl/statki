// src/3d/pamiecKarty.js — pamięć, którą przeglądarka trzyma za plecami gry (2026-12-25, docs/nowa-gra/PAMIEC-karty-2026-12-25.md).
//
// Dwie rzeczy, których nie widać ani w teksturach, ani w buforach gry, a leżą w RAM-ie:
//
// 1. MODUŁY SHADERÓW. three r183 trzyma `GPUShaderModule` każdego programu do końca gry, a za modułem stoi w procesie karty
//    rozebrany kod WGSL: ok. 60 bajtów na znak, przy ~800 modułach 1,5 GB. Po zbudowaniu pipeline'u nikt go już nie potrzebuje.
// 2. PAMIĘĆ WSPÓLNA DO WYSYŁKI. Każda wysyłka większa od bufora poleceń dostaje od Chrome kawałek pamięci wspólnej strony i procesu
//    karty. Kawałek wraca do puli, ale nigdy do systemu, więc zostaje tyle, ile kiedykolwiek było w drodze naraz: 1,0–2,6 GB.
//    Małe porcje biorą te same kawałki po kolei.
//
// AGENT: nowa duża wysyłka nie potrzebuje niczego od siebie: porcje robią łaty na `GPUQueue` i `GPUDevice`. Seria wysyłek w jednym
// zadaniu (kilkaset MB bez przerwy) musi za to sama czekać na kartę: wzór `MapyPlanet._pilnuj`.

/** Liczniki dla narzędzi pomiaru. */
export const stanPamieciKarty = { moduly: 0, modulyPonownie: 0, bufory: 0, buforyMB: 0, zeraMB: 0, tekstury: 0, obrazy: 0 };

/**
 * three pyta o moduł tylko przy budowie pipeline'u, więc dostaje go z kodu dopiero wtedy, a trzyma słabo. Kod i tak zostaje na stronie
 * (klucz programu w `Pipelines`). Kolejny pipeline z tego samego programu bierze moduł, jeśli jeszcze żyje, a jeśli nie — buduje go drugi raz.
 */
export function lekkieModulyShaderow(backend) {
  if (!backend || typeof backend.createProgram !== 'function' || backend.__lekkieModuly) return;
  backend.__lekkieModuly = true;
  backend.createProgram = function (program) {
    const device = this.device, label = program.stage + (program.name !== '' ? `_${program.name}` : '');
    let slaby = null;
    this.get(program).module = {
      get module() {
        let m = slaby?.deref();
        if (!m) {
          stanPamieciKarty[slaby ? 'modulyPonownie' : 'moduly']++;
          m = device.createShaderModule({ code: program.code, label });
          slaby = new WeakRef(m);
        }
        return m;
      },
      entryPoint: 'main'
    };
  };
}

/**
 * Największa porcja [bajty]. AGENT: nie zmniejszać do 1 MB, choć pusta strona zostawia wtedy mniej pamięci wspólnej. Tak małe zapisy jadą w buforze
 * poleceń (16 MB), a na ekranie ładowania karta buduje shadery i go nie opróżnia: strona stała w `writeBuffer` i `writeTexture` 9 s zamiast 0,3 s.
 */
export const PORCJA = 4 << 20;

const wysokoscBloku = (format) => (/^(bc|etc2|eac)/.test(format) ? 4 : Number(/^astc-\d+x(\d+)/.exec(format)?.[1] ?? 1));
const os = (p, k, i, brak) => (p == null ? brak : p[k] ?? p[i] ?? brak);

/** Ile wierszy po `bajty` mieści się w porcji (co najmniej jeden). */
const wierszyNaraz = (bajty, porcja) => Math.max(1, Math.floor(porcja / bajty));

/** Czy kawałek bufora to same zera. Nowy bufor karty jest wyzerowany (WebGPU), więc takiej porcji się nie wysyła: puste pule efektów to setki MB. */
function zera(ab, od, ile) {
  const a = new Uint32Array(ab, od, ile >> 2);
  for (let i = 0; i < a.length; i++) if (a[i] !== 0) return false;
  return (ile & 3) === 0;
}

const klasyRealmu = () => ({
  GPUQueue: typeof GPUQueue === 'undefined' ? null : GPUQueue, GPUDevice: typeof GPUDevice === 'undefined' ? null : GPUDevice,
  ImageBitmap: typeof ImageBitmap === 'undefined' ? null : ImageBitmap
});
const zrobione = new WeakSet();
/**
 * Duże wysyłki w porcjach. Woła się PRZED `zainstalujZbieranieZgloszen`: zbieracz owija wtedy całą wysyłkę i raz sprawdza konflikt.
 * `g` — klasy realmu (testy podają atrapę).
 */
export function wysylkaPorcjami(g = klasyRealmu()) {
  const Q = g.GPUQueue?.prototype, D = g.GPUDevice?.prototype;
  if (!Q || !D || zrobione.has(Q)) return;
  zrobione.add(Q);
  const { writeBuffer, writeTexture, copyExternalImageToTexture } = Q, { createBuffer } = D;

  // three zakłada bufor zmapowany od urodzenia i wpisuje w niego całą tablicę. Duży dostaje zwykłą tablicę strony, a `unmap` wysyła ją w porcjach.
  D.createBuffer = function (opis) {
    if (!opis.mappedAtCreation || opis.size <= PORCJA) return createBuffer.call(this, opis);
    stanPamieciKarty.bufory++;
    const bufor = createBuffer.call(this, { ...opis, usage: opis.usage | 8 /* COPY_DST */, mappedAtCreation: false }), kolejka = this.queue, zakresy = [];
    bufor.getMappedRange = (od = 0, ile = opis.size - od) => { const ab = new ArrayBuffer(ile); zakresy.push([od, ab]); return ab; };
    bufor.unmap = () => {
      delete bufor.getMappedRange; delete bufor.unmap;
      for (const [od, ab] of zakresy) {
        for (let i = 0; i < ab.byteLength; i += PORCJA) {
          const ile = Math.min(PORCJA, ab.byteLength - i);
          stanPamieciKarty.buforyMB += ile / 1e6;
          if (zera(ab, i, ile)) stanPamieciKarty.zeraMB += ile / 1e6; else writeBuffer.call(kolejka, bufor, od + i, ab, i, ile);
        }
        ab.transfer?.(0);      // jak po prawdziwym `unmap`: tablica pusta, pamięć oddana od razu
      }
    };
    return bufor;
  };

  Q.writeTexture = function (cel, dane, uklad, rozmiar) {
    const w = os(rozmiar, 'width', 0, 1), h = os(rozmiar, 'height', 1, 1), d = os(rozmiar, 'depthOrArrayLayers', 2, 1);
    const blok = wysokoscBloku(cel.texture.format), wiersz = uklad.bytesPerRow, rzedy = Math.ceil(h / blok);
    if (!wiersz || wiersz * rzedy * d <= PORCJA) return writeTexture.call(this, cel, dane, uklad, rozmiar);
    stanPamieciKarty.tekstury++;
    const warstwa = wiersz * (uklad.rowsPerImage ?? rzedy), naraz = wierszyNaraz(wiersz, PORCJA);
    const x = os(cel.origin, 'x', 0, 0), y = os(cel.origin, 'y', 1, 0), z = os(cel.origin, 'z', 2, 0);
    for (let k = 0; k < d; k++) {
      for (let r = 0; r < rzedy; r += naraz) {
        writeTexture.call(this, { ...cel, texture: cel.texture, origin: { x, y: y + r * blok, z: z + k } }, dane,
          { offset: (uklad.offset ?? 0) + k * warstwa + r * wiersz, bytesPerRow: wiersz }, { width: w, height: Math.min(naraz * blok, h - r * blok), depthOrArrayLayers: 1 });
      }
    }
  };

  // Tylko gotowy obraz: kanwa i film robiłyby migawkę przy każdym pasie.
  Q.copyExternalImageToTexture = function (skad, cel, rozmiar) {
    const w = os(rozmiar, 'width', 0, 1), h = os(rozmiar, 'height', 1, 1);
    if (!g.ImageBitmap || !(skad.source instanceof g.ImageBitmap) || w * h * 4 <= PORCJA) return copyExternalImageToTexture.call(this, skad, cel, rozmiar);
    stanPamieciKarty.obrazy++;
    const naraz = wierszyNaraz(w * 4, PORCJA), sx = os(skad.origin, 'x', 0, 0), sy = os(skad.origin, 'y', 1, 0);
    const x = os(cel.origin, 'x', 0, 0), y = os(cel.origin, 'y', 1, 0), z = os(cel.origin, 'z', 2, 0);
    for (let r = 0; r < h; r += naraz) {
      const n = Math.min(naraz, h - r);
      copyExternalImageToTexture.call(this, { ...skad, source: skad.source, origin: { x: sx, y: sy + r } },
        { ...cel, texture: cel.texture, origin: { x, y: y + (skad.flipY ? h - r - n : r), z } }, { width: w, height: n, depthOrArrayLayers: 1 });
    }
  };
}
