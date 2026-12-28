import { Vector3, Quaternion, Matrix4, Raycaster } from 'three/webgpu';
import { KAMERA_GRY, utworzKamere, ustawOkno, kolko, przelaczTryb, obroc, przesun, krokKamery } from '../../src/gra/kamera.js';
import { clamp, probka, smooth, mix } from '../planeta-seamless/pole.js';
import { MAPA, SLONCE_LADOWISKA } from './skaner.js';
import { WIATR_MS } from '../planeta-seamless/poleChmur.js';

export const USTAWIENIE = 3.6;
export const czasUstawienia = orbitalny => orbitalny ? 7 : USTAWIENIE;

function normalna(v, lon, lat) {
  const c = Math.cos(lat);
  return v.set(-Math.cos(lon) * c, Math.sin(lat), Math.sin(lon) * c);
}

// Współrzędne planetarne w double. Odejście od ostatniego południka
// lądowiska po kole wielkim daje położenie z pozostałej drogi po gruncie.
// Pozycje dla GPU odkładamy w lokalnej bazie pod okiem kamery.
export function utworzKadr(p, kamera, planeta, model, silniki, efekty, slonce, stan) {
  const { R } = p;
  const rig = utworzKamere(1, 1, { farMax: 9 * R });
  const we = { dt: 0, u: { X: 0, Y: 0 }, poza: [0, 0, 0] };
  const Z = new Vector3(), E = new Vector3(), N = new Vector3(), os = new Vector3(0, 1, 0);
  const pion = new Vector3(), swiatlo = new Vector3(), podstawa = new Vector3();
  const oko = new Vector3(), cel = new Vector3(), v = new Vector3(), c = new Vector3();
  const baza = new Matrix4(), powierzchnia = new Quaternion(), lokalna = new Quaternion();
  const kier = new Quaternion(), obrot = new Quaternion(), kat = new Quaternion(), q = new Quaternion();
  const orientacjaMapy = new Quaternion();
  const orientacjaCelu = new Quaternion(), wiatr = new Vector3(...WIATR_MS);
  const pionKadru = new Vector3(0, 0, 1), prawo = new Vector3(1, 0, 0);
  let azymut = 0, elewacja = 0, fovGruntu;
  const mapa = { ...MAPA }, promien = new Raycaster(), teren = {};
  const podKursorem = {}, podIglica = {}, promienMapy = new Vector3();
  let kotwica = null;
  let w, h, mala, skala = 1, odleglosc, skalaCelu = 1, inspekcja = 0;

  function geografia(lon, lat, quat) {
    normalna(Z, lon, lat);
    E.set(Math.sin(lon), 0, Math.cos(lon));
    N.crossVectors(Z, E);
    return quat.setFromRotationMatrix(baza.makeBasis(E, N, Z));
  }
  function okno(szer, wys) {
    kotwica = null;
    mala = szer <= 600 || szer <= 760 && szer < wys;
    const k = h ? wys / h : wys / 910;
    if (h) { rig.zoom *= k; rig.zoomCel *= k; }
    else rig.zoom = rig.zoomCel = k;
    w = szer; h = wys;
    ustawOkno(rig, w, h);
    odleglosc = R * Math.max(1.77, mala ? Math.max(5.2, 1.94 * h / w) : 2.92 * h / w);
    kamera.aspect = w / h;
    kamera.fov = KAMERA_GRY.fov;
  }

  function rzut(pkt, wysokosc, horyzont) {
    // Widoczny fragment łuku kończy się tam, gdzie promień do sondy
    // musiałby przeciąć kulę planety. Góry nie przesuwają znacznika na mapie.
    const przed = v.dot(oko) > horyzont;
    v.multiplyScalar(R + wysokosc).sub(oko).applyQuaternion(lokalna).add(kamera.position).project(kamera);
    pkt.x = (1 + v.x) * w / 2;
    pkt.y = (1 - v.y) * h / 2;
    pkt.widoczny = przed && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z <= 1;
  }
  function punkt(m, pkt) {
    normalna(v, m.lon, m.lat);
    rzut(pkt, m.wysokosc, R);
  }
  function rzutTrasy(m) {
    geografia(m.lon, m.lat, q);
    const horyzont = Math.acos(R / oko.length());
    for (const pkt of stan.trasa) {
      const luk = pkt.d / R;
      v.copy(Z).multiplyScalar(Math.cos(luk)).addScaledVector(E, -Math.sin(luk));
      rzut(pkt, pkt.h, oko.length() * Math.cos(horyzont + Math.acos(R / (R + pkt.h))));
    }
  }
  function traf(px, py) {
    promien.setFromCamera({ x: px * 2 / w - 1, y: 1 - py * 2 / h }, kamera);
    const d = promien.ray.direction, z = oko.length(), b = d.z * z;
    let r = R, lon, lat;
    for (let i = 0; i < 6; i++) {
      const delta = b * b - (z - r) * (z + r);
      if (b >= 0 || delta < 0) return null;
      v.copy(d).multiplyScalar(-b - Math.sqrt(delta)).applyQuaternion(powierzchnia).add(oko).normalize();
      lon = Math.atan2(v.z, -v.x);
      lat = Math.asin(clamp(v.y, -1, 1));
      const nowy = R + probka(p, lon, lat, podKursorem).h;
      if (Math.abs(nowy - r) < 0.02) break;
      r = nowy;
    }
    return { lon, lat, r };
  }
  // W widoku pionowym odwracamy obrót bazy geograficznej. Ten sam punkt
  // powierzchni ma zostać na promieniu myszy przy zmianie wysokości oka.
  function przybliz(z) {
    const d = promienMapy, b = d.z * z;
    const delta = b * b - (z - kotwica.r) * (z + kotwica.r);
    if (delta <= 0) { kotwica = null; return; }
    const t = -b - Math.sqrt(delta), dy = t * d.y, dz = z + t * d.z;
    const sin = kotwica.r * Math.sin(kotwica.lat) / Math.sqrt(dy * dy + dz * dz);
    if (Math.abs(sin) > 1) { kotwica = null; return; }
    const lat = Math.asin(sin) - Math.atan2(dy, dz);
    const lon = kotwica.lon - Math.atan2(t * d.x, dz * Math.cos(lat) - dy * Math.sin(lat));
    if (Math.abs(lat) < 1.57) { mapa.lon = lon; mapa.lat = lat; }
  }
  function podzialka(wys) {
    const ogniskowa = h / (2 * Math.tan(kamera.fov * Math.PI / 360));
    const zakres = 143 * wys / ogniskowa;
    const krok = 10 ** Math.floor(Math.log10(zakres));
    const metry = krok * (zakres >= 5 * krok ? 5 : zakres >= 2 * krok ? 2 : 1);
    const kat = metry / (2 * R);
    stan.km = metry / 1000;
    stan.podzialka = Math.round(2 * ogniskowa * R * Math.sin(kat) / (wys + R * (1 - Math.cos(kat))));
  }

  function ustaw(f, t, dt, czas) {
    const m = stan.cel, wybor = stan.tryb === 'wybor';
    if (wybor) inspekcja = clamp(inspekcja + (stan.wolna ? dt : -dt) / 2.1, 0, 1);
    stan.mapa = wybor && inspekcja === 0;
    const ruch = wybor ? smooth(0.05, 0.43, inspekcja) : 1;
    skala += (skalaCelu - skala) * (1 - Math.exp(-dt * 13));
    if (Math.abs(skala - skalaCelu) < 1e-9) skala = skalaCelu;
    if (stan.mapa && kotwica) przybliz(R + odleglosc * skala);
    if (skala === skalaCelu || !stan.mapa) kotwica = null;
    geografia(mapa.lon, mapa.lat, orientacjaMapy);
    swiatlo.copy(Z).multiplyScalar(0.62).addScaledVector(E, -0.68).addScaledVector(N, 0.41);
    geografia(m.lon, m.lat, q);
    orientacjaCelu.copy(q);
    cel.copy(Z).multiplyScalar(R + m.wysokosc);
    const [sx, sy, sz] = SLONCE_LADOWISKA;
    if (stan.doba && stan.miasto.zalozone === m) {
      // Miasto stoi: na mapie świeci prawdziwe Słońce jego doby, a z bliska to samo światło co w budowie (nocą księżyc).
      swiatlo.fromArray(stan.doba.slonce).lerp(v.fromArray(stan.doba.swiatlo), ruch).applyQuaternion(q).normalize();
      stan.przyMiescie = ruch;
    } else swiatlo.lerp(v.copy(Z).multiplyScalar(sz).addScaledVector(E, sx).addScaledVector(N, sy), ruch).normalize();
    const luk = f.d / R;
    kier.copy(q).multiply(kat.setFromAxisAngle(os, -luk));
    pion.set(0, 0, 1).applyQuaternion(kier);
    const pulap = m.wysokosc + f.h;
    podstawa.copy(pion).multiplyScalar(R + pulap);
    const ustawienie = wybor ? 0 : smooth(0.60, 1, t / czasUstawienia(f.orbitalny));
    stan.katPodstawy = f.orbitalny ? mix(0.36, f.pochylenie, ustawienie) : 0;
    kat.setFromAxisAngle(os, -stan.katPodstawy);
    stan.czasLotu = t;
    // Wysokościomierz czyta stok pod kadłubem, niezależnie od położenia obserwatora.
    stan.nad = f.d > 1 && f.h < 65000
      ? pulap - probka(p, Math.atan2(pion.z, -pion.x), Math.asin(clamp(pion.y, -1, 1)), podIglica).h
      : f.h;

    // Od pierwszej klatki lotu tylko rig gry. Śledzimy środek Iglicy,
    // a pochylenie kadłuba nie obraca osi kamery.
    we.dt = dt;
    v.set(0, 0, 145).applyQuaternion(kat).toArray(we.poza);
    const { position: r, quaternion: k } = krokKamery(rig, we);
    q.set(k.x, k.y, k.z, k.w);
    c.set(r.x, r.y, r.z);
    if (wybor) {
      // Przelot między mapą a podglądem na żądanie gracza tylko przed startem.
      const mapaH = odleglosc * skala;
      const startH = mix(mapaH, Math.max(mapaH, R * 1.55), smooth(0, 0.24, inspekcja));
      const odsun = f.orbitalny ? (startH - pulap) * (1 - smooth(0.26, 0.81, inspekcja)) ** 4
        : (mapaH - pulap) * (1 - smooth(0.10, 0.94, inspekcja)) ** 4;
      const przejecie = smooth(0.42, 0.68, inspekcja);
      q.slerp(katZerowy, 1 - przejecie);
      c.multiplyScalar(przejecie).addScaledVector(v.set(0, 0, 1).applyQuaternion(q), odsun);
      orientacjaMapy.slerp(kier, ruch);
    }
    // Ręczny widok spod chmur. Obserwator stoi przy skraju lądowiska
    // po stronie nawietrznej. Obrót głowy nie przesuwa oka ani rigu gry.
    const bazaOka = wybor ? orientacjaMapy : stan.obserwator ? orientacjaCelu : kier;
    kamera.fov = stan.obserwator ? fovGruntu : KAMERA_GRY.fov;
    if (stan.obserwator) {
      const az = Math.atan2(-wiatr.dot(E), wiatr.dot(N));
      c.set(182 * Math.sin(az), -182 * Math.cos(az), 7);
      q.setFromAxisAngle(pionKadru, az + azymut)
        .multiply(obrot.setFromAxisAngle(prawo, Math.PI / 2 + elewacja));
    }
    oko.set(0, 0, R + (stan.obserwator ? m.wysokosc : pulap)).add(c).applyQuaternion(bazaOka);
    const wys = zOka(bazaOka, f, czas, wybor, stan.obserwator ? 7 : 5);
    if (stan.mapa) {
      podzialka(wys);
      for (let i = 0; i < stan.miejsca.length; i++) punkt(stan.miejsca[i], stan.punkty[i]);
      punkt(m, stan.punkty[stan.miejsca.length]);
      // Skąd wybór się przesunął, gdy kliknięte miejsce się nie nadawało (`wskazMiejsce`).
      const klik = stan.punktKliku ??= { x: 0, y: 0, widoczny: false };
      if (m.przesuniecie) punkt(m.przesuniecie, klik); else klik.widoczny = false;
      rzutTrasy(m);
    }
    return wys;
  }

  // Wspólny koniec obu widoków: oko i kierunek patrzenia w osiach planety → lokalna scena pod okiem.
  // `bazaOka` · `q` to obrót kamery, `najnizej` jej najmniejsza wysokość nad gruntem.
  function zOka(bazaOka, f, czas, wybor, najnizej, chmury = 1) {
    const dl = oko.length(), lon = Math.atan2(oko.z, -oko.x), lat = Math.asin(oko.y / dl);
    geografia(lon, lat, powierzchnia);
    lokalna.copy(powierzchnia).invert();
    probka(p, lon, lat, teren, Math.max(1, dl - R));
    teren.baza = teren.h;
    const wys = Math.max(najnizej, dl - R - teren.baza);
    if (wys > dl - R - teren.baza) oko.setLength(R + teren.baza + wys);
    kamera.position.set(0, 0, wys);
    obrot.copy(lokalna).multiply(kier);
    kamera.quaternion.copy(lokalna).multiply(bazaOka).multiply(q);
    const dystans = podstawa.distanceTo(oko);
    kamera.near = Math.min(350000, wys * 0.085, dystans * 0.22);
    kamera.setViewOffset(w, h, wybor && !mala ? Math.min(0.135 * w, 196) : 0, wybor && mala ? h * 0.25 : 0, w, h);
    kamera.updateMatrixWorld();

    const statek = model.grupa, grunt = silniki.ziemia;
    stan.rozmiarPx = 310 * h / (2 * Math.tan(kamera.fov * Math.PI / 360) * dystans);
    statek.visible = stan.rozmiarPx >= 0.75;
    statek.position.copy(podstawa).sub(oko).applyQuaternion(lokalna).add(kamera.position);
    statek.quaternion.copy(obrot).multiply(kat);
    grunt.position.copy(cel).sub(oko).applyQuaternion(lokalna).add(kamera.position);
    efekty.ustaw(grunt.position, statek.position, podstawa, f, cel);
    slonce.position.copy(swiatlo).applyQuaternion(lokalna);
    planeta.ustaw(lon, lat, wys, teren, swiatlo, czas, chmury, 0, czas);
    stan.roslinnoscGotowa = teren.roslinnoscGotowa;
    return wys;
  }

  // Bieżące oko w metrach miasta: stąd zaczyna się najazd kamery budowy.
  function wMiescie(kam) {
    q.copy(orientacjaCelu).invert();
    kam.position.copy(oko).sub(cel).applyQuaternion(q);
    kam.quaternion.copy(q).multiply(powierzchnia).multiply(kamera.quaternion);
    kam.fov = kamera.fov;
    return kam;
  }

  // Budowa miasta. `miejska` to kamera w metrach miasta (x wschód, y północ, z nad lądowiskiem), `slonceMiasta` —
  // kierunek do Słońca w tych samych osiach, `osie` — grupa miasta, która dostaje miejsce w scenie planety.
  function ustawBudowe(miejska, slonceMiasta, osie, f, czas, chmury) {
    const m = stan.cel;
    geografia(m.lon, m.lat, orientacjaCelu);
    cel.copy(Z).multiplyScalar(R + m.wysokosc);
    podstawa.copy(cel);
    swiatlo.copy(slonceMiasta).applyQuaternion(orientacjaCelu).normalize();
    kier.copy(orientacjaCelu);
    kat.identity();
    stan.katPodstawy = 0;
    stan.mapa = false;
    q.copy(miejska.quaternion);
    oko.copy(miejska.position).applyQuaternion(orientacjaCelu).add(cel);
    kamera.fov = miejska.fov;
    const wys = zOka(orientacjaCelu, f, czas, false, 2, chmury);
    // Dach tuż pod okiem może stać kilka metrów od kamery, choć grunt jest daleko.
    const blisko = Math.max(0.4, Math.min(kamera.near, miejska.near));
    if (blisko !== kamera.near) { kamera.near = blisko; kamera.updateProjectionMatrix(); }
    osie.position.copy(cel).sub(oko).applyQuaternion(lokalna).add(kamera.position);
    osie.quaternion.copy(lokalna).multiply(orientacjaCelu);
    osie.updateMatrixWorld(true);
    return wys;
  }
  const katZerowy = new Quaternion();
  function obrotMapy(dx, dy) {
    kotwica = null;
    const rad = odleglosc * skala / (R * h);
    mapa.lon -= dx * rad / Math.max(0.16, Math.cos(mapa.lat));
    mapa.lat = clamp(mapa.lat + dy * rad, -1.57, 1.57);
  }
  function pokaz(m) {
    kotwica = null;
    mapa.lon = m.lon; mapa.lat = m.lat;
  }
  function zmienZoom(d, px, py) {
    if (stan.obserwator) {
      fovGruntu = clamp(fovGruntu * Math.exp(d * 0.001), 22, 86);
      return;
    }
    if (stan.tryb === 'wybor' && !stan.wolna) {
      if (stan.mapa) {
        kotwica = traf(px, py);
        promienMapy.copy(promien.ray.direction);
      }
      skalaCelu = clamp(skalaCelu * Math.exp(d * 0.0012), 0.003, 1.4);
    }
    else {
      kolko(rig, d);
      rig.zoomCel = clamp(rig.zoomCel, h / 12500, h / 435);
    }
  }
  function zmienKamere() {
    if (stan.obserwator) { stan.obserwator = false; return; }
    stan.wolna = przelaczTryb(rig) === 'wolna';
    if (stan.tryb === 'wybor' && stan.wolna) {
      rig.katCel = 72;
      rig.azCel = -29;
      rig.zoomCel = h / 1450;
    }
    if (stan.tryb === 'wybor' && !stan.wolna) rig.zoomCel = h / 910;
  }
  function reset() {
    stan.obserwator = false;
    przelaczTryb(rig, 'zablokowana');
    rig.powrotT = -1;
    rig.zoomCel = rig.zoom = h / 910;
    inspekcja = 0;
    stan.wolna = false;
  }
  function przeciagaj(dx, dy, pan) {
    if (stan.obserwator) {
      azymut -= dx * 0.004;
      elewacja = clamp(elewacja + dy * 0.004, -0.15, Math.PI / 2);
      return;
    }
    if (!pan) obroc(rig, dx, dy);
    else przesun(rig, dx, dy);
  }
  function zZiemi() {
    if (stan.tryb === 'wybor') return;
    stan.obserwator = !stan.obserwator;
    azymut = 0;
    elewacja = 77 * Math.PI / 180;
    fovGruntu = 54;
  }
  return { okno, ustaw, ustawBudowe, wMiescie, traf, obrotMapy, pokaz, zmienZoom, zmienKamere, zZiemi, reset, przeciagaj };
}
