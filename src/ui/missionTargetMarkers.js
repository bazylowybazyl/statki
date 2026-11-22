// Cele misji do zniszczenia (StoryGame.ui.targets), w zasięgu radaru gracza.
//
// PREZENTACJA PO KOLEI, POTEM SAMA RAMKA (2026-11-20, prośba użytkownika: „podświetlić po kolei elementy, które trzeba
// zniszczyć, potem pokazywać tylko obramówkę … żeby to było bardziej czytelne”): nowy cel nie pojawia się od razu —
// cele wchodzą KOLEJNO, każdy na krok `stepSec` (cele jednej grupy — `marker.group`, np. 12 okrętów z załogą albo fala
// dronów — razem, jednym krokiem): ramka zjeżdża na cel z pulsem i rozchodzącą się obwódką, przez cały krok podpis
// „NAZWA / odległość” (grupa — „GRUPA / ×n · km”). Po kroku cel zostaje z SAMĄ RAMKĄ (narożniki i cienki kwadrat
// w czerwieni wroga — mocniej niż kwadrat IFF zwykłego wroga, src/ui/iffMarkers.js). Podpis wraca tylko pod kursorem
// i przy celu pilnym (`marker.urgent` — np. odliczanie startu okrętu w doku).
// Stan prezentacji trzyma się ID celu (skrypt podmienia rekord przy każdej zmianie podpisu — np. odliczanie; start
// okrętu zmienia mu grupę — bez nowej prezentacji). Cel zdjęty ze skryptu i wskazany znowu albo ten sam byt pod nowym
// ID (nowy etap misji: rząd do taranu → okręty z załogą) przechodzi prezentację od nowa.
//
// BEZ RAMEK NA CAŁY EKRAN (zgłoszenie użytkownika 2026-11-20: „habitat, rdzenie — rzuca kwadrat na cały ekran”):
// ramka jest KWADRATEM o półboku najwyżej `capFrac` × krótszy bok ekranu; cel większy (budowla z bliska) dostaje ramkę
// SKUPIONĄ — mały kwadrat z celownikiem w środku celu (z histerezą przy przejściu). Ramki nie przycina się do krawędzi.
//
// Poza kadrem: grot przy krawędzi (cele jednej grupy przy jednej krawędzi — jeden grot). Rzutowanie, rozmiary, pozy
// renderu i kursor dostarcza gra — działa też z kamerą perspektywy, bez liczenia camera.zoom.
import { drawSelectionLabel, layoutSelectionLabels, measureSelectionLabel } from './commandOverlay.js';
import { isCloakHidden } from '../game/cloak.js';
import { RADAR_RGB } from './radar/radarConfig.js';

// Cele misji to wrogowie — barwa wroga z radaru (tarcza, kwadraty IFF, znaczniki krawędzi, skan X), jedno źródło.
const TARGET_RGB = RADAR_RGB.hostile;
const EDGE_MARGIN = 46;
const EDGE_SPACING = 48;
// Poza kadrem: ta sama grupa na tej samej krawędzi bliżej niż EDGE_CLUSTER px — jeden grot.
const EDGE_CLUSTER = 72;
// Kreska podpisu najwyżej tyle px — dłuższa nie należy już wizualnie do swojej ramki. Podpis pilny / pod kursorem bez
// miejsca znika (ramka zostaje); podpis prezentacji zawsze się rysuje.
const LAYOUT_OPTS = Object.freeze({ maxGap: 52, drop: (label) => !!label.dropable });
const byEdgePosition = (a, b) => a.edge - b.edge || a.edgePos - b.edgePos;

const NEW = 0;
const QUEUED = 1;
const INTRO = 2;
const SETTLED = 3;

/** Strojenie (konsola: window.MissionTargetTune). Czasy w czasie gry [s], wymiary w px kadru. */
export const MISSION_TARGET_TUNE = {
  present: true,     // false — bez prezentacji: każdy cel od razu z samą ramką
  stepSec: 1.3,      // krok prezentacji (cel albo grupa)
  gapSec: 0.15,      // przerwa między krokami
  capFrac: 0.17,     // półbok ramki ≤ capFrac × krótszy bok ekranu …
  capMin: 70,        // … ale nie mniej niż tyle px
  compactHalf: 20,   // półbok ramki skupionej (cel większy niż limit)
  minHalf: 12,       // najmniejszy półbok ramki (punkt z daleka)
  pad: 5,            // zapas ramki wokół obrysu celu
  hoverPad: 8        // kursor w ramce + zapas — podpis
};

function formatKm(meters) {
  const km = meters / 1000;
  return `${km.toFixed(km >= 10 ? 0 : 1).replace('.', ',')} km`;
}

const easeOut = (t) => 1 - (1 - t) * (1 - t);
const clamp01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);

/** Osobny egzemplarz na widok; bufory, kolejka prezentacji i stan podpisów zostają między klatkami. */
export function createMissionTargetMarkers(tune = MISSION_TARGET_TUNE) {
  // Stan per ID celu (klucz mapy `targets`); wpis celu zdjętego ze skryptu znika przy najbliższym rysunku.
  const states = new Map();
  let serial = 0;
  const entries = [];      // cele narysowane w tej klatce (prezentacja i ramki)
  const edges = [];
  const edgeItems = [];
  const labels = [];
  const queue = [];        // cele czekające na swój krok prezentacji (kolejność pierwszego zobaczenia)
  const step = { active: false, t0: 0, group: '', members: [] };
  let nextAt = -Infinity;
  let lastNow = -Infinity;
  const clusterPool = [];
  let clusterCount = 0;
  const p = { x: 0, y: 0, depth: 1 };
  const extents = { hx: 0, hy: 0 };
  const pose = { x: 0, y: 0 };

  const takeCluster = (lead, edge) => {
    let c = clusterPool[clusterCount];
    if (!c) {
      c = { x0: 0, y0: 0, x1: 0, y1: 0, cx: 0, cy: 0, edge: -1, edgePos: 0, angle: 0, title: '', sub: '', len: 0,
        prev: null, place: null, alpha: 1, grow: 0, count: 0, dist: 0, sumPos: 0, lastPos: 0, lead: null, isCluster: true,
        phase: SETTLED, intro: 0, hover: false, dropable: false };
      clusterPool[clusterCount] = c;
    }
    clusterCount++;
    c.lead = lead;
    c.edge = edge;
    c.count = 1;
    c.dist = lead.dist;
    c.angle = lead.angle;
    c.cx = lead.cx; c.cy = lead.cy;
    c.edgePos = lead.edgePos;
    c.sumPos = lead.edgePos;
    c.lastPos = lead.edgePos;
    c.x0 = lead.x0; c.y0 = lead.y0; c.x1 = lead.x1; c.y1 = lead.y1;
    c.phase = lead.phase;
    c.intro = lead.intro;
    c.hover = lead.hover;
    c.prev = null;
    c.place = null;
    lead.cluster = c;
    return c;
  };
  const joinCluster = (c, e) => {
    c.count++;
    if (e.dist < c.dist) c.dist = e.dist;
    if (e.x0 < c.x0) c.x0 = e.x0; if (e.y0 < c.y0) c.y0 = e.y0;
    if (e.x1 > c.x1) c.x1 = e.x1; if (e.y1 > c.y1) c.y1 = e.y1;
    if (e.phase === INTRO) { c.phase = INTRO; c.intro = Math.max(c.intro, e.intro); }
    if (e.hover) c.hover = true;
    e.cluster = c;
  };

  function newEntry() {
    return { x0: 0, y0: 0, x1: 0, y1: 0, cx: 0, cy: 0, title: '', sub: '', len: 0, group: '', dist: 0, idx: 0,
      prev: null, place: null, cluster: null, edge: -1, edgePos: 0, angle: 0,
      phase: NEW, listed: 0, seenAt: -Infinity, t0: 0, intro: 0, compact: false, urgent: false, hover: false,
      dropable: false, groupPlace: null, isCluster: false };
  }

  // Kolejka prezentacji: krok trwa stepSec, potem przerwa gapSec; następny krok bierze pierwszy cel z kolejki
  // widoczny w tej klatce (i cele jego grupy z kolejki, też widoczne).
  function stepPresentation(now) {
    if (step.active && now - step.t0 >= tune.stepSec) {
      for (const e of step.members) if (e.phase === INTRO) e.phase = SETTLED;
      step.members.length = 0;
      step.active = false;
      nextAt = step.t0 + tune.stepSec + tune.gapSec;
    }
    if (step.active || now < nextAt || !queue.length) return;
    let lead = null;
    let w = 0;
    for (let i = 0; i < queue.length; i++) {
      const e = queue[i];
      if (e.phase !== QUEUED) continue;               // zdjęty i wskazany znowu — już poza kolejką
      queue[w++] = e;
      if (!lead && e.seenAt === now) lead = e;
    }
    queue.length = w;
    if (!lead) return;
    step.active = true;
    step.t0 = now;
    step.group = lead.group;
    w = 0;
    for (let i = 0; i < queue.length; i++) {
      const e = queue[i];
      const member = e === lead || (lead.group && e.group === lead.group && e.seenAt === now);
      if (member) {
        e.phase = INTRO;
        e.t0 = now;
        step.members.push(e);
      } else {
        queue[w++] = e;
      }
    }
    queue.length = w;
  }

  return {
    tune,
    /** Narzędzia: stan kolejki prezentacji. */
    stats() { return { queued: queue.length, stepActive: step.active, stepGroup: step.group, stepMembers: step.members.length }; },
    // view: { ship, W, H, radarRange, time, project(x, y, out), halfExtents(marker, out), poseOf?(entity, out),
    //   mouse?: { x, y } | null, blockedRects?, hidden?(entity) }
    // hidden — mgła wojny (SensorSystem.hides): cel, którego strona gracza nie widzi, nie dostaje ramki.
    // poseOf — poza renderu bytu (interpolowana, jak kadłub w obrazie); bez — pozycja z kroku fizyki.
    draw(ctx, targets, view) {
      entries.length = 0;
      edges.length = 0;
      edgeItems.length = 0;
      labels.length = 0;
      clusterCount = 0;
      const ship = view.ship?.pos || view.ship;
      const { W, H } = view;
      const range = Number(view.radarRange);
      if (!targets?.size) {
        // skrypt zdjął wszystkie cele — stan i kolejka od zera (te same ID wskazane później = nowa prezentacja)
        if (states.size) { for (const e of states.values()) e.phase = NEW; states.clear(); }
        queue.length = 0;
        step.active = false;
        step.members.length = 0;
        return 0;
      }
      if (!ship || !(range > 0) || !(W > 0 && H > 0)) return 0;
      const now = Number(view.time) || 0;
      if (now < lastNow - 1) {   // nowa gra / nowy zegar — kolejka od zera
        queue.length = 0;
        step.active = false;
        step.members.length = 0;
        nextAt = -Infinity;
      }
      lastNow = now;
      const minWH = Math.max(1, Math.min(W, H));
      const cap = Math.max(tune.capMin, tune.capFrac * minWH);
      const mouse = view.mouse && Number.isFinite(view.mouse.x) && Number.isFinite(view.mouse.y) ? view.mouse : null;

      // 1. Stan celów: wpis na ID, widoczność i geometria (ramka albo grot).
      serial++;
      for (const [id, marker] of targets) {
        const entity = marker?.entity;
        if (!entity) continue;
        let entry = states.get(id);
        if (!entry) { entry = newEntry(); states.set(id, entry); }
        entry.listed = serial;
        entry.group = marker.group ? String(marker.group) : '';
        entry.urgent = !!marker.urgent;
        if (entity.dead || entity.destroyed || entity._destroyed3D || entity.removed
          || entity.warpedOut || entity.hp <= 0 || isCloakHidden(entity) || view.hidden?.(entity)) continue;
        const base = entity.pos || entity;
        const rp = view.poseOf ? view.poseOf(entity, pose) : null;
        const px = rp ? rp.x : base.x;
        const py = rp ? rp.y : base.y;
        if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
        const dx = px - ship.x, dy = py - ship.y;
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq > range * range) continue;
        view.project(px, py, p);
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;

        entry.seenAt = now;
        if (entry.phase === NEW) {
          if (tune.present) { entry.phase = QUEUED; queue.push(entry); } else entry.phase = SETTLED;
        }
        entry.dist = Math.sqrt(distanceSq);
        entry.title = String(marker.label || '').toUpperCase();
        entry.sub = formatKm(entry.dist);
        entry.cluster = null;
        entry.prev = entry.place;
        entry.len = 0;
        entry.cx = p.x; entry.cy = p.y;
        const behind = p.depth <= 0;
        entry.edge = -1;
        if (behind || p.x < EDGE_MARGIN || p.x > W - EDGE_MARGIN || p.y < EDGE_MARGIN || p.y > H - EDGE_MARGIN) {
          let sx = p.x - W / 2, sy = p.y - H / 2;
          if (behind) { sx = -sx; sy = -sy; }
          if (Math.abs(sx) + Math.abs(sy) < 1e-6) sy = -1;
          const kx = Math.max(1, W / 2 - EDGE_MARGIN) / Math.max(1e-6, Math.abs(sx));
          const ky = Math.max(1, H / 2 - EDGE_MARGIN) / Math.max(1e-6, Math.abs(sy));
          const k = Math.min(kx, ky);
          entry.cx = W / 2 + sx * k; entry.cy = H / 2 + sy * k;
          entry.angle = Math.atan2(sy, sx);
          entry.edge = kx < ky ? (sx < 0 ? 0 : 1) : (sy < 0 ? 2 : 3);
          entry.edgePos = entry.edge < 2 ? entry.cy : entry.cx;
          entry.compact = false;
        } else {
          const ex = p.x, ey = p.y;
          extents.hx = extents.hy = Math.max(1, Number(marker.radius || entity.radius || entity.r) || 14);
          view.halfExtents?.(marker, extents);
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (let i = 0; i < 4; i++) {
            view.project(px + ((i & 1) ? extents.hx : -extents.hx), py + ((i & 2) ? extents.hy : -extents.hy), p);
            if (p.depth <= 0 || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
            x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
            x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
          }
          // Kwadrat z większego z półwymiarów; cel większy niż limit — ramka skupiona w środku celu (z histerezą).
          const raw = Number.isFinite(x0) ? Math.max(x1 - x0, y1 - y0) / 2 + tune.pad : cap * 2;
          entry.compact = entry.compact ? raw > cap * 0.85 : raw > cap;
          const half = entry.compact ? tune.compactHalf : Math.max(tune.minHalf, raw);
          const cx = entry.compact || !Number.isFinite(x0) ? ex : (x0 + x1) / 2;
          const cy = entry.compact || !Number.isFinite(x0) ? ey : (y0 + y1) / 2;
          entry.cx = cx; entry.cy = cy;
          setFrame(entry, cx - half, cy - half, cx + half, cy + half);
        }
        entries.push(entry);
      }

      // Cele zdjęte ze skryptu: wpis znika (z kolejki i kroku też — faza NEW, odrzuca je kolejka i koniec kroku).
      for (const [id, e] of states) {
        if (e.listed === serial) continue;
        e.phase = NEW;
        states.delete(id);
      }

      // 2. Prezentacja: krok po kroku; cele w kolejce jeszcze się nie rysują.
      stepPresentation(now);
      let w = 0;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e.phase !== INTRO && e.phase !== SETTLED) continue;
        e.intro = e.phase === INTRO ? clamp01((now - e.t0) / tune.stepSec) : 0;
        if (e.edge >= 0) edges.push(e);
        e.idx = w;
        entries[w++] = e;
      }
      entries.length = w;

      // 3. Poza kadrem: ta sama grupa blisko siebie na jednej krawędzi — jeden grot.
      edges.sort(byEdgePosition);
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        let joined = false;
        if (e.group) {
          for (let k = edgeItems.length - 1; k >= 0; k--) {
            const item = edgeItems[k];
            if (item.edge !== e.edge) break;
            const lead = item.isCluster ? item.lead : item;
            if (lead.group !== e.group) continue;
            if (e.edgePos - (item.isCluster ? item.lastPos : item.edgePos) > EDGE_CLUSTER) continue;
            const c = item.isCluster ? item : takeCluster(item, item.edge);
            if (!item.isCluster) edgeItems[k] = c;
            joinCluster(c, e);
            c.sumPos += e.edgePos;
            c.lastPos = e.edgePos;
            joined = true;
            break;
          }
        }
        if (!joined) edgeItems.push(e);
      }
      for (const item of edgeItems) {
        if (!item.isCluster) continue;
        item.edgePos = item.sumPos / item.count;
        item.angle = item.lead.angle;
        if (item.edge < 2) { item.cx = item.lead.cx; item.cy = item.edgePos; } else { item.cy = item.lead.cy; item.cx = item.edgePos; }
      }
      // Pozostałe groty rozsuń wzdłuż krawędzi.
      for (let start = 0; start < edgeItems.length;) {
        let end = start + 1;
        while (end < edgeItems.length && edgeItems[end].edge === edgeItems[start].edge) end++;
        const limit = (edgeItems[start].edge < 2 ? H : W) - EDGE_MARGIN;
        const gap = Math.min(EDGE_SPACING, (limit - EDGE_MARGIN) / Math.max(1, end - start - 1));
        let previous = EDGE_MARGIN - gap;
        for (let i = start; i < end; i++) {
          const e = edgeItems[i];
          e.edgePos = Math.max(previous + gap, Math.min(limit - (end - i - 1) * gap, e.edgePos));
          previous = e.edgePos;
          if (e.edge < 2) e.cy = e.edgePos; else e.cx = e.edgePos;
        }
        start = end;
      }
      // Krawędź kadru bywa przykryta radarem / szyną broni. Wskaźnik zostaje tuż nad panelem.
      for (const e of edgeItems) {
        for (const r of view.blockedRects || []) {
          if (e.cx < r.x0 - 12 || e.cx > r.x1 + 12 || e.cy < r.y0 - 12 || e.cy > r.y1 + 12) continue;
          if (e.edge < 2) e.cx = e.edge === 0 ? r.x1 + 18 : r.x0 - 18;
          else e.cy = e.edge === 2 ? r.y1 + 18 : r.y0 - 18;
        }
        setFrame(e, e.cx - 9, e.cy - 9, e.cx + 9, e.cy + 9);
      }

      // 4. Kursor nad ramką albo grotem — podpis.
      for (const e of entries) {
        e.hover = false;
        if (!mouse || e.edge >= 0) continue;
        const hp = tune.hoverPad;
        e.hover = mouse.x >= e.x0 - hp && mouse.x <= e.x1 + hp && mouse.y >= e.y0 - hp && mouse.y <= e.y1 + hp;
      }
      for (const item of edgeItems) {
        const hov = !!mouse && Math.abs(mouse.x - item.cx) <= 18 && Math.abs(mouse.y - item.cy) <= 18;
        item.hover = hov;
        if (item.isCluster) item.lead.hover = hov;
      }

      // 5. Podpisy: krok prezentacji (cel — własny; grupa — jeden wspólny „GRUPA / ×n · km”), cel pilny, kursor.
      let groupLabel = null;
      for (const e of entries) {
        if (e.edge >= 0 && e.cluster) continue;   // członek grota grupy — podpis ma grot (niżej)
        const intro = e.phase === INTRO;
        if (intro && e.group && step.members.length > 1) {
          if (!groupLabel) {
            groupLabel = takeCluster(e, e.edge);
            groupLabel.count = 0;
            groupLabel.dist = Infinity;
          }
          if (groupLabel.edge < 0 && e.edge < 0) {
            if (groupLabel.count === 0 || e.x0 < groupLabel.x0) groupLabel.x0 = e.x0;
            if (groupLabel.count === 0 || e.y0 < groupLabel.y0) groupLabel.y0 = e.y0;
            if (groupLabel.count === 0 || e.x1 > groupLabel.x1) groupLabel.x1 = e.x1;
            if (groupLabel.count === 0 || e.y1 > groupLabel.y1) groupLabel.y1 = e.y1;
          } else if (groupLabel.edge >= 0 && e.edge < 0) {
            // w kadrze jest członek grupy — podpis przy ramce, nie przy grocie
            groupLabel.edge = -1;
            groupLabel.x0 = e.x0; groupLabel.y0 = e.y0; groupLabel.x1 = e.x1; groupLabel.y1 = e.y1;
          }
          groupLabel.count++;
          if (e.dist < groupLabel.dist) groupLabel.dist = e.dist;
          continue;
        }
        if (!(intro || e.urgent || e.hover)) continue;
        e.dropable = !intro;
        e.len = measureSelectionLabel(ctx, e.title, e.sub);
        labels.push(e);
      }
      for (const item of edgeItems) {
        if (!item.isCluster) continue;
        const intro = item.phase === INTRO;
        if (!(intro || item.hover)) continue;
        if (groupLabel && item.lead.group === step.group && intro) continue;   // grupa ma już podpis prezentacji
        item.title = item.lead.group.toUpperCase();
        item.sub = `×${item.count} · ${formatKm(item.dist)}`;
        item.dropable = !intro;
        item.len = measureSelectionLabel(ctx, item.title, item.sub);
        labels.push(item);
      }
      if (groupLabel) {
        groupLabel.title = step.group.toUpperCase();
        groupLabel.sub = `×${step.members.length} · ${formatKm(groupLabel.dist)}`;
        groupLabel.dropable = false;
        groupLabel.phase = INTRO;
        groupLabel.intro = clamp01((now - step.t0) / tune.stepSec);
        groupLabel.prev = groupLabel.lead.groupPlace || null;
        groupLabel.len = measureSelectionLabel(ctx, groupLabel.title, groupLabel.sub);
        labels.push(groupLabel);
      }
      layoutSelectionLabels(labels, W, H, view.blockedRects, LAYOUT_OPTS);
      if (groupLabel) groupLabel.lead.groupPlace = groupLabel.place;

      // 6. Rysunek: ramki (kolejność celów), groty, podpisy.
      ctx.save();
      ctx.setLineDash([]);
      for (const e of entries) {
        if (e.edge >= 0) continue;
        if (e.phase === INTRO) drawIntroFrame(ctx, e, e.intro);
        else drawObjectiveFrame(ctx, e.x0, e.y0, e.x1, e.y1, 0.9, 1.6, e.compact);
      }
      for (const item of edgeItems) drawEdgeArrow(ctx, item, item.phase === INTRO ? item.intro : -1);
      for (const label of labels) {
        if (!label.place) continue;
        let a = 1;
        if (label.phase === INTRO) {
          const k = label.intro;
          a = k < 0.12 ? 0.3 + 0.7 * k / 0.12 : k > 0.85 ? Math.max(0.25, (1 - k) / 0.15) : 1;
        }
        drawSelectionLabel(ctx, label.x0, label.y0, label.x1, label.y1, label.title, label.sub, TARGET_RGB,
          { alpha: a, place: label.place, grow: 0 });
      }
      ctx.restore();
      return entries.length;
    }
  };
}

// Ramka celu po prezentacji: cienki pełny kwadrat i mocne narożniki (wróg zwykły ma sam cienki kwadrat — IFF).
// `compact` — cel większy niż limit: mały kwadrat z czterema kreskami ku środkowi i kropką w środku celu.
function drawObjectiveFrame(ctx, x0, y0, x1, y1, alpha, width, compact, grow = 0) {
  const left = Math.round(x0 - grow) + 0.5;
  const top = Math.round(y0 - grow) + 0.5;
  const right = Math.round(x1 + grow) + 0.5;
  const bottom = Math.round(y1 + grow) + 0.5;
  const w = right - left;
  const h = bottom - top;
  const arm = Math.max(5, Math.min(14, w * 0.28, h * 0.28));
  ctx.save();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = `rgba(0, 0, 0, ${0.4 * alpha})`;
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, w, h);
  ctx.strokeStyle = `rgba(${TARGET_RGB}, ${0.42 * alpha})`;
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, w, h);
  ctx.beginPath();
  ctx.moveTo(left, top + arm); ctx.lineTo(left, top); ctx.lineTo(left + arm, top);
  ctx.moveTo(right - arm, top); ctx.lineTo(right, top); ctx.lineTo(right, top + arm);
  ctx.moveTo(right, bottom - arm); ctx.lineTo(right, bottom); ctx.lineTo(right - arm, bottom);
  ctx.moveTo(left + arm, bottom); ctx.lineTo(left, bottom); ctx.lineTo(left, bottom - arm);
  if (compact) {
    const cx = (left + right) / 2, cy = (top + bottom) / 2, t = Math.min(7, w * 0.22);
    ctx.moveTo(cx, top); ctx.lineTo(cx, top + t);
    ctx.moveTo(cx, bottom); ctx.lineTo(cx, bottom - t);
    ctx.moveTo(left, cy); ctx.lineTo(left + t, cy);
    ctx.moveTo(right, cy); ctx.lineTo(right - t, cy);
  }
  ctx.strokeStyle = `rgba(0, 0, 0, ${0.5 * alpha})`;
  ctx.lineWidth = width + 2.2;
  ctx.stroke();
  ctx.strokeStyle = `rgba(${TARGET_RGB}, ${0.95 * alpha})`;
  ctx.lineWidth = width;
  ctx.stroke();
  if (compact) {
    ctx.fillStyle = `rgba(${TARGET_RGB}, ${0.95 * alpha})`;
    ctx.fillRect(Math.round((left + right) / 2) - 1.5, Math.round((top + bottom) / 2) - 1.5, 3, 3);
  }
  ctx.restore();
}

// Ramka w kroku prezentacji (k = 0…1): zjeżdża na cel z większej, pulsuje, obwódka rozchodzi się i gaśnie,
// lekkie wypełnienie na początku.
function drawIntroFrame(ctx, e, k) {
  const settle = easeOut(clamp01(k / 0.35));
  const grow = (1 - settle) * 22;
  const pulse = 0.5 + 0.5 * Math.cos(k * Math.PI * 4);
  ctx.save();
  const fill = 0.14 * (1 - k);
  if (fill > 0.005) {
    ctx.fillStyle = `rgba(${TARGET_RGB}, ${fill.toFixed(3)})`;
    ctx.fillRect(e.x0 - grow, e.y0 - grow, e.x1 - e.x0 + 2 * grow, e.y1 - e.y0 + 2 * grow);
  }
  const k1 = clamp01(k / 0.7);
  const ring = 6 + 34 * easeOut(k1);
  const ringA = 0.6 * (1 - k1);
  if (ringA > 0.01) {
    ctx.strokeStyle = `rgba(${TARGET_RGB}, ${ringA.toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(e.x0 - ring) + 0.5, Math.round(e.y0 - ring) + 0.5,
      Math.round(e.x1 - e.x0 + 2 * ring), Math.round(e.y1 - e.y0 + 2 * ring));
  }
  ctx.restore();
  drawObjectiveFrame(ctx, e.x0, e.y0, e.x1, e.y1, 0.75 + 0.25 * settle, 2.2 + 0.8 * pulse * settle, e.compact, grow);
}

// Grot przy krawędzi kadru w stronę celu; w kroku prezentacji (k ≥ 0) większy i pulsujący.
function drawEdgeArrow(ctx, e, k) {
  const intro = k >= 0;
  const s = intro ? 1.35 + 0.25 * Math.cos(k * Math.PI * 4) : 1;
  ctx.save();
  ctx.translate(e.cx, e.cy);
  ctx.rotate(e.angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-5 * s, -6 * s); ctx.lineTo(3 * s, 0); ctx.lineTo(-5 * s, 6 * s);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 4.2;
  ctx.stroke();
  ctx.strokeStyle = `rgba(${TARGET_RGB}, ${intro ? 1 : 0.85})`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function setFrame(entry, x0, y0, x1, y1) {
  entry.x0 = x0; entry.y0 = y0; entry.x1 = x1; entry.y1 = y1;
}
