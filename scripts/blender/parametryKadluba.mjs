// Dane dla dolne_baterie.py. Pomiar na surowym eksporcie, w skali i ramie gry.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { MODELE_SZKIELETU } from '../../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../../src/okrety-szkielet/obraz/glb.js';
import { daneModelu } from '../../src/okrety-szkielet/scena.js';
import { wiezeModelu } from '../../src/okrety-szkielet/walka/gniazda.js';

const katalog = process.argv[2];
const klucz = Object.keys(MODELE_SZKIELETU).find(k => basename(MODELE_SZKIELETU[k].kat) === katalog);
if (!klucz) throw new Error('Brak modelu w rejestrze ' + katalog);
const { uklad } = MODELE_SZKIELETU[klucz];
const czytaj = plik => readFileSync(join('.tmp/blender', katalog, 'eksport', plik));
const pj = JSON.parse(czytaj('plyty.json')), sj = JSON.parse(czytaj('szkielet-fizyka.json'));
if (pj.objetoscDoMasy || pj.obiekty.some(o => o.ruchomaWieza)) throw new Error('Potrzebny surowy eksport Blendera');
const b = czytaj(pj.plik);
const d = daneModelu(sj, pj, parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), { klucz, uklad });
const ruchome = wiezeModelu(d).filter(w => w.ukryjCzesc).map(w => w.nazwa);
process.stdout.write(JSON.stringify({ uklad, ruchome, objetosc: d.objetoscBryly }));
