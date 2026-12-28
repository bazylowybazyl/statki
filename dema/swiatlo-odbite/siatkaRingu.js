// WPIĘCIE ŚWIATŁA ODBITEGO W MATERIAŁY RINGU bez zmiany ich plików. Każdy materiał Palma Nova liczy światło sam i do natężenia dodaje
// światło wybuchów (`swiatloRingu().walka`), a potem mnoży wszystko przez swoją barwę. Ta „siatka świateł” udaje jedno światło,
// które niesie wynik z `swiatlo.js`. Podaje się ją przez `ustawSiatkeRingu` PRZED budową materiałów.
//
// AGENT: w grze siatka jest zajęta przez prawdziwe wybuchy. Tam światło odbite ma wejść osobnym członem obok `walka`, nie tą drogą.
import { float, max, vec3 } from 'three/tsl';
import { STROJENIE_WALKI } from '../../src/3d/swiatloWalki.js';
import { zeSceny } from '../../src/3d/miastoB/ramaB.js';

const najwiecej = (c) => max(c.x, max(c.y, c.z));
/** Mnożnik wzoru walki dla światła bez kierunku: natężenie razy cosinus zawinięty w zerze (`naBryle(0)`). */
export const UDZIAL = STROJENIE_WALKI.WALKA * 0.12 / 1.12;

/** `S` — `utworzSwiatlo({ gotowe: true })`, `W` — wspólne uniformy miasta (`utworzRameB`), w których układzie stoją woksele. */
export function utworzSiatkeRingu(S, W) {
  const lights = new Float32Array(16);
  lights[3] = 1e9; lights[4] = lights[5] = lights[6] = 1; lights[11] = -2; lights[15] = 1;      // świeci wszędzie; właściciel 1 omija skupianie plamy
  return {
    lights, count: 1, camLocal: vec3(0),
    /** `rel` — punkt względem oka w osiach sceny. */
    loop(rel, cb) {
      const E = vec3(0).toVar(), w = float(0).toVar(), m = float(0).toVar();
      w.assign(S.waga); E.assign(S.odczytPolozenia(zeSceny(W, rel).add(W.oko)).mul(S.U.jasnosc));
      // Krzywa walki ściska jasność (m / (m / 0,8 + 1)^0,55). Światło odbite ma przejść bez zmian, więc dostaje przybliżoną odwrotność.
      m.assign(najwiecej(E)); E.mulAssign(m.add(1).pow(1.22).mul(w).div(UDZIAL));
      cb({ toL: vec3(0), dist: float(0), att: float(1), col: E, x: float(0), range: float(1e9), owner: float(1), poz: vec3(0), cosOuter: float(-2) });
    }
  };
}
