// NOWA GRA — ŚWIAT MÓZGU MYŚLIWCA (adapter rdzenia; moduł czysty: bez three, DOM i okna).
//
// Mózg ze starej gry (`src/ai/fighterBrain.js`) czyta świat obiektem `SW` (lista pól — nagłówek tamtego pliku). Tu
// budujemy go z rdzenia nowej gry (`Mysliwce` — maszyny, widoki okrętów, siatka): decyzje i liczby mózgu zostają, zmienia
// się tylko to, SKĄD bierze świat. Odpowiedniki dawnego kleju `index.html` / `aiUtils.js`:
//  - siatka AI (`queryAIGrid`) — siatka maszyn rdzenia + wszystkie widoki okrętów w zasięgu (okrętów jest kilka);
//  - strony (`isEnemyUnit`) — `ai/strony.js` (gracz i TN kontra piraci; neutralny nikogo);
//  - geometria celu (`getFighterTargetGeom`, `fighterOverHull`) — obrys mapy wysokości okrętu i sama mapa (punkt nad
//    kadłubem = komórka mapy z bryłą pod nim: prawdziwa bryła zamiast dawnego prostokąta sprite'a);
//  - wybór celu (`aiPickBestTarget`) — wzór `aiUtils.aiPickBestTarget` na listach rdzenia; ocena celu i wyprzedzenie —
//    kopie `scoreAiTarget` i `getLeadAim` (`aiUtils.js` publikuje się przez `window` — nie wchodzi do rdzenia);
//  - separacja (`applySeparationForces`) — pary maszyn w 3D (wzór dawnej funkcji gry: sojusznicze odstępy, wrogie —
//    tylko przed nakładaniem); kadłubów nie odpycha — przed nimi chroni prześwit mózgu i wypchnięcie pilota;
//  - broń (`spawnBulletAdapter`) — strzał przez pulę pocisków walki (`Mysliwce.strzal`);
//  - lądowanie (`landFighter`), rozkaz eskadr gracza (`SQUAD`), cel z namiaru T (`getPlayerLockedTarget`), zegar taktów
//    (`__aiDecisionTickId` = krok świata, `__aiDecisionHz` = 60), losowanie (`random` — `prng` sceny), wysokość odniesienia
//    (`altRef` — nosiciel maszyny).
import { MASTER_WEAPONS } from '../../data/weapons.js';
import { getFighterSquadronDef } from '../../data/fighterSquadrons.js';
import { wrogie } from '../ai/strony.js';

const STRIKE = new Set(['bomber', 'torpedo', 'gunship']);
const isCraft = (u) => !!u && (u.fighter || u.type === 'fighter' || u.type === 'interceptor');

/** Doktryna maszyny (jak `aiUtils.aiFighterDoctrine`). */
function doktryna(u) {
  if (u.fighterDoctrine) return u.fighterDoctrine;
  if (u.squadronId) return getFighterSquadronDef(u.squadronId).doctrine || 'fighter';
  return u.type === 'interceptor' ? 'interceptor' : 'fighter';
}

/** Kopia `aiUtils.scoreAiTarget` (gracz — `playerShip` z widoku Atlasa). */
export function ocenaCelu(self, target, amFighter, playerShip) {
  if (!self || !target) return -Infinity;
  const isMe = amFighter === undefined ? isCraft(self) : amFighter;
  const tx = target.pos ? target.pos.x : target.x;
  const ty = target.pos ? target.pos.y : target.y;
  const dx = tx - self.x, dy = ty - self.y, distSq = dx * dx + dy * dy;
  let score = -distSq * 0.00016;
  const targetIsFighter = target !== playerShip && isCraft(target);
  if (isMe) {
    const doc = doktryna(self);
    if (STRIKE.has(doc)) { if (targetIsFighter) return -Infinity; score += 4200; }
    else if (doc === 'strike') score += targetIsFighter ? 2600 : 4200;
    else if (target === playerShip) score += 1600;
    else if (targetIsFighter) { score += 5000; if (STRIKE.has(doktryna(target))) score += doc === 'interceptor' ? 1800 : 900; }
    else score += doc === 'interceptor' ? 1400 : 2600;
  } else if (target === playerShip) score += 4200;
  else score += targetIsFighter ? 2200 : 4200;
  if (distSq < 350 * 350) score += 1200;
  return score;
}

/** Kopia `aiUtils.getLeadAim` (2D, bez helperów okna). */
export function wyprzedzenie2D(shooter, target, projSpeed, out, shooterVel = null) {
  const tx = target.pos ? target.pos.x : target.x, ty = target.pos ? target.pos.y : target.y;
  let vx = target.vx ?? target.vel?.x ?? 0, vy = target.vy ?? target.vel?.y ?? 0;
  if (!Number.isFinite(vx)) vx = 0;
  if (!Number.isFinite(vy)) vy = 0;
  if (!Number.isFinite(projSpeed)) { out.x = tx; out.y = ty; return out; }
  let svx = shooterVel ? Number(shooterVel.x) : 0, svy = shooterVel ? Number(shooterVel.y) : 0;
  if (!Number.isFinite(svx)) svx = 0;
  if (!Number.isFinite(svy)) svy = 0;
  const rvx = vx - svx, rvy = vy - svy, px = tx - shooter.x, py = ty - shooter.y;
  const A = rvx * rvx + rvy * rvy - projSpeed * projSpeed, B = 2 * (px * rvx + py * rvy), C = px * px + py * py;
  let t;
  if (Math.abs(A) < 1e-3) t = -C / Math.max(B, -1e-3);
  else { const disc = B * B - 4 * A * C; t = disc > 0 ? (-B - Math.sqrt(disc)) / (2 * A) : 0; }
  t = Math.max(0, Math.min(2.0, t));
  out.x = tx + rvx * t; out.y = ty + rvy * t;
  return out;
}

/** Świat mózgu z rdzenia maszyn `M` (`Mysliwce`). Jeden obiekt na scenę; pola zmienne (ship, tick) M ustawia co krok. */
export function utworzSwiatMozgu(M) {
  const wynik = { buffer: [], count: 0 };
  const sep = { ax: 0, ay: 0 };
  const SW = {
    MASTER_WEAPONS,
    ship: null,
    __aiDecisionTickId: 0,
    __aiDecisionHz: 60,
    SQUAD: M.rozkazGracza,
    random: () => M.los(),
    getLeadAim: wyprzedzenie2D,
    scoreAiTarget: (s, t, am) => ocenaCelu(s, t, am, SW.ship),
    // okręt BIERNY (bez AI, nie gracz) jest celem tylko wskazany (cel walki gracza) — jak automat dział (`wrogAutomatu`)
    // okręt WSKAZANY przez gracza (namiar T, cele walki) — cel jego maszyn każdej strony (rozkaz gracza, jak wieże)
    isEnemyUnit: (a, b) => !!a && !!b && !b.dead && a !== b && ((wrogie(a.strona, b.strona) && (!b.__widok || b.aktywny)) || (a.playerOwned && b.wskazany === true)),
    getUnitKind: (u) => (isCraft(u) ? 'fighter' : 'ship'),
    getFighterTargetGeom: (t, out) => {
      if (!t || !t.__widok) return false;
      out.r = t.geomR; out.halfLen = t.halfLen; out.halfWid = t.halfWid; out.axis = t.angle;
      return true;
    },
    fighterOverHull: (t, x, y) => M.nadKadlubem(t, x, y),
    queryAIGrid: (x, y, r) => { wynik.count = M.zapytaj(x, y, r, wynik.buffer); return wynik; },
    aiPickBestTarget: (self, zasieg) => M.najlepszyCel(self, zasieg || 20000),
    getPlayerLockedTarget: () => M.celNamiaru(),
    spawnBulletAdapter: (npc, target, def) => M.strzal(npc, target, def),
    landFighter: (npc) => M.laduj(npc),
    altRef: (npc) => M.wysokoscOdniesienia(npc),
    applySeparationForces: (npc, ax, ay) => {
      M.separacja(npc, sep);
      sep.ax += ax || 0; sep.ay += ay || 0;
      return sep;
    },
    FighterBombs: M.bomby,
    /** Martwa strefa miejsca w szyku [j.] (mózg: `runGuard`) — skrzydłowy przy miejscu leci z liderem, nie zawraca w miejscu. */
    guardDeadZone: 60
  };
  return SW;
}
