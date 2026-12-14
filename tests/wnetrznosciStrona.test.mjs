// NOWA GRA — „wnętrzności” okrętu, czyste części strony: kolejka opóźnionych wybuchów (po obiekcie okrętu, reset).
import test from 'node:test';
import assert from 'node:assert/strict';
import { KolejkaWybuchow } from '../src/gra/wnetrznosci/kolejkaWybuchow.js';

test('kolejka wybuchów: odpala w swojej chwili, po obiekcie okrętu; reset czyści; okręt usunięty — wpis przepada', () => {
  const q = new KolejkaWybuchow(4);
  const a = { id: 2 }, b = { id: 3 }, odpalone = [];
  const f = (ok, x, y, z, prof, size, os) => odpalone.push([ok, x, prof, size, os]);
  q.dodaj(a, 300.5, 1, 2, 3, 'cut', 50, true);
  q.dodaj(b, 301.0, 4, 5, 6, 'escort', 20);
  assert.equal(q.odpal(300.2, [a, b], f), 0);
  assert.equal(q.odpal(300.6, [a, b], f), 1);
  assert.deepEqual(odpalone[0], [a, 1, 'cut', 50, true]);
  // F9: czas od zera, nowy okręt o tym samym id — stary wpis nie trafia w nowy obiekt
  q.wyczysc();
  assert.equal(q.n, 0);
  const nowy = { id: 3 };
  q.dodaj(b, 1.0, 0, 0, 0, 'escort', 20);
  assert.equal(q.odpal(5, [nowy], f), 0, 'stary obiekt nie istnieje — wpis przepada');
  assert.equal(q.n, 0);
  // pełna — odrzuca
  for (let i = 0; i < 5; i++) q.dodaj(a, 9, 0, 0, 0, 'x', 1);
  assert.equal(q.n, 4); assert.equal(q.odrzucone, 1);
});
