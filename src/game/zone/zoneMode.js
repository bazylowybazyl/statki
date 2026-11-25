// src/game/zone/zoneMode.js
//
// TRYB STRONY (SPEC § „Tryby strony i granice przeładowań”, docs/PLAN-mapa-gwiezdna.md): `ZoneMode.mode` —
// 'system' (świat układu), 'zone' (lot w strefie, świat strony ZAMROŻONY), 'battle' (etap 2). Kontroler czysty (bez
// DOM i three): trzyma stan strefy (`zoneState.js`), automat przejść (`zoneTransitions.js`), kamerę strefy i mapy
// gwiezdnej, a świat strony rusza przez HAKI podane przez klej (`index.html`, blok „STREFA MIĘDZYGWIEZDNA”):
//
//   hooks.departBlockers()      → { … } pola `departBlockReason` (zwykły lot, blokada masy, kampania…)
//   hooks.craftAboard()         → true, gdy fregata zwiadu i eskadry są na pokładzie (charge czeka na powrót)
//   hooks.recallCraft()         — rozkaz powrotu na pokład (fregata, eskadry)
//   hooks.onDepartCharge(tr)    — HUD układu gaśnie, TRAVEL TO gaśnie (POWRÓT skrzydła — w `hold`, `freezeWorld`)
//   hooks.freezeWorld(tr)       — `hold` wylotu i skoku z pola: POWRÓT skrzydła (pod zakryciem — przerwane przejście
//                                 go nie wysyła), dźwięki świata, HUD, CIC, lina holownicza; Atlas stoi
//   hooks.unfreezeWorld(c, tr)  — `hold` przylotu do układu strony: Atlas w rogu `c`, kamera, zegary bez skoku
//   hooks.reloadInto(id, c, tr) — `hold` przylotu do INNEGO układu: zapis, rekord przejścia, przeładowanie
//   hooks.setZoneView(on)       — obraz strefy (ZoneView / nakładka) zamiast świata
//   hooks.showGameUi(on)        — HUD gry (DOM)
//   hooks.message(text, s, tone)
//   BITWA (etap 2, P4 / P5 — blok „BITWA W STREFIE” w index.html):
//   hooks.battleBegin(battle, tr)     — `hold` przechwycenia na stronie pustki: świat bitwy (Atlas z pędem w miejscu
//                                       bitwy, plan spotkania, fale wroga); false — spotkanie niemożliwe (lot dalej)
//   hooks.reloadIntoBattle(battle, tr) — `hold` przechwycenia na stronie UKŁADU: zapis (`battle`), rekord przejścia,
//                                       przeładowanie do `?strefa=1&wczytaj=1&przejscie=intercept`
//   hooks.disengageBlockers()         → { dead, enemyNear, nearest } (skok w strefę z pola: start — żaden wróg bliżej
//                                       niż 30 km; w `charge` / `out` przerwanie dopiero poniżej 25 km — `nearest` [j.])
//   hooks.onDisengageCharge(tr)       — `charge` skoku z pola: TRAVEL TO gaśnie (POWRÓT skrzydła — w `hold`)
//   hooks.battleResult(battle, tr)    → { outcome, destroyed, heading } — `hold` skoku z pola: wynik (bez zmian świata)
//   hooks.battleClear(battle, tr)     — `hold` skoku z pola, NA KOŃCU (po wyniku, trybie i zamrożeniu): sprzątnięcie
//                                       świata bitwy (wrogowie, wraki, pociski, rakiety, niezebrane kontenery)
//   hooks.arrived(params) — podpis przylotu (`settle`), hooks.mapClosed() — `hold` zamknięcia podglądu mapy,
//   hooks.mapOpened() — `hold` otwarcia podglądu (mapa układu CIC zamyka się dopiero pod zakryciem)
//   hooks.viewReady()           → false, gdy obraz strefy (ZoneView, etap 1B) jeszcze nie gotowy (wypiek, rozgrzewka):
//                                 `hold` przejść, które WŁĄCZAJĄ scenę strefy (wylot, podgląd mapy), trzyma zakrycie do
//                                 gotowości (limit `ZONE_VIEW_WAIT_S`); brak haka / wartość inna niż false = gotowy
//
// Gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje TYLKO w `hold` (cover = 1). Floty sektora liczą
// się w każdym trybie (`stepZone(…, inZone)`).

import { SECTOR_FLIGHT } from '../sector/sectorFlight.js';
import { EXPLORE } from '../sector/sectorExploration.js';
import { JUMP_CORNERS } from '../sector/sectorZone.js';
import { createZoneTransitions, ZoneTransitionFx } from './zoneTransitions.js';
import {
  stepZone, departIntoZone, arriveInSystem, zoneSystemName, zoneLog, zoneActiveScan, zoneAttackCandidate,
  setZoneAutopilotSystem, setZoneAutopilotPoint, zoneRouteIndex, setZoneRoute, placeShipAtSystem
} from './zoneState.js';
import { departBlockReason, arriveBlockReason } from './zoneRules.js';
import { applyPlayerBattle, FLEET_MODE } from '../sector/sectorFleets.js';
import { ZONE_BATTLE } from './zoneBattle.js';

/** Kamera strefy (px CSS na ly): lot jak w demie, mapa — swobodna; zoom przejść (SPEC P1–P3). */
export const ZONE_CAMERA = Object.freeze({
  flight: 190,
  near: 420,
  close: 2000,
  zoomMaxUser: 420,
  omega: 2.6,
  lead: 2.5,
  leadMax: 0.22,
  zoomSpeed: 0.1,
  zoomBurn: 0.07,
  zoomRate: 1.2,
  zoomEase: 7,
  panSpeed: 1.2
});

/** Najdłużej tyle [s] `hold` czeka na obraz strefy (`hooks.viewReady`) — potem zwolnienie z ostrzeżeniem. */
export const ZONE_VIEW_WAIT_S = 20;

const ease = (u) => { const t = u < 0 ? 0 : u > 1 ? 1 : u; return t * t * (3 - 2 * t); };
const logLerp = (a, b, u) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * u);

/**
 * Kontroler trybu strony. `opts`: `sector`, `pageSystemId` (układ strony albo null na stronie pustki), `voidPage`,
 * `hooks`, `fx` (rejestr efektów przejść — domyślnie wspólny).
 */
export function createZoneMode(opts) {
  const sector = opts.sector;
  const hooks = opts.hooks || {};
  const call = (name, ...args) => (typeof hooks[name] === 'function' ? hooks[name](...args) : undefined);
  const pageIndex = opts.pageSystemId ? sector.indexOf.get(opts.pageSystemId) : undefined;
  const zm = {
    sector,
    pageSystemId: opts.pageSystemId || null,
    pageIndex: pageIndex === undefined ? -1 : pageIndex,
    voidPage: !!opts.voidPage,
    mode: 'system',
    state: null,
    transitions: createZoneTransitions({ fx: opts.fx || ZoneTransitionFx }),
    /** Kamera strefy: środek [ly], zoom [px CSS / ly], mnożnik lotu, swobodna (mapa). */
    cam: { x: 0, y: 0, vx: 0, vy: 0, zoom: ZONE_CAMERA.flight, zoomTarget: ZONE_CAMERA.flight, zoomMul: 1, free: false, init: false, panX: 0, panY: 0 },
    /** Mapa gwiezdna: otwarta (podgląd z układu albo mapa w strefie), wybrany układ. */
    map: { open: false, selected: -1, from: 'system' },
    /** Wylot czekający na powrót fregaty / eskadr na pokład. */
    pendingDepart: null,
    /** Róg ostatniego wejścia do układu strony (zapis `system`). */
    entryCorner: null,
    /** Przejście wznowione po przeładowaniu: klatki gry narysowane pod zakryciem. */
    _resumeFrames: -1,
    /** `hold` czekający na obraz strefy: { tr, t } albo null. */
    _viewWait: null,
    /**
     * Spotkanie w toku (tryb 'battle'): { fleetId, initiator, x, y, heading, lastSystemId, name } — miejsce w strefie
     * [ly] i kurs Atlasa z chwili przechwycenia (położenie `battle` zapisu) albo null.
     */
    battle: null,
    /** Skok z pola bitwy czekający na powrót fregaty / eskadr na pokład. */
    pendingDisengage: false,
    viewW: 1600,
    viewH: 900,

    setState(state) {
      zm.state = state;
      zm.cam.init = false;
      return zm;
    },

    get worldFrozen() { return zm.mode === 'zone'; },
    /** Wejście w kontekście 'zone': tryb strefy albo otwarta mapa gwiezdna. */
    get inputZone() { return zm.mode === 'zone' || zm.map.open; },
    /** Obraz strefy zamiast świata: tryb strefy albo podgląd mapy z układu. */
    get showsZone() { return zm.mode === 'zone' || zm.map.open; },
    get transition() { return zm.transitions.current; },
    get locked() { return zm.transitions.locked; },

    /** `systemId` zapisu gracza: układ strony, na stronie pustki — ostatnio opuszczony. */
    saveSystemId() {
      if (zm.voidPage || !zm.pageSystemId) return zm.state?.lastSystemId || 'sol';
      return zm.pageSystemId;
    },

    /** Położenie gracza do bloku zapisu strefy. */
    saveLocation() {
      // przechwycenie przed `hold` (charge / out — z efektami etapu 3 do ~2,5 s): banda ma już przerwę w pościgu, więc
      // zapis `zone` gubiłby bitwę — F5 wraca do spotkania (przegląd etapu 2, uwaga 3)
      const tr = zm.transitions.current;
      if (tr && tr.kind === 'intercept' && (tr.phase === 'charge' || tr.phase === 'out')) {
        const p = tr.params;
        return zm.battleLocation({ fleetId: p.fleetId, initiator: p.initiator, x: p.x, y: p.y, heading: p.heading, lastSystemId: zm.state?.lastSystemId || null });
      }
      if (zm.mode === 'zone') return { kind: 'zone' };
      if (zm.mode === 'battle' && zm.battle) return zm.battleLocation();
      return { kind: 'system', id: zm.saveSystemId(), corner: Number.isInteger(zm.entryCorner) ? zm.entryCorner : null };
    },

    /** Tryb strefy od startu strony (wczytany zapis w strefie, strona pustki bez zapisu). */
    enterZoneDirect() {
      zm.mode = 'zone';
      zm.map.open = false;
      zm.cam.init = false;
      zm.cam.free = false;
      zm.cam.zoom = zm.cam.zoomTarget = ZONE_CAMERA.flight;
      call('setZoneView', true);
      call('showGameUi', false);
    },

    /** Położenie `battle` zapisu (SPEC § „Zapis”: spotkanie od początku) dla spotkania `b`. */
    battleLocation(b = zm.battle) {
      if (!b) return null;
      return {
        kind: 'battle', x: b.x, y: b.y, heading: b.heading, fleetId: b.fleetId, initiator: b.initiator,
        lastSystemId: b.lastSystemId || zm.state?.lastSystemId || null
      };
    },

    /**
     * Tryb bitwy od startu strony (zapis w bitwie — F5, „Wczytaj”, przeładowanie przechwycenia ze strony układu):
     * spotkanie z położenia `battle`; świat bitwy buduje gra (`battleBegin` z kleju po `applyZoneSave`).
     */
    enterBattleDirect(loc) {
      const st = zm.state;
      const f = st?.fleets?.fleets?.find((x) => x.id === loc?.fleetId);
      zm.battle = {
        fleetId: loc?.fleetId || null, initiator: loc?.initiator === 'player' ? 'player' : 'pirate',
        x: Number(loc?.x) || 0, y: Number(loc?.y) || 0, heading: Number(loc?.heading) || 0,
        lastSystemId: loc?.lastSystemId || st?.lastSystemId || null, name: f ? String(f.name || '') : ''
      };
      zm.mode = 'battle';
      zm.map.open = false;
      zm.cam.free = false;
      zm.pendingDisengage = false;
      if (st) st.player.active = false;
      call('setZoneView', false);
      call('showGameUi', true);
      return zm.battle;
    },

    /** Strona pustki bez zapisu strefy: Atlas za punktem NE Układu Słonecznego (jak po wylocie z gry). */
    startFreshVoid() {
      departIntoZone(zm.state, 'sol', 1, -1);
      zm.state.ship.vx = 0; zm.state.ship.vy = 0; zm.state.ship.speed = 0; zm.state.ship.drive = 0;
      zm.enterZoneDirect();
    },

    // ── wylot (P1) ──────────────────────────────────────────────────────────────────────────────────────────

    /**
     * Wylot z układu strony rogiem `corner` (punkt skoku świata). `world` — { x, y } Atlasa względem gwiazdy
     * (ćwiartka = róg). Zwraca powód odmowy albo null (start albo czekanie na powrót fregaty / eskadr).
     */
    requestDepart(corner, world) {
      const f = call('departBlockers') || {};
      const reason = departBlockReason({ ...f, transition: zm.transitions.active || !!zm.pendingDepart });
      if (reason) { call('message', reason, 2.2, 'warn'); return reason; }
      if (zm.mode !== 'system' || zm.voidPage || zm.pageIndex < 0) {
        const r = 'SKOK W STREFĘ: NIEDOSTĘPNY';
        call('message', r, 2, 'warn');
        return r;
      }
      zm.pendingDepart = { corner, wx: world.x, wy: world.y };
      if (!call('craftAboard')) {
        call('recallCraft');
        call('message', 'SKOK W STREFĘ: CZEKAM NA POWRÓT FREGATY ZWIADU I ESKADR NA POKŁAD', 3, 'warn');
        return null;
      }
      startDepart();
      return null;
    },

    /** Przerwanie oczekiwania na wylot (np. gracz odleciał z punktu skoku). */
    cancelPendingDepart(msg = null) {
      if (!zm.pendingDepart) return;
      zm.pendingDepart = null;
      if (msg) call('message', msg, 1.6, 'warn');
    },

    // ── przylot (P2) ────────────────────────────────────────────────────────────────────────────────────────

    /** Skok ze strefy do układu w punkcie skoku. Zwraca powód odmowy albo null. */
    requestArrive() {
      const st = zm.state;
      const reason = arriveBlockReason({
        transition: zm.transitions.active, atJumpPoint: zm.mode === 'zone' && st.jumpActive,
        level: st.jumpActive ? st.exploration.level[st.jump.index] : 0
      });
      if (reason) { call('message', reason, 2, 'warn'); return reason; }
      const index = st.jump.index;
      const corner = st.jump.corner;
      const sys = sector.systems[index];
      const reload = zm.voidPage || index !== zm.pageIndex;
      const c = JUMP_CORNERS[corner];
      const inv = Math.SQRT1_2;
      zm.transitions.start('arrive', {
        seed: (st.clock * 1000) >>> 0,
        params: {
          systemId: sys.id, corner, reload, dirX: -c.dx * inv, dirY: -c.dy * inv,
          targetName: zoneSystemName(st, index), spectral: sys.spectral || '', tint: '', starX: sys.x, starY: sys.y
        }
      });
      return null;
    },

    // ── bitwa (zaczep etapu 2) ──────────────────────────────────────────────────────────────────────────────

    /**
     * Start spotkania z bandą piratów (przechwycenie — zdarzenie floty, albo atak gracza): przejście `intercept` (P4).
     * Kierunek bandy od Atlasa w strefie → strona przylotu wroga w bitwie. Zwraca true, gdy przejście ruszyło.
     */
    beginEncounter(fleetId, initiator) {
      const st = zm.state;
      if (!st || zm.mode !== 'zone' || zm.transitions.active) return false;
      const f = st.fleets.fleets.find((x) => x.id === fleetId);
      if (!f || f.kind !== 'pirate' || f.mode === FLEET_MODE.GONE || f.mode === FLEET_MODE.DOCKED) return false;
      const sh = st.ship;
      let dx = f.x - sh.x;
      let dy = f.y - sh.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-9) { dx /= d; dy /= d; } else { dx = 0; dy = 0; }
      const who = initiator === 'player' ? 'player' : 'pirate';
      zm.map.open = false;
      zm.cam.free = false;
      st.autopilot = null;
      zoneLog(st, who === 'player' ? `Atak: ${f.name}` : `Przechwycenie: ${f.name}`);
      call('message', `${who === 'player' ? 'ATAK' : 'PRZECHWYCENIE'}: ${String(f.name).toUpperCase()} — WYJŚCIE Z NURTU`, 2.6, 'warn');
      return zm.transitions.start('intercept', {
        seed: ((st.clock * 1000) >>> 0) ^ 0x1e7c3a,
        params: {
          fleetId: f.id, initiator: who, x: sh.x, y: sh.y, heading: sh.heading, dirX: dx, dirY: dy,
          tint: '#ff4b3a', reload: !zm.voidPage, targetName: String(f.name || '')
        }
      });
    },

    /**
     * Skok w strefę z pola bitwy (P5, Enter): żaden wróg bliżej niż 30 km (po zwycięstwie zawsze), Atlas cały;
     * fregata zwiadu i eskadry wracają na pokład przed skokiem. Zwraca powód odmowy albo null.
     */
    requestDisengage() {
      if (zm.mode !== 'battle' || !zm.battle) return 'SKOK W STREFĘ: TYLKO Z POLA BITWY';
      if (zm.transitions.active || zm.pendingDisengage) return 'SKOK W STREFĘ: TRWA';
      const why = disengageRecheck();
      if (why) { call('message', why, 2.2, 'warn'); return why; }
      if (!call('craftAboard')) {
        zm.pendingDisengage = true;
        call('recallCraft');
        call('message', 'SKOK W STREFĘ: CZEKAM NA POWRÓT FREGATY ZWIADU I ESKADR NA POKŁAD', 3, 'warn');
        return null;
      }
      startDisengage();
      return null;
    },

    /** Atak gracza (F) na widoczną bandę piratów bliżej niż 0,35 ly. */
    attack() {
      if (zm.mode !== 'zone' || zm.locked) return false;
      const i = zoneAttackCandidate(zm.state);
      if (i < 0) { call('message', 'ATAK: BRAK WIDOCZNEJ BANDY PIRATÓW BLIŻEJ NIŻ 0,35 LY', 2, 'warn'); return false; }
      zm.beginEncounter(zm.state.fleets.fleets[i].id, 'player');
      return true;
    },

    /** Skan aktywny (X). */
    scan() {
      if (zm.mode !== 'zone' || zm.locked) return -1;
      const n = zoneActiveScan(zm.state);
      if (n < 0) call('message', `SKAN: ŁADOWANIE (${Math.ceil(zm.state.scanCd)} s)`, 1.2, 'warn');
      return n;
    },

    // ── mapa gwiezdna (P3) ──────────────────────────────────────────────────────────────────────────────────

    /** Klawisz mapy: w układzie — podgląd (przejście mapOpen / mapClose), w strefie — kamera swobodna. */
    toggleMap() {
      if (zm.transitions.active) return zm.map.open;
      if (zm.mode === 'zone') {
        zm.map.open = !zm.map.open;
        zm.map.from = 'zone';
        zm.cam.free = zm.map.open;
        if (zm.map.open) { zm.cam.panX = 0; zm.cam.panY = 0; zm.cam.zoomTarget = Math.max(fitZoom(), zm.cam.zoom * 0.5); }
        else zm.cam.zoomTarget = ZONE_CAMERA.flight;
        return zm.map.open;
      }
      if (zm.mode !== 'system') return false;
      zm.transitions.start(zm.map.open ? 'mapClose' : 'mapOpen', { params: { systemId: zm.pageSystemId || '' } });
      return !zm.map.open;
    },

    /**
     * Podgląd mapy z układu zamknięty OD RAZU, bez przejścia (fabuła blokuje wejście albo zamraża świat — inaczej
     * podgląd zasłaniałby scenę, a M i klik nie działają). Zwraca true, gdy był otwarty.
     */
    closeMapNow() {
      const tr = zm.transitions.current;
      if (tr && (tr.kind === 'mapOpen' || tr.kind === 'mapClose')) zm.transitions.abort();
      if (zm.mode !== 'system' || !zm.map.open) return false;
      zm.map.open = false;
      zm.cam.free = false;
      call('setZoneView', false);
      return true;
    },

    /** Wybór układu na mapie (LPM) — indeks albo −1. */
    select(index) {
      zm.map.selected = Number.isInteger(index) ? index : -1;
    },

    /** „WYZNACZ KURS” do wybranego (albo podanego) układu. */
    plotRoute(index = zm.map.selected) {
      const sys = sector.systems[index];
      if (!sys) { call('message', 'MAPA: WYBIERZ UKŁAD (LPM)', 1.6, 'warn'); return null; }
      if (index === zm.pageIndex && zm.mode === 'system') { call('message', 'MAPA: TO TEN UKŁAD', 1.4, 'warn'); return null; }
      setZoneRoute(zm.state, sys.id);
      zoneLog(zm.state, `Kurs wyznaczony: ${zoneSystemName(zm.state, index)}`);
      call('message', `KURS: ${zoneSystemName(zm.state, index).toUpperCase()}`, 2, 'good');
      call('routeChanged', sys.id);
      return zm.state.route;
    },

    clearRoute() {
      setZoneRoute(zm.state, null);
      call('routeChanged', null);
    },

    /** Autopilot (T): do punktu skoku celu trasy, a bez trasy — wybranego układu. */
    autopilotToRoute() {
      if (zm.mode !== 'zone') return null;
      const i = zoneRouteIndex(zm.state) >= 0 ? zoneRouteIndex(zm.state) : zm.map.selected;
      if (i < 0) { call('message', 'AUTOPILOT: BRAK CELU (MAPA: LPM — UKŁAD, R — KURS)', 1.8, 'warn'); return null; }
      return setZoneAutopilotSystem(zm.state, i);
    },

    /** PPM w strefie: układ → autopilot do jego najbliższego punktu skoku, pustka → do punktu. */
    autopilotAt(index, x, y) {
      if (zm.mode !== 'zone') return null;
      if (index >= 0) { zm.map.selected = index; return setZoneAutopilotSystem(zm.state, index); }
      return setZoneAutopilotPoint(zm.state, x, y);
    },

    // ── klatka ──────────────────────────────────────────────────────────────────────────────────────────────

    /**
     * Klatka kontrolera: `realDt` (przejścia, kamera), `gameDt` (czas gry: floty, lot; 0 w pauzie), `input` —
     * { thrust, turn, burn, manual, panX, panY } z akcji (lot w strefie, przesuw mapy).
     */
    frame(realDt, gameDt, input) {
      const st = zm.state;
      if (!st) return;
      zm.transitions.step(realDt);
      // `hold` przejścia, które włączyło scenę strefy: zwolnienie po gotowości obrazu (ZoneView.ready)
      if (zm._viewWait) stepViewWait(realDt);
      // wylot: warunki od nowa w każdej klatce czekania i faz `charge` / `out` — odmowa przerywa przejście
      if (zm.pendingDepart && !zm.transitions.active) {
        const why = departRecheck();
        if (why) { zm.pendingDepart = null; call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); }
        else if (call('craftAboard')) startDepart();
      }
      const trd = zm.transitions.current;
      if (trd && trd.kind === 'depart' && (trd.phase === 'charge' || trd.phase === 'out')) {
        const why = departRecheck(true);
        if (why) { call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); zm.transitions.abort(); }
      }
      // skok z pola bitwy: czekanie na pokład i fazy `charge` / `out` — warunki od nowa (wróg bliżej niż 30 km przerywa)
      if (zm.pendingDisengage && !zm.transitions.active) {
        const why = zm.mode === 'battle' ? disengageRecheck() : 'SKOK W STREFĘ: TYLKO Z POLA BITWY';
        if (why) { zm.pendingDisengage = false; call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); }
        else if (call('craftAboard')) startDisengage();
      }
      if (trd && trd.kind === 'disengage' && (trd.phase === 'charge' || trd.phase === 'out')) {
        const why = disengageRecheck(true);
        if (why) { call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); zm.transitions.abort(); }
      }
      // `hold` czekający na obraz strefy: statek strefy stoi pod zakryciem (miejsce wylotu / bitwy bez dryfu), floty
      // i zegar idą dalej
      const inZone = zm.mode === 'zone' && !zm._viewWait;
      if (inZone) {
        const lock = zm.locked;
        const si = st.input;
        if (lock) { si.thrust = 0; si.turn = 0; si.burn = false; }
        else { si.thrust = input?.thrust || 0; si.turn = input?.turn || 0; si.burn = !!input?.burn; }
        stepZone(st, gameDt, true, !lock && !!input?.manual);
      } else {
        stepZone(st, gameDt, false);
      }
      // przechwycenia z kolejki — po trwającym przejściu (przegląd etapu 2, uwaga 7: dawniej zdarzenie ginęło, gdy
      // trwało inne przejście albo gdy w jednym kroku przyszły dwa; banda ma już wtedy przerwę w pościgu)
      if (st.encounters.length && !zm.transitions.active) takeEncounters();
      stepCamera(realDt, input);
      if (zm._resumeFrames >= 0 && zm.transitions.phase === 'hold') {
        zm._resumeFrames++;
        if (zm._resumeFrames >= 3) { zm._resumeFrames = -1; zm.transitions.release(); }
      }
    },

    /** Przejście wznowione po przeładowaniu (strona układu po przylocie): od `hold`, `in` po pierwszych klatkach gry. */
    resumeTransition(rec) {
      if (!rec || zm.transitions.active) return false;
      zm.transitions.start(rec.kind, { seed: rec.seed, params: rec.params, from: 'hold' });
      zm._resumeFrames = 0;
      return true;
    },

    /** Zoom kamery (kółko / akcje): czynnik × (> 1 — przybliżenie). */
    zoomBy(f) {
      const z = Math.max(fitZoom(), Math.min(ZONE_CAMERA.zoomMaxUser, zm.cam.zoomTarget * f));
      zm.cam.zoomTarget = z;
      if (zm.mode === 'zone' && !zm.map.open && z < ZONE_CAMERA.flight * 0.5) {
        // oddalenie w locie daleko → mapa (kamera swobodna)
        zm.map.open = true; zm.map.from = 'zone'; zm.cam.free = true; zm.cam.panX = 0; zm.cam.panY = 0;
      }
      return z;
    },

    /** Przesuw kamery mapy [ly]. */
    panBy(dx, dy) {
      zm.cam.panX += dx;
      zm.cam.panY += dy;
    },

    fitZoom
  };

  function fitZoom() {
    const B = sector.bounds;
    return Math.min(zm.viewW / (B.x1 - B.x0 + 10), zm.viewH / (B.y1 - B.y0 + 8));
  }

  /** Obraz strefy gotowy (hak `viewReady`; brak haka albo wartość inna niż false — gotowy). */
  function viewReady() {
    return typeof hooks.viewReady !== 'function' || hooks.viewReady() !== false;
  }
  /**
   * Koniec pracy `hold` przejścia, które włącza scenę strefy: zwolnienie od razu albo po gotowości obrazu (krok w
   * `frame`, `stepViewWait`) — zakrycie trzyma, póki wypiek i rozgrzewka strefy trwają.
   */
  function releaseWhenViewReady(tr) {
    if (viewReady()) { zm.transitions.release(); return; }
    zm._viewWait = { tr, t: 0 };
  }
  function stepViewWait(dt) {
    const w = zm._viewWait;
    if (!w) return;
    if (zm.transitions.current !== w.tr) { zm._viewWait = null; return; }
    w.t += dt > 0 ? dt : 0;
    const ok = viewReady();
    if (!ok && w.t < ZONE_VIEW_WAIT_S) return;
    if (!ok && typeof console !== 'undefined') console.warn(`[strefa] obraz strefy niegotowy po ${ZONE_VIEW_WAIT_S} s — przejście ${w.tr.kind} zwolnione`);
    zm._viewWait = null;
    zm.transitions.release();
  }

  /**
   * Kolejka przechwyceń (`st.encounters`), wołana bez trwającego przejścia: w trybie strefy pierwsza banda, która może
   * walczyć, dostaje bitwę (`beginEncounter`), reszta odpada JAWNIE — wpis w dzienniku; poza strefą (układ, bitwa)
   * odpadają wszystkie. Bez cichej utraty.
   */
  function takeEncounters() {
    const st = zm.state;
    const q = st.encounters;
    const nameOf = (id) => { const f = st.fleets.fleets.find((x) => x.id === id); return f ? f.name : id; };
    let started = null;
    for (let i = 0; i < q.length; i++) {
      const e = q[i];
      if (!started && zm.mode === 'zone' && zm.beginEncounter(e.fleetId, e.initiator)) { started = e; continue; }
      const why = started ? `trwa bitwa z: ${nameOf(started.fleetId)}` : zm.mode !== 'zone' ? 'gracz poza strefą' : 'banda nie może walczyć';
      zoneLog(st, `Przechwycenie: ${nameOf(e.fleetId)} — odpada (${why})`);
    }
    q.length = 0;
  }

  /** Powód odmowy skoku z pola bitwy teraz (hak `disengageBlockers`) albo null. */
  /**
   * `running` — skok już w `charge` / `out` (histereza, decyzja sesji prowadzącej 2026-11-25): start wymaga, żeby żaden
   * wróg nie był bliżej niż 30 km (`ZONE_BATTLE.disengageRange`), a w trakcie przerywa dopiero wróg poniżej 25 km
   * (`disengageAbortRange`). Hak bez `nearest` — sama flaga `enemyNear` (30 km) w obu przypadkach.
   */
  function disengageRecheck(running = false) {
    const f = call('disengageBlockers') || {};
    if (f.dead) return 'SKOK W STREFĘ: ATLAS ZNISZCZONY';
    const near = Number.isFinite(f.nearest)
      ? f.nearest < (running ? ZONE_BATTLE.disengageAbortRange : ZONE_BATTLE.disengageRange)
      : !!f.enemyNear;
    if (near) return 'SKOK W STREFĘ: WRÓG BLIŻEJ NIŻ 30 KM';
    return null;
  }
  function startDisengage() {
    zm.pendingDisengage = false;
    const b = zm.battle;
    zm.transitions.start('disengage', {
      seed: ((zm.state.clock * 1000) >>> 0) ^ 0x5e7d1,
      params: { fleetId: b.fleetId, x: b.x, y: b.y, dirX: 0, dirY: 0, tint: '', reload: false, targetName: b.name }
    });
  }

  /**
   * Powód odmowy wylotu teraz (warunki z haka `departBlockers`) albo null. `running` — wylot już w `charge` / `out`
   * (decyzja sesji prowadzącej 2026-11-25): okrąg punktu skoku wymagany tylko przy STARCIE (żądanie i czekanie na
   * pokład) — w trakcie sterowanie jest zablokowane, a Atlas przesuwa tylko choreografia skoku (rozbieg ku rogowi);
   * reszta warunków (blokada masy, zwykły lot, kampania, podzielony ekran) — jak przy starcie.
   */
  function departRecheck(running = false) {
    const f = call('departBlockers') || {};
    return departBlockReason(running ? { ...f, atJumpPoint: true, transition: false } : { ...f, transition: false });
  }

  function startDepart() {
    const p = zm.pendingDepart;
    if (!p) return;
    // warunki mogły się zmienić od Enter (warp, blokada masy, śmierć) — wylot z kolejki sprawdza je od nowa
    const reason = departRecheck();
    if (reason) { zm.pendingDepart = null; call('message', reason, 2.2, 'warn'); return; }
    const c = JUMP_CORNERS[p.corner];
    const inv = Math.SQRT1_2;
    zm.transitions.start('depart', {
      seed: (Date.now() >>> 0) ^ (p.corner * 2654435761),
      params: { corner: p.corner, cornerKey: c.key, dirX: c.dx * inv, dirY: c.dy * inv, wx: p.wx, wy: p.wy, systemId: zm.pageSystemId, tint: '' }
    });
  }

  /**
   * Błąd w pracy `hold` (hak gry rzucił): przejście przerwane, tryb i mapa jak przed przejściem, obraz i HUD według
   * trybu, komunikat — bez tego zakrycie zostawało na 1 do F5.
   */
  function holdFailed(kind, err, prev) {
    if (typeof console !== 'undefined') console.error(`[strefa] przejście ${kind}: błąd w fazie hold —`, err);
    zm.mode = prev.mode;
    zm.map.open = prev.map;
    zm.cam.free = prev.free;
    zm.pendingDepart = null;
    zm.pendingDisengage = false;
    // bitwa sprzed przejścia wraca w całości (skok z pola do ponowienia); poza bitwą — bez spotkania
    zm.battle = prev.mode === 'battle' ? prev.battle : null;
    const safe = (name, ...a) => { try { call(name, ...a); } catch (e2) { if (typeof console !== 'undefined') console.error(`[strefa] ${name}:`, e2); } };
    safe('setZoneView', zm.showsZone);
    safe('showGameUi', !zm.showsZone);
    safe('message', 'PRZEJŚCIE PRZERWANE — BŁĄD (dziennik konsoli)', 3, 'warn');
    if (zm.transitions.current) zm.transitions.abort();
  }

  // Praca gry w `hold` (scena, zamrożenie, teleport, zapis, przeładowanie) — wołana w osłonie `holdFailed`.
  function holdWork(kind, tr) {
    const st = zm.state;
    if (kind === 'depart') {
      const p = zm.pendingDepart || { corner: tr.params.corner, wx: tr.params.wx, wy: tr.params.wy };
      zm.pendingDepart = null;
      call('freezeWorld', tr);
      departIntoZone(st, zm.pageSystemId, p.wx, p.wy);
      zm.mode = 'zone';
      zm.map.open = false;
      zm.cam.free = false;
      zm.cam.init = false;
      call('setZoneView', true);
      zoneLog(st, `Wylot z układu ${zoneSystemName(st, zm.pageIndex)} — punkt ${JUMP_CORNERS[p.corner].key}`);
      releaseWhenViewReady(tr);
    } else if (kind === 'arrive' && !tr.resumed) {
      const index = sector.indexOf.get(tr.params.systemId);
      const r = arriveInSystem(st, index);
      tr.params.first = !!r?.first;
      if (tr.params.reload) {
        // Przeładowanie strony w układ celu (P2b): zapis z położeniem `system` i rogiem, rekord przejścia.
        call('reloadInto', tr.params.systemId, tr.params.corner, tr);
        return;
      }
      zm.entryCorner = tr.params.corner;
      placeShipAtSystem(st, index, tr.params.corner);
      call('unfreezeWorld', tr.params.corner, tr);
      zm.mode = 'system';
      zm.map.open = false;
      call('setZoneView', false);
      zm.transitions.release();
    } else if (kind === 'arrive') {
      // strona po przeładowaniu: przylot już rozliczony w zapisie; `in` po pierwszych klatkach (resumeTransition)
      zm.entryCorner = tr.params.corner ?? null;
    } else if (kind === 'mapOpen') {
      zm.map.open = true;
      zm.map.from = 'system';
      zm.cam.free = true;
      zm.cam.panX = 0;
      zm.cam.panY = 0;
      if (zm.pageIndex >= 0) placeShipAtSystem(st, zm.pageIndex, Number.isInteger(zm.entryCorner) ? zm.entryCorner : 0);
      const s = sector.systems[zm.pageIndex];
      if (s) { zm.cam.x = s.x; zm.cam.y = s.y; }
      zm.cam.init = true;
      zm.cam.zoom = ZONE_CAMERA.near;
      zm.cam.zoomTarget = ZONE_CAMERA.flight;
      call('setZoneView', true);
      call('showGameUi', false);
      // mapa układu (CIC), z której otwarto mapę gwiezdną, znika dopiero pod zakryciem (efekt kurczy ją w `out`)
      call('mapOpened');
      releaseWhenViewReady(tr);
    } else if (kind === 'mapClose') {
      zm.map.open = false;
      zm.cam.free = false;
      call('setZoneView', false);
      call('showGameUi', true);
      call('mapClosed');
      zm.transitions.release();
    } else if (kind === 'intercept') {
      // strona pustki po przeładowaniu (przechwycenie na stronie układu): bitwa już z zapisu (`enterBattleDirect`,
      // świat w kleju po starcie) — `in` po pierwszych klatkach (resumeTransition)
      if (tr.resumed) return;
      const p = tr.params;
      const b = {
        fleetId: p.fleetId, initiator: p.initiator, x: p.x, y: p.y, heading: p.heading,
        lastSystemId: st.lastSystemId || null, name: p.targetName || ''
      };
      zm.map.open = false;
      zm.cam.free = false;
      if (!zm.voidPage) {
        // strona układu: zapis spotkania i przeładowanie w stronę pustki (świat strony stoi do końca — tryb `zone`)
        zm.battle = b;
        call('reloadIntoBattle', b, tr);
        return;
      }
      zm.battle = b;
      zm.mode = 'battle';
      st.player.active = false;
      st.autopilot = null;
      if (call('battleBegin', b, tr) === false) {
        // spotkanie niemożliwe (banda bez okrętów bojowych, zniknęła) — lot w strefie dalej
        zm.battle = null;
        zm.mode = 'zone';
        st.player.active = true;
        call('message', 'BANDA ODSKOCZYŁA — BEZ BITWY', 2.2, 'warn');
        zm.transitions.release();
        return;
      }
      call('setZoneView', false);
      zm.transitions.release();
    } else if (kind === 'disengage') {
      // przegląd etapu 2 (5): wynik, zastosowanie do flot, zamrożenie i tryb PRZED sprzątnięciem świata bitwy (na
      // końcu) — wyjątek w środku (`holdFailed`) zostawia całą bitwę do ponowienia skoku; wynik stosowany raz (`applied`)
      const b = zm.battle;
      const res = call('battleResult', b, tr) || {};
      const outcome = res.outcome === 'victory' ? 'victory' : 'escape';
      const destroyed = Math.max(0, res.destroyed | 0);
      if (b?.fleetId && !b.applied) {
        applyPlayerBattle(st.fleets, sector, b.fleetId, { outcome, destroyed });
        b.applied = true;
      }
      call('freezeWorld', tr);
      // statek strefy nad miejscem bitwy, kurs Atlasa z pola, w nurcie (jak po wylocie z układu)
      const sh = st.ship;
      const heading = Number.isFinite(res.heading) ? res.heading : (b ? b.heading : sh.heading);
      const v = SECTOR_FLIGHT.cruise;
      if (b) { sh.x = b.x; sh.y = b.y; }
      sh.heading = heading;
      sh.vx = Math.cos(heading) * v;
      sh.vy = Math.sin(heading) * v;
      sh.speed = v;
      sh.omega = 0;
      sh.drive = 1;
      sh.slide = 0;
      st.player.x = sh.x;
      st.player.y = sh.y;
      st.player.active = true;
      st.autopilot = null;
      zm.pendingDisengage = false;
      zm.mode = 'zone';
      zm.map.open = false;
      zm.cam.free = false;
      zm.cam.init = false;
      zm.cam.zoom = zm.cam.zoomTarget = ZONE_CAMERA.flight;
      call('setZoneView', true);
      call('showGameUi', false);
      zoneLog(st, `Bitwa${b?.name ? ` (${b.name})` : ''}: ${outcome === 'victory' ? 'zwycięstwo' : 'ucieczka'} — zniszczone okręty: ${destroyed}`);
      call('battleClear', b, tr);
      zm.battle = null;
      releaseWhenViewReady(tr);
    } else if (typeof hooks.holdHook === 'function') {
      // rodzaje bez pracy tutaj (bitwa — etap 2): hak gry, który sam zwalnia `hold`
      hooks.holdHook(kind, tr, zm);
    } else {
      zm.transitions.release();
    }
  }

  // Słuchacz faz: tu gra robi pracę przejść (`hold`), zgłasza HUD i obraz.
  zm.transitions.onPhase((kind, phase, tr) => {
    if (phase === 'hold') {
      const prev = { mode: zm.mode, map: zm.map.open, free: zm.cam.free, battle: zm.battle };
      try { holdWork(kind, tr); } catch (err) { holdFailed(kind, err, prev); }
      return;
    }
    if (kind === 'depart') {
      if (phase === 'charge') { call('onDepartCharge', tr); call('showGameUi', false); }
      else if (phase === 'abort') {
        zm.pendingDepart = null;
        call('showGameUi', true);
      }
    } else if (kind === 'arrive') {
      if (phase === 'charge') call('showGameUi', false);
      else if (phase === 'settle') {
        call('showGameUi', true);
        if (tr.params.first || tr.resumed) call('arrived', tr.params);
      }
    } else if (kind === 'intercept') {
      if (phase === 'charge') call('showGameUi', false);
      else if (phase === 'settle') {
        call('showGameUi', true);
        call('message', 'BITWA — ENTER: SKOK W STREFĘ, GDY ŻADEN WRÓG NIE JEST BLIŻEJ NIŻ 30 KM', 3.5, 'warn');
      }
    } else if (kind === 'disengage') {
      if (phase === 'charge') call('onDisengageCharge', tr);
    } else if (typeof hooks.phaseHook === 'function') {
      hooks.phaseHook(kind, phase, tr, zm);
    }
  });

  function stepCamera(dt, input) {
    const st = zm.state;
    const cam = zm.cam;
    const ship = st.ship;
    const C = ZONE_CAMERA;
    const tr = zm.transitions.current;
    if (cam.free) {
      if (dt > 0 && input) {
        // przesuw klawiszami: `panSpeed` × 500 px CSS na sekundę przy każdym zoomie
        const k = C.panSpeed * 500 / Math.max(1e-3, cam.zoom) * dt;
        cam.panX += (input.panX || 0) * k;
        cam.panY += (input.panY || 0) * k;
      }
      if (cam.panX || cam.panY) {
        cam.x += cam.panX; cam.y += cam.panY; cam.panX = 0; cam.panY = 0;
      }
      const B = sector.bounds;
      cam.x = Math.max(B.x0, Math.min(B.x1, cam.x));
      cam.y = Math.max(B.y0, Math.min(B.y1, cam.y));
    } else if (zm.mode === 'zone') {
      let lx = ship.vx * C.lead;
      let ly = ship.vy * C.lead;
      const maxL = C.leadMax * Math.min(zm.viewW, zm.viewH) / Math.max(1, cam.zoom);
      const ll = Math.sqrt(lx * lx + ly * ly);
      if (ll > maxL) { lx *= maxL / ll; ly *= maxL / ll; }
      const tx = ship.x + lx;
      const ty = ship.y + ly;
      if (!cam.init) {
        cam.x = tx; cam.y = ty; cam.vx = 0; cam.vy = 0; cam.init = true;
      } else if (dt > 0) {
        const w = C.omega;
        cam.vx += (w * w * (tx - cam.x) - 2 * w * cam.vx) * dt;
        cam.vy += (w * w * (ty - cam.y) - 2 * w * cam.vy) * dt;
        cam.x += cam.vx * dt;
        cam.y += cam.vy * dt;
      }
      const zm0 = 1 - C.zoomSpeed * Math.min(1, ship.speed / SECTOR_FLIGHT.cruise) - (ship.burn ? C.zoomBurn : 0);
      cam.zoomMul += (zm0 - cam.zoomMul) * (1 - Math.exp(-C.zoomRate * dt));
    }
    // zoom w logarytmie
    if (dt > 0) {
      const lz = Math.log(cam.zoom);
      cam.zoom = Math.exp(lz + (Math.log(cam.zoomTarget) - lz) * (1 - Math.exp(-C.zoomEase * dt)));
    }
    // przejścia: zoom wymuszony (wylot `in`: 2000 → 190, przylot `out`: 190 → 2000 na gwieździe celu)
    cam.view = cam.zoom * (cam.free ? 1 : cam.zoomMul);
    if (tr && tr.kind === 'depart' && (tr.phase === 'in' || tr.phase === 'hold') && zm.mode === 'zone') {
      cam.view = logLerp(C.close, C.flight * cam.zoomMul, tr.phase === 'hold' ? 0 : ease(tr.u));
      if (!cam.init || tr.phase === 'hold') { cam.x = ship.x; cam.y = ship.y; cam.init = true; }
    } else if (tr && tr.kind === 'arrive' && (tr.phase === 'out' || tr.phase === 'charge') && zm.mode === 'zone') {
      const u = tr.phase === 'out' ? ease(tr.u) : 0;
      cam.view = logLerp(cam.zoom * cam.zoomMul, C.close, u);
      const sx = tr.params.starX ?? cam.x;
      const sy = tr.params.starY ?? cam.y;
      cam.x += (sx - cam.x) * Math.min(1, u * 1.2);
      cam.y += (sy - cam.y) * Math.min(1, u * 1.2);
    } else if (tr && tr.kind === 'mapOpen' && tr.phase === 'in') {
      cam.view = logLerp(C.near, C.flight, ease(tr.u));
    } else if (tr && tr.kind === 'mapClose' && tr.phase === 'out') {
      const s = sector.systems[zm.pageIndex];
      if (s) { cam.x += (s.x - cam.x) * ease(tr.u) * 0.2; cam.y += (s.y - cam.y) * ease(tr.u) * 0.2; }
      cam.view = logLerp(cam.zoom, C.near, ease(tr.u));
    }
  }

  return zm;
}

/** Krótki opis poziomu wiedzy (UI). */
export function zoneKnowledge(state, index) {
  const lv = state.exploration.level[index];
  return lv >= EXPLORE.VISITED ? 'odwiedzony' : lv >= EXPLORE.SCANNED ? 'zeskanowany' : lv >= EXPLORE.SEEN ? 'gwiazda' : 'ukryty';
}
