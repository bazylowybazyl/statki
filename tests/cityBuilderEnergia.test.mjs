// City builder — ENERGIA PRZEZ DOBĘ (src/game/cityBuilder/gospodarkaEnergia.js): farma słoneczna, zużycie według pory, magazyn energii,
// prognoza braku, podpowiedź przed postawieniem. Miasto z prawdziwych poleceń, budynki od razu gotowe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { utworzMiasto, wykonaj, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { utworzWzrost, zastosujZmiany, budynkiPoziomu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { dopasujBudowle } from '../src/game/cityBuilder/budowleBudowy.js';
import { GOSPODARKA } from '../src/game/cityBuilder/gospodarkaLiczby.js';
import { AGENCI } from '../src/game/cityBuilder/agenciLiczby.js';
import {
  utworzGospodarke, krokGospodarki, podsumowanie, szczegolyBudynku, zapowiedzBudowli, prognozaEnergii, naladowanie, zapiszGospodarke, wczytajGospodarke
} from '../src/game/cityBuilder/gospodarkaBudowy.js';
import { krokZegara, utworzZegar } from '../src/game/cityBuilder/zegarMiasta.js';
import { ENERGIA, KLASY, SZCZYT_SLONCA, poraDoby, slonceFarmy, nowaCzesc, prognozaCzesci } from '../src/game/cityBuilder/gospodarkaEnergia.js';

const dla = (l) => l.map((b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }));
/** Miasto przy dwóch ulicach (domy na wschodzie, fabryki na zachodzie) po `s` s bez doby: zużycie ponad 5 MW cytadeli. `budowle` — rodzaje przy zachodniej ulicy. */
function miasto(budowle, s = 420) {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA }), W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 }), G = utworzGospodarke(), w = (b) => m.stan.wezly.find((q) => q.wylot === b);
  const rob = (p) => {
    const r = wykonaj(m, p), { dodane, usuniete } = r.zmiany?.strefy || {};
    assert.ok(r.ok, `${p.typ}: ${r.blad}`);
    zastosujZmiany(W, { usuniete, dodane: dodane.map((k) => { const q = strefaMiasta(m, k); return { klucz: k, typ: q.strefa.typ, budynki: dla(budynkiPoziomu(m, k, 1)), sufit: q.strefa.poziom, gotowa: true, z: null }; }) });
  };
  const g = { m, W, G, zegar: utworzZegar({ godzina: 12 }), zd: [], E: w('E'), Z: w('W') };
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[g.E.x, g.E.y], [g.E.x + 900, g.E.y]] });
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[g.Z.x, g.Z.y], [g.Z.x - 1500, g.Z.y]] });
  g.budowla = (rodzaj, x) => { const q = dopasujBudowle(m.stan, rodzaj, x, g.Z.y - 70); assert.ok(q, `miejsce na ${rodzaj}`); rob({ typ: 'budowla', rodzaj, x: q.x, y: q.y, obrot: q.obrot }); return m.stan.budowle.at(-1).id; };
  g.id = budowle.map((r, i) => g.budowla(r, g.Z.x - 200 - 170 * i));
  rob({ typ: 'wylej', strefa: 'mieszkaniowa', x: g.E.x + 300, y: g.E.y + 40 }); rob({ typ: 'wylej', strefa: 'przemyslowa', x: g.Z.x - 300, y: g.Z.y + 40 });
  g.czas = (t) => { for (let i = 0; i < t; i++) krokGospodarki(G, 1, m, W, g.zd); };
  /** `t` s z zegarem miasta, jak na stronie: najpierw zegar, potem gospodarka; `co(godzina)` po każdym kroku. */
  g.doba = (t, co = null, dt = 1) => { for (let i = 0; i < Math.round(t / dt); i++) { const h = krokZegara(g.zegar, dt); krokGospodarki(G, dt, m, W, g.zd, h); if (co) co(h); } };
  g.czas(s);
  g.bezStatkow = () => { G.statek.t = 1e9; return g; };                       // ta sama ludność: widać sam prąd
  return g;
}

test('farma słoneczna: w nocy nic, w południe ponad dwa razy średnia, a średnia z doby się zgadza', () => {
  let suma = 0;
  for (let i = 0; i < 1440; i++) { const v = slonceFarmy((i + 0.5) / 60); suma += v; assert.ok(v >= 0 && v <= SZCZYT_SLONCA + 1e-9); }
  assert.ok(Math.abs(suma / 1440 - 1) < 1e-3, `średnia ${suma / 1440}`);
  for (const h of [22, 0, 3, 5.9]) assert.equal(slonceFarmy(h), 0, `godzina ${h}`);
  assert.ok(SZCZYT_SLONCA > 2 && SZCZYT_SLONCA < 2.5);
  assert.ok(slonceFarmy(7) < slonceFarmy(9) && slonceFarmy(9) < slonceFarmy(12));
});

test('zużycie: szczyt to dotychczasowe liczby, domy najwięcej wieczorem, biura najmniej w nocy, krzywe łagodne', () => {
  for (const k of KLASY) {
    let maks = 0, przed = poraDoby(23.9)[k];
    for (let h = 0; h < 24; h += 0.1) { const v = poraDoby(h)[k]; maks = Math.max(maks, v); assert.ok(v >= 0.35 && v <= 1, `${k} ${h}`); assert.ok(Math.abs(v - przed) < 0.04, `skok ${k} o ${h.toFixed(1)}`); przed = v; }
    assert.equal(maks, 1, k);
  }
  assert.ok(poraDoby(20).mieszkaniowa > poraDoby(13).mieszkaniowa && poraDoby(2).biurowa < 0.5);
  assert.deepEqual(poraDoby(null), { slonce: 1, mieszkaniowa: 1, biurowa: 1, handlowa: 1, przemyslowa: 1, usluga: 1 });
});

test('miasto na samej elektrowni: z dobą i bez niej ci sami ludzie, ta sama praca i nastrój', () => {
  const a = miasto(['elektrownia', 'stacja-mediow'], 60), b = miasto(['elektrownia', 'stacja-mediow'], 60);
  a.czas(AGENCI.doba); b.doba(AGENCI.doba, () => assert.equal(b.G.prad.bez, 0));
  const p = podsumowanie(a.G), q = podsumowanie(b.G);
  for (const k of ['ludnosc', 'pracujacy', 'zadowolenie', 'renoma', 'bezMediow']) assert.equal(q[k], p[k], k);
  assert.ok(q.ludnosc > 900 && q.prad.zuzycie < p.prad.zuzycie);
  assert.equal(q.prad.prognoza, null);
});

test('sama farma: prognoza w południe mówi, ile zabraknie w nocy, i tyle naprawdę brakuje; gracz widzi to przed zgaśnięciem', () => {
  const g = miasto(['farma-sloneczna', 'stacja-mediow'], 420).bezStatkow();
  g.doba(5);
  const p = podsumowanie(g.G), n = p.prad.prognoza;
  assert.equal(p.prad.bez, 0, 'w południe wszystko świeci');
  assert.ok(n && n.brak > 300, 'prognoza zapowiada brak');
  assert.match(n.opis, /^(wieczorem|w nocy) zabraknie \d/);
  assert.ok(p.uwagi.some((u) => /prądu \(od \d+:\d\d do \d+:\d\d\)\. Postaw magazyn energii/.test(u)), p.uwagi.join(' | '));
  // sam prąd, bez zmian w ludności: ta sama doba godzina po godzinie
  const Q = g.G.rozdzial.prad.czesci.get(g.G.kot[0].c);
  let naj = 0;
  for (let h = 0; h < 24; h += 0.05) { const P = poraDoby(h); let s = Q.stale + Q.slonce * P.slonce; for (const k of KLASY) s -= Q.zuzycie[k] * P[k]; naj = Math.max(naj, -s); }
  assert.ok(Math.abs(naj - n.brak) < 0.03 * naj, `prognoza ${n.brak.toFixed(0)}, naprawdę ${naj.toFixed(0)}`);
  let zgaslo = null;
  g.doba(AGENCI.doba / 2, (h) => { if (zgaslo === null && g.G.prad.bez) zgaslo = h; });
  assert.ok(zgaslo !== null, 'w nocy gaśnie');
  assert.ok(Math.abs(zgaslo - n.od) < 1.5, `zgasło o ${zgaslo.toFixed(1)}, zapowiedź ${n.od}`);
});

test('farma i magazyn: noc bez przerwy; magazyn ładuje się w dzień, oddaje w nocy, nic nie ginie i nie przybywa', () => {
  const g = miasto(['farma-sloneczna', 'stacja-mediow', 'magazyn-energii'], 420).bezStatkow(), id = g.id[2], pary = [];
  g.doba(AGENCI.doba / 2);                                                    // pierwsza noc: magazyn miał tylko popołudnie
  let przed = null, bilans = 0, naj = 0, min = 1;
  g.doba(AGENCI.doba, (h) => {
    const n = naladowanie(g.G, id), b = g.G.B[g.G.mapa.get(id)];
    assert.ok(n >= 0 && n <= 1);
    if (g.G.faza === 0 && przed !== null) bilans = Math.max(bilans, Math.abs(b.energia - przed - (b.przeplyw * 24) / AGENCI.doba));
    przed = b.energia; naj = Math.max(naj, n); min = Math.min(min, n);
    assert.equal(g.G.prad.bez, 0, `ciemno o ${h.toFixed(1)}`);
    pary.push([h, b.przeplyw]);
  });
  assert.ok(bilans < 1e-6, `energia bez pokrycia: ${bilans}`);
  assert.ok(naj > min + 0.15, `naładowanie ${min.toFixed(2)}–${naj.toFixed(2)}`);
  assert.ok(pary.filter(([h, p]) => h > 0 && h < 4 && p < 0).length > 200, 'w nocy oddaje');
  assert.ok(pary.some(([h, p]) => h > 7 && h < 14 && p > 0), 'w dzień zbiera');
  const s = szczegolyBudynku(g.G, id);
  assert.equal(s.nazwa, 'Magazyn energii');
  assert.match(s.uwagi.join(' '), /Naładowany w \d+%: [\d,]+ MWh z 45 MWh/);
  assert.equal(naladowanie(g.G, g.id[0]), null);
});

test('pusty magazyn nie mruga światłem: w ciągu doby każdy budynek gaśnie i zapala się najwyżej raz', () => {
  const g = miasto(['farma-sloneczna', 'stacja-mediow', 'magazyn-energii'], 420);
  // farma za słaba, żeby magazyn wystarczył do rana
  const mag = g.G.B[g.G.mapa.get(g.id[2])], stan = new Map(), zmian = new Map();
  mag.energia = 3000;
  const far = g.G.B[g.G.mapa.get(g.id[0])]; far.czynnik = 0.2;
  g.bezStatkow();
  g.doba(AGENCI.doba, () => { for (const b of g.G.B) if (b) { if (stan.has(b.id) && stan.get(b.id) !== b.prad) zmian.set(b.id, (zmian.get(b.id) || 0) + 1); stan.set(b.id, b.prad); } });
  assert.ok(zmian.size > 0, 'w nocy coś gaśnie');
  assert.ok(Math.max(...zmian.values()) <= 2, `najwięcej zmian ${Math.max(...zmian.values())}`);
});

test('podpowiedź przed postawieniem: farma mówi o nocy, magazyn — czy wystarczy na całą dobę', () => {
  const g = miasto(['stacja-mediow', 'farma-sloneczna'], 420), x = g.Z.x - 700, y = g.Z.y - 70, da = (r, G = g.G) => zapowiedzBudowli(g.m, r, x, y, G).opis;
  g.doba(5);
  assert.equal(da('farma-sloneczna', null), 'w dzień do 10,2 MW, w nocy nic');
  assert.match(da('farma-sloneczna'), /^w dzień do 10,2 MW, w nocy nic · (w nocy|wieczorem) zabraknie /);
  assert.equal(da('magazyn-energii'), 'przechowa 45 MWh, oddaje do 6,0 MW · prądu wystarczy na całą dobę');
  assert.equal(da('mala-elektrownia'), 'daje 15,0 MW · prądu wystarczy na całą dobę');
  assert.equal(zapowiedzBudowli(g.m, 'farma-sloneczna', x, y).prad, GOSPODARKA.budowle['farma-sloneczna'].daje.prad, 'liczba to średnia z doby');
});

test('zapis w nocy: energia w magazynie wraca i miasto liczy się dalej tak samo; długość klatki nie zmienia wyniku', () => {
  const g = miasto(['farma-sloneczna', 'stacja-mediow', 'magazyn-energii'], 420);
  g.doba(700);
  const zapis = JSON.parse(JSON.stringify(zapiszGospodarke(g.G))), zegar = { ...g.zegar }, dalej = (dt) => { const G = wczytajGospodarke(zapis), Z = { ...zegar }; for (let i = 0; i < Math.round(240 / dt); i++) krokGospodarki(G, dt, g.m, g.W, [], krokZegara(Z, dt)); return G; };
  assert.ok(zapis.B.some((b) => b && b.kl === 'magazyn-energii' && b.energia > 0));
  const A = dalej(1), B = dalej(1 / 60);
  g.doba(240);
  const kwh = (G) => G.B[G.mapa.get(g.id[2])].energia;
  assert.ok(Math.abs(kwh(A) - kwh(g.G)) < 1e-3 && Math.abs(kwh(A) - kwh(B)) < 1e-3, `${kwh(g.G)} ${kwh(A)} ${kwh(B)}`);
  assert.deepEqual(podsumowanie(B).ludnosc, podsumowanie(A).ludnosc);
  assert.equal(podsumowanie(A).ludnosc, podsumowanie(g.G).ludnosc);
});

test('bez zegara wszystko po staremu: farma daje średnią, magazyn zbiera nadwyżkę, prognozy nie ma', () => {
  const g = miasto(['farma-sloneczna', 'magazyn-energii'], 30);
  assert.equal(g.G.godzina, null);
  assert.equal(prognozaEnergii(g.G), null);
  assert.equal(szczegolyBudynku(g.G, g.id[0]).daje.prad, 4500);
  assert.ok(naladowanie(g.G, g.id[1]) > 0);
});

test('prognoza części sieci: brak w liczbach zgadza się z ręcznym przykładem', () => {
  const Q = { ...nowaCzesc(), stale: 1000, slonce: 4500, zuzycie: { mieszkaniowa: 0, biurowa: 0, handlowa: 0, przemyslowa: 0, usluga: 3000 } }, p = prognozaCzesci(Q, 12);
  assert.equal(p.brak, 2000);
  assert.ok(p.od > 18 && p.od < 21.5 && p.do > 6 && p.do < 9);
  assert.equal(prognozaCzesci({ ...Q, pojemnosc: 45000, magMoc: 6000, energia: 45000 }, 21).brak, 0, 'pełny magazyn starcza do rana');
  assert.ok(ENERGIA.krok <= 1);
});
