// Budowa dróg dronami (`src/game/cityBuilder/budowaDrog.js`): kolejka zadań, para dronów, front kładzenia, powrót,
// odwołanie; dopasowanie krawędzi planu do położonej drogi i plan bez dróg w budowie (obraz gruntu).
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, lamanaDrogi } from '../src/game/cityBuilder/miastoBudowy.js';
import {
  BUDOWA_DROG, utworzBudoweDrog, dodajZadanie, usunZadanie, krokBudowyDrog, pozycjaDrona, frontZadania, tPolozenia,
  drogaNaLamanej, stanBezDrog, liczbyBudowyDrog
} from '../src/game/cityBuilder/budowaDrog.js';

const odcinek = (x0, y0, x1, y1, z = 0) => [[x0, y0, z], [x1, y1, z]];
function doWarunku(B, f, krok = 0.1, maks = 5000) {
  const ev = [];
  for (let n = 0; n < maks && !f(ev); n++) krokBudowyDrog(B, krok, ev);
  assert.ok(f(ev), 'warunek nie spełniony');
  return ev;
}

test('zadanie: para dronów leci z cytadeli, kładzie wzdłuż osi z prędkością v, wraca; koniec po L / v', () => {
  const B = utworzBudoweDrog({ cytadela: { x: 0, y: 0 } });
  const id = dodajZadanie(B, { p: odcinek(400, 0, 700, 0), pol: 5 });
  const ev = [];
  krokBudowyDrog(B, 0.1, ev);
  assert.deepEqual(ev.map((e) => e.typ), ['start']);
  const z = B.zadania[0];
  assert.ok(z.tB > B.czas, 'kładzenie po przylocie');
  assert.equal(z.drony.length, BUDOWA_DROG.naZadanie);
  // przed przylotem nic nie leży; po przylocie front rośnie z prędkością v
  assert.equal(frontZadania(z, z.tB - 0.5), 0);
  assert.ok(Math.abs(frontZadania(z, z.tB + 10) - 10 * BUDOWA_DROG.v) < 1e-9);
  assert.equal(tPolozenia(z, 140), z.tB + 140 / BUDOWA_DROG.v);
  const tKonca = z.tB + z.L / BUDOWA_DROG.v;
  doWarunku(B, () => B.czas >= z.tB + 5);
  // drony nad swoimi połowami jezdni, zawis nad drogą, kładą
  const p = B.drony.filter((d) => d.zad === id).map((d) => pozycjaDrona(B, d, B.czas, [0, 0, 0, 0, 0, 0]).slice());
  assert.equal(p.length, 2);
  for (const q of p) { assert.equal(q[4], 1); assert.ok(Math.abs(q[2] - BUDOWA_DROG.zawis) < 1e-6); assert.ok(Math.abs(Math.abs(q[1]) - 2.5) < 1e-6); }
  assert.ok(p[0][1] * p[1][1] < 0, 'po obu stronach osi');
  const e2 = doWarunku(B, (e) => e.some((q) => q.typ === 'koniec'));
  assert.ok(B.czas >= tKonca - 1e-6 && B.czas < tKonca + 0.2);
  assert.equal(B.zadania.length, 0);
  assert.ok(e2.length >= 1);
  doWarunku(B, () => B.drony.every((d) => d.stan === 'dok'));
  assert.deepEqual(liczbyBudowyDrog(B).drony, { dok: BUDOWA_DROG.drony, lot: 0, kladzie: 0, powrot: 0 });
});

test('kolejka: najwyżej drony / naZadanie dróg naraz, następna rusza, gdy para wraca; odwołanie odsyła drony', () => {
  const B = utworzBudoweDrog({ cytadela: { x: 0, y: 0 } });
  const ids = [0, 1, 2, 3].map((k) => dodajZadanie(B, { p: odcinek(200, k * 60, 600, k * 60), pol: 4 }));
  krokBudowyDrog(B, 0.1, []);
  const ruszyly = B.zadania.filter((z) => z.tB !== null).length;
  assert.equal(ruszyly, BUDOWA_DROG.drony / BUDOWA_DROG.naZadanie);
  assert.equal(B.zadania.find((z) => z.id === ids[3]).tB, null, 'czwarta czeka');
  // odwołanie drugiej: jej drony wracają i biorą czwartą
  usunZadanie(B, ids[1]);
  assert.ok(B.drony.filter((d) => d.stan === 'powrot').length >= 2);
  krokBudowyDrog(B, 0.1, []);
  assert.notEqual(B.zadania.find((z) => z.id === ids[3]).tB, null, 'czwarta ruszyła');
  doWarunku(B, () => B.zadania.length === 0 && B.drony.every((d) => d.stan === 'dok'));
});

test('plan: krawędzie położonej drogi (także po przecięciu inną drogą), plan bez dróg w budowie, cofnięcie — brak', () => {
  const m = utworzMiasto({ ziarno: 417 });
  const E = m.stan.wezly.find((q) => q.wylot === 'E');
  const pkt = [[E.x, E.y], [E.x + 520, E.y]];
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: pkt, klasa: 'ulica' }).ok);
  const r = drogaNaLamanej(m.stan, lamanaDrogi('prosta', pkt));
  assert.ok(r && r.kr.size >= 1);
  assert.ok(Math.abs(r.os[0][0] - E.x) < 0.5 && Math.abs(r.os[r.os.length - 1][0] - (E.x + 520)) < 0.5, 'oś od początku do końca');
  // plan bez drogi w budowie: mniej krawędzi, węzeł styku przy bramie cytadeli bez zmian (brama)
  const bez = stanBezDrog(m.stan, r.kr);
  assert.equal(bez.krawedzie.length, m.stan.krawedzie.length - r.kr.size);
  assert.equal(bez.wezly.length, m.stan.wezly.length);
  // przecięcie: droga w poprzek dzieli tamtą — oś zadania dalej obejmuje obie części
  const X = E.x + 260;
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', punkty: [[X, E.y - 200], [X, E.y + 200]], klasa: 'ulica' }).ok);
  const r2 = drogaNaLamanej(m.stan, r.os);
  assert.ok(r2 && r2.kr.size >= 2, `po przecięciu ${r2 && r2.kr.size}`);
  const poprzeczna = drogaNaLamanej(m.stan, [[X, E.y - 200, 0], [X, E.y + 200, 0]]);
  assert.ok(poprzeczna && [...poprzeczna.kr].every((i) => !r2.kr.has(i)), 'drogi rozłączne');
  // węzeł skrzyżowania bez drogi w budowie: dwa ramiona poprzecznej zostają (nie brama)
  const bez2 = stanBezDrog(m.stan, r2.kr);
  assert.ok(bez2.wezly.every((w, i) => w === m.stan.wezly[i] || w.brama === 'poziom'));
  // cofnięcie obu: drogi nie ma
  assert.ok(wykonaj(m, { typ: 'cofnij' }).ok && wykonaj(m, { typ: 'cofnij' }).ok);
  assert.equal(drogaNaLamanej(m.stan, r.os), null);
});
