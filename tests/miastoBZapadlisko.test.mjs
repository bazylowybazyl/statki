// Zapadlisko miasta Palma Nova w zestawie gry: komplet modeli, budżet, zgodność poziomów (barwa i światło), prześwity i układ pięter.
// Dokładna kontrola siatek (zwroty, zera, sylwetki, styk z kanałem, kolizje z Kołem i kolejką, tyły ścian w kadrach) jest w Pythonie:
//   python scripts/blender/tor21/miasto-b/zapadlisko/kontrola.py           — ok. 70 s, bez Blendera i karty; tutaj jako test DŁUGI
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DLUGI } from './helpers/dlugie.mjs';

const plik = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url)), M = JSON.parse(fs.readFileSync(plik('assets/terra-nova/miasto-b/miasto-b.json'), 'utf8')), R = M.rozstaw.zapadlisko, Z = JSON.parse(fs.readFileSync(plik('assets/terra-nova/miasto-b/uklad.json'), 'utf8')).zapadlisko;
const moje = Object.entries(M.modele).filter(([, m]) => m.czesc === 'zapadlisko'), ma = (wzor) => moje.filter(([id]) => wzor.test(id)).map(([id]) => id);
const q = (x, g) => Math.hypot((x - Z.x) / Z.a, (g - Z.g) / Z.b);                                     // 1 = krawędź korony, 0 = środek przepaści

test('Zapadlisko: zestaw ma wszystkie części projektu i każda stoi na swoim miejscu', () => {
  const ile = { '^polki_\\d$': 6, '^row_kola$': 1, '^zapora_\\d+$': 12, '^mur_(zloty|bursztyn|neon)_\\d$': 12, '^bastion_(zach|wsch)$': 2, '^brama_dna$': 1, '^kurtyna_(most|niecki|kolnierz)$': 3, '^zaulek_pod_fala$': 1, '^zp_(wrak|targ_zero|nabrzeze|zuraw)$': 4, '^zp_pirs_\\d$': 4, '^zp_barka_\\d$': 3, '^zp_frachtowiec_\\d$': 2, '^pierzeja_(sierp|srodek)_\\d$': 6, '^skupisko_\\d$': 4, '^salon_\\d$': 2, '^zp_(winda|schodnia|mostek|stragany)_\\d$': 8 };
  for (const [w, n] of Object.entries(ile)) { const l = ma(new RegExp(w)); assert.equal(l.length, n, `${w}: ${l}`); for (const id of l) assert.ok(R[id]?.length, `${id} bez miejsca`); }
  for (const id of ma(/^zapora_/)) assert.ok(M.modele[id].szklo, `${id} bez szkła`);
});

test('Zapadlisko: budżet trójkątów, poziomy maleją i trzymają barwę oraz światło pełnego modelu', () => {
  for (const [id, m] of moje) {
    const [a, b, c] = m.trojkaty; assert.ok(m.wlasne <= m.budzet * 1.02, `${id}: ${m.wlasne} z ${m.budzet}`); assert.ok(a >= b && b >= c && c > 0, `${id}: ${m.trojkaty}`);
    if (!m.kontrola || /zaulek|latarnia|stragany|sterta|mostek|brama|zuraw/.test(id)) continue;       // sala oglądana od środka, jaskinia i drobiazgi o kilku pikselach
    for (const k of [1, 2]) { const d = Math.max(...m.kontrola[0].barwa.map((v, j) => Math.abs(v - m.kontrola[k].barwa[j]))); assert.ok(d < .09, `${id}: poziom ${k} różni się barwą o ${d.toFixed(3)}`); }
  }
});

test('Zapadlisko: trzy światła na swoich piętrach, środek przepaści pusty, nic nad pasem gracza', () => {
  const h = (w) => ma(w).flatMap((id) => R[id].map((r) => r[2])), zl = h(/^mur_zloty/), bu = h(/^mur_bursztyn/), ne = h(/^mur_neon/);
  assert.ok(Math.min(...zl) > Math.max(...bu) - 1 && Math.min(...bu) > Math.max(...ne) - 1, 'złoto → bursztyn → magenta od góry'); assert.ok(zl.length > 150 && bu.length > 40 && ne.length > 80, `${zl.length} ${bu.length} ${ne.length}`);
  for (const [id, t] of Object.entries(R)) for (const [x, g, wys, , sk = 1] of t) {
    if (/^(polki|row|zapora|bastion|brama|kurtyna|zaulek)/.test(id)) continue;
    assert.ok(q(x, g) < 1.01 && g > -979, `${id} poza Zapadliskiem (${x}, ${g})`);
    if (Math.hypot(x - 9920, g + 100) < 950 - Math.min(M.modele[id]?.r ?? 0, 60) * sk) assert.ok(wys < -1900, `${id} w wolnym szybie okrętów na h ${wys}`);
  }
});

test('Zapadlisko: pełna kontrola siatek w Pythonie', DLUGI, () => {
  const w = spawnSync('python', [plik('scripts/blender/tor21/miasto-b/zapadlisko/kontrola.py')], { encoding: 'utf8', timeout: 600000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  assert.equal(w.status, 0, (w.stdout ?? '') + (w.stderr ?? w.error ?? ''));
});
