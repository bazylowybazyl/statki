// Test na załadowanej stronie. Nie uruchamia serwera ani Chrome.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate } from './wspolne.mjs';

async function przygotuj(h) {
  const { F, fiz } = h.wnetrze;
  const P = h.przelaczniki;
  h.ustaw({ pauza: true, klawisze: [] });
  if (P.stan().otwarty) P.panel(false);
  const start = P.wartosc('podejscieC');
  await P.ustaw('podejscieC', 'BRAMA');
  await h.runFrames(5);
  if (fiz.torStan?.trzyma || fiz.torStan?.prowadzi || fiz.gracz?.zniszczony) {
    await F.reset();
    await h.runFrames(5);
  }
  if (fiz.torStan?.trzyma || fiz.torStan?.prowadzi) throw Error('Platforma nie zwolniła okrętu');
  const k = h.naped.kule().find(c => c.id === 'earth'), r = k.ladRingu.r;
  const brama = h.naped.cele().find(c => c.id === 'start').punkt;
  const a = Math.atan2(brama.y-k.y, brama.x-k.x);
  const ustaw = (bok, z, kurs) => F.ustawGracza(k.x + (r+bok)*Math.cos(a), k.y + (r+bok)*Math.sin(a), z, kurs);
  h.kamera({ tryb: 'zablokowana', odRazu: true });
  h.pokazGracza(true);
  await ustaw(-25000, 1000, a-Math.PI/2);
  h.ustaw({ pauza: false, klawisze: [] });
  await h.runFrames(10);
  window.__lotTN = { k, r, brama, a, ustaw };
  return { start, okret: fiz.gracz.d.klucz, port: P.wartosc('podejscieC'), kat: a, r };
}

// Klawisze przechodzą przez zwykły odczyt gry. Po ich zmianie odczytujemy z F.stery
// polecenie wysyłane do workera i zlecamy dodatkowe kroki bez czekania na zegar ekranu.
async function recznie(h) {
  const { F, fiz, kam, okr3d } = h.wnetrze, { k, r } = window.__lotTN;
  const b = fiz.gracz.model.bodies[0], czas = fiz.czas;
  const wynik = { tor: [], stery: [], predkoscKrok: 0, obrotKamery: 0, obrotDziobu: 0, pion: [], kroki: 0 };
  const bok = () => Math.hypot(b.pos.x-k.x, b.pos.y-k.y)-r;
  const kat = (p, q) => Math.acos(Math.max(-1, Math.min(1, p[0]*q[0]+p[1]*q[1]+p[2]*q[2]))) * 180/Math.PI;
  const poKroku = F.zdalna.haki.poKroku;
  let v = [b.vel.x, b.vel.y, b.vel.z], chwila = -1;
  F.zdalna.haki.poKroku = function (dane) {
    poKroku.call(this, dane);
    const n = [b.vel.x, b.vel.y, b.vel.z];
    wynik.predkoscKrok = Math.max(wynik.predkoscKrok, Math.hypot(n[0]-v[0], n[1]-v[1], n[2]-v[2]));
    v = n;
    wynik.kroki++;
  };
  let ostatni;
  function zapisz() {
    const t = fiz.czas - czas, R = okr3d.obrazGracza().rama.R, d = [R[0],R[3],R[6]], c = kam.cam;
    const g = Array.from(c.gora), p = Array.from(c.przod), dz = b.pos.z, dx = bok(), H = fiz.horyzontStan?.t ?? 0;
    const pion = (R[2]*(b.pos.x-k.x)+R[5]*(b.pos.y-k.y))/(dx+r);
    if (ostatni && t > ostatni.t) {
      const dt = t-ostatni.t;
      wynik.obrotKamery = Math.max(wynik.obrotKamery, kat(g, ostatni.g)/dt, kat(p, ostatni.p)/dt);
      wynik.obrotDziobu = Math.max(wynik.obrotDziobu, kat(d, ostatni.d)/dt);
    }
    ostatni = { t, d, g, p };
    if (t >= chwila) {
      wynik.tor.push({ t:+t.toFixed(2), bok:Math.round(dx), z:Math.round(dz), v:Math.round(Math.hypot(...v)),
        horyzont:+H.toFixed(4), pionKadluba:+pion.toFixed(4), goraZ:+R[8].toFixed(4) });
      chwila = t + 2;
    }
    const miejsce = dz > -5000 && Math.abs(H)<.02 && R[8]>.98 ? 'port'
      : Math.abs(dz+75000)<3500 && H<-.99 && pion<-.98 ? 'ląd'
      : dz < -150000 && Math.abs(H)>1.9 && R[8]<-.96 ? 'spód'
      : Math.abs(dz+75000)<3500 && H>.99 && pion>.98 ? 'plecy' : '';
    if (miejsce && wynik.pion.at(-1)!==miejsce) wynik.pion.push(miejsce);
  }
  async function etap(kod, pole, cel, limit) {
    const poczatek = fiz.czas;
    wynik.stery.push({ t:+(fiz.czas-czas).toFixed(2), klawisz:kod, bok:Math.round(bok()), z:Math.round(b.pos.z) });
    h.ustaw({ pauza:false, klawisze:['ShiftLeft',kod] });
    await h.runFrames(3);
    const stery = { ...F.stery };
    if (!stery[pole] || !stery.dopalacz) throw Error('Brak komendy '+pole+' po Shift i '+kod);
    h.ustaw({ pauza:true });
    while (!cel()) {
      if (fiz.czas-poczatek > limit || fiz.gracz.zniszczony) throw Error('Lot '+kod+' przerwany '+JSON.stringify(wynik.tor.at(-1)));
      const z = b.pos.z;
      const n = z > -22000 || z < -145000 ? 12 : 60;
      await F.zdalna.krokiTeraz(n, stery);
      await h.runFrames(1);
      zapisz();
    }
  }
  try {
    zapisz();
    await etap('KeyF','dol', () => b.pos.z < -10000, 60);
    await etap('KeyE','bokP', () => bok()>0 && b.pos.z > -14000, 470);
    await etap('KeyR','gora', () => b.pos.z > 5000, 40);
    await etap('KeyE','bokP', () => bok() < -25000, 120);
    wynik.czas = +(fiz.czas-czas).toFixed(2);
  } catch (e) { wynik.blad = e.message; }
  finally {
    F.zdalna.haki.poKroku = poKroku;
    h.ustaw({ pauza:true, klawisze:[] });
  }
  return wynik;
}

async function hiper(h) {
  const { F, fiz } = h.wnetrze, { k, r } = window.__lotTN, b = fiz.gracz.model.bodies[0];
  const stan = () => h.naped.stan().hiper;
  let aktywny = false, v = 0, limit = false;
  const t = fiz.czas;
  h.ustaw({ pauza:false, klawisze:['KeyW'] });
  await h.runFrames(4);
  h.ustaw({ pauza:true });
  while (fiz.czas - t < 30) {
    const q = stan();
    aktywny ||= !!q?.reczny3D;
    limit ||= q?.powod === 'Ring';
    v = Math.max(v, q?.speed ?? 0);
    if (aktywny && !q?.reczny3D) break;
    await F.zdalna.krokiTeraz(6, F.stery);
    await h.runFrames(1);
  }
  h.ustaw({ pauza:true, klawisze:[] });
  return { aktywny, v, limit, bok:Math.round(Math.hypot(b.pos.x-k.x, b.pos.y-k.y)-r),
    z:Math.round(b.pos.z), zakonczony:!stan()?.reczny3D, komunikat:h.naped.stan().komunikat };
}

async function home(h) {
  const { F, fiz } = h.wnetrze, { brama } = window.__lotTN;
  const t = fiz.czas, b = fiz.gracz.model.bodies[0];
  let podroz = false;
  h.ustaw({ pauza:false, klawisze:[] });
  await h.runFrames(5);
  h.ustaw({ pauza:true });
  while (fiz.czas - t < 180) {
    const n = h.naped.stan();
    podroz ||= !!n.podroz;
    if (podroz && !n.podroz) break;
    if (!podroz && fiz.czas - t > 3) break;
    await F.zdalna.krokiTeraz(24, F.stery);
    await h.runFrames(1);
  }
  return { podroz, czas:fiz.czas-t, z:Math.round(b.pos.z), odBramy:Math.round(Math.hypot(b.pos.x-brama.x,b.pos.y-brama.y)),
    id:h.naped.stan().ostatniaPodroz?.id, komunikat:h.naped.stan().komunikat };
}

export async function lot(cdp, katalog) {
  mkdirSync(katalog, { recursive:true });
  const wynik = { bledy:[] }, plik = join(katalog,'lot.json');
  const zapis = () => writeFileSync(plik, JSON.stringify(wynik, null, 2));
  const js = (fn, ms=120000) => evaluate(cdp, '('+fn+')(window.__gra)', ms);
  const klawisz = async (key, code, windowsVirtualKeyCode) => {
    for (const type of ['rawKeyDown','keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode });
  };
  const blad = (ok, tekst) => { if (!ok) wynik.bledy.push(tekst); };
  try {
    wynik.start = await js(przygotuj);
    await klawisz('F2','F2',113);
    wynik.f2 = await js(async h => { await h.runFrames(3); const s=h.przelaczniki.stan(); return { otwarty:s.otwarty, prostokat:s.prostokat }; });
    blad(wynik.f2.otwarty && wynik.f2.prostokat, 'F2 nie otworzył panelu');
    if (wynik.f2.otwarty) await klawisz('F2','F2',113);
    zapis();
    wynik.lot = await js(recznie, 600000);
    const l = wynik.lot;
    if (l.blad) wynik.bledy.push(l.blad);
    blad(l.pion.join('/') === 'port/ląd/spód/plecy/port', 'Niepełny oblot '+l.pion.join('/'));
    blad(l.predkoscKrok < 15, 'Skok prędkości większy niż 15 m/s w kroku');
    blad(l.obrotKamery < 45 && l.obrotDziobu < 30, 'Nagły obrót kamery lub dziobu');
    console.log('Przelot ręczny', l.pion, l.czas, l.predkoscKrok, l.obrotKamery);
    zapis();
    await js(async h => {
      const { ustaw,a } = window.__lotTN;
      await ustaw(90000,-75000,a+Math.PI);
      h.ustaw({ pauza:false, klawisze:[] });
      await h.runFrames(8);
    });
    await klawisz('o','KeyO',79);
    wynik.hiper = await js(hiper);
    const o = wynik.hiper;
    blad(o.aktywny && o.v>2000 && o.limit && o.zakonczony && o.bok>4000 && o.bok<15000, 'Brak poprawnego wyjścia z ręcznego hipercruise przed plecami');
    zapis();
    await js(async h => {
      const { ustaw,a } = window.__lotTN;
      await ustaw(-12000,-75000,a-Math.PI/2);
      h.ustaw({ pauza:false, klawisze:[] });
      await h.runFrames(8);
    });
    await klawisz('Home','Home',36);
    wynik.home = await js(home, 240000);
    const p = wynik.home;
    blad(p.podroz && p.odBramy<2000 && Math.abs(p.z)<300, 'Home nie powrócił do G0001');
  } catch(e) { wynik.bledy.push(String(e.stack || e)); }
  finally {
    await js(h => { delete window.__lotTN; h.ustaw({ pauza:false, klawisze:[] }); return true; }).catch(() => {});
    wynik.ok = !wynik.bledy.length;
    zapis();
  }
  return wynik;
}
