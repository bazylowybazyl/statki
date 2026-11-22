// DZIELNICE RINGU — zestaw wspólny, BRYŁY KOMINÓW (dane instancji zestawu budowli portowych, bez three).
//
// Komin z katalogu `KOMINY` (`kit/dym.js`) w układzie łuku swojej dzielnicy: cokół na bryle zakładu, trzon dolny do
// spodu korytarza lotu (zestaw bg), trzon górny nad nim (zestaw fg — rysuje się po statkach, jak wieże i bramownice),
// pomost, pasy ostrzegawcze, ciemny pas sadzy pod wylotem, kołnierz i czarny wylot, migająca lampa przeszkodowa;
// wzór komina huty (`huta/kompleks/kominBryly.js`) w konwencji wysokości zestawu (nad płaszczyzną gry × 0,42). Kanał
// spalin: rura od komina po dachu do najbliższej krawędzi hali (ku drodze) — skąd komin bierze gaz. Komin stoi na bryle
// kolizji zakładu (test `tests/ringDzielnicaDym.test.mjs`) — własnej bryły nie potrzebuje.
import { PB_FX, PB_MAT, YARD_H, newScene, sceneOf } from './sceny.js';

const M = PB_MAT;
const H = YARD_H;

/** Bryły kominów jednej dzielnicy (`list` — wpisy `KOMINY[id]` bez `own`). → scena zestawu (bg + fg). */
export function buildChimneyScene(list) {
  const { f, plates, labels, lamps, T } = newScene();
  const rig = { stacks: [] };
  for (const c of list) {
    if (c.own) continue;
    const { s, v, r, base, top } = c;
    const rb = r * 1.22;                       // trzon dolny szerszy
    const split = Math.min(top - 80, Math.max(base + 60, H.over));
    f.set = 'bg';
    // cokół z pasem i czapą, przewód spalin po dachu w stronę lica hali od drogi (−v)
    T.cyl(s, v, base + 14, rb + 34, 28, M.dark);
    T.cyl(s, v, base + 30, rb + 22, 4, M.yellow);
    T.box(s, v - rb - 60, base + 30, 46, 40, 120, M.steel);
    T.cyl(s, v, (base + 32 + split) / 2, rb, split - base - 32, M.pale);
    T.cyl(s, v, base + (split - base) * 0.55, rb + 1, 6, M.rail);
    f.set = 'fg';
    T.cyl(s, v, split + 6, rb + 6, 12, M.rail);                        // kołnierz zmiany trzonu
    T.cyl(s, v, (split + 12 + top) / 2, r, top - split - 12, M.pale);
    T.cyl(s, v, top - 150, r + 22, 6, M.yellow);                       // pomost (galeria)
    T.cyl(s, v, top - 120, r + 1, 22, M.orange);                       // pasy ostrzegawcze
    T.cyl(s, v, top - 72, r + 1, 22, M.orange);
    T.cyl(s, v, top - 24, r + 1.5, 30, M.dark);                        // sadza pod wylotem
    T.cyl(s, v, top - 4, r + 7, 10, M.rail);                           // kołnierz wylotu
    T.cyl(s, v, top + 1, r * 0.78, 4, M.black);                        // otwór wylotu
    T.lamp(s + r + 12, v, top - 8, 10, M.red, 1.2, PB_FX.blink, ((s * 0.0013) % 1 + 1) % 1, 0.5);
    f.set = 'bg';
    rig.stacks.push({ id: c.id, s, v, base, top, r, split });
  }
  return sceneOf(f, plates, labels, lamps, rig);
}
