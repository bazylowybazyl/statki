/**
 * Moduł Superbroni (Hexlance) - W pełni zintegrowany z Hardpointami
 *
 * Cykl: pierwsze naciśnięcie — ładowanie `chargeTime` (1,2 s), drugie w oknie „armed” — seria
 * `burstCount` strzałów z każdego gniazda co `burstDelay` (dane broni: 1 strzał na gniazdo —
 * decyzja 2026-09-29; seria 4 × 0,25 s z 18-B wycofana), przeładowanie `cooldown` po serii. Obrażenia tylko
 * strukturalne (rzaz HullBodies.cutSegment → sufit HP od zabitych węzłów). Wstrząs strzału z
 * danych (`shake`, src/game/weaponFeel.js — 18-D).
 */

import { MASTER_WEAPONS } from '../data/weapons.js';
import { ShotFeel } from './cameraShakes.js';
// RW-21: zdarzenia efektów Hexlance'a — rekordy strumienia rozkazów (uchwyt smugi `proj.slug` = id gry; render trzyma
// pod nim swój uchwyt).
import { RenderCommands } from '../render/renderCommands.js';
import { createCarrier, writeCarrier } from './carrierVelocity.js';
import { buildHexlanceBurst } from './weaponCharge.js';
import { weaponRecoil, weaponShake } from './weaponFeel.js';
import { weaponRangeFor, weaponSpeedMul } from './shipModifiers.js';
// Losowość wizualiów (zadanie 23): nie zużywają Math.random gry — przebieg rozgrywki nie zależy od obrazu. Strumień GRY
// (RW-20: liczone na wątku głównym — osobny ciąg od strumienia renderu fxRandom).
import { dryDockSegmentHit } from './story/shipyardLayout.js';

// Nośniki (src/game/carrierVelocity.js): lufa okrętu — ładowanie, rozbłysk,
// smuga i prędkość pocisku; trafiony kadłub — rozbłysk wejścia, rzaz i wyjście.
// Efekty: receptura Hexlance'a z dema bronie-webgpu (WeaponFx, zadanie 17 — dawniej
// RailgunFX3D): ładowanie szynami, lanca plazmy, płatki sabotu, smuga, igła, wejście,
// rzaz, wyjście za burtą.
const _muzzleCarrier = createCarrier();
const _targetCarrier = createCarrier();
const _dockHit = { t: 0, x: 0, y: 0, chunk: null };

const hexlanceProjectiles = [];
// Rzaz pocisku z pędem (HullBodies.cutSegment, 2026-09-29): odłamki i odcięte części lecą wzdłuż toru.
const HEXLANCE_CUT_OPTS = Object.freeze({ push: true });
// Obrażenia jednego pocisku w stacji (tarcza, potem kadłub): budynek stoczni fabuły (16 000 + tarcza 4 000)
// pada od dwóch salw Atlasa.
export const HEXLANCE_STATION_DAMAGE = 6000;
const HEXLANCE_DEF = MASTER_WEAPONS?.hexlance_siege || {};

function getHexlanceStat(key, fallback) {
    const value = Number(HEXLANCE_DEF?.[key]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
}

function syncSuperweaponProfile(ship = null) {
    superweaponState.cooldownMax = getHexlanceStat('cooldown', 6.0);
    superweaponState.chargeTime = getHexlanceStat('chargeTime', 1.2);
    superweaponState.projectileSpeed = getHexlanceStat('baseSpeed', 12000) * weaponSpeedMul(ship, HEXLANCE_DEF);
    superweaponState.range = weaponRangeFor(ship, HEXLANCE_DEF, getHexlanceStat('baseRange', 7500));
    superweaponState.damage = getHexlanceStat('baseDamage', 9999);
    superweaponState.shotDelay = getHexlanceStat('burstDelay', 0.12);
}

export const superweaponState = {
    cooldown: 0,
    cooldownMax: getHexlanceStat('cooldown', 6.0),
    chargeTime: getHexlanceStat('chargeTime', 1.2),
    charging: false,
    chargeProgress: 0,
    armed: false,
    armedTimer: 0,
    armedDuration: 5.0,
    projectileSpeed: getHexlanceStat('baseSpeed', 12000),
    beamWidth: 8,
    range: getHexlanceStat('baseRange', 15000),
    damage: getHexlanceStat('baseDamage', 9999), 
    queue: [],
    shotDelay: getHexlanceStat('burstDelay', 0.12),
    recoilOffset: 0,
    recoilRecovery: 100
};
syncSuperweaponProfile();

function editorDegToForward(deg = 90) {
    const rad = (Number(deg) || 0) * Math.PI / 180;
    return { x: Math.sin(rad), y: -Math.cos(rad) };
}

// --- HELPER: Odczytuje aktywne hardpointy BUILT-IN dla Hexlance ---
function getActiveMounts(ship) {
    if (ship && ship.weapons && ship.weapons.builtin) {
        const builtins = ship.weapons.builtin.filter(l => l.weapon && l.weapon.id === 'hexlance_siege' && l.hp);
        if (builtins.length > 0) {
            return builtins;
        }
    }
    return [];
}


function rotate(v, angle) {
    const c = Math.cos(angle); const s = Math.sin(angle);
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

function getMuzzlePos(ship, cannonIndex) {
    const mounts = getActiveMounts(ship);
    const hp = mounts[cannonIndex]?.hp || mounts[cannonIndex] || null;
    const hpPos = hp?.pos || hp || { x: 0, y: 0, rot: 90 };
    const off = { x: Number(hpPos.x) || 0, y: Number(hpPos.y) || 0 };
    const pivotOffset = rotate(off, ship.angle);
    const pivotPos = { x: ship.pos.x + pivotOffset.x, y: ship.pos.y + pivotOffset.y };
    const localDir = editorDegToForward(Number.isFinite(Number(hpPos.rot)) ? Number(hpPos.rot) : 90);
    const dir = rotate(localDir, ship.angle);
    return {
        x: pivotPos.x,
        y: pivotPos.y,
        dir: dir
    };
}


function fireSingleMount(ship, cannonIndex) {
    const m = getMuzzlePos(ship, cannonIndex);
    const angle = Math.atan2(m.dir.y, m.dir.x);
    const fx3d = RenderCommands.ready;
    // Odrzut i wstrząs z danych broni (zadanie 18-D, src/game/weaponFeel.js): Hexlance ma
    // `recoil: 0` (lufa wtopiona w kil, bez wieżyczki) i `shake: 14` (dawniej 14 wpisane tutaj).
    superweaponState.recoilOffset = Math.min(25, superweaponState.recoilOffset + weaponRecoil(HEXLANCE_DEF));
    if (window.camera && window.camera.addShake) window.camera.addShake(weaponShake(HEXLANCE_DEF), fx3d ? 0.4 : 0.25);
    // Kopnięcie kadru za strzał gracza — hak gry (RW-30, src/game/cameraShakes.js).
    if (ship === window.ship && ShotFeel.onPlayerShot) ShotFeel.onPlayerShot(m.dir.x, m.dir.y, weaponShake(HEXLANCE_DEF), HEXLANCE_DEF.cooldown || 1);
    window.dispatchEvent(new CustomEvent('game_weapon_fired', {
        detail: { weaponId: 'hexlance', x: m.x, y: m.y }
    }));
    const projectileLife = Math.max(8, (superweaponState.range / Math.max(1, superweaponState.projectileSpeed)) + 2);
    // Pocisk bierze pełną prędkość lufy (ruch okrętu + obrót) — w próżni nic
    // jej nie odbierze. `ivx/ivy` = ta część: zasięg liczymy względem strzelca.
    const carrier = writeCarrier(ship, m.x, m.y, false, _muzzleCarrier);
    const proj = {
        x: m.x, y: m.y,
        vx: m.dir.x * superweaponState.projectileSpeed + carrier.vx,
        vy: m.dir.y * superweaponState.projectileSpeed + carrier.vy,
        ivx: carrier.vx, ivy: carrier.vy,
        life: projectileLife, traveled: 0, range: superweaponState.range,
        beamWidth: superweaponState.beamWidth,
        angle: angle,
        // Smuga 3D: uchwyt emitera, odstęp między fontannami na rzazie
        // i cele, w które pocisk już wszedł (rozbłysk wejścia raz na kadłub).
        slug: null, cutCd: 0, bitten: null,
        // Kadłub, w którym pocisk jest (wyjście za burtą), i punkt ostatniego rzazu.
        inside: null, exitX: 0, exitY: 0
    };
    hexlanceProjectiles.push(proj);
    if (fx3d) {
        RenderCommands.writer.hexlanceFire(m.x, m.y, m.dir.x, m.dir.y, carrier);
        // Smuga startuje z lufy, nie ze środka pierwszego kroku — inaczej po
        // wystrzale zostaje dziura długości jednej klatki lotu (200 jednostek).
        proj.slug = RenderCommands.writer.hexlanceBegin(m.x, m.y, proj.vx, proj.vy, carrier.vx, carrier.vy);
    }
}

// Seria z danych broni (zadanie 18-B, PROJEKT-BRONI §2.5, §5 p. 3): `burstCount` strzałów
// z każdego gniazda co `burstDelay` (Hexlance: 1 strzał, gniazda co 0,25 s), gniazdo po gnieździe
// (buildHexlanceBurst, src/game/weaponCharge.js). Opóźnienia WZGLĘDNE — tak czyta je pętla
// w updateSuperweapon (dawniej narastające 0, d, 2d… przy czytaniu względnym dawały 0, d, 3d,
// 6d przy 3+ gniazdach). Przeładowanie rusza po opróżnieniu kolejki (jak dotąd).
function prepareSuperweaponSalvo(ship) {
    const mounts = getActiveMounts(ship);
    buildHexlanceBurst(HEXLANCE_DEF, mounts.length, superweaponState.queue);
    superweaponState.cooldown = superweaponState.cooldownMax;
}

export function tryFireSuperweapon(ship) {
    syncSuperweaponProfile(ship);
    if (!ship) return false;
    if (getActiveMounts(ship).length === 0) return false; // Brak broni, nie strzelaj
    if (superweaponState.queue.length > 0) return false;
    if (superweaponState.charging) return false;

    if (superweaponState.armed) {
        superweaponState.armed = false;
        superweaponState.armedTimer = 0;
        prepareSuperweaponSalvo(ship);
        return true;
    }

    if (superweaponState.cooldown > 0) return false;
    superweaponState.charging = true;
    superweaponState.chargeProgress = 0;
    return true;
}

export function updateSuperweapon(dt, ship, aimPos) {
    syncSuperweaponProfile(ship);
    if (superweaponState.recoilOffset > 0) {
        superweaponState.recoilOffset = Math.max(0, superweaponState.recoilOffset - superweaponState.recoilRecovery * dt);
    }
    if (superweaponState.cooldown > 0 && !superweaponState.charging && !superweaponState.armed && superweaponState.queue.length === 0) {
        superweaponState.cooldown = Math.max(0, superweaponState.cooldown - dt);
    }
    if (superweaponState.charging) {
        superweaponState.chargeProgress += dt;
        const mounts = getActiveMounts(ship);
        const chargeU = superweaponState.chargeProgress / Math.max(0.05, superweaponState.chargeTime);

        // Ładowanie na każdym built-in hardpoincie
        for (let i = 0; i < mounts.length; i++) {
            const m = getMuzzlePos(ship, i);
            // Receptura ładowania pokazuje energię biegnącą szynami w głąb kadłuba;
            // stary efekt zasysał cząstki do lufy i dublowałby się z nią.
            if (RenderCommands.ready) {
                RenderCommands.writer.hexlanceCharge(m.x, m.y, m.dir.x, m.dir.y, dt, chargeU, writeCarrier(ship, m.x, m.y, false, _muzzleCarrier), i);
            }
        }

        if (superweaponState.chargeProgress >= superweaponState.chargeTime) {
            superweaponState.charging = false;
            superweaponState.chargeProgress = superweaponState.chargeTime;
            superweaponState.armed = true;
            superweaponState.armedTimer = superweaponState.armedDuration;
        }
    }
    if (superweaponState.armed) {
        superweaponState.armedTimer = Math.max(0, superweaponState.armedTimer - dt);
        if (superweaponState.armedTimer <= 0) {
            superweaponState.armed = false;
            superweaponState.chargeProgress = 0;
        }
    }
    if (superweaponState.queue.length > 0) {
        const nextShot = superweaponState.queue[0];
        if (nextShot.delay > 0 && nextShot.delay <= 0.22) {
             const m = getMuzzlePos(ship, nextShot.cannonIndex);
             if (RenderCommands.ready) {
                 RenderCommands.writer.hexlanceCharge(m.x, m.y, m.dir.x, m.dir.y, dt, 1, writeCarrier(ship, m.x, m.y, false, _muzzleCarrier), nextShot.cannonIndex);
             }
        }
        nextShot.delay -= dt;
        while (superweaponState.queue.length > 0 && superweaponState.queue[0].delay <= 0) {
            const shot = superweaponState.queue.shift();
            fireSingleMount(ship, shot.cannonIndex);
            if (superweaponState.queue.length > 0) {
                superweaponState.queue[0].delay += shot.delay; 
            }
        }
    }
    for (let i = hexlanceProjectiles.length - 1; i >= 0; i--) {
        const proj = hexlanceProjectiles[i];

        // Zapisujemy pozycję z poprzedniej klatki (żeby narysować linię cięcia)
        const prevX = proj.x;
        const prevY = proj.y;

        const moveX = proj.vx * dt;
        const moveY = proj.vy * dt;
        const stepDist = Math.hypot(moveX, moveY);

        proj.x += moveX;
        proj.y += moveY;
        proj.life -= dt;
        // Zasięg względem strzelca: odziedziczona prędkość okrętu nie może
        // skracać (strzał w przód w pędzie) ani wydłużać zasięgu działa.
        proj.traveled += Math.hypot(moveX - (proj.ivx || 0) * dt, moveY - (proj.ivy || 0) * dt);
        if (proj.cutCd > 0) proj.cutCd -= dt;

        // Smuga świata idzie za pociskiem: emiter dostaje CAŁY przebyty odcinek,
        // więc próbki lądują co ~120 jednostek niezależnie od długości klatki.
        if (proj.slug) {
            RenderCommands.writer.hexlanceStep(proj.slug, prevX, prevY, proj.x, proj.y, proj.vx, proj.vy);
        }
        // Czy pocisk ciął w tym kroku kadłub, w którym był (wyjście za burtą = pierwszy
        // krok bez rzazu w tym kadłubie — efekt w punkcie ostatniego rzazu).
        let cutInside = false;

        if (window.npcs) {
            const targets = [...window.npcs, ...(window.wrecks || [])];
            for (const t of targets) {
                if (!t.beamHull || (t.dead && !t.isWreck) || t.isCollidable === false) continue;

                // BROADPHASE: Znajdź najbliższy punkt na linii lotu pocisku do środka statku
                const lenSq = moveX * moveX + moveY * moveY;
                let tParam = 0;
                if (lenSq > 0) {
                    tParam = ((t.x - prevX) * moveX + (t.y - prevY) * moveY) / lenSq;
                    tParam = Math.max(0, Math.min(1, tParam));
                }
                const closestX = prevX + tParam * moveX;
                const closestY = prevY + tParam * moveY;

                const distSq = (t.x - closestX) ** 2 + (t.y - closestY) ** 2;
                const hitR = (t.radius || 50) + 30; // Promień statku + margines

                if (distSq < hitR * hitR) {
                    // RAYCAST HIT! Pocisk przeciął statek.
                    let biteX = 0, biteY = 0, bitFrac = -1;
                    if (window.HullBodies) {
                        // Kadłub na belkach: rzaz o półszerokości 35 j. wzdłuż całego odcinka
                        // lotu — węzły w pasie giną, rozpad robi resztę. Rzaz z pędem: odłamki
                        // lecą wzdłuż toru, kadłub (i odcięte części) dostaje impuls (HullBodies).
                        const cut = window.HullBodies.cutSegment(t, prevX, prevY, proj.x, proj.y, 35, HEXLANCE_CUT_OPTS);
                        if (cut > 0) {
                            const r = window.HullBodies.sweepResult;
                            bitFrac = r.t;
                            biteX = r.worldX;
                            biteY = r.worldY;
                        }
                    }
                    // Hexlance nie wybucha, tylko TNIE. Pełny rozbłysk (krzyż +
                    // lanca) należy się WEJŚCIU w dany kadłub, raz na cel; dalej
                    // sypie już sam rzaz, dławiony odstępem, żeby cięcie przez
                    // pancernik nie zamieniło się w stroboskop.
                    if (bitFrac >= 0 && RenderCommands.ready) {
                        if (!proj.bitten) proj.bitten = new Set();
                        // Rozbłysk i rzaz jadą z trafionym kadłubem; kierunek
                        // wyrzutu z prędkości pocisku WZGLĘDEM celu.
                        const hitCarrier = writeCarrier(t, biteX, biteY, false, _targetCarrier);
                        const relVx = proj.vx - hitCarrier.vx;
                        const relVy = proj.vy - hitCarrier.vy;
                        if (!proj.bitten.has(t)) {
                            proj.bitten.add(t);
                            proj.cutCd = 0.05;
                            RenderCommands.writer.hexlanceImpact(biteX, biteY, relVx, relVy, hitCarrier);
                        } else if (proj.cutCd <= 0) {
                            proj.cutCd = 0.05;
                            RenderCommands.writer.hexlanceKerf(biteX, biteY, relVx, relVy, hitCarrier);
                        }
                        proj.inside = t;
                        proj.exitX = biteX;
                        proj.exitY = biteY;
                        cutInside = true;
                    }
                }
            }
        }

        // Stacje wrogie (fabuła 2026-09-30: budynek stoczni piratów niszczy broń wbudowana). Stacja nie ma kadłuba
        // na belkach — Hexlance przebija bryłę: obrażenia raz na pocisk przy wejściu w obrys, rozbłysk w punkcie wejścia.
        // AGENT: rzaz przez bryłę stacji — gdy stacje dostaną silnik zniszczeń 3D.
        const stationList = window.stations;
        if (Array.isArray(stationList) && typeof window.applyDamageToStation === 'function') {
            const lenSq = moveX * moveX + moveY * moveY;
            for (const st of stationList) {
                if (!st || st._destroyed3D || !(st.hp > 0) || st.ringPort || !(st.isPirate || st.hostile)) continue;
                // Kawałki doku w bańce gracza są CIAŁAMI silnika (src/game/worldBodies.js): pręt orze węzły — masa
                // pręta dema (ocena 2026-10-05: „zdecydowanie większa masa”), szeroka niecka; hamuje o oddany pęd,
                // utyka albo przechodzi na wylot. Ich bryły statyczne wyłączone (_dockGone).
                if (st.hitShapes && st._worldSite && window.WorldBodies) {
                    const wh = window.WorldBodies.plowLance(st._worldSite, proj, prevX, prevY, proj.x, proj.y);
                    if (wh) {
                        const first = !(proj.bittenStations && proj.bittenStations.has(st));
                        // miejsce i kawałek trafienia przed obrażeniami (pule kawałków habitatu — index.html onBasePieceDamage)
                        st.lastHitX = wh.x;
                        st.lastHitY = wh.y;
                        if (first) st.lastHitChunk = wh.piece ? wh.piece.id : null;
                        if (first) {
                            if (!proj.bittenStations) proj.bittenStations = new Set();
                            proj.bittenStations.add(st);
                            window.applyDamageToStation(st, HEXLANCE_STATION_DAMAGE);
                        }
                        if (RenderCommands.ready && (first || proj.cutCd <= 0)) {
                            proj.cutCd = 0.05;
                            const c = writeCarrier(st, wh.x, wh.y, false, _targetCarrier);
                            if (first) RenderCommands.writer.hexlanceImpact(wh.x, wh.y, proj.vx - c.vx, proj.vy - c.vy, c);
                            else RenderCommands.writer.hexlanceKerf(wh.x, wh.y, proj.vx - c.vx, proj.vy - c.vy, c);
                        }
                        if (wh.stopped) {
                            // utknął w konstrukcji — koniec lotu w punkcie zatrzymania
                            proj.x = prevX + moveX * wh.stopT;
                            proj.y = prevY + moveY * wh.stopT;
                            proj.life = 0;
                            break;
                        }
                        continue;
                    }
                }
                if (proj.bittenStations && proj.bittenStations.has(st)) continue;
                // Budowla z bryłami trafień (baza piratów, misja 1): pręt przebija bryły —
                // wejście w pierwszą bryłę na torze tego kroku, nie okrąg wokół środka 8-kilometrowej budowli.
                if (st.hitShapes) {
                    const dh = dryDockSegmentHit(st.hitShapes, prevX, prevY, prevX + moveX, prevY + moveY, _dockHit, st._dockGone)
                        || (st.hallShapes && dryDockSegmentHit(st.hallShapes, prevX, prevY, prevX + moveX, prevY + moveY, _dockHit));
                    if (!dh) continue;
                    if (!proj.bittenStations) proj.bittenStations = new Set();
                    proj.bittenStations.add(st);
                    st.lastHitX = dh.x;
                    st.lastHitY = dh.y;
                    window.applyDamageToStation(st, HEXLANCE_STATION_DAMAGE);
                    if (RenderCommands.ready) {
                        const c = writeCarrier(st, dh.x, dh.y, false, _targetCarrier);
                        RenderCommands.writer.hexlanceImpact(dh.x, dh.y, proj.vx - c.vx, proj.vy - c.vy, c);
                    }
                    continue;
                }
                const r = Math.max(60, Number(st.r) || 200);
                let tp = 0;
                if (lenSq > 0) tp = Math.max(0, Math.min(1, ((st.x - prevX) * moveX + (st.y - prevY) * moveY) / lenSq));
                const cx = prevX + tp * moveX, cy = prevY + tp * moveY;
                const d2 = (st.x - cx) ** 2 + (st.y - cy) ** 2;
                if (d2 >= r * r) continue;
                // punkt wejścia: cofnięcie od najbliższego punktu wzdłuż toru
                const len = Math.sqrt(lenSq) || 1;
                const back = Math.sqrt(Math.max(0, r * r - d2));
                const ix = cx - (moveX / len) * back, iy = cy - (moveY / len) * back;
                if (!proj.bittenStations) proj.bittenStations = new Set();
                proj.bittenStations.add(st);
                window.applyDamageToStation(st, HEXLANCE_STATION_DAMAGE);
                if (RenderCommands.ready) {
                    const c = writeCarrier(st, ix, iy, false, _targetCarrier);
                    RenderCommands.writer.hexlanceImpact(ix, iy, proj.vx - c.vx, proj.vy - c.vy, c);
                }
            }
        }

        // Wyjście z kadłuba: pierwszy krok bez rzazu w kadłubie, który pocisk ciął — stożek
        // stopionego metalu za burtą w punkcie ostatniego rzazu (nośnik: ten kadłub).
        if (proj.inside && !cutInside) {
            const t = proj.inside;
            proj.inside = null;
            if (RenderCommands.ready) {
                const exitCarrier = writeCarrier(t, proj.exitX, proj.exitY, false, _targetCarrier);
                RenderCommands.writer.hexlanceExit(proj.exitX, proj.exitY, proj.vx - exitCarrier.vx, proj.vy - exitCarrier.vy, exitCarrier);
            }
        }

        if (proj.life <= 0 || proj.traveled > proj.range) {
            // Historia smugi gaśnie dalej sama; zwalniamy tylko slot żywej głowy.
            if (proj.slug) RenderCommands.writer.hexlanceEnd(proj.slug, proj.x, proj.y);
            hexlanceProjectiles.splice(i, 1);
        }
    }
}
