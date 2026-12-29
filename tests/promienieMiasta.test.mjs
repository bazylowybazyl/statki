// Promienie Słońca nad miastem: prawdziwy kod kernela marszu przeliczony na procesorze, na zmyślonej mapie chmur i mapie cienia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DepthTexture, DirectionalLight, Matrix4, PerspectiveCamera, RenderTarget, Vector2, Vector3, Vector4, WebGPURenderer } from 'three/webgpu';
import { float, uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { mapaSwiatla } from '../dema/planeta-seamless/promienie.js';
import { PODSTAWA, STROP } from '../dema/planeta-seamless/poleChmur.js';
import { mapaCieniaMiasta } from '../dema/ladowanie-cytadeli/cienMiasta.js';
import { WERSJE_PROMIENI, barwaPromieni, silaPory, utworzPromienieMiasta } from '../dema/ladowanie-cytadeli/promienieMiasta.js';

const R = 5675, SZER = 96, WYS = 48, kat = s => s * Math.PI / 180;

async function scena({ slonce = 20, smugiNisko = { od: 0.009, kres: 0.087, dzien: 1 } } = {}) {
  const { kanwa, device, kontekst } = atrapaGpu();
  const r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
  await r.init();
  const u = {
    E: uniform(new Vector3(1, 0, 0)), N: uniform(new Vector3(0, 1, 0)), Z: uniform(new Vector3(0, 0, 1)),
    sun: uniform(new Vector3(Math.cos(kat(slonce)), 0, Math.sin(kat(slonce)))), wys: uniform(1000), baza: uniform(70),
    pogoda: uniform(new Vector4(0, 0, 0, 0)), obloki: uniform(1), oszczedne: uniform(0), smugiNisko
  };
  const m = mapaSwiatla(u, R, () => ({}), () => float(0));
  m.krok.update({ renderer: { compute() {} } });
  const swiatlo = new DirectionalLight(), cien = mapaCieniaMiasta(swiatlo, 64);
  const T = { cien: uniform(new Matrix4()), silaCienia: uniform(1), pion: uniform(new Vector3(0, 0, 1)), doMiasta: uniform(new Matrix4()) };
  const cel = new RenderTarget(SZER * 2, WYS * 2, { samples: 4, depthTexture: new DepthTexture(SZER * 2, WYS * 2) });
  const kamera = new PerspectiveCamera(50, SZER / WYS, 1, 1e7);
  kamera.up.set(0, 0, 1); kamera.position.set(0, 0, 1000);
  const P = utworzPromienieMiasta({ cel, planeta: { promienie: m, uniformy: u }, kamera, grunt: { cien, teren: { U: T } } });
  return { r, u, m, cien, swiatlo, T, cel, kamera, P };
}
/** Obraz po marszu i filtrze: `chmura(u, v)` — światło 0…1 z mapy prześwitów, `blok(u, v)` — głębia mapy cienia (0 — wszystko w cieniu, 1 — w słońcu). */
function obraz(S, { ku, chmura = () => 1, blok = () => 1, wersja = 'delikatne', co = 'oba' }) {
  const { r, P, kamera, cel, m, swiatlo } = S;
  kamera.lookAt(kamera.position.clone().add(new Vector3(...ku))); kamera.updateMatrixWorld(true);
  P.ustawWersje(wersja); P.ustaw(true);
  P.U.chmury.value = Number(co !== 'miasto'); P.U.miasto.value = Number(co !== 'chmury');
  P.rysuj(r);
  const plasko = new Vector3(), wyn = new Float64Array(SZER * WYS), odl = new Float64Array(SZER * WYS);
  const glebia = { load(x, y) {   // płaski grunt na z = 0
    plasko.set((x + 0.5) / cel.width * 2 - 1, 1 - (y + 0.5) / cel.height * 2, 0.5).unproject(kamera).sub(kamera.position);
    if (plasko.z >= -1e-6) return [1];
    plasko.multiplyScalar(-kamera.position.z / plasko.z).add(kamera.position).applyMatrix4(kamera.matrixWorldInverse);
    const d = -plasko.z, { near, far } = kamera;
    return [d >= far ? 1 : far * (d - near) / (d * (far - near))];
  } };
  const mapa = { sample: (u, v) => { const s = chmura(u, v); return [s, s, s, s]; } }, cienie = { load: (x, y) => [blok(x / 64, y / 64)] };
  const [marsz, filtr] = P.kernele, [surowe, gotowe] = P.tekstury, posrednie = new Float64Array(SZER * WYS * 4);
  const lustra = new Map([[cel.depthTexture, glebia], [m.mapa, mapa], [swiatlo.shadow.map.depthTexture, cienie],
    [surowe, { store([x, y], v) { posrednie.set(v, 4 * (y * SZER + x)); }, load: (x, y) => posrednie.subarray(4 * (y * SZER + x), 4 * (y * SZER + x) + 4) }],
    [gotowe, { store([x, y], v) { wyn[y * SZER + x] = v[0]; odl[y * SZER + x] = v[1]; } }]]);
  // Druga, poprzednia mapa cienia: nie bierze udziału, dopóki nie trwa przejście.
  for (const g of r._nodes.getForCompute(marsz).bindings) for (const b of g.bindings) if (b.isSampledTexture && !lustra.has(b.texture)) lustra.set(b.texture, cienie);
  for (const jadro of [marsz, filtr]) { const { kod, O } = srodowisko(r, jadro, lustra), biegnij = tlumacz(kod); for (let i = 0; i < jadro.count; i++) biegnij(i, O); }
  assert.ok(wyn.every(v => Number.isFinite(v) && v >= 0 && v < 0.4), 'jasność skończona i nigdy biała ściana');
  return { wyn, odl, posrednie, srednia: wyn.reduce((a, b) => a + b) / wyn.length, najwiecej: Math.max(...wyn) };
}
const Z_GORY = [0.64, 0, -0.77];     // kamera budowania: 50° w dół, w stronę Słońca

test('z kamery budowania widać snopy, a równo oświetlone powietrze nie robi mgły', async () => {
  const S = await scena(), w = o => obraz(S, { ku: Z_GORY, co: 'chmury', ...o });
  const czyste = w({ chmura: () => 1 }), ciemne = w({ chmura: () => 0 }), paski = w({ chmura: (u, v) => Number(Math.sin(v * 700) > 0) });
  assert.equal(ciemne.najwiecej, 0);
  assert.ok(paski.najwiecej > 0.015, `snop ${paski.najwiecej}`);
  // Słaby kontrast, jak przy rzadkiej chmurze, gaśnie szybciej niż proporcjonalnie.
  const slabe = w({ chmura: (u, v) => 0.9 + 0.1 * Number(Math.sin(v * 700) > 0) });
  assert.ok(slabe.najwiecej < 0.06 * paski.najwiecej, `słaby kontrast ${slabe.najwiecej} wobec ${paski.najwiecej}`);
  assert.ok(czyste.srednia < 0.4 * paski.najwiecej, `bez chmur ${czyste.srednia}, snop ${paski.najwiecej}`);
});

test('dłuższa droga przez powietrze nie udaje snopa', async () => {
  // Bez chmur, a grunt w kadrze od 1 do ponad 10 km: zostaje sama cienka mgiełka, wszędzie ten sam ułamek zebranego światła.
  const S = await scena(), o = obraz(S, { ku: [0.96, 0, -0.28], co: 'chmury' }), udzial = [];
  let blisko = 0;
  for (let k = 0; k < o.wyn.length; k++) if (o.posrednie[4 * k] > 0.005) { const w = o.wyn[k] / (1 - 3 * o.wyn[k]) / o.posrednie[4 * k]; udzial.push(w); if (1 / o.odl[k] < 1600) blisko = Math.max(blisko, w); }
  assert.ok(udzial.length > 1000 && Math.max(...udzial) < 0.09, `${Math.max(...udzial)}`);
  assert.ok(blisko < 0.003, `mgiełka na bliskim mieście ${blisko}`);
});

test('świeci powietrze w słońcu, a cień budynku zostaje ciemny', async () => {
  const S = await scena();
  // Mapa cienia: kadr 4 × 4 km od góry, cała droga promienia w jej zasięgu.
  S.T.cien.value.set(1 / 4000, 0, 0, 0.5, 0, 1 / 4000, 0, 0.5, 0, 0, -1 / 4000, 0.5, 0, 0, 0, 1);
  const w = blok => obraz(S, { ku: [0, 0.01, -1], blok, co: 'miasto' });
  assert.equal(w(() => 0).najwiecej, 0);
  const slonce = w(() => 1), pol = w(u => Number(u > 0.5)), srodek = (WYS >> 1) * SZER;
  let jasna = 0, ciemna = 0;
  for (let x = 4; x < 16; x++) { jasna += pol.wyn[srodek + (SZER >> 1) + x]; ciemna += pol.wyn[srodek + (SZER >> 1) - x]; }
  assert.ok(jasna > 6 * ciemna && jasna / 12 > 1.5 * slonce.srednia, `w słońcu ${jasna / 12}, w cieniu ${ciemna / 12}, bez budynków ${slonce.srednia}`);
});

test('prześwity chmur nad pustym lasem nie rysują kresek między nieistniejącymi budynkami', async () => {
  const S = await scena();
  S.T.cien.value.set(1 / 4000, 0, 0, 0.5, 0, 1 / 4000, 0, 0.5, 0, 0, -1 / 4000, 0.5, 0, 0, 0, 1);
  const chmura = (u, v) => Number(Math.sin(v * 700) > 0), w = blok => obraz(S, { ku: Z_GORY, chmura, blok, co: 'miasto' }).najwiecej;
  const pusto = w(() => 1), budynki = w(u => Number(Math.sin(u * 90) > 0));
  assert.ok(pusto < 1e-4 && budynki > 0.005, `pusto ${pusto}, budynki ${budynki}`);
});

test('snop kończy się na powierzchni, a wyłączone promienie nie liczą niczego', async () => {
  const S = await scena(), { odl } = obraz(S, { ku: Z_GORY });
  const srodek = odl[(WYS >> 1) * SZER + (SZER >> 1)];
  assert.ok(Math.abs(1 / srodek - 1000 / 0.77) < 40, `odległość ${1 / srodek}`);
  S.P.ustawWersje('wylaczone'); S.P.ustaw(true);
  assert.equal(S.P.U.sila.value, 0);
  let policzone = 0;
  S.P.rysuj({ compute() { policzone++; } });
  assert.equal(policzone, 0);
  S.P.ustawWersje('delikatne'); S.P.ustaw(false);
  assert.equal(S.P.U.sila.value, 0, 'poza miastem promieni nie ma');
  assert.throws(() => S.P.ustawWersje('inne'));
});

test('smugi trwają do samego zachodu tylko na stronie miasta, a księżyc ich nie zapala', async () => {
  const waga = async (slonce, smugiNisko) => (await scena({ slonce, smugiNisko })).m.waga.value;
  assert.ok(await waga(4.5) > 0.9);
  assert.ok(await waga(2.6) > 0.3);
  assert.equal(await waga(0.4), 0);
  assert.equal(await waga(20, { od: 0.009, kres: 0.087, dzien: 0 }), 0);
  assert.ok(await waga(4.5, null) < 0.3, 'w grze bez zmian');
  assert.equal(await waga(2.2, null), 0);
});

test('rano i wieczorem promienie są mocniejsze i cieplejsze niż w południe', () => {
  const niskie = Math.sin(kat(8)), poludnie = Math.sin(kat(66));
  assert.ok(silaPory(niskie) > 2.5 * silaPory(poludnie));
  assert.ok(barwaPromieni(niskie)[2] < 0.6 * barwaPromieni(poludnie)[2]);
  assert.ok(WERSJE_PROMIENI.mocne.sila > WERSJE_PROMIENI.delikatne.sila && !WERSJE_PROMIENI.wylaczone.sila);
});

test('snopy nie układają się w grzebień, gdy odstęp próbek trafia w okres szumu chmur', async () => {
  const { r } = await scena(), el = kat(5), S = [Math.cos(el), 0, Math.sin(el)];
  // Droga promienia przez warstwę chmur nad środkiem mapy i 36 próbek: szum o okresie równym odstępowi próbek jest dla nich zawsze ten sam.
  const doSfery = h => Math.sqrt((R + h) ** 2 - (R * Math.cos(el)) ** 2), okres = (doSfery(STROP) - doSfery(PODSTAWA)) / 36;
  const rozrzut = async smugiNisko => {
    const u = { E: uniform(new Vector3(1, 0, 0)), N: uniform(new Vector3(0, 1, 0)), Z: uniform(new Vector3(0, 0, 1)), sun: uniform(new Vector3(...S)), wys: uniform(1000), baza: uniform(70),
      pogoda: uniform(new Vector4(0, 0, 0, 0)), obloki: uniform(1), oszczedne: uniform(0), smugiNisko };
    const { sin } = await import('three/tsl'), m = mapaSwiatla(u, R, () => ({}), (p, q) => sin(q.y.mul(2 * Math.PI / 1.5).add(q.x.mul(S[0]).add(q.z.mul(S[2])).mul(2 * Math.PI / okres))).add(1).mul(0.004));
    m.krok.update({ renderer: { compute() {} } }); r.compute(m.wypiek);
    const wiersz = [], { kod, O } = srodowisko(r, m.wypiek, new Map([[m.mapa, { store([x, y], v) { wiersz.push(v[0]); } }]])), biegnij = tlumacz(kod);
    for (let k = 0; k < 48; k++) { biegnij((168 + k) * 384 + 192, O); }
    return Math.max(...wiersz) - Math.min(...wiersz);
  };
  const rowne = await rozrzut(null), zloty = await rozrzut({ od: 0.009, kres: 0.087, dzien: 1 });
  assert.ok(rowne > 0.1 && zloty < 0.4 * rowne, `równe odstępy ${rowne}, złoty podział ${zloty}`);
});
