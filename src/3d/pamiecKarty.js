// src/3d/pamiecKarty.js — pamięć, którą przeglądarka trzyma za plecami gry (2026-12-25, docs/nowa-gra/PAMIEC-karty-2026-12-25.md).
//
// Dwie rzeczy, których nie widać ani w teksturach, ani w buforach gry, a leżą w RAM-ie:
//
// 1. MODUŁY SHADERÓW. three r183 trzyma `GPUShaderModule` każdego programu do końca gry, a za modułem stoi w procesie karty
//    rozebrany kod WGSL: ok. 60 bajtów na znak, przy ~800 modułach 1,5 GB. Po zbudowaniu pipeline'u nikt go już nie potrzebuje.
// 2. PAMIĘĆ WSPÓLNA DO WYSYŁKI. Każda duża wysyłka dostaje od Chrome kawałek pamięci wspólnej strony i procesu karty. Kawałek wraca do puli,
//    ale nigdy do systemu, więc zostaje tyle, ile kiedykolwiek było w drodze naraz: 1,0–2,6 GB. Pasy obrazu biorą te same kawałki po kolei.
//
// AGENT: seria wysyłek w jednym zadaniu (kilkaset MB bez przerwy) musi sama czekać na kartę: wzór `MapyPlanet._pilnuj`. Buforów i tekstur z danych
// NIE dzielić na `writeBuffer` / `writeTexture`: na ekranie ładowania karta buduje shadery i nie odbiera, więc strona stała w nich 9 s
// (porcje 1 i 4 MB tak samo). Bufor zmapowany od urodzenia, jak robi three, nie czeka.

/** Liczniki dla narzędzi pomiaru. */
export const stanPamieciKarty = { moduly: 0, modulyPonownie: 0, obrazy: 0 };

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

/** Największy pas obrazu [bajty]. Pas kosztuje kartę 2,5 ms bez względu na wielkość, więc mniejsze tylko by ją zajmowały. */
export const PORCJA = 4 << 20;
const os = (p, k, i, brak) => (p == null ? brak : p[k] ?? p[i] ?? brak);

const klasyRealmu = () => ({
  GPUQueue: typeof GPUQueue === 'undefined' ? null : GPUQueue,
  ImageBitmap: typeof ImageBitmap === 'undefined' ? null : ImageBitmap
});
const zrobione = new WeakSet();
/**
 * Duże obrazy pasami. Woła się PRZED `zainstalujZbieranieZgloszen`: zbieracz owija wtedy całą wysyłkę i raz sprawdza konflikt.
 * `g` — klasy realmu (testy podają atrapę).
 */
export function obrazyPasami(g = klasyRealmu()) {
  const Q = g.GPUQueue?.prototype;
  if (!Q || zrobione.has(Q)) return;
  zrobione.add(Q);
  const { copyExternalImageToTexture } = Q;
  // Tylko gotowy obraz: kanwa i film robiłyby migawkę przy każdym pasie.
  Q.copyExternalImageToTexture = function (skad, cel, rozmiar) {
    const w = os(rozmiar, 'width', 0, 1), h = os(rozmiar, 'height', 1, 1);
    if (!g.ImageBitmap || !(skad.source instanceof g.ImageBitmap) || w * h * 4 <= PORCJA) return copyExternalImageToTexture.call(this, skad, cel, rozmiar);
    stanPamieciKarty.obrazy++;
    const naraz = Math.max(1, Math.floor(PORCJA / (w * 4))), sx = os(skad.origin, 'x', 0, 0), sy = os(skad.origin, 'y', 1, 0);
    const x = os(cel.origin, 'x', 0, 0), y = os(cel.origin, 'y', 1, 0), z = os(cel.origin, 'z', 2, 0);
    for (let r = 0; r < h; r += naraz) {
      const n = Math.min(naraz, h - r);
      copyExternalImageToTexture.call(this, { ...skad, source: skad.source, origin: { x: sx, y: sy + r } },
        { ...cel, texture: cel.texture, origin: { x, y: y + (skad.flipY ? h - r - n : r), z } }, { width: w, height: n, depthOrArrayLayers: 1 });
    }
  };
}
