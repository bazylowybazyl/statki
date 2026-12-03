import { getHullRenderSize, resolveHullRenderProfileId } from '../data/ships.js';
import {
  formatAstronomicalUnits,
  formatLocalDistance,
  formatNavigationDistance,
  formatPhysicalVelocityKmS
} from '../config/units.js';
import { drawWreckFieldMarkers } from './wreckFieldMarkers.js';
import { CicBeltLayer, CIC_BELT_TUNE, CIC_BELT_PALETTES, describeCicBeltAt } from './cicBeltLayer.js';
import { createCicTradeLayer } from './cicTradeLayer.js';
import { createCicCoverageLayer } from './cicCoverageLayer.js';

// =============================================================================
// CIC — COMBAT INFORMATION CENTER
// =============================================================================
// Full-screen tactical overlay showing:
// - Radar sweep animation
// - Sensor contacts with NATO-style markers
// - Weapon range rings
// - Targeting queue
// - Long-range engagement controls
// =============================================================================

const CIC_CONFIG = {
  zoomDefault: 0.08,       // CIC map zoom (world units → screen)
  zoomMin: 0.0001,         // farther strategic overview before hitting CIC zoom-out limit
  zoomMax: 0.4,
  zoomSpeed: 0.0004,
  sweepSpeed: 0.6,          // radians per second
  sweepRange: 60000,        // radar sweep max range (world units)
  gridSpacing: 10000,       // world units between grid lines
  silhouetteMinPx: 18,
  colors: {
    bg: 'rgba(4, 12, 24, 0.95)',
    grid: 'rgba(30, 80, 140, 0.25)',
    gridMajor: 'rgba(40, 100, 170, 0.4)',
    sweep: 'rgba(80, 200, 255, 0.15)',
    sweepLine: 'rgba(80, 200, 255, 0.6)',
    friendly: '#4ade80',
    hostile: '#ef4444',
    unknown: '#fbbf24',
    selected: '#38bdf8',
    rangeRing: 'rgba(80, 160, 255, 0.2)',
    text: '#94a3b8',
    textBright: '#e2e8f0',
  }
};

const CIC_FIGHTER_TYPES = new Set(['fighter', 'interceptor', 'drone']);

// Myśliwce 3D (E5): mapa to rzut z góry — maszyna wysoko nad / pod płaszczyzną gry dostaje grot wysokości przy znaczniku
// i liczbę w podpisie („▲340”), od |z| ≥ CIC_ALT_MIN [j.] (ten sam próg co znacznik tarczy radaru — RADAR_TUNE.altMarkMin).
export const CIC_ALT_MIN = 60;
/** Podpis wysokości kontaktu („▲340” / „▼280”) albo '' poniżej progu. */
export function cicAltLabel(alt) {
  const z = Number(alt);
  if (!(z >= CIC_ALT_MIN || z <= -CIC_ALT_MIN)) return '';
  return `${z > 0 ? '▲' : '▼'}${Math.round(Math.abs(z))}`;
}
function drawCicAltChevron(ctx, x, y, up, color) {
  const h = 4;
  const d = up ? -1 : 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + d * h);
  ctx.lineTo(x - h * 0.8, y - d * h * 0.35);
  ctx.lineTo(x + h * 0.8, y - d * h * 0.35);
  ctx.closePath();
  ctx.fill();
}
// TRAVEL TO przyciąga do celu w tylu px mapy od kliknięcia (DECYZJE-2 T1 — index.html: travelSnapAt / travelToSnapped).
const CIC_TRAVEL_SNAP_PX = 28;
/** Podpis celu TRAVEL TO w menu PPM (skrót — menu ma 160 px, „▶ TRAVEL TO” zajmuje ~83 px monospace 11 px: podpis
 * najwyżej 9 znaków ≈ 59 px, odstęp ~10 px; recenzja T ust. 11 — przy 11 znakach podpis wchodził na etykietę). */
const CIC_TRAVEL_HINT_MAX = 9;
const CIC_TRAVEL_HINT_PX = 60;
function cicTravelHint(label) {
  const t = String(label || '').toUpperCase();
  return t.length > CIC_TRAVEL_HINT_MAX ? `${t.slice(0, CIC_TRAVEL_HINT_MAX - 1)}…` : t;
}
const CIC_SILHOUETTE_CACHE = new Map();
const CIC_SOURCE_IDS = new WeakMap();
const EMPTY_CIC_WORLD_FEATURES = Object.freeze([]);
let cicSourceIdSeq = 1;

function readPositiveNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function readSignedNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getEntityScaleX(entity) {
  return Math.max(
    0.0001,
    readPositiveNumber(entity?.visual?.spriteScaleX, readPositiveNumber(entity?.visual?.spriteScale, 1))
  );
}

function getEntityScaleY(entity) {
  return Math.max(
    0.0001,
    readPositiveNumber(entity?.visual?.spriteScaleY, readPositiveNumber(entity?.visual?.spriteScale, 1))
  );
}

function getEntitySpriteRotation(entity) {
  if (Number.isFinite(Number(entity?.visual?.spriteRotation))) return Number(entity.visual.spriteRotation);
  if (Number.isFinite(Number(entity?.capitalProfile?.spriteRotation))) return Number(entity.capitalProfile.spriteRotation);
  if (Number.isFinite(Number(entity?.profile?.spriteRotation))) return Number(entity.profile.spriteRotation);
  return 0;
}

function getEntityHullProfileId(entity) {
  const explicitId = String(entity?.activeHullId || entity?.shipFrame || entity?.shipId || '').trim().toLowerCase();
  if (explicitId) return resolveHullRenderProfileId(explicitId);

  const type = String(entity?.type || '').trim().toLowerCase();
  if (!type) return null;
  if (type.includes('battleship')) return resolveHullRenderProfileId(entity?.isPirate ? 'pirate_battleship' : 'terran_battleship');
  if (type.includes('destroyer')) return resolveHullRenderProfileId(entity?.isPirate ? 'pirate_destroyer' : 'terran_destroyer');
  if (type.includes('frigate')) return resolveHullRenderProfileId(entity?.isPirate ? 'pirate_frigate' : 'terran_frigate');
  if (type === 'supercapital') return resolveHullRenderProfileId('terran_supercapital');
  if (type === 'pirate_supercapital') return resolveHullRenderProfileId('pirate_supercapital');
  if (type === 'carrier') return resolveHullRenderProfileId('terran_carrier');
  if (type === 'capital_carrier') return resolveHullRenderProfileId('capital_carrier');
  return null;
}

function getEntitySpriteSource(entity) {
  const direct = entity?.renderSpriteImage || entity?.spriteImage || entity?.sprite;
  if (direct && readPositiveNumber(direct.width || direct.naturalWidth, 0) > 0) return direct;
  if (entity?.capitalSprite?.ready && entity.capitalSprite.image) return entity.capitalSprite.image;
  const beamImage = entity?.beamHull?.visualImage || entity?.beamHull?.image;
  if (beamImage && readPositiveNumber(beamImage.width || beamImage.naturalWidth, 0) > 0) return beamImage;
  return null;
}

function quantizeCicSize(value) {
  const px = Math.max(2, Number(value) || 2);
  const step = px >= 220 ? 10 : px >= 120 ? 8 : px >= 48 ? 4 : 2;
  return Math.max(2, Math.round(px / step) * step);
}

function getCicSourceId(source) {
  if (!source || typeof source !== 'object') return 'none';
  let id = CIC_SOURCE_IDS.get(source);
  if (!id) {
    id = `src_${cicSourceIdSeq++}`;
    CIC_SOURCE_IDS.set(source, id);
  }
  return id;
}

function getCicTintedSilhouette(source, width, height, tint) {
  if (!source) return null;
  const qW = quantizeCicSize(width);
  const qH = quantizeCicSize(height);
  const key = `${getCicSourceId(source)}|${qW}x${qH}|${tint}`;
  let cached = CIC_SILHOUETTE_CACHE.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = qW;
  canvas.height = qH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, qW, qH);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, 0, 0, qW, qH);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, qW, qH);
  ctx.globalCompositeOperation = 'source-over';
  CIC_SILHOUETTE_CACHE.set(key, canvas);
  return canvas;
}

// Obrys konturu sprite'a (hologram podglądu szyku i celu ruchu): tinta przesunięta w 8 kierunkach,
// środek wycięty samą sylwetką. Płótno ma margines CIC_OUTLINE_PAD px z każdej strony.
const CIC_OUTLINE_PAD = 2;
function getCicOutlineSilhouette(source, width, height, tint) {
  const filled = getCicTintedSilhouette(source, width, height, tint);
  if (!filled) return null;
  const key = `outline|${getCicSourceId(source)}|${filled.width}x${filled.height}|${tint}`;
  let cached = CIC_SILHOUETTE_CACHE.get(key);
  if (cached) return cached;
  const pad = CIC_OUTLINE_PAD;
  const canvas = document.createElement('canvas');
  canvas.width = filled.width + pad * 2;
  canvas.height = filled.height + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const step = 1.25;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    ctx.drawImage(filled, pad + Math.cos(a) * step, pad + Math.sin(a) * step);
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(filled, pad, pad);
  ctx.globalCompositeOperation = 'source-over';
  CIC_SILHOUETTE_CACHE.set(key, canvas);
  return canvas;
}

// Akcent sylwetki z poświatą (shadowBlur w kanwie pomocniczej, raz na kanwę akcentu i barwę poświaty).
const CIC_GLOW_SILHOUETTES = new WeakMap();
function getCicGlowSilhouette(accentCanvas, glowColor) {
  if (!accentCanvas || !glowColor) return null;
  let byColor = CIC_GLOW_SILHOUETTES.get(accentCanvas);
  if (!byColor) { byColor = new Map(); CIC_GLOW_SILHOUETTES.set(accentCanvas, byColor); }
  let cached = byColor.get(glowColor);
  if (cached !== undefined) return cached;
  const blur = Math.max(4, Math.min(18, Math.max(accentCanvas.width, accentCanvas.height) * 0.08));
  const pad = Math.ceil(blur * 1.5);
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const g = canvas?.getContext('2d');
  if (!g) { byColor.set(glowColor, null); return null; }
  canvas.width = accentCanvas.width + pad * 2;
  canvas.height = accentCanvas.height + pad * 2;
  g.shadowColor = glowColor;
  g.shadowBlur = blur;
  g.drawImage(accentCanvas, pad, pad);
  cached = { canvas, pad };
  byColor.set(glowColor, cached);
  return cached;
}

// Stemple poświat (planety, znacznik statku): radialny gradient barwy pieczony raz na barwę.
const CIC_GLOW_STAMPS = new Map();
function cicGlowStamp(color) {
  let c = CIC_GLOW_STAMPS.get(color);
  if (c) return c;
  const S = 64;
  c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, S * 0.04, S / 2, S / 2, S / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.55;
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  CIC_GLOW_STAMPS.set(color, c);
  return c;
}

// Słońce: 0 — korona (dawny gradient poświaty), 1 — tarcza. Tarcza 256 px z marginesem CIC_SUN_DISC_PAD (przy
// gigantycznym słońcu tarcza ma na mapie setki px — bez marginesu skraj stempla ścinał górę i dół koła).
const CIC_SUN_STAMPS = [null, null];
const CIC_SUN_DISC_PAD = 3;
function cicSunStamp(kind) {
  if (CIC_SUN_STAMPS[kind]) return CIC_SUN_STAMPS[kind];
  const S = kind ? 256 : 128;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const h = S / 2;
  const grad = g.createRadialGradient(h, h, kind ? 0 : h * 0.06, h, h, kind ? h - CIC_SUN_DISC_PAD : h);
  if (kind) {
    grad.addColorStop(0, '#fff8e0');
    grad.addColorStop(0.5, '#ffe080');
    grad.addColorStop(0.97, '#ff9920');
    grad.addColorStop(1, 'rgba(255, 153, 32, 0)');
  } else {
    grad.addColorStop(0, 'rgba(255, 220, 100, 0.35)');
    grad.addColorStop(0.4, 'rgba(255, 180, 60, 0.12)');
    grad.addColorStop(1, 'rgba(255, 140, 30, 0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  CIC_SUN_STAMPS[kind] = c;
  return c;
}

function getEntityHullMetrics(entity, zoom) {
  const scaleX = getEntityScaleX(entity);
  const scaleY = getEntityScaleY(entity);

  let worldW = 0;
  let worldH = 0;

  const hullGrid = entity?.beamHull;
  const gridW = readPositiveNumber(hullGrid?.srcWidth, 0);
  const gridH = readPositiveNumber(hullGrid?.srcHeight, 0);
  if (gridW > 0 && gridH > 0) {
    worldW = gridW * scaleX;
    worldH = gridH * scaleY;
  }

  if (!(worldW > 0 && worldH > 0)) {
    const entityW = readPositiveNumber(entity?.w, 0);
    const entityH = readPositiveNumber(entity?.h, 0);
    if (entityW > 0 && entityH > 0) {
      worldW = entityW * scaleX;
      worldH = entityH * scaleY;
    }
  }

  if (!(worldW > 0 && worldH > 0)) {
    const profileId = getEntityHullProfileId(entity);
    if (profileId) {
      const source = getEntitySpriteSource(entity);
      const srcW = readPositiveNumber(source?.naturalWidth || source?.width, 0);
      const srcH = readPositiveNumber(source?.naturalHeight || source?.height, 0);
      const size = getHullRenderSize(profileId, srcW, srcH);
      worldW = readPositiveNumber(size?.w, worldW) * scaleX;
      worldH = readPositiveNumber(size?.h, worldH) * scaleY;
    }
  }

  if (!(worldW > 0 && worldH > 0)) {
    const baseR = Math.max(1, readPositiveNumber(entity?.radius, readPositiveNumber(entity?.r, 14)));
    if (entity?.capitalProfile) {
      worldW = Math.max(worldW, baseR * Math.max(1.2, readPositiveNumber(entity.capitalProfile.lengthScale, 3.2)));
      worldH = Math.max(worldH, baseR * Math.max(1.0, readPositiveNumber(entity.capitalProfile.widthScale, 1.2)));
    } else {
      worldW = Math.max(worldW, baseR * 2);
      worldH = Math.max(worldH, baseR * 2);
    }
  }

  return {
    worldW,
    worldH,
    drawW: worldW * zoom,
    drawH: worldH * zoom
  };
}

export function getCicEntityHullMetrics(entity, zoom) {
  return getEntityHullMetrics(entity, zoom);
}

// Obraz kadłuba i obrót sprite'a — echo „w kształcie kadłuba” na radarze kokpitu (src/ui/radar/).
export function getCicEntitySpriteSource(entity) {
  return getEntitySpriteSource(entity);
}

export function getCicEntitySpriteRotation(entity) {
  return getEntitySpriteRotation(entity);
}

// Połowy boków prostokąta ekranu (osiowego) opisanego na obróconym kadłubie — ramka zaznaczenia
// jednostek (src/ui/commandOverlay.js). 0 / 0, gdy kadłub nie ma wymiarów.
/**
 * Półwymiary ramki kadłuba na ekranie [px]; roll — obrót kadru (kąt ekranu = kąt świata − roll; CIC: 0); ys — skala
 * pionowa płaszczyzny gry przy pochylonej kamerze (cos tilt, src/ui/planeShapes.js; CIC i widok z góry: 1).
 */
export function getCicEntityScreenHalfExtents(entity, zoom, out = { hx: 0, hy: 0 }, roll = 0, ys = 1) {
  const metrics = getEntityHullMetrics(entity, zoom);
  const w = metrics.drawW;
  const h = metrics.drawH;
  if (!(w > 0 && h > 0)) {
    out.hx = 0;
    out.hy = 0;
    return out;
  }
  const angle = readSignedNumber(entity?.angle, 0) + getEntitySpriteRotation(entity) - (Number(roll) || 0);
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  out.hx = (w * c + h * s) * 0.5;
  out.hy = (w * s + h * c) * 0.5;
  if (ys > 0 && ys < 1) out.hy *= ys;
  return out;
}

function getContactPalette(isSelected, friendly, hostile) {
  if (isSelected) {
    return {
      marker: CIC_CONFIG.colors.selected,
      body: 'rgba(14, 34, 48, 0.96)',
      accent: 'rgba(56, 189, 248, 0.72)',
      glow: 'rgba(56, 189, 248, 0.52)'
    };
  }
  if (friendly) {
    return {
      marker: CIC_CONFIG.colors.friendly,
      body: 'rgba(10, 30, 18, 0.96)',
      accent: 'rgba(74, 222, 128, 0.64)',
      glow: 'rgba(74, 222, 128, 0.36)'
    };
  }
  if (hostile) {
    return {
      marker: CIC_CONFIG.colors.hostile,
      body: 'rgba(38, 12, 16, 0.96)',
      accent: 'rgba(239, 68, 68, 0.68)',
      glow: 'rgba(239, 68, 68, 0.36)'
    };
  }
  return {
    marker: CIC_CONFIG.colors.unknown,
    body: 'rgba(36, 30, 12, 0.96)',
    accent: 'rgba(251, 191, 36, 0.68)',
    glow: 'rgba(251, 191, 36, 0.34)'
  };
}

function finiteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clampUnit(value) {
  return Math.max(-1, Math.min(1, value));
}

export function createCicHudRadarModel({
  ship = null,
  npcs = [],
  SensorSystem = null,
  asteroidField = null,
  asteroids = null,
  lockedTargets = [],
  selectedTarget = null,
  worldFeatures = null,
  range = CIC_CONFIG.sweepRange,
  asteroidRange = range,
  maxContacts = 64,
  maxAsteroidContacts = 24,
  sweepAngle = 0
} = {}) {
  const shipPos = ship?.pos || ship || { x: 0, y: 0 };
  const shipX = finiteNumber(shipPos.x, 0);
  const shipY = finiteNumber(shipPos.y, 0);
  const safeRange = Math.max(1, finiteNumber(range, CIC_CONFIG.sweepRange));
  const safeAsteroidRange = Math.min(
    safeRange,
    Math.max(0, finiteNumber(asteroidRange, safeRange))
  );
  const contactLimit = Math.max(0, Math.floor(finiteNumber(maxContacts, 64)));
  const asteroidLimit = Math.max(0, Math.floor(finiteNumber(maxAsteroidContacts, 24)));
  const awareness = SensorSystem?.AWARENESS || CIC_CONFIG.AWARENESS || { HIDDEN: 0, GHOST: 1, DETECTED: 2, TRACKED: 3 };
  const detected = Number.isFinite(Number(awareness.DETECTED)) ? Number(awareness.DETECTED) : 2;
  const locks = new Set(Array.isArray(lockedTargets) ? lockedTargets : []);
  const contacts = [];

  function pushContact(contact) {
    const x = finiteNumber(contact.x, shipX);
    const y = finiteNumber(contact.y, shipY);
    const dx = x - shipX;
    const dy = y - shipY;
    const distance = Math.hypot(dx, dy);
    if (distance > safeRange) return;
    contacts.push({
      ...contact,
      x,
      y,
      dx,
      dy,
      distance,
      nx: clampUnit(dx / safeRange),
      ny: clampUnit(dy / safeRange),
      screenX: 0,
      screenY: 0,
      hitRadius: 16
    });
  }

  const list = Array.isArray(npcs) ? npcs : [];
  for (let i = 0; i < list.length; i++) {
    const npc = list[i];
    if (!npc || npc.dead) continue;
    const vis = SensorSystem?.getVisibility ? SensorSystem.getVisibility(npc) : { awareness: npc._sensorAwareness || 0 };
    const contactAwareness = finiteNumber(vis?.awareness, 0);
    const isLocked = locks.has(npc);
    const isSelected = selectedTarget === npc;
    // Mgła wojny (SensorSystem.hides): namiar ani zaznaczenie nie pokazują tego, czego strona gracza nie widzi.
    if (SensorSystem?.hides?.(npc)) continue;
    if (contactAwareness < detected && !isLocked && !isSelected) continue;

    pushContact({
      entity: npc,
      type: npc.type || 'unknown',
      subType: npc.subType || '',
      friendly: !!npc.friendly,
      hostile: !npc.friendly,
      isCapital: !!npc.isCapitalShip,
      radius: npc.radius || npc.r || 14,
      hp: npc.hp,
      maxHp: npc.maxHp,
      shield: npc.shield,
      awareness: contactAwareness,
      locked: isLocked,
      selected: isSelected,
      isGhost: false,
      x: npc.x,
      y: npc.y,
      // myśliwce 3D (E5): wysokość maszyny nad płaszczyzną gry (mapa — rzut z góry + znacznik i liczba wysokości)
      alt: npc.fighter === true && Number.isFinite(npc.z) ? npc.z : 0
    });
  }

  let asteroidList = Array.isArray(asteroids) ? asteroids : null;
  if (!asteroidList && asteroidLimit > 0 && safeAsteroidRange > 0 && asteroidField?.queryRadius) {
    asteroidList = asteroidField.queryRadius(shipX, shipY, safeAsteroidRange) || [];
  }
  if (Array.isArray(asteroidList) && asteroidLimit > 0) {
    const nearbyAsteroids = [];
    for (let i = 0; i < asteroidList.length; i++) {
      const asteroid = asteroidList[i];
      if (!asteroid || asteroid.alive === false || asteroid.dead) continue;
      const x = finiteNumber(asteroid.worldX ?? asteroid.x, shipX);
      const y = finiteNumber(asteroid.worldY ?? asteroid.y, shipY);
      const distance = Math.hypot(x - shipX, y - shipY);
      if (distance > safeAsteroidRange) continue;
      nearbyAsteroids.push({ asteroid, x, y, distance });
    }
    nearbyAsteroids.sort((a, b) => a.distance - b.distance);

    const limit = Math.min(asteroidLimit, nearbyAsteroids.length);
    for (let i = 0; i < limit; i++) {
      const entry = nearbyAsteroids[i];
      const asteroid = entry.asteroid;
      pushContact({
        entity: asteroid,
        type: 'asteroid',
        subType: asteroid.type || '',
        sizeClass: asteroid.size || '',
        friendly: false,
        hostile: false,
        isCapital: false,
        isAsteroid: true,
        radius: asteroid.scale || asteroid.radius || asteroid.r || 14,
        hp: asteroid.hp,
        maxHp: asteroid.hpMax,
        awareness: detected,
        locked: locks.has(asteroid),
        selected: selectedTarget === asteroid,
        isGhost: false,
        x: entry.x,
        y: entry.y
      });
    }
  }

  const ghosts = SensorSystem?.getGhosts ? SensorSystem.getGhosts() : null;
  if (ghosts?.forEach) {
    ghosts.forEach((ghost) => {
      if (!ghost) return;
      pushContact({
        entity: null,
        radarTrackSource: ghost,
        type: ghost.type || 'unknown',
        subType: ghost.subType || '',
        friendly: false,
        hostile: true,
        isCapital: !!ghost.isCapital,
        radius: ghost.radius || 14,
        awareness: awareness.GHOST || 1,
        locked: false,
        selected: false,
        isGhost: true,
        x: ghost.x,
        y: ghost.y
      });
    });
  }

  contacts.sort((a, b) => {
    const ap = (a.locked || a.selected) ? 0 : (a.isAsteroid ? 2 : (a.isGhost ? 3 : 1));
    const bp = (b.locked || b.selected) ? 0 : (b.isAsteroid ? 2 : (b.isGhost ? 3 : 1));
    if (ap !== bp) return ap - bp;
    return a.distance - b.distance;
  });

  if (contacts.length > contactLimit) contacts.length = contactLimit;

  for (let i = 0; i < contacts.length; i++) {
    const contact = contacts[i];
    if (!contact?.entity || contact.isAsteroid || contact.isGhost) continue;
    const metrics = getEntityHullMetrics(contact.entity, 1);
    contact.hullWorldW = metrics.worldW;
    contact.hullWorldH = metrics.worldH;
    contact.angle = finiteNumber(contact.entity.angle ?? contact.entity.a, 0);
    contact.spriteRotation = getEntitySpriteRotation(contact.entity);
  }

  const playerMetrics = ship ? getEntityHullMetrics(ship, 1) : null;
  const playerHull = ship && playerMetrics ? {
    entity: ship,
    hullWorldW: playerMetrics.worldW,
    hullWorldH: playerMetrics.worldH,
    angle: finiteNumber(ship.angle ?? ship.a, 0),
    spriteRotation: getEntitySpriteRotation(ship)
  } : null;

  let hostile = 0;
  let friendly = 0;
  let ghost = 0;
  let asteroid = 0;
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    if (c.isAsteroid) asteroid++;
    else if (c.isGhost) ghost++;
    else if (c.friendly) friendly++;
    else if (c.hostile) hostile++;
  }

  return {
    range: safeRange,
    sweepAngle: finiteNumber(sweepAngle, 0),
    originX: shipX,
    originY: shipY,
    heading: finiteNumber(ship?.angle ?? ship?.a, 0),
    playerHull,
    worldFeatures: Array.isArray(worldFeatures) ? worldFeatures : EMPTY_CIC_WORLD_FEATURES,
    contacts,
    counts: {
      total: contacts.length,
      hostile,
      friendly,
      ghost,
      asteroid
    }
  };
}

// Hologram podglądu szyku / celu ruchu (z `outline: true`): blade wypełnienie i obrys w kolorach
// nakładek dowodzenia (src/ui/commandOverlay.js — ruch gracza jaśniejszy, skrzydło cyjan).
export function getCicPlacementGhostPalette({ player = false } = {}) {
  return player
    ? {
      marker: '#9fdcff',
      body: 'rgba(159, 220, 255, 0.13)',
      accent: 'rgba(159, 220, 255, 0.95)',
      glow: 'rgba(159, 220, 255, 0.5)'
    }
    : {
      marker: '#5cc8ff',
      body: 'rgba(92, 200, 255, 0.11)',
      accent: 'rgba(92, 200, 255, 0.9)',
      glow: 'rgba(92, 200, 255, 0.45)'
    };
}

function canDrawContactSilhouette(entity, contact, metrics, isSystemScale) {
  if (!entity || isSystemScale || contact?.isGhost) return false;
  if (entity.fighter || CIC_FIGHTER_TYPES.has(String(entity?.type || '').toLowerCase())) return false;
  const trackedAwareness = window.SensorSystem?.AWARENESS?.TRACKED || 3;
  if (Number.isFinite(Number(contact?.awareness)) && Number(contact.awareness) < trackedAwareness) return false;
  if (!getEntitySpriteSource(entity)) return false;
  return Math.max(metrics.drawW, metrics.drawH) >= CIC_CONFIG.silhouetteMinPx;
}

function drawShipSilhouette(ctx, entity, screenX, screenY, metrics, palette, accentAlpha = 0.22, options = {}) {
  const source = getEntitySpriteSource(entity);
  if (!source) return false;

  const drawW = Math.max(8, Number(metrics?.drawW) || 0);
  const drawH = Math.max(8, Number(metrics?.drawH) || 0);
  if (!(drawW > 0 && drawH > 0)) return false;

  const bodyCanvas = getCicTintedSilhouette(source, drawW, drawH, palette.body);
  if (!bodyCanvas) return false;
  const accentCanvas = getCicTintedSilhouette(source, drawW, drawH, palette.accent);

  ctx.save();
  ctx.translate(screenX, screenY);
  const angle = Number.isFinite(Number(options?.angle))
    ? Number(options.angle)
    : readSignedNumber(entity?.angle, 0);
  // sylwetka leży na płaszczyźnie gry: pochylona kamera ściska ją w pionie (options.ys = cos tilt), obrót kadru
  // odejmuje roll (CIC — widok z góry bez obrotu: 1 i 0)
  const ys = Number(options?.ys);
  if (ys > 0 && ys < 1) ctx.scale(1, ys);
  ctx.rotate(angle - (Number(options?.roll) || 0) + getEntitySpriteRotation(entity));
  ctx.globalAlpha = readPositiveNumber(options?.alpha, 0.98);
  ctx.drawImage(bodyCanvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  if (options?.outline) {
    // Hologram: blade wypełnienie (body) i ostry obrys konturu w kolorze akcentu.
    const outline = getCicOutlineSilhouette(source, drawW, drawH, palette.accent);
    if (outline) {
      const sx = drawW / (outline.width - CIC_OUTLINE_PAD * 2);
      const sy = drawH / (outline.height - CIC_OUTLINE_PAD * 2);
      ctx.globalAlpha = accentAlpha;
      ctx.drawImage(outline, -drawW * 0.5 - CIC_OUTLINE_PAD * sx, -drawH * 0.5 - CIC_OUTLINE_PAD * sy, outline.width * sx, outline.height * sy);
    }
  } else if (accentCanvas) {
    // akcent z poświatą upieczoną raz (dawniej shadowBlur przy każdym rysunku każdego kontaktu)
    ctx.globalAlpha = accentAlpha;
    const glow = getCicGlowSilhouette(accentCanvas, palette.glow);
    if (glow) {
      const sx = drawW / accentCanvas.width;
      const sy = drawH / accentCanvas.height;
      ctx.drawImage(glow.canvas, -drawW * 0.5 - glow.pad * sx, -drawH * 0.5 - glow.pad * sy, glow.canvas.width * sx, glow.canvas.height * sy);
    } else {
      ctx.drawImage(accentCanvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    }
  }
  ctx.restore();
  return true;
}

export function drawCicShipSilhouette(ctx, entity, screenX, screenY, metrics, palette, options = {}) {
  return drawShipSilhouette(
    ctx,
    entity,
    screenX,
    screenY,
    metrics,
    palette,
    readPositiveNumber(options?.accentAlpha, 0.22),
    options
  );
}

let cicActive = false;
let cicZoom = CIC_CONFIG.zoomDefault;
let cicTargetZoom = CIC_CONFIG.zoomDefault;  // smooth zoom target
let cicPanX = 0, cicPanY = 0; // offset from ship
let cicTargetPanX = 0, cicTargetPanY = 0; // smooth pan targets
let cicSweepAngle = 0;
let cicSelectedTarget = null;       // backward-compat alias → cicSelectedContacts[0]
let cicSelectedContacts = [];       // multi-select (contact objects, not entities)
let cicDragging = false;
let cicDragButton = -1;             // which button is dragging
let cicDragMoved = false;
let cicDragStart = { x: 0, y: 0 };
let cicMouseWorld = { x: 0, y: 0 };
let cicMouseInView = false;           // kursor ruszył się nad CIC (wiersz KURSOR w panelu)

// Box-select state (LMB rubber-band)
let cicBoxSelecting = false;
let cicBoxStart = { x: 0, y: 0 };  // screen coords
let cicBoxEnd   = { x: 0, y: 0 };  // screen coords

// System view blend: 0 = tactical, 1 = full system (derived from zoom level)
const SYSTEM_ZOOM_START = 0.006;  // start blending toward system view
const SYSTEM_ZOOM_FULL  = 0.0008; // fully in system view
let cicSystemBlend = 0;           // current blend factor (smoothed)

// Context menu state (right-click)
// items: array of { label, action: 'attack'|'move'|'travel'|'drone'|'recallDrones'|null (disabled) }
let cicContextMenu = {
  open: false,
  screenX: 0, screenY: 0,
  worldX: 0, worldY: 0,
  targetEntity: null,   // non-null when opened on enemy contact
  items: [],
};

// WSAD pan keys currently held
const cicKeys = new Set();

// Contact list refreshed each frame
let cicContacts = [];

// Pasy asteroid na mapie (kafle gęstości pola pasa gry — src/ui/cicBeltLayer.js); widok klatki bez alokacji.
const cicBeltLayer = new CicBeltLayer({ getField: () => window.__beltWorld?.field || null });
const CIC_BELT_VIEW = { W: 0, H: 0, cx: 0, cy: 0, viewX: 0, viewY: 0, zoom: 1, blend: 0 };
if (typeof window !== 'undefined') window.CicBeltTune = CIC_BELT_TUNE;
// Warstwa pasów nie może zatrzymać pętli gry (wyjątek w rysunku CIC = koniec klatek): błąd raz do konsoli.
let cicBeltLayerFailed = false;
// Komputer handlowy (E7, src/ui/cicTradeLayer.js) — warstwa „HANDEL”; dane z ruchu v2 przez `setTradeSource`.
const cicTradeLayer = createCicTradeLayer();
// Mgła wojny w warstwie handlu: port ukryty jak znacznik stacji (`SensorSystem.hides`, drawStationMarkers).
cicTradeLayer.setHiddenTest(portId => {
  const list = window.stations;
  if (!Array.isArray(list) || !window.SensorSystem?.hides) return false;
  for (const st of list) if (st && st.id === portId) return !!window.SensorSystem.hides(st);
  return false;
});
let cicTradeLayerFailed = false;
function cicTradeLayerFail(e) {
  if (!cicTradeLayerFailed) console.error('[CIC] warstwa handlu:', e);
  cicTradeLayerFailed = true;
}
// Zasięgi radarów (prototyp ?radarZasiegi, src/ui/cicCoverageLayer.js) — warstwa „ZASIĘGI”; obraz czujników z gry
// przez `setCoverageSource`. Rzut mapy bez alokacji: pola widoku ustawia draw() co klatkę.
const cicCoverageLayer = createCicCoverageLayer();
let cicCoverageLayerFailed = false;
function cicCoverageLayerFail(e) {
  if (!cicCoverageLayerFailed) console.error('[CIC] warstwa zasięgów:', e);
  cicCoverageLayerFailed = true;
}
const CIC_COV_VIEW = {
  W: 0, H: 0, ox: 0, oy: 0, cx: 0, cy: 0, zoom: 1, roll: 0, player: null,
  project(x, y, out) { out.x = this.cx + (x - this.ox) * this.zoom; out.y = this.cy + (y - this.oy) * this.zoom; return out; },
  // poza bieżąca — warstwa woła tylko dla bytu zidentyfikowanego w zasięgu wzroku (mgła wojny nietknięta)
  poseOf(e, out) { out.x = finiteNumber(e.pos?.x ?? e.x, 0); out.y = finiteNumber(e.pos?.y ?? e.y, 0); out.angle = finiteNumber(e.angle, 0); return true; },
  hullHalf(e, out) { return getCicEntityScreenHalfExtents(e, this.zoom, out); }
};

function cicBeltLayerFail(e) {
  if (cicBeltLayerFailed) return;
  cicBeltLayerFailed = true;
  console.error('[CIC] warstwa pasów asteroid:', e);
}

export const CICDisplay = {
  get active() { return cicActive; },

  toggle() {
    cicActive = !cicActive;
    if (cicActive) {
      cicPanX = 0; cicPanY = 0;
      cicTargetPanX = 0; cicTargetPanY = 0;
      cicZoom = CIC_CONFIG.zoomDefault;
      cicTargetZoom = CIC_CONFIG.zoomDefault;
      cicSelectedTarget = null;
      cicSelectedContacts = [];
      cicBoxSelecting = false;
      cicSystemBlend = 0;
    } else {
      cicKeys.clear();
      cicMouseInView = false;
      cicBeltLayer.releaseCache();
    }
    return cicActive;
  },

  close() {
    cicActive = false;
    cicMouseInView = false;
    cicBeltLayer.releaseCache();   // kanwa pamięci kadru (rozmiar ekranu) — kafle zostają
    cicSystemBlend = 0;
    cicBoxSelecting = false;
    cicSelectedContacts = [];
    cicContextMenu.open = false;
    cicKeys.clear();
  },
  open() {
    cicActive = true;
    cicPanX = 0; cicPanY = 0;
    cicTargetPanX = 0; cicTargetPanY = 0;
    cicZoom = CIC_CONFIG.zoomDefault;
    cicTargetZoom = CIC_CONFIG.zoomDefault;
    cicSelectedContacts = [];
    cicSystemBlend = 0;
  },

  getSelectedTarget()  { return cicSelectedContacts[0]?.entity || cicSelectedTarget || null; },
  getSelectedTargets() { return cicSelectedContacts.map(c => c.entity).filter(Boolean); },

  /** Komputer handlowy (warstwa „HANDEL”, klawisz H w CIC): trasy, porty, okazje z ruchu v2. */
  toggleTrade() { return cicTradeLayer.toggle(); },
  get tradeEnabled() { return cicTradeLayer.enabled; },
  /** Źródło danych: `() => Promise<summary>` (most ruchu v2 — `requestTradeSummary`). */
  setTradeSource(fn) { cicTradeLayer.setSource(fn); },
  /** Kupcy towaru w panelu HANDEL (E23a): `{ cargo: () => ładownia, partners: (towar, ilość) => wynik }`. */
  setTradePartnerSource(src) { cicTradeLayer.setPartnerSource(src); },
  /** Wybór towaru w sekcji „KUPCY TOWARU” wprost (narzędzia). */
  selectTradePartnerKey(key) { return cicTradeLayer.selectPartnerKey(key); },
  tradeStats() { return cicTradeLayer.stats(); },

  /** Zasięgi radarów (warstwa „ZASIĘGI”, klawisz Z w CIC; prototyp ?radarZasiegi): strefy radarów wroga i własne. */
  toggleCoverage() { return cicCoverageLayer.toggle(); },
  get coverageEnabled() { return cicCoverageLayer.enabled; },
  get coverageAvailable() { return cicCoverageLayer.hasSource; },
  /** Źródło: `() => obraz czujników` (src/game/sensorPicture.js) albo null. */
  setCoverageSource(fn) { cicCoverageLayer.setSource(fn); },
  coverageStats() { return cicCoverageLayer.stats(); },

  /** Jump to system view (V key) — sets target zoom to system level */
  toggleSystemView() {
    if (!cicActive) return;
    if (cicSystemBlend > 0.5) {
      // Already in system view → animate back to tactical
      cicTargetZoom = CIC_CONFIG.zoomDefault;
      cicTargetPanX = 0;
      cicTargetPanY = 0;
    } else {
      // Jump to system view: compute zoom to fit outermost orbit
      const planets = window.planets;
      const SUN = window.SUN;
      const ship = window.ship;
      let maxOrbit = 100000;
      if (planets) {
        for (const pl of planets) {
          if (pl && pl.orbitRadius > maxOrbit) maxOrbit = pl.orbitRadius;
        }
      }
      const fitZoom = Math.min(window.innerWidth, window.innerHeight) * 0.42 / (maxOrbit * 1.2);
      cicTargetZoom = fitZoom;
      // Center on sun but offset so player stays in view (no hard re-center)
      if (SUN && ship) {
        const sunOffX = SUN.x - ship.pos.x;
        const sunOffY = SUN.y - ship.pos.y;
        cicTargetPanX = sunOffX * 0.5;
        cicTargetPanY = sunOffY * 0.5;
      }
    }
  },

  get isSystemView() { return cicSystemBlend > 0.3; },

  /** Narzędzia (scripts/webgpu/cic-gra.mjs): widok bez animacji — zoom i przesunięcie od statku [j.]. */
  setView({ zoom, panX, panY, instant = true } = {}) {
    if (Number.isFinite(zoom) && zoom > 0) {
      // bez dolnej granicy kółka: widok układu (V) też schodzi poniżej zoomMin
      cicTargetZoom = Math.min(CIC_CONFIG.zoomMax, zoom);
      if (instant) cicZoom = cicTargetZoom;
    }
    if (Number.isFinite(panX)) { cicTargetPanX = panX; if (instant) cicPanX = panX; }
    if (Number.isFinite(panY)) { cicTargetPanY = panY; if (instant) cicPanY = panY; }
    if (instant) {
      cicSystemBlend = Math.max(0, Math.min(1,
        (SYSTEM_ZOOM_START - cicZoom) / (SYSTEM_ZOOM_START - SYSTEM_ZOOM_FULL)));
    }
  },
  getView() { return { zoom: cicZoom, panX: cicPanX, panY: cicPanY, blend: cicSystemBlend }; },
  /** Stan warstwy pasów (kafle, wypiek) — narzędzia i konsola. */
  beltStats() { return { ...cicBeltLayer.stats }; },

  /** WSAD key pressed — returns true if consumed */
  onKeyDown(code) {
    if (!cicActive) return false;
    if (code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD') {
      cicKeys.add(code);
      return true;
    }
    return false;
  },

  /** WSAD key released */
  onKeyUp(code) {
    cicKeys.delete(code);
  },

  /** Handle mouse wheel in CIC — proportional zoom, continuous range */
  onWheel(deltaY) {
    if (!cicActive) return;
    const factor = 1 - deltaY * 0.0015;
    cicTargetZoom = Math.max(CIC_CONFIG.zoomMin, Math.min(CIC_CONFIG.zoomMax, cicTargetZoom * factor));
  },

  /** Handle mouse down in CIC */
  onMouseDown(x, y, button) {
    if (!cicActive) return false;

    // Any click closes the context menu first
    if (cicContextMenu.open && button !== 2) {
      const ITEM_H = 26, MENU_W = 160;
      const mx = cicContextMenu.screenX, my = cicContextMenu.screenY;
      const menuH = cicContextMenu.items.length * ITEM_H;
      if (x >= mx && x <= mx + MENU_W && y >= my && y <= my + menuH) {
        const idx = Math.floor((y - my) / ITEM_H);
        const item = cicContextMenu.items[idx];
        if (item && item.action) {
          const { worldX, worldY, targetEntity } = cicContextMenu;
          if (item.action === 'attack' && window.cicAttackOrder) {
            if (targetEntity) {
              window.cicAttackOrder(targetEntity);
            } else if (cicSelectedContacts.length > 0 && window.cicGroupAttackOrder) {
              window.cicGroupAttackOrder(cicSelectedContacts.map(c => c.entity).filter(Boolean));
            }
          } else if (item.action === 'move') {
            // Kształt createMoveCommand (worldCommandMenu.js): autopilot i linia rozkazu czytają `target`
            // — dawne { type: 'moveTo', x, y } nie ruszało statku i nie miało linii.
            if (window.ship) window.ship.command = { type: 'move', target: { x: worldX, y: worldY }, arrival: 90 };
          } else if (item.action === 'travel') {
            // TRAVEL TO (index.html: setTravelTarget) — napęd dobiera podróż (warp odcinkami). Przyciąga do najbliższego
            // celu przy kliknięciu (DECYZJE-2 T1 — index.html: travelToSnapped; promień CIC_TRAVEL_SNAP_PX na mapie),
            // punkt w próżni zostaje „punktem”.
            const snapR = CIC_TRAVEL_SNAP_PX / Math.max(1e-9, cicZoom);
            if (window.travelToSnapped) window.travelToSnapped(worldX, worldY, snapR);
            else if (window.setTravelTarget) window.setTravelTarget(worldX, worldY);
          } else if (item.action === 'drone') {
            const droneSystem = window.SpotterDroneSystem;
            const ship = window.ship;
            if (droneSystem && ship?.pos) {
              droneSystem.deploy(ship.pos.x, ship.pos.y, worldX, worldY);
            }
          } else if (item.action === 'recallDrones') {
            const droneSystem = window.SpotterDroneSystem;
            const ship = window.ship;
            if (droneSystem && ship?.pos) {
              droneSystem.recallAll(ship.pos.x, ship.pos.y);
            }
          }
        }
        cicContextMenu.open = false;
        return true;
      }
      cicContextMenu.open = false;
      return true;
    }

    // Right-click: context menu
    if (button === 2) {
      const W = window.innerWidth, H = window.innerHeight;
      const cx = W / 2, cy = H / 2;
      const shipX = (window.ship?.pos?.x || 0) + cicPanX;
      const shipY = (window.ship?.pos?.y || 0) + cicPanY;
      const worldX = shipX + (x - cx) / cicZoom;
      const worldY = shipY + (y - cy) / cicZoom;

      // Check if click is near a hostile contact
      let hitContact = null;
      for (const c of cicContacts) {
        if (c.isGhost || !c.entity || c.friendly) continue;
        const ddx = c.screenX - x, ddy = c.screenY - y;
        const hitRadius = Math.max(12, Number(c.hitRadius) || 20);
        if (ddx * ddx + ddy * ddy < hitRadius * hitRadius) { hitContact = c; break; }
      }

      cicContextMenu.worldX = worldX;
      cicContextMenu.worldY = worldY;
      cicContextMenu.screenX = x;
      cicContextMenu.screenY = y;
      cicContextMenu.targetEntity = hitContact?.entity || null;

      if (hitContact) {
        // Clicked directly on enemy → immediate attack, no menu
        cicContextMenu.open = false;
        if (window.cicAttackOrder) window.cicAttackOrder(hitContact.entity);
      } else {
        // Empty space → show context menu
        const hasSelected = cicSelectedContacts.length > 0;
        const droneSystem = window.SpotterDroneSystem;
        const hasDroneSystem = !!droneSystem;
        const hasActiveDrones = !!droneSystem?.getDrones?.().some(d => d && !d.dead);
        // TRAVEL TO: podgląd celu, do którego przyciągnie kliknięcie (index.html: travelSnapAt) — nazwa w menu.
        const snap = window.travelSnapAt ? window.travelSnapAt(worldX, worldY, CIC_TRAVEL_SNAP_PX / Math.max(1e-9, cicZoom)) : null;
        cicContextMenu.items = [
          { label: 'ATAK', action: hasSelected ? 'attack' : null },
          { label: 'RUCH', action: 'move' },
          { label: 'TRAVEL TO', action: 'travel', hint: snap ? cicTravelHint(snap.label) : 'PUNKT' },
          { label: 'SEND DRONE', action: hasDroneSystem ? 'drone' : null },
          { label: 'RECALL DRONES', action: hasActiveDrones ? 'recallDrones' : null },
        ];
        cicContextMenu.open = true;
      }
      return true;
    }

    // Middle mouse: always pan
    if (button === 1) {
      cicDragging = true;
      cicDragButton = 1;
      cicDragMoved = false;
      cicDragStart = { x, y };
      return true;
    }

    // LMB: start box-select
    if (button === 0) {
      cicDragging = true;
      cicDragButton = 0;
      cicDragMoved = false;
      cicDragStart = { x, y };
      cicBoxStart = { x, y };
      cicBoxEnd = { x, y };
      cicBoxSelecting = false;
      return true;
    }
    return false;
  },

  /** Handle mouse move in CIC */
  onMouseMove(x, y, dx, dy) {
    if (!cicActive) return;
    if (cicDragging) {
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) cicDragMoved = true;

      if (cicDragButton === 1) {
        // MMB — pan
        const ddx = dx / cicZoom;
        const ddy = dy / cicZoom;
        cicPanX -= ddx;
        cicPanY -= ddy;
        cicTargetPanX = cicPanX;
        cicTargetPanY = cicPanY;
      } else if (cicDragButton === 0 && cicDragMoved) {
        // LMB drag — box-select
        cicBoxSelecting = true;
        cicBoxEnd = { x, y };
      }
    }
    // Update mouse world position
    const W = window.innerWidth, H = window.innerHeight;
    const cx = W / 2, cy = H / 2;
    const shipX = (window.ship?.pos?.x || 0) + cicPanX;
    const shipY = (window.ship?.pos?.y || 0) + cicPanY;
    cicMouseWorld.x = shipX + (x - cx) / cicZoom;
    cicMouseWorld.y = shipY + (y - cy) / cicZoom;
    cicMouseInView = true;
    // Komputer handlowy: kursor nad towarem w sekcji „KUPCY TOWARU” panelu HANDEL wybiera towar.
    try { cicTradeLayer.hover(x, y); } catch (e) { cicTradeLayerFail(e); }
  },

  /** Handle mouse up in CIC */
  onMouseUp(x, y, button) {
    if (button === 0) {
      if (cicBoxSelecting) {
        // Finalize box-select: collect all contacts inside the rectangle
        const x0 = Math.min(cicBoxStart.x, cicBoxEnd.x);
        const x1 = Math.max(cicBoxStart.x, cicBoxEnd.x);
        const y0 = Math.min(cicBoxStart.y, cicBoxEnd.y);
        const y1 = Math.max(cicBoxStart.y, cicBoxEnd.y);
        cicSelectedContacts = cicContacts.filter(c =>
          !c.isGhost && c.entity &&
          c.screenX >= x0 && c.screenX <= x1 &&
          c.screenY >= y0 && c.screenY <= y1
        );
        cicSelectedTarget = cicSelectedContacts[0]?.entity || null;
      } else if (!cicDragMoved) {
        // Short click → point-select nearest contact within 15px
        cicSelectedContacts = [];
        const px = x || cicDragStart.x;
        const py = y || cicDragStart.y;
        for (const c of cicContacts) {
          if (c.isGhost) continue;
          const ddx = c.screenX - px, ddy = c.screenY - py;
          const hitRadius = Math.max(10, Number(c.hitRadius) || 15);
          if (ddx * ddx + ddy * ddy < hitRadius * hitRadius) {
            cicSelectedContacts = [c];
            break;
          }
        }
        cicSelectedTarget = cicSelectedContacts[0]?.entity || null;
      }
      cicBoxSelecting = false;
    }
    cicDragging = false;
    cicDragMoved = false;
    cicDragButton = -1;
  },

  /**
   * Update CIC state.
   */
  update(dt, ship, npcs, stations, SensorSystem) {
    cicSweepAngle = (cicSweepAngle + CIC_CONFIG.sweepSpeed * dt) % (Math.PI * 2);

    if (!cicActive) {
      return;
    }

    cicContacts.length = 0;
    if (ship && npcs) {
      const model = createCicHudRadarModel({
        ship,
        npcs,
        SensorSystem,
        range: CIC_CONFIG.sweepRange,
        maxContacts: 2048,
        sweepAngle: cicSweepAngle
      });
      cicContacts.push(...model.contacts);
    }

    // WSAD camera pan — speed scales with visible area so it feels consistent at any zoom
    if (cicKeys.size > 0) {
      const panSpeed = 500 / cicZoom;
      if (cicKeys.has('KeyA')) cicTargetPanX -= panSpeed * dt;
      if (cicKeys.has('KeyD')) cicTargetPanX += panSpeed * dt;
      if (cicKeys.has('KeyW')) cicTargetPanY -= panSpeed * dt;
      if (cicKeys.has('KeyS')) cicTargetPanY += panSpeed * dt;
    }

  },

  /**
   * Draw the full CIC overlay.
   */
  draw(ctx, W, H, ship, SensorSystem, weapons, gameTime) {
    if (!cicActive || !ship) return;

    const cx = W / 2;
    const cy = H / 2;

    // ── Smooth zoom interpolation (logarithmic lerp for natural feel) ──
    const zoomRatio = cicTargetZoom / cicZoom;
    if (Math.abs(zoomRatio - 1) > 0.001) {
      cicZoom *= Math.pow(zoomRatio, 0.12); // smooth log-lerp
    } else {
      cicZoom = cicTargetZoom;
    }

    // ── System blend factor (0 = tactical, 1 = full system) ──
    const rawBlend = Math.max(0, Math.min(1,
      (SYSTEM_ZOOM_START - cicZoom) / (SYSTEM_ZOOM_START - SYSTEM_ZOOM_FULL)
    ));
    cicSystemBlend += (rawBlend - cicSystemBlend) * 0.1; // smooth blend

    // ── Smooth pan interpolation (no auto-centering — user controls pan freely) ──
    cicPanX += (cicTargetPanX - cicPanX) * 0.14;
    cicPanY += (cicTargetPanY - cicPanY) * 0.14;

    const isSystemScale = cicSystemBlend > 0.3;

    const shipX = ship.pos.x + cicPanX;
    const shipY = ship.pos.y + cicPanY;

    const toScreen = (wx, wy) => ({
      x: cx + (wx - shipX) * cicZoom,
      y: cy + (wy - shipY) * cicZoom,
    });

    ctx.save();
    ctx.resetTransform();

    // === BACKGROUND ===
    ctx.fillStyle = CIC_CONFIG.colors.bg;
    ctx.fillRect(0, 0, W, H);

    // === GRID (adaptive spacing based on zoom) ===
    let gridSpacing = CIC_CONFIG.gridSpacing;
    // At very far zoom, increase grid spacing so lines don't become invisible
    while (gridSpacing * cicZoom < 30) gridSpacing *= 5;
    const gridScreenSpacing = gridSpacing * cicZoom;

    if (gridScreenSpacing > 15) {
      // Dwie ścieżki (linie zwykłe i co piąta) zamiast stroke na linię — ~40 rysunków mniej na klatkę.
      const startWX = Math.floor((shipX - cx / cicZoom) / gridSpacing) * gridSpacing;
      const endWX = shipX + cx / cicZoom;
      const startWY = Math.floor((shipY - cy / cicZoom) / gridSpacing) * gridSpacing;
      const endWY = shipY + cy / cicZoom;
      const majorMul = gridSpacing * 5;
      for (let pass = 0; pass < 2; pass++) {
        const major = pass === 1;
        ctx.beginPath();
        for (let wx = startWX; wx <= endWX; wx += gridSpacing) {
          if ((Math.abs(wx % majorMul) < gridSpacing * 0.1) !== major) continue;
          const sx = Math.round(cx + (wx - shipX) * cicZoom) + 0.5;
          ctx.moveTo(sx, 0); ctx.lineTo(sx, H);
        }
        for (let wy = startWY; wy <= endWY; wy += gridSpacing) {
          if ((Math.abs(wy % majorMul) < gridSpacing * 0.1) !== major) continue;
          const sy = Math.round(cy + (wy - shipY) * cicZoom) + 0.5;
          ctx.moveTo(0, sy); ctx.lineTo(W, sy);
        }
        ctx.strokeStyle = major ? CIC_CONFIG.colors.gridMajor : CIC_CONFIG.colors.grid;
        ctx.lineWidth = major ? 1 : 0.5;
        ctx.stroke();
      }
    }

    // === PASY ASTEROID (src/ui/cicBeltLayer.js — kafle gęstości pola pasa, luki Kirkwooda) ===
    const beltView = CIC_BELT_VIEW;
    beltView.W = W; beltView.H = H; beltView.cx = cx; beltView.cy = cy;
    beltView.viewX = shipX; beltView.viewY = shipY; beltView.zoom = cicZoom; beltView.blend = cicSystemBlend;
    try { cicBeltLayer.draw(ctx, beltView); } catch (e) { cicBeltLayerFail(e); }

    // === SOLAR SYSTEM: Sun, Planets, Orbits, Rings ===
    drawSolarSystem(ctx, W, H, toScreen, cicZoom, gameTime);
    // podpisy pasów, rodzin i olbrzymy nad orbitami
    try { cicBeltLayer.drawLabels(ctx, beltView, window.__beltWorld?.giants?.entries || null); } catch (e) { cicBeltLayerFail(e); }

    // === HANDEL (komputer handlowy — src/ui/cicTradeLayer.js; [H]) ===
    try {
      cicTradeLayer.update(performance.now());
      cicTradeLayer.draw(ctx, W, H, toScreen);
    } catch (e) { cicTradeLayerFail(e); }

    // === ZASIĘGI RADARÓW (prototyp — src/ui/cicCoverageLayer.js; [Z]) ===
    if (cicCoverageLayer.enabled) {
      try {
        CIC_COV_VIEW.player = ship; CIC_COV_VIEW.W = W; CIC_COV_VIEW.H = H; CIC_COV_VIEW.ox = shipX; CIC_COV_VIEW.oy = shipY; CIC_COV_VIEW.cx = cx; CIC_COV_VIEW.cy = cy; CIC_COV_VIEW.zoom = cicZoom;
        cicCoverageLayer.draw(ctx, W, H, CIC_COV_VIEW, performance.now() / 1000);
      } catch (e) { cicCoverageLayerFail(e); }
    }

    // === RANGE RINGS (from ship center) ===
    const shipScr = toScreen(ship.pos.x, ship.pos.y);
    ctx.strokeStyle = CIC_CONFIG.colors.rangeRing;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    const ringDistances = [5000, 10000, 20000, 50000, 100000];
    for (const rd of ringDistances) {
      const sr = rd * cicZoom;
      if (sr < 20 || sr > W * 2) continue;
      ctx.beginPath();
      ctx.arc(shipScr.x, shipScr.y, sr, 0, Math.PI * 2);
      ctx.stroke();
      // Label
      ctx.fillStyle = CIC_CONFIG.colors.text;
      ctx.font = '9px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${(rd / 1000).toFixed(0)}k`, shipScr.x + sr + 4, shipScr.y - 3);
    }
    ctx.setLineDash([]);

    // === SENSOR RANGES === (przy warstwie ZASIĘGI jej obrys własnych czujników zastępuje okręgi)
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    for (const src of (cicCoverageLayer.enabled ? [] : SensorSystem.getSensorSources())) {
      const sp = toScreen(src.x, src.y);
      const sr = src.range * cicZoom;
      switch (src.type) {
        case 'ship': ctx.strokeStyle = 'rgba(74,158,255,0.3)'; break;
        case 'probe': ctx.strokeStyle = 'rgba(20,184,166,0.3)'; break;
        case 'drone': ctx.strokeStyle = 'rgba(56,189,248,0.3)'; break;
        case 'infrastructure': ctx.strokeStyle = 'rgba(245,158,11,0.3)'; break;
      }
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // === RADAR SWEEP ===
    const sweepR = CIC_CONFIG.sweepRange * cicZoom;
    if (sweepR > 10) {
      // Sweep cone (trailing fade) — arc-based for compatibility
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = CIC_CONFIG.colors.sweep;
      ctx.beginPath();
      ctx.moveTo(shipScr.x, shipScr.y);
      ctx.arc(shipScr.x, shipScr.y, sweepR, cicSweepAngle - 0.5, cicSweepAngle, false);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Sweep line
      ctx.strokeStyle = CIC_CONFIG.colors.sweepLine;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(shipScr.x, shipScr.y);
      ctx.lineTo(
        shipScr.x + Math.cos(cicSweepAngle) * sweepR,
        shipScr.y + Math.sin(cicSweepAngle) * sweepR
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // === POLA WRAKÓW (zimne wraki: src/game/wreckFields.js) ===
    drawWreckFieldMarkers(ctx, window.coldWreckFields, {
      toScreen,
      zoom: cicZoom,
      W,
      H,
      shipX: ship.pos.x,
      shipY: ship.pos.y,
      isSystemScale,
      formatDistance: formatLocalDistance
    });

    // === DRONES ON CIC ===
    if (window.SpotterDroneSystem) {
      for (const d of window.SpotterDroneSystem.getDrones()) {
        if (d.dead) continue;
        const dp = toScreen(d.x, d.y);
        const isActivePip = d === window.SpotterDroneSystem.getActivePip();
        ctx.save();
        ctx.translate(dp.x, dp.y);
        ctx.rotate(d.angle);
        const ds = Math.max(5, 6);
        ctx.fillStyle = isActivePip ? '#38bdf8' : '#64748b';
        ctx.strokeStyle = isActivePip ? '#7dd3fc' : '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ds * 1.5, 0);
        ctx.lineTo(-ds, ds * 0.8);
        ctx.lineTo(-ds * 0.5, 0);
        ctx.lineTo(-ds, -ds * 0.8);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
        // Label
        ctx.font = '7px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'center';
        ctx.fillText('DRONE', dp.x, dp.y + 10);
      }
    }

    // === PLAYER SHIP ICON ===
    if (isSystemScale) {
      ctx.save();
      ctx.translate(shipScr.x, shipScr.y);
      // In system view: pulsing beacon dot
      const pulse = 0.6 + 0.4 * Math.sin(gameTime * 3);
      const beaconR = 4 + cicSystemBlend * 3;
      const haloR = beaconR * (2.2 + 1.6 * pulse);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(cicGlowStamp('#38bdf8'), -haloR, -haloR, haloR * 2, haloR * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, beaconR, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      // Label
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('ATLAS', 0, beaconR + 14);
      ctx.restore();
    } else {
      const playerMetrics = getEntityHullMetrics(ship, cicZoom);
      const playerPalette = getContactPalette(true, true, false);
      if (!drawShipSilhouette(ctx, ship, shipScr.x, shipScr.y, playerMetrics, playerPalette, 0.28)) {
        ctx.save();
        ctx.translate(shipScr.x, shipScr.y);
        ctx.rotate(ship.angle || 0);
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        const ss = Math.max(8, 220 * cicZoom);
        ctx.beginPath();
        ctx.moveTo(ss * 1.2, 0);
        ctx.lineTo(-ss * 0.7, ss * 0.6);
        ctx.lineTo(-ss * 0.5, 0);
        ctx.lineTo(-ss * 0.7, -ss * 0.6);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // === CONTACTS ===
    for (const c of cicContacts) {
      const sp = toScreen(c.x, c.y);
      c.screenX = sp.x;
      c.screenY = sp.y;

      // Skip if off screen
      if (sp.x < -50 || sp.x > W + 50 || sp.y < -50 || sp.y > H + 50) continue;

      const isSelected = c.entity && cicSelectedContacts.some(s => s.entity === c.entity);
      const palette = getContactPalette(isSelected, c.friendly, c.hostile);
      const metrics = c.entity ? getEntityHullMetrics(c.entity, cicZoom) : null;
      const hullExtent = metrics ? Math.max(metrics.drawW, metrics.drawH) * 0.5 : 0;
      const size = Math.max(5, Math.min(14, c.radius * cicZoom * 2));
      const markerSize = Math.max(size, Math.min(28, hullExtent * 0.32));
      const iconSize = Math.max(markerSize, hullExtent);
      c.hitRadius = Math.max(14, Math.min(160, iconSize * 0.5 + 6));

      if (c.isGhost) {
        // Ghost: dashed diamond
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = '#ff6b6b';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - markerSize); ctx.lineTo(sp.x + markerSize, sp.y);
        ctx.lineTo(sp.x, sp.y + markerSize); ctx.lineTo(sp.x - markerSize, sp.y);
        ctx.closePath(); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      const color = palette.marker;
      ctx.save();
      const drewSilhouette = canDrawContactSilhouette(c.entity, c, metrics, isSystemScale)
        ? drawShipSilhouette(ctx, c.entity, sp.x, sp.y, metrics, palette, isSelected ? 0.3 : 0.2)
        : false;
      const visualSize = drewSilhouette ? Math.max(markerSize, hullExtent * 0.5) : markerSize;

      // DETECTED: small diamond, no detail
      if (c.awareness === (window.SensorSystem?.AWARENESS?.DETECTED || 2)) {
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - markerSize); ctx.lineTo(sp.x + markerSize, sp.y);
        ctx.lineTo(sp.x, sp.y + markerSize); ctx.lineTo(sp.x - markerSize, sp.y);
        ctx.closePath(); ctx.stroke();
        ctx.font = '8px monospace';
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText(c.type.toUpperCase(), sp.x, sp.y + markerSize + 10);
      } else {
        if (!drewSilhouette) {
          // Fallback for contacts without a sprite silhouette.
          if (c.hostile) {
            ctx.fillStyle = color + '44';
            ctx.strokeStyle = color;
            ctx.lineWidth = isSelected ? 2.5 : 1.5;
            const s2 = c.isCapital ? markerSize * 1.8 : markerSize;
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y - s2); ctx.lineTo(sp.x + s2, sp.y);
            ctx.lineTo(sp.x, sp.y + s2); ctx.lineTo(sp.x - s2, sp.y);
            ctx.closePath(); ctx.fill(); ctx.stroke();
          } else {
            ctx.fillStyle = color + '44';
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, markerSize, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
          }
        }

        // Type label
        ctx.font = '9px monospace';
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        const label = c.isCapital ? 'CAPITAL' : c.type.toUpperCase();
        ctx.fillText(label, sp.x, sp.y + visualSize + 11);

        // Distance (myśliwiec wysoko nad / pod płaszczyzną — z wysokością: „1,2 km · ▲340”)
        ctx.fillStyle = CIC_CONFIG.colors.text;
        ctx.font = '8px monospace';
        const altMark = cicAltLabel(c.alt);
        ctx.fillText(altMark ? `${formatLocalDistance(c.distance)} · ${altMark}` : formatLocalDistance(c.distance), sp.x, sp.y + visualSize + 21);
        if (altMark) drawCicAltChevron(ctx, sp.x + visualSize + 5, sp.y - visualSize * 0.4, c.alt > 0, color);

        // HP bar for tracked targets
        if (c.hp != null && c.maxHp) {
          const barW = 24, barH = 3;
          const hpRatio = Math.max(0, c.hp / c.maxHp);
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(sp.x - barW / 2, sp.y - visualSize - 8, barW, barH);
          ctx.fillStyle = hpRatio > 0.5 ? '#4ade80' : hpRatio > 0.25 ? '#fbbf24' : '#ef4444';
          ctx.fillRect(sp.x - barW / 2, sp.y - visualSize - 8, barW * hpRatio, barH);
        }
      }

      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = CIC_CONFIG.colors.selected;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        const selR = visualSize + 8;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, selR, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    }

    // === MISSION OBJECTIVE MARKERS ===
    drawCicObjectiveMarkers(ctx, W, H, toScreen, ship);

    // === BOX-SELECT RECTANGLE ===
    if (cicBoxSelecting) {
      const bx0 = Math.min(cicBoxStart.x, cicBoxEnd.x);
      const by0 = Math.min(cicBoxStart.y, cicBoxEnd.y);
      const bw  = Math.abs(cicBoxEnd.x - cicBoxStart.x);
      const bh  = Math.abs(cicBoxEnd.y - cicBoxStart.y);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.fillStyle   = 'rgba(56, 189, 248, 0.06)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(bx0, by0, bw, bh);
      ctx.strokeRect(bx0, by0, bw, bh);
      ctx.setLineDash([]);
    }

    // === CONTEXT MENU ===
    if (cicContextMenu.open) {
      const ITEM_H = 26, MENU_W = 160;
      const mx = cicContextMenu.screenX;
      const my = cicContextMenu.screenY;
      const items = cicContextMenu.items;
      const menuH = items.length * ITEM_H;
      ctx.fillStyle = 'rgba(4, 12, 28, 0.95)';
      ctx.strokeStyle = 'rgba(80, 160, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.fillRect(mx, my, MENU_W, menuH);
      ctx.strokeRect(mx, my, MENU_W, menuH);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const iy = my + i * ITEM_H;
        if (i > 0) {
          ctx.strokeStyle = 'rgba(80, 160, 255, 0.25)';
          ctx.beginPath(); ctx.moveTo(mx, iy); ctx.lineTo(mx + MENU_W, iy); ctx.stroke();
        }
        const disabled = !item.action;
        ctx.font = '11px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = disabled ? 'rgba(148, 163, 184, 0.35)' : '#94d4ff';
        ctx.fillText('▶ ' + item.label, mx + 10, iy + 17);
        if (item.hint && !disabled) {
          // cel, do którego przyciągnie TRAVEL TO (albo „PUNKT” w próżni)
          ctx.textAlign = 'right';
          ctx.fillStyle = 'rgba(148, 212, 255, 0.6)';
          ctx.fillText(item.hint, mx + MENU_W - 8, iy + 17, CIC_TRAVEL_HINT_PX);
        }
      }
    }

    // === TRAVEL NAV MARKER ===
    if (window.travelNav?.target) {
      const ct = window.travelNav.target;
      const ctScr = toScreen(ct.x, ct.y);

      // Trasa (waypointy) — przejęte z usuniętej mapy sektora.
      const waypoints = Array.isArray(window.travelNav.waypoints) ? window.travelNav.waypoints : [];
      ctx.save();
      ctx.strokeStyle = window.travelNav.active ? 'rgba(34, 211, 238, 0.75)' : 'rgba(34, 211, 238, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(shipScr.x, shipScr.y);
      if (waypoints.length) {
        const firstIdx = Math.max(0, Math.min(waypoints.length - 1, window.travelNav.waypointIndex | 0));
        for (let i = firstIdx; i < waypoints.length; i++) {
          const wp = waypoints[i];
          if (!wp) continue;
          const wpScr = toScreen(wp.x, wp.y);
          ctx.lineTo(wpScr.x, wpScr.y);
        }
      } else {
        ctx.lineTo(ctScr.x, ctScr.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = window.travelNav.active ? 1 : 0.6;
      ctx.strokeStyle = '#22d3ee';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.15)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      const cmk = 10;
      ctx.beginPath();
      ctx.moveTo(ctScr.x, ctScr.y - cmk);
      ctx.lineTo(ctScr.x + cmk, ctScr.y);
      ctx.lineTo(ctScr.x, ctScr.y + cmk);
      ctx.lineTo(ctScr.x - cmk, ctScr.y);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '8px monospace';
      ctx.fillStyle = '#22d3ee';
      ctx.textAlign = 'center';
      ctx.fillText('TRAVEL TARGET', ctScr.x, ctScr.y + cmk + 12);
      ctx.restore();
    }

    // === PANEL INFORMACYJNY (prawy górny róg — lewy górny zajmują strefa i dziennik HUD-u, dół — kokpit) ===
    let hostileCount = 0;
    let ghostCount = 0;
    for (let i = 0; i < cicContacts.length; i++) {
      const c = cicContacts[i];
      if (c.isGhost) ghostCount++;
      else if (c.hostile) hostileCount++;
    }
    const viewLabel = formatLocalDistance(Math.round((W / 2) / cicZoom));
    const probes = SensorSystem.getProbes();
    const probeCd = SensorSystem.getProbeCooldown();
    const DroneSystem = window.SpotterDroneSystem;
    const beltField = window.__beltWorld?.field || null;
    const rows = CIC_PANEL_ROWS;
    rows.length = 0;
    rows.push(
      [`KONTAKTY ${cicContacts.length}   WROGIE ${hostileCount}   DUCHY ${ghostCount}`, CIC_CONFIG.colors.text],
      [`ZOOM ${formatCicZoom(cicZoom)}   KADR ±${viewLabel}`, CIC_CONFIG.colors.text],
      [`SONDY ${probes.length}/${SensorSystem.config.maxProbes} ${probeCd > 0 ? Math.ceil(probeCd) + ' s' : 'GOTOWE'}`
        + (DroneSystem ? `   DRONY ${DroneSystem.getDrones().length}/${DroneSystem.config.maxDrones} ${DroneSystem.getCooldown() > 0 ? Math.ceil(DroneSystem.getCooldown()) + ' s' : 'GOTOWE'}` : ''),
        CIC_CONFIG.colors.text]
    );
    if (beltField) {
      rows.push(['', null]);
      rows.push([`STATEK  ${describeCicBeltAt(beltField, ship.pos.x, ship.pos.y) || 'POZA PASAMI'}`, '#e8c48a']);
      if (cicMouseInView) rows.push([`KURSOR  ${describeCicBeltAt(beltField, cicMouseWorld.x, cicMouseWorld.y) || '—'}`, '#c9a978']);
    }
    let panelBottom = drawCicInfoPanel(ctx, W, isSystemScale ? 'CIC · WIDOK UKŁADU' : 'CIC · WIDOK TAKTYCZNY',
      rows, !!beltField, isSystemScale);
    if (cicTradeLayer.enabled) {
      try { panelBottom = cicTradeLayer.drawPanel(ctx, W, panelBottom + 10, CIC_PANEL_W); } catch (e) { cicTradeLayerFail(e); }
    }
    if (cicCoverageLayer.enabled) {
      try { panelBottom = cicCoverageLayer.drawPanel(ctx, W, panelBottom + 10, CIC_PANEL_W); } catch (e) { cicCoverageLayerFail(e); }
    }

    // Dane zaznaczonego celu — pod panelem (dawniej w prawym dolnym rogu, pod podpowiedziami kokpitu)
    const _panelTarget = cicSelectedContacts[0]?.entity || null;
    if (_panelTarget && !_panelTarget.dead) {
      const t = _panelTarget;
      const panelW = 260;
      const panelX = W - panelW - 16;
      const panelY = panelBottom + 10;

      ctx.fillStyle = 'rgba(4, 12, 26, 0.86)';
      ctx.strokeStyle = CIC_CONFIG.colors.selected;
      ctx.lineWidth = 1;
      // myśliwiec na wysokości (E5): dodatkowy wiersz WYSOKOŚĆ — panel o wiersz wyższy
      const tAlt = t.fighter === true && Number.isFinite(t.z) ? t.z : 0;
      const altRow = cicAltLabel(tAlt) ? 16 : 0;
      ctx.fillRect(panelX, panelY, panelW, 160 + altRow);
      ctx.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, 159 + altRow);

      ctx.fillStyle = CIC_CONFIG.colors.textBright;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('DANE CELU', panelX + 10, panelY + 20);

      ctx.font = '10px monospace';
      ctx.fillStyle = CIC_CONFIG.colors.text;
      const dist = Math.hypot(t.x - ship.pos.x, t.y - ship.pos.y);
      const lines = [
        `TYP:     ${(t.type || 'UNKNOWN').toUpperCase()}${t.subType ? ' / ' + t.subType.toUpperCase() : ''}`,
        `DYST.:   ${formatLocalDistance(dist)}`,
        `KADŁUB:  ${t.hp?.toFixed(0) || '?'} / ${t.maxHp?.toFixed(0) || '?'}`,
        `TARCZA:  ${t.shield?.val?.toFixed(0) || '0'} / ${t.shield?.max?.toFixed(0) || '0'}`,
        `STATUS:  ${t.isCapitalShip ? 'CAPITAL' : t.friendly ? 'SOJUSZNIK' : 'WRÓG'}`,
        `NAMIAR:  ${((Math.atan2(t.y - ship.pos.y, t.x - ship.pos.x) * 180 / Math.PI + 360) % 360).toFixed(0)}°`,
      ];
      if (altRow) lines.push(`WYSOKOŚĆ: ${tAlt > 0 ? '+' : '−'}${Math.round(Math.abs(tAlt))} j. ${tAlt > 0 ? 'NAD' : 'POD'} PŁASZCZYZNĄ`);
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], panelX + 10, panelY + 40 + i * 16);
      }

      ctx.fillStyle = '#38bdf8';
      const selCount = cicSelectedContacts.length;
      const hint = selCount > 1
        ? `${selCount} ZAZNACZONE  [PPM] ATAK`
        : '[PPM] ATAK / RUCH / TRAVEL TO / DRON';
      ctx.fillText(hint, panelX + 10, panelY + 148 + altRow);
    }

    ctx.restore();
  },
};

// =============================================================================
// SOLAR SYSTEM RENDERING FOR CIC
// =============================================================================

const PLANET_COLORS = {
  mercury: '#b0a090',
  venus:   '#e6c87a',
  earth:   '#4a90d9',
  mars:    '#c96840',
  jupiter: '#d4a56a',
  saturn:  '#c9b87a',
  uranus:  '#7ec8c8',
  neptune: '#4466bb',
};

function drawSolarSystem(ctx, W, H, toScreen, zoom, gameTime) {
  const SUN = window.SUN;
  const planets = window.planets;
  if (!SUN || !planets) return;

  const isSystemScale = cicSystemBlend > 0.3;
  const sunScr = toScreen(SUN.x, SUN.y);

  // === SUN ===
  const blend = cicSystemBlend;
  const sunMinR = 3 + blend * 9;
  const sunScreenR = Math.max(sunMinR, SUN.r * zoom);
  // Sun glow + body — stemple (gradienty pieczone raz); poza kadrem nic. Poświata ×4–6 tylko przy kropce słońca
  // (widok układu); tarcza w skali mapy (SUN.r 200 tys. j.) — korona ~1,6 promienia jak w 3D (DirectSun).
  ctx.save();
  const dotK = Math.max(0, Math.min(1, (40 - sunScreenR) / 30));
  const glowR = sunScreenR * (1.6 + (2.4 + blend * 2) * dotK);
  if (sunScr.x > -glowR && sunScr.x < W + glowR && sunScr.y > -glowR && sunScr.y < H + glowR) {
    ctx.drawImage(cicSunStamp(0), sunScr.x - glowR, sunScr.y - glowR, glowR * 2, glowR * 2);
    const discR = sunScreenR * 128 / (128 - CIC_SUN_DISC_PAD);
    ctx.drawImage(cicSunStamp(1), sunScr.x - discR, sunScr.y - discR, discR * 2, discR * 2);
  }

  // Sun label
  ctx.fillStyle = '#ffcc44';
  const sunLabelSize = Math.round(8 + blend * 4);
  ctx.font = blend > 0.5 ? `bold ${sunLabelSize}px monospace` : `${sunLabelSize}px monospace`;
  ctx.textAlign = 'center';
  // podpis gwiazdy układu (src/data/starSystems.js — `label`; strona wpisuje go do SUN)
  ctx.fillText(SUN.label || 'SOL', sunScr.x, sunScr.y + sunScreenR + 12 + blend * 4);
  ctx.restore();

  // === PLANET ORBITS & PLANETS ===
  for (const pl of planets) {
    if (!pl || !Number.isFinite(pl.x)) continue;

    const orbitR = pl.orbitRadius;
    const orbitScreenR = orbitR * zoom;
    const color = PLANET_COLORS[pl.id] || '#8899aa';

    // Orbit ring (only if large enough to see)
    if (orbitScreenR > 15 && orbitScreenR < W * 3) {
      ctx.save();
      ctx.strokeStyle = `rgba(60, 100, 160, ${0.15 + blend * 0.15})`;
      ctx.lineWidth = 0.7 + blend * 0.3;
      ctx.beginPath();
      ctx.arc(sunScr.x, sunScr.y, orbitScreenR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Planet dot
    const plScr = toScreen(pl.x, pl.y);

    // Skip if off screen with margin
    if (plScr.x < -100 || plScr.x > W + 100 || plScr.y < -100 || plScr.y > H + 100) continue;

    const planetScreenR = Math.max(2, pl.r * zoom);
    const tacticalR = Math.max(3, Math.min(planetScreenR, 14));
    const systemR = Math.max(8, 10 * Math.sqrt(zoom * 500));
    const dotR = tacticalR + (systemR - tacticalR) * blend;

    ctx.save();

    // Planet glow — stempel (gradient pieczony raz na barwę; dawniej gradient + shadowBlur co klatkę)
    const glowAlpha = 0.15 + blend * 0.1;
    const glowMul = 3 + blend;
    if (dotR > 3) {
      const gr = dotR * glowMul;
      ctx.globalAlpha = Math.min(1, glowAlpha * 1.5);
      ctx.drawImage(cicGlowStamp(color), plScr.x - gr, plScr.y - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;
    }

    // Planet body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(plScr.x, plScr.y, dotR, 0, Math.PI * 2);
    ctx.fill();

    // Planet outline
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.5 + blend * 0.3;
    ctx.lineWidth = 1 + blend;
    ctx.beginPath();
    ctx.arc(plScr.x, plScr.y, dotR + 1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Label
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.7 + blend * 0.2;
    const labelSize = Math.round(9 + blend * 4);
    ctx.font = blend > 0.5 ? `bold ${labelSize}px monospace` : `${labelSize}px monospace`;
    ctx.textAlign = 'center';
    const name = (pl.name || pl.id || '').toUpperCase();
    ctx.fillText(name, plScr.x, plScr.y + dotR + 12 + blend * 4);

    // Tactical: distance from player. System: mean orbit and orbital speed.
    if (window.ship) {
      const dist = Math.hypot(pl.x - window.ship.pos.x, pl.y - window.ship.pos.y);
      ctx.font = `${Math.round(7 + blend * 3)}px monospace`;
      ctx.globalAlpha = 0.4 + blend * 0.2;
      const hasOrbitalMetadata = Number.isFinite(Number(pl.physicalOrbitAU))
        && Number.isFinite(Number(pl.meanOrbitalSpeedKmS));
      const distLabel = blend > 0.5 && hasOrbitalMetadata
        ? `${formatAstronomicalUnits(pl.physicalOrbitAU)} · ${formatPhysicalVelocityKmS(pl.meanOrbitalSpeedKmS)}`
        : formatLocalDistance(dist);
      ctx.fillText(distLabel, plScr.x, plScr.y + dotR + 22 + blend * 6);
    }

    ctx.restore();

    // === PLANETARY ORBITAL ZONES (infrastructure ring, gravity well) ===
    const orbitRadii = window.planetOrbitRadii ? window.planetOrbitRadii(pl) : null;
    if (orbitRadii) {
      const innerR = orbitRadii.inner * zoom;
      const outerR = orbitRadii.outer * zoom;
      const gravR = orbitRadii.gravityWell * zoom;

      // Orbital zone band
      if (innerR > 3 && innerR < W * 3) {
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);

        ctx.beginPath();
        ctx.arc(plScr.x, plScr.y, innerR, 0, Math.PI * 2);
        ctx.stroke();

        if (outerR > 3 && outerR < W * 3) {
          ctx.beginPath();
          ctx.arc(plScr.x, plScr.y, outerR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Fill the zone band
        if (outerR > innerR) {
          ctx.globalAlpha = 0.03;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(plScr.x, plScr.y, outerR, 0, Math.PI * 2);
          ctx.arc(plScr.x, plScr.y, innerR, 0, Math.PI * 2, true);
          ctx.fill();
        }

        ctx.setLineDash([]);
        ctx.restore();
      }

      // Gravity well indicator
      if (gravR > 10 && gravR < W * 2) {
        ctx.save();
        ctx.globalAlpha = 0.06;
        ctx.strokeStyle = '#ff6644';
        ctx.lineWidth = 0.8;
        ctx.setLineDash([2, 6]);
        ctx.beginPath();
        ctx.arc(plScr.x, plScr.y, gravR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }

  // === MAŁE CIAŁA (Ceres, Westa, Pallas, Hygiea, Psyche, Pluton, Charon — window.smallBodies, src/data/smallBodies.js) ===
  // Kropka (prawdziwa tarcza, gdy większa), podpis; w widoku układu bez orbit (ciała stoją, orbity planet wystarczą).
  const bodies = window.smallBodies;
  if (Array.isArray(bodies)) {
    for (const body of bodies) {
      if (!body || !Number.isFinite(body.x)) continue;
      const scr = toScreen(body.x, body.y);
      if (scr.x < -60 || scr.x > W + 60 || scr.y < -60 || scr.y > H + 60) continue;
      const color = body.color || '#9aa3ad';
      const dotR = Math.max(2 + blend * 2, Math.min(Math.max(2, body.r * zoom), 12));
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.6 + blend * 0.2;
      ctx.font = `${Math.round(8 + blend * 3)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(String(body.label || body.id).toUpperCase(), scr.x, scr.y + dotR + 10 + blend * 3);
      ctx.restore();
    }
  }

  // === PLANETOIDA POD BAZĄ PIRATÓW (misja 1; window.pirateRockLandmark — null bez bazy) ===
  // Teren jak małe ciała, ale tarcza w prawdziwej skali, gdy większa (skała 16 km leży tuż przy bazie).
  const rockMark = window.pirateRockLandmark;
  if (rockMark && Number.isFinite(rockMark.x)) {
    const scr = toScreen(rockMark.x, rockMark.y);
    const rr = Math.max(2 + blend * 2, rockMark.radius * zoom);
    if (scr.x > -rr - 60 && scr.x < W + rr + 60 && scr.y > -rr - 60 && scr.y < H + rr + 60) {
      ctx.save();
      ctx.fillStyle = '#8a7f74';
      ctx.globalAlpha = rr > 12 ? 0.22 : 0.85;
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, rr, 0, Math.PI * 2);
      ctx.fill();
      if (rr > 12) {
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = '#b3a493';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.globalAlpha = 0.6 + blend * 0.2;
      ctx.fillStyle = '#c9bba9';
      ctx.font = `${Math.round(8 + blend * 3)}px monospace`;
      ctx.textAlign = 'center';
      const ly = rr > 12 ? scr.y : scr.y + rr + 10 + blend * 3;
      ctx.fillText(String(rockMark.label).toUpperCase(), scr.x, ly);
      ctx.restore();
    }
  }

  // === KOMETY (window.cometLandmarks — src/game/cometField.js: landmarks) ===
  drawCicComets(ctx, W, H, toScreen, zoom, blend);

  // === STATIONS ===
  drawStationMarkers(ctx, W, H, toScreen, zoom);
}

// Komety na mapie: orbita (przerywana — wydłużona elipsa przecinająca orbity planet), warkocz jonowy (kreska od
// Słońca), wachlarz pyłu (za ruchem), jądro i podpis; uśpiona kometa — samo jądro. Punkt orientacyjny z daleka.
function drawCicComets(ctx, W, H, toScreen, zoom, blend) {
  const list = window.cometLandmarks;
  if (!Array.isArray(list) || list.length === 0) return;
  for (const c of list) {
    if (!c || !Number.isFinite(c.x)) continue;
    const scr = toScreen(c.x, c.y);
    const tail = Math.max(c.ionLen || 0, c.dustLen || 0) * zoom;
    // orbita: tylko w widoku układu (w taktycznym przecina kadr przypadkowymi łukami)
    if (blend > 0.3 && c.orbit && c.orbit.length >= 4) {
      ctx.save();
      ctx.globalAlpha = 0.18 + 0.12 * blend;
      ctx.strokeStyle = '#7fb8d8';
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      for (let i = 0; i < c.orbit.length; i += 2) {
        const p = toScreen(c.orbit[i], c.orbit[i + 1]);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (scr.x < -tail - 80 || scr.x > W + tail + 80 || scr.y < -tail - 80 || scr.y > H + tail + 80) continue;
    ctx.save();
    if (c.active) {
      // w widoku układu warkocze minimum ~28 px, żeby było widać kierunek
      const minLen = 10 + 18 * blend;
      const il = Math.max((c.ionLen || 0) * zoom, minLen);
      const dl = Math.max((c.dustLen || 0) * zoom, minLen * 0.7);
      // pył: klin za ruchem
      const a0 = Math.atan2(c.axisY, c.axisX);
      const side = Math.sign(Math.sin(Math.atan2(c.lagY, c.lagX) - a0)) || 1;
      const a1 = a0 + side * (c.dustAngle || 0.4);
      const gd = ctx.createRadialGradient(scr.x, scr.y, 0, scr.x, scr.y, dl);
      gd.addColorStop(0, 'rgba(255, 220, 160, 0.55)');
      gd.addColorStop(1, 'rgba(255, 220, 160, 0)');
      ctx.fillStyle = gd;
      ctx.beginPath();
      ctx.moveTo(scr.x, scr.y);
      for (let i = 0; i <= 10; i++) {
        const a = a0 + (a1 - a0) * i / 10;
        ctx.lineTo(scr.x + Math.cos(a) * dl, scr.y + Math.sin(a) * dl);
      }
      ctx.closePath();
      ctx.fill();
      // jony: prosta kreska od Słońca
      const gi = ctx.createLinearGradient(scr.x, scr.y, scr.x + c.ionX * il, scr.y + c.ionY * il);
      gi.addColorStop(0, 'rgba(120, 180, 255, 0.9)');
      gi.addColorStop(1, 'rgba(120, 180, 255, 0)');
      ctx.strokeStyle = gi;
      ctx.lineWidth = 1.2 + blend * 0.6;
      ctx.beginPath();
      ctx.moveTo(scr.x, scr.y);
      ctx.lineTo(scr.x + c.ionX * il, scr.y + c.ionY * il);
      ctx.stroke();
      // koma
      const cr = Math.max(2.5, (c.comaR || 0) * zoom);
      const gc = ctx.createRadialGradient(scr.x, scr.y, 0, scr.x, scr.y, cr * 1.6);
      gc.addColorStop(0, 'rgba(200, 255, 225, 0.7)');
      gc.addColorStop(1, 'rgba(200, 255, 225, 0)');
      ctx.fillStyle = gc;
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, cr * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    const dotR = Math.max(1.6 + blend, Math.min((c.radius || 0) * zoom, 10));
    ctx.fillStyle = '#c9d4dc';
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(scr.x, scr.y, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.75 + blend * 0.15;
    ctx.fillStyle = '#9fd0ef';
    ctx.font = `${Math.round(8 + blend * 3)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(String(c.label || c.id).toUpperCase(), scr.x, scr.y + dotR + 10 + blend * 3);
    if (blend > 0.5) {
      ctx.globalAlpha = 0.45;
      ctx.font = `${Math.round(7 + blend * 2)}px monospace`;
      ctx.fillText(`${c.designation || ''} · ${(c.rAu || 0).toFixed(2).replace('.', ',')} AU${c.active ? '' : ' · uśpiona'}`, scr.x, scr.y + dotR + 21 + blend * 3);
    }
    ctx.restore();
  }
}

// =============================================================================
// STATION & OBJECTIVE MARKERS
// =============================================================================
// Mapa sektora (M) została usunięta — CIC jest jedynym widokiem strategicznym,
// więc musi pokazywać to, co dawała mapa: gdzie stoją stacje i gdzie jest cel
// misji. Znaczniki mają stały rozmiar ekranowy, żeby nie znikały przy oddaleniu.

// =============================================================================
// PANEL INFORMACYJNY CIC (prawy górny róg): wiersze stanu, legenda pasów, klawisze. Pieczony do kanwy pomocniczej
// i przerysowywany tylko przy zmianie tekstu — w klatce jeden drawImage (napisy na dużej kanwie kosztują w procesie
// GPU przy każdym rysunku; audyt renderu § 7.3).
// =============================================================================
const CIC_PANEL_ROWS = [];
const CIC_PANEL_W = 430;
const CIC_PANEL = { canvas: null, ctx: null, key: '', h: 0 };
const CIC_PANEL_LEGEND = [
  { text: 'PAS GŁÓWNY', pal: 0 },
  { text: 'ROJE JOWISZA', pal: 1 },
  { text: 'KUIPER', pal: 2 },
  { text: 'NEA / HUNGARIE', pal: 3 }
];

function formatCicZoom(z) {
  if (!(z > 0)) return '0';
  const digits = Math.max(0, Math.min(6, 2 - Math.floor(Math.log10(z))));
  return z.toFixed(digits).replace('.', ',');
}

function cicMakeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function cicFitText(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 4 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

/** Rysuje panel (z pamięci, gdy tekst bez zmian); zwraca y dolnej krawędzi. */
function drawCicInfoPanel(ctx, W, title, rows, legend, isSystemScale) {
  const x0 = W - CIC_PANEL_W - 16;
  const y0 = 16;
  let key = `${title}|${legend ? 1 : 0}|${isSystemScale ? 1 : 0}`;
  for (let i = 0; i < rows.length; i++) key += `|${rows[i][0]}`;
  const lineH = 15;
  const h = 34 + rows.length * lineH + (legend ? 44 : 0) + 40;
  if (key !== CIC_PANEL.key || !CIC_PANEL.canvas) {
    if (!CIC_PANEL.canvas || CIC_PANEL.h !== h) {
      CIC_PANEL.canvas = cicMakeCanvas(CIC_PANEL_W, h);
      CIC_PANEL.ctx = CIC_PANEL.canvas?.getContext('2d') || null;
      CIC_PANEL.h = h;
    }
    const g = CIC_PANEL.ctx;
    if (!g) return y0;
    CIC_PANEL.key = key;
    const PW = CIC_PANEL_W;
    g.clearRect(0, 0, PW, h);
    // tło i ramka z narożnikami
    g.fillStyle = 'rgba(3, 11, 24, 0.86)';
    g.fillRect(0, 0, PW, h);
    g.strokeStyle = 'rgba(80, 160, 255, 0.28)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, PW - 1, h - 1);
    g.strokeStyle = 'rgba(120, 200, 255, 0.85)';
    g.lineWidth = 2;
    const arm = 10;
    g.beginPath();
    g.moveTo(1, arm); g.lineTo(1, 1); g.lineTo(arm, 1);
    g.moveTo(PW - arm, 1); g.lineTo(PW - 1, 1); g.lineTo(PW - 1, arm);
    g.moveTo(1, h - arm); g.lineTo(1, h - 1); g.lineTo(arm, h - 1);
    g.moveTo(PW - arm, h - 1); g.lineTo(PW - 1, h - 1); g.lineTo(PW - 1, h - arm);
    g.stroke();
    // nagłówek
    g.fillStyle = 'rgba(56, 140, 220, 0.16)';
    g.fillRect(1, 1, PW - 2, 24);
    g.fillStyle = CIC_CONFIG.colors.textBright;
    g.font = 'bold 12px monospace';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(title, 12, 13);
    g.fillStyle = '#38bdf8';
    g.beginPath();
    g.arc(PW - 14, 13, 3.5, 0, Math.PI * 2);
    g.fill();
    // wiersze
    g.font = '10px monospace';
    let y = 34 + lineH * 0.5;
    for (let i = 0; i < rows.length; i++) {
      const [text, color] = rows[i];
      if (text) {
        g.fillStyle = color || CIC_CONFIG.colors.text;
        g.fillText(cicFitText(g, text, PW - 24), 12, y);
      } else {
        g.strokeStyle = 'rgba(80, 160, 255, 0.18)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(12, y + 0.5); g.lineTo(PW - 12, y + 0.5); g.stroke();
      }
      y += lineH;
    }
    // legenda pasów
    if (legend) {
      y += 4;
      g.font = '9px monospace';
      let lx = 12;
      for (const item of CIC_PANEL_LEGEND) {
        const P = CIC_BELT_PALETTES[item.pal];
        g.fillStyle = `rgba(${P.base[0]}, ${P.base[1]}, ${P.base[2]}, 0.55)`;
        g.fillRect(lx, y - 4, 14, 8);
        g.strokeStyle = `rgba(${P.line}, 0.7)`;
        g.strokeRect(lx + 0.5, y - 3.5, 13, 7);
        g.fillStyle = CIC_CONFIG.colors.text;
        g.fillText(item.text, lx + 19, y);
        lx += 19 + g.measureText(item.text).width + 14;
      }
      y += 16;
      lx = 12;
      // gęste pole (kontur), luka Kirkwooda, olbrzym
      g.strokeStyle = `rgba(${CIC_BELT_PALETTES[0].line}, 0.75)`;
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(lx, y + 2); g.quadraticCurveTo(lx + 7, y - 6, lx + 14, y + 1); g.stroke();
      g.fillStyle = CIC_CONFIG.colors.text;
      g.fillText('GĘSTE POLE', lx + 19, y);
      lx += 19 + g.measureText('GĘSTE POLE').width + 14;
      g.fillStyle = `rgba(${CIC_BELT_PALETTES[0].base[0]}, ${CIC_BELT_PALETTES[0].base[1]}, ${CIC_BELT_PALETTES[0].base[2]}, 0.5)`;
      g.fillRect(lx, y - 4, 14, 8);
      g.fillStyle = 'rgba(4, 12, 24, 0.9)';
      g.fillRect(lx + 5, y - 4, 4, 8);
      g.fillStyle = CIC_CONFIG.colors.text;
      g.fillText('LUKA KIRKWOODA', lx + 19, y);
      lx += 19 + g.measureText('LUKA KIRKWOODA').width + 14;
      g.fillStyle = 'rgba(255, 170, 90, 0.9)';
      g.beginPath(); g.moveTo(lx + 7, y - 5); g.lineTo(lx + 13, y + 4); g.lineTo(lx + 1, y + 4); g.closePath(); g.fill();
      g.fillStyle = CIC_CONFIG.colors.text;
      g.fillText('OLBRZYM (KOLIZJA)', lx + 19, y);
      y += 16;
    }
    // klawisze
    g.strokeStyle = 'rgba(80, 160, 255, 0.18)';
    g.beginPath(); g.moveTo(12, y + 0.5); g.lineTo(PW - 12, y + 0.5); g.stroke();
    y += 12;
    g.font = '9px monospace';
    g.fillStyle = 'rgba(148, 163, 184, 0.8)';
    g.fillText(`[TAB/M] zamknij   [V] ${isSystemScale ? 'widok taktyczny' : 'widok układu'}   [KÓŁKO] zoom   [WSAD/ŚPM] przesuń`, 12, y);
    y += 13;
    g.fillText('[LPM] zaznacz / ramka   [PPM] atak · ruch · travel to · dron', 12, y);
  }
  if (CIC_PANEL.canvas) ctx.drawImage(CIC_PANEL.canvas, x0, y0);
  return y0 + CIC_PANEL.h;
}

const CIC_OBJECTIVE_COLOR = '#ff5c8a';
const CIC_HOSTILE_STATION_COLOR = '#ff5555';
const CIC_FRIENDLY_STATION_COLOR = '#60a5fa';

function drawCicLabel(ctx, text, x, y, color, { size = 9, bold = false, align = 'center' } = {}) {
  if (!text) return;
  ctx.save();
  ctx.font = `${bold ? 'bold ' : ''}${size}px monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width;
  const padX = 4;
  const boxX = align === 'center' ? x - w / 2 - padX : align === 'right' ? x - w - padX : x - padX;
  ctx.fillStyle = 'rgba(2, 10, 22, 0.72)';
  ctx.fillRect(boxX, y - size * 0.75, w + padX * 2, size * 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// Rozmiar znacznika wrogiej stacji w pikselach — stały, niezależny od zoomu i od
// promienia stacji. Każda animacja (puls, obrót, zależność od st.r) czyta się na
// CIC jak migotanie, więc znacznik jest w pełni statyczny.
const CIC_HOSTILE_STATION_SIZE = 14;

/** Wroga stacja: statyczny X w okręgu. Cywilna: kwadrat z masztem. */
function drawStationMarkers(ctx, W, H, toScreen, zoom) {
  const stations = window.stations;
  if (!Array.isArray(stations) || stations.length === 0) return;

  for (const st of stations) {
    if (!st || !Number.isFinite(st.x)) continue;
    if (window.SensorSystem?.hides?.(st)) continue;   // mgła wojny: stacja piracka nierozpoznana
    const scr = toScreen(st.x, st.y);
    if (scr.x < -90 || scr.x > W + 90 || scr.y < -90 || scr.y > H + 90) continue;

    const hostile = !!st.isPirate;
    const color = hostile ? CIC_HOSTILE_STATION_COLOR : CIC_FRIENDLY_STATION_COLOR;
    const size = hostile
      ? CIC_HOSTILE_STATION_SIZE
      : Math.max(6, Math.min(16, (st.r || 120) * zoom));

    ctx.save();

    if (hostile) {
      // Pierścień zagrożenia (promień agresji obrony) — stała przezroczystość.
      const aggroRadius = Math.max(0, finiteNumber(window.mercMission?.aggroRadius, 0));
      const ringR = aggroRadius * zoom;
      if (ringR > size * 1.6 && ringR < Math.max(W, H) * 2) {
        ctx.globalAlpha = 0.34;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 7]);
        ctx.beginPath();
        ctx.arc(scr.x, scr.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // Ciemny kontur pod znacznikiem — czytelność na jasnym tle (Słońce, pasy).
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(2, 10, 22, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(scr.x - size, scr.y - size); ctx.lineTo(scr.x + size, scr.y + size);
      ctx.moveTo(scr.x - size, scr.y + size); ctx.lineTo(scr.x + size, scr.y - size);
      ctx.stroke();

      // X = cel wrogi
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(scr.x - size, scr.y - size); ctx.lineTo(scr.x + size, scr.y + size);
      ctx.moveTo(scr.x - size, scr.y + size); ctx.lineTo(scr.x + size, scr.y - size);
      ctx.stroke();

      // Okrąg wokół X — symbol instalacji, nie statku.
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(scr.x, scr.y, size * 1.5, 0, Math.PI * 2);
      ctx.stroke();

      // Pasek HP
      if (Number.isFinite(st.hp) && Number.isFinite(st.maxHp) && st.maxHp > 0) {
        const barW = 40;
        const ratio = Math.max(0, Math.min(1, st.hp / st.maxHp));
        const barY = scr.y + size * 1.5 + 5;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(scr.x - barW / 2, barY, barW, 3);
        ctx.fillStyle = ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#fbbf24' : '#ef4444';
        ctx.fillRect(scr.x - barW / 2, barY, barW * ratio, 3);
      }
    } else {
      // Maszt (linia pionowa) — odróżnia instalację od statku.
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(scr.x, scr.y - size);
      ctx.lineTo(scr.x, scr.y - size * 1.9);
      ctx.moveTo(scr.x - size * 0.5, scr.y - size * 1.9);
      ctx.lineTo(scr.x + size * 0.5, scr.y - size * 1.9);
      ctx.stroke();

      // Korpus
      ctx.fillStyle = 'rgba(96, 165, 250, 0.18)';
      ctx.beginPath();
      ctx.rect(scr.x - size, scr.y - size, size * 2, size * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(scr.x - size * 0.35, scr.y - size * 0.35, size * 0.7, size * 0.7);
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Widok układu: stacja planety bez własnego podpisu — nazwę niesie podpis planety (dawniej napisy na sobie).
    if (!hostile && cicSystemBlend > 0.5 && st.planet && PLANET_COLORS[st.planet.id]) continue;
    const name = hostile
      ? 'STACJA PIRACKA'
      : `STACJA ${String(st.planet?.label || st.id || 'ORBIT').toUpperCase()}`;
    const labelY = hostile ? scr.y + size * 1.5 + 18 : scr.y + size + 12;
    drawCicLabel(ctx, name, scr.x, labelY, color, {
      size: hostile ? 9 : 8,
      bold: hostile
    });
  }
}

/** Zbiera cele misji z dziennika; pozycja stacji ma pierwszeństwo nad zapisanym snapshotem. */
function collectCicObjectives() {
  const missions = window.MISSIONS?.active;
  if (!Array.isArray(missions) || missions.length === 0) return EMPTY_CIC_WORLD_FEATURES;
  const stations = Array.isArray(window.stations) ? window.stations : null;
  const out = [];
  for (let i = 0; i < missions.length; i++) {
    const mission = missions[i];
    if (!mission || mission.status !== 'active') continue;
    let x = finiteNumber(mission.pos?.x, NaN);
    let y = finiteNumber(mission.pos?.y, NaN);
    if (mission.stationId && stations) {
      const station = stations.find(st => st && st.id === mission.stationId);
      if (station && Number.isFinite(station.x)) { x = station.x; y = station.y; }
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push({
      x,
      y,
      title: String(mission.title || 'MISJA').toUpperCase(),
      objective: String(mission.objective || mission.location || '')
    });
  }
  return out;
}

function formatCicDistance(dist) {
  return formatNavigationDistance(dist);
}

/**
 * Znaczniki celów misji — geometria statyczna (bez obrotu i pulsowania; na CIC
 * animacja czyta się jak migotanie). Na ekranie: celownik z podpisem.
 * Poza ekranem: strzałka przy krawędzi z kierunkiem i dystansem — dzięki temu
 * gracz zawsze wie, GDZIE szukać celu, nawet przy pełnym oddaleniu.
 */
function drawCicObjectiveMarkers(ctx, W, H, toScreen, ship) {
  const objectives = collectCicObjectives();
  if (objectives.length === 0) return;

  const color = CIC_OBJECTIVE_COLOR;
  const margin = 58;
  const shipX = finiteNumber(ship?.pos?.x, 0);
  const shipY = finiteNumber(ship?.pos?.y, 0);

  for (const obj of objectives) {
    const scr = toScreen(obj.x, obj.y);
    const dist = Math.hypot(obj.x - shipX, obj.y - shipY);
    const distLabel = formatCicDistance(dist);
    const onScreen = scr.x >= margin && scr.x <= W - margin && scr.y >= margin && scr.y <= H - margin;

    if (onScreen) {
      const r = 26;
      ctx.save();
      ctx.translate(scr.x, scr.y);

      // Przerywany pierścień (nieruchomy)
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Narożniki celownika
      ctx.lineWidth = 2;
      const b = r + 7;
      const arm = 7;
      for (let q = 0; q < 4; q++) {
        const sx = q === 0 || q === 3 ? -1 : 1;
        const sy = q < 2 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(sx * b, sy * b - sy * arm);
        ctx.lineTo(sx * b, sy * b);
        ctx.lineTo(sx * b - sx * arm, sy * b);
        ctx.stroke();
      }
      ctx.restore();

      drawCicLabel(ctx, `◆ ${obj.title}`, scr.x, scr.y - r - 20, color, { size: 10, bold: true });
      drawCicLabel(ctx, distLabel, scr.x, scr.y + r + 20, color, { size: 9 });
      if (obj.objective) {
        drawCicLabel(ctx, obj.objective.toUpperCase(), scr.x, scr.y + r + 33, 'rgba(255, 200, 220, 0.85)', { size: 8 });
      }
      continue;
    }

    // Poza ekranem — strzałka na krawędzi
    const ex = Math.max(margin, Math.min(W - margin, scr.x));
    const ey = Math.max(margin, Math.min(H - margin, scr.y));
    let adx = scr.x - ex;
    let ady = scr.y - ey;
    if (Math.abs(adx) < 0.001 && Math.abs(ady) < 0.001) {
      adx = scr.x - W / 2;
      ady = scr.y - H / 2;
    }
    const angle = Math.atan2(ady, adx);

    ctx.save();
    ctx.translate(ex, ey);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-6, 9);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-6, -9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 0.8;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const labelY = ey < H / 2 ? ey + 34 : ey - 30;
    drawCicLabel(ctx, `◆ ${obj.title}`, ex, labelY, color, { size: 9, bold: true });
    drawCicLabel(ctx, distLabel, ex, labelY + 13, color, { size: 8 });
  }
}

window.CICDisplay = CICDisplay;
