// Osłony treści Układu Słonecznego w grze (index.html) — układ proceduralny (wpis z sektora, `handmade: false`) nie
// buduje rzeczy, które istnieją tylko w Słońcu (reguła `uklady-gwiezdne`, lista „Założenia Układu Słonecznego”).
// Strażnik źródła: każda osłona jest w kodzie strony (prawdziwa gra — scripts/webgpu/uklady-gra.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const host = readFileSync(join(root, 'src/render/renderWorkerHost.js'), 'utf8');
const has = (re, msg) => assert.match(html, re, msg);

test('układ strony: flaga treści ręcznej i pasy układu przed światem', () => {
  has(/const SYSTEM_HANDMADE = !!CURRENT_SYSTEM\.handmade;/);
  has(/const SYSTEM_BELT_DEFS = systemBeltDefinitions\(CURRENT_SYSTEM\);/);
  const iDecl = html.indexOf('const SYSTEM_HANDMADE');
  const iPlanets = html.indexOf('const PLANET_DATA = ');
  assert.ok(iDecl > 0 && iDecl < iPlanets, 'flaga przed budową planet');
});

test('treść Słońca osłonięta: ruch v2, stacje planet, małe ciała, komety, tło menu, kampania', () => {
  has(/if \(DevFlags\.trafficV2 && SYSTEM_HANDMADE\) \{/, 'ekonomia ruchu v2 tylko w Słońcu (E19 zbuduje rynki układu)');
  has(/let stations = \(SYSTEM_HANDMADE \? planets : \[\]\)\.map\(/, 'stacje planet tylko w Słońcu');
  has(/const smallBodies = \(SYSTEM_HANDMADE \? SMALL_BODIES : \[\]\)\.map\(/, 'małe ciała tylko w Słońcu');
  has(/const SMALL_BODY_ANGLES = !SYSTEM_HANDMADE \? \{\} : resolveSmallBodyAngles\(/);
  has(/if \(SYSTEM_HANDMADE\) try \{\s*cometField = new CometField\(/, 'komety tylko w Słońcu');
  has(/let enabled = !!haloRings && SYSTEM_HANDMADE;/, 'tło menu (Ziemia z ringiem) tylko w Słońcu');
  // strona z wczytaniem (`?wczytaj=1`, `AUTO_LOAD_PAGE`) też nie pokazuje menu — warunek doszedł z poprawką ładowania przylotu
  has(/menu3d: SYSTEM_HANDMADE(?: && !AUTO_LOAD_PAGE)?\s*\}\);/, 'worker nie czeka na tło menu w układzie proceduralnym');
  assert.match(host, /menu3d: menu3dOpt = true/);
  has(/const storyCampaign = !!CURRENT_SYSTEM\.handmade/, 'fabuła tylko w Słońcu');
});

test('układ proceduralny: planety z opisu generatora, pasy i olbrzymy z wpisu, start w rogu, wsparcie od punktu skoku', () => {
  has(/if \(!CURRENT_SYSTEM\.handmade\) \{\s*for \(const p of planets\) \{[\s\S]{0,200}p\.gen = \{ type: def\.type, seed: def\.seed >>> 0 \};/);
  has(/createBeltWorld\(\{ planets, sun: SUN, auToWorld: getAuToWorldUnits\(\), \.\.\.systemBeltWorldOptions\(CURRENT_SYSTEM, SYSTEM_BELT_DEFS\) \}\)/);
  has(/const mainBelt = SYSTEM_HANDMADE \? getRingBeltDefinition\('main'\) : systemBeltOfKind\(SYSTEM_BELT_DEFS, 'asteroid'\);/);
  has(/\} else if \(!SYSTEM_HOME\) \{[\s\S]{0,400}systemEntrySpawn\(CURRENT_SYSTEM,/, 'start bez domu — róg świata');
  has(/if \(!SYSTEM_HOME\) return systemJumpPoint\(\);/, 'wezwania i POWRÓT od punktu skoku');
  has(/earth: \(\) => getSupportHomePort\(\),/, 'holownik wiezie „na pace” tylko do portu z K-7');
});

test('zapis: „Wczytaj” zapisu z innego układu przeładowuje stronę w jego układ; zapis ekonomii Słońca zostaje przy wczytaniu', () => {
  // zapis w strefie międzygwiezdnej z innej strony — strona pustki (reguła `strefa-w-grze`)
  has(/const other = playerSaveOtherSystem\(\);\s*if \(other\) \{ if \(other\.void\) reloadIntoVoid\(\{ load: true \}\); else reloadIntoSystem\(other\.id, \{ load: true \}\); return false; \}/);
  has(/get\('wczytaj'\) === '1'/);
  has(/if \(loaded && !trafficV2\) return 'keep';/);
  has(/beginEconomySession\(!!loadedSave\);/);
});
