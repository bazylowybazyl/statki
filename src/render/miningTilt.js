// src/render/miningTilt.js — obraz wydobycia przy POCHYLONEJ kamerze (reguła `core3d`, „POCHYLENIE KAMERY”; reguła
// `pas-asteroid`).
//
// Skała pasma gry ma środek pod płaszczyzną gry (z = beltPlayZ < 0), a warstwa pasa przesuwa ją o −z · (tiltKx, tiltKy)
// [osie sceny, rockLayers.js] — sylwetka stoi w miejscu z rozgrywki. Wydobycie (src/game/asteroidMining.js, platforma
// `asteroidMiningRig.js`) przesuwa obraz tak samo, z KOTWICĄ A zamiast własnego z:
//   • ciało: `viewZ` (z skały pola w chwili przejęcia, odłamy dziedziczą po rodzicu — `bodyViewZ`) — skała po przejęciu
//     stoi tam, gdzie stała w pasie, odłamy nie rozjeżdżają się w chwili cięcia, wnętrze i minerały jadą z zewnętrzem;
//   • reszta (okruchy, drony, lasery, iskry, piła, wiązka ściągająca, wybuchy, światła): kotwica najbliższego ciała
//     (`MiningTiltField.anchorAt`) — pełna w obrysie ciała z zapasem, dalej gaśnie liniowo. Dron nad skałą jedzie razem
//     ze skałą (wisi nad jej obrazem jak w 3D), dron w doku i statek — bez przesunięcia.
// Przesunięcie a rzut: punkt (x, y, z) z kotwicą A leży na ekranie tam, gdzie (x, y, z − A) bez przesunięcia (HUD:
// `worldToScreenInto(…, z − A)`; kursor — promień widoku przesunięty o A). Osie: układ skał (x, y = −y gry, z w górę).
// Tylko obraz — fizyka, kolizje i cele liczą prawdziwe położenia. Czysty moduł (bez three, DOM i `window`): liczą z nim
// render (także w workerze, na replikach ciał) i HUD strony.

/** Kotwica obrazu ciała [j., oś z układu skał]: `viewZ` z przejęcia albo — bez niej — bieżący środek. */
export function bodyViewZ(b) {
  const v = b.viewZ;
  return Number.isFinite(v) ? v : b.p[2];
}

/** Zasięg ciała w płaszczyźnie [j.]: pół przekątnej siatki komórek (siatka obrócona — pełna przekątna). */
export function bodyReach(b) {
  const cs = Number(b.cs) || 0;
  const nx = b.nx | 0, ny = b.ny | 0, nz = b.nz | 0;
  return 0.5 * cs * Math.sqrt(nx * nx + ny * ny + nz * nz);
}

// Zapas obrysu (dron nad skałą, laser, iskry przy brzegu) i długość wygaszania kotwicy poza nim [j.].
export const MINING_TILT_MARGIN = 400;
export const MINING_TILT_FADE = 1600;

/** Kotwice ciał klatki — `build(bodies)` raz na klatkę, potem `anchorAt(x, y)` dla każdego punktu (bez alokacji). */
export class MiningTiltField {
  constructor(cap = 64) {
    this.n = 0;
    this.d = new Float64Array(cap * 4);
  }

  build(bodies) {
    let n = 0;
    const list = bodies || [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.alive === false) continue;
      if ((n + 1) * 4 > this.d.length) {
        const d = new Float64Array(this.d.length * 2);
        d.set(this.d);
        this.d = d;
      }
      const o = n * 4;
      this.d[o] = b.p[0];
      this.d[o + 1] = b.p[1];
      this.d[o + 2] = bodyReach(b) + MINING_TILT_MARGIN;
      this.d[o + 3] = bodyViewZ(b);
      n++;
    }
    this.n = n;
    return this;
  }

  /** Kotwica w punkcie (x, y) układu skał: z najbliższego ciała × waga (1 w obrysie z zapasem, 0 za wygaszeniem). */
  anchorAt(x, y) {
    const d = this.d;
    let bestW = 0, bestEdge = Infinity, bestZ = 0;
    for (let i = 0, o = 0; i < this.n; i++, o += 4) {
      const dx = x - d[o], dy = y - d[o + 1];
      const edge = Math.sqrt(dx * dx + dy * dy) - d[o + 2];
      const w = edge <= 0 ? 1 : 1 - edge / MINING_TILT_FADE;
      if (w <= 0) continue;
      if (w > bestW || (w === bestW && edge < bestEdge)) { bestW = w; bestEdge = edge; bestZ = d[o + 3]; }
    }
    return bestW > 0 ? bestZ * bestW : 0;
  }
}
