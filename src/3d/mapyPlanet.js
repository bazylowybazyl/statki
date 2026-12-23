// src/3d/mapyPlanet.js
//
// MAPY PLANET NA KARCIE (nowa gra, `Core3D.jedenSwiat`): planeta ma mapę tak szeroką, jaką odczyta kadr — 2048, 4096 albo pełną.
//
// Mapa 8192 × 4096 z mipmapami to 171 MB na karcie, a planeta mniejsza na ekranie od ok. 650 px czyta z niej tylko poziomy mipmap
// od drugiego w dół. Mniejsza mapa to kopia właśnie tych poziomów, więc z daleka daje te same piksele i podmiany nie widać.
//
// Obiekt `THREE.Texture` jest przez całą grę ten sam, wymienia się zasób karty pod nim (`podmienZasob`). Materiał, wypiek chmur
// i teren, które wzięły teksturę przy budowie, dostają nową mapę bez zmian u siebie, a pipeline zostaje: format i filtry są te same.
//
// Pełna mapa wchodzi po jednym pasie na klatkę (8 MB, ok. 0,5 ms wątku strony) do osobnego zasobu i podmienia się, gdy jest gotowa.
// Zdekodowany obraz (128 MB na mapę 8K) znika zaraz po wysłaniu, drugi raz mapa idzie z pliku. Powrót do małej to kopia na karcie.
// Utrata urządzenia GPU: gra i tak wymaga wtedy przeładowania strony, a ono wczytuje mapy z plików.
import * as THREE from 'three/webgpu';
import { BITMAP_OPTIONS, loadImageBitmap } from './canvas2d.js';
import { Core3D } from './core3d.js';

/** Najmniejsza i największa szerokość mapy [px]; między nimi potęgi dwójki. Mapa z pliku o innej szerokości wchodzi raz i zostaje. */
export const MALA = 2048, PELNA = 8192;
/** O ile gęstsza od środka kadru ma być mapa: perspektywa zagęszcza piksele ku rogom, w kadrze 16:9 przy 50° prawie dwa razy. */
const ZAPAS = 2;
/**
 * Ile razy dalej od potrzebnej odległości mapa już się wczytuje i ile razy dalej jeszcze zostaje. Mijana planeta w podróży ma ciaśniej.
 * Odstęp między tymi liczbami i `POSTOJ_MS` nie dają przełączania w kółko. `WYPRZEDZENIE_S` — tyle trwa wczytanie kompletu w locie.
 */
const WCZYTAJ = 1.3, ZOSTAW = 1.7, WCZYTAJ_MIJANA = 1, ZOSTAW_MIJANA = 1.3, POSTOJ_MS = 3000, WYPRZEDZENIE_S = 3;
/**
 * Bajty jednego pasa wysyłki, mapy w pracy naraz (ekran ładowania, lot), po ilu ms bez klatki mapy idą same i ile pasów wtedy na jeden
 * obrót pętli zdarzeń. Po mapie 8K wysłanej w całości Chrome zostawia 130 MB pamięci współdzielonej na zawsze.
 */
const PAS = 8 << 20, NARAZ_LADOWANIE = 3, NARAZ_LOT = 1, BEZ_KLATKI_MS = 400, PASOW_NA_OBROT = 4, PONOW_MS = 10000;

/**
 * Szerokość mapy [px], przy której najbliższy punkt ciała ma `ZAPAS` tekseli na piksel, czyli karta czyta te same poziomy co z pełnej.
 * `h` — wysokość nad ciałem [jego promienie], `pxNaRadian` — piksele bufora na radian w środku kadru.
 */
export const potrzebnaSzerokosc = (h, pxNaRadian) => ZAPAS * 2 * Math.PI * pxNaRadian / Math.max(h, 1e-3);

/** Najmniejszy stopień mapy, który wystarcza. */
export function stopien(szerokosc) {
  let w = MALA;
  while (w < szerokosc && w < PELNA) w *= 2;
  return w;
}

const poziomy = (w, h) => Math.floor(Math.log2(Math.max(w, h))) + 1;

/**
 * REZERWA: tyle zasobów pełnej mapy każdego formatu gra trzyma ponad te w użyciu (komplet Ziemi albo Marsa). Pierwsze użycie nowego, 171 MB,
 * zatrzymuje kartę na 20–60 ms (samo założenie nie), więc w locie nowych nie ma: planeta, która pełnych map już nie potrzebuje, oddaje je następnej.
 */
const REZERWA = Object.freeze({ 'rgba8unorm-srgb': 3, 'rgba8unorm': 2 });

/**
 * Podmienia zasób karty pod teksturą three i oddaje poprzedni. three wiąże widok z numerem wersji tekstury, więc nowa wersja
 * odświeża grupy wiązań przy najbliższym rysunku. `initTexture` odpada: wysłałoby cały obraz w jednej klatce.
 */
export function podmienZasob(renderer, tekstura, zasob) {
  const b = renderer.backend.get(tekstura), t = renderer._textures.get(tekstura), stary = b.texture;
  for (const k in b) if (k.startsWith('view-')) delete b[k];      // widok o tych samych wymiarach wskazywałby zniszczony zasób
  b.texture = zasob;
  b.textureDescriptorGPU = { ...b.textureDescriptorGPU, size: { width: zasob.width, height: zasob.height, depthOrArrayLayers: 1 }, mipLevelCount: zasob.mipLevelCount };
  tekstura.image = { width: zasob.width, height: zasob.height };
  tekstura.version++;
  b.version = t.version = t.generation = tekstura.version;
  return stary;
}

/** Wczytywanie obrazów w `mapyPlanet.worker.js`: { wczytaj(url) → Promise<ImageBitmap>, zamknij(obraz) }. Bez workerów (Node) na miejscu. */
function dekoderWTle() {
  let worker = null, nr = 0;
  const czeka = new Map();
  const naMiejscu = { wczytaj: loadImageBitmap, zamknij: (obraz) => obraz.close?.() };
  if (typeof Worker === 'undefined') return naMiejscu;
  const uruchom = () => {
    worker = new Worker(new URL('./mapyPlanet.worker.js', import.meta.url), { type: 'module', name: 'mapy-planet' });
    worker.onmessage = ({ data }) => {
      const p = czeka.get(data.nr);
      czeka.delete(data.nr);
      if (data.obraz) p.ok(data.obraz); else p.zle(new Error(data.blad));
    };
    worker.onerror = (e) => { for (const p of czeka.values()) p.zle(new Error(e.message || 'worker map')); czeka.clear(); worker = null; };
  };
  return {
    // Adres względem strony: worker liczyłby go od własnego pliku.
    wczytaj: (url) => new Promise((ok, zle) => { if (!worker) uruchom(); czeka.set(++nr, { ok, zle }); worker.postMessage({ nr, url: new Request(url).url, opcje: BITMAP_OPTIONS }); }),
    zamknij: (obraz) => { if (worker) worker.postMessage({ zamknij: obraz }, [obraz]); else obraz.close(); }
  };
}

export class MapyPlanet {
  /**
   * `renderer()` — gotowy renderer albo null, `gotowy` — Promise urządzenia, `wczytaj(url)` → Promise obrazu, `zamknij(obraz)`, `teraz()` — zegar [ms],
   * `czekaj(f, ms)` — opóźnienie. Wszystko oprócz renderera jest po to, żeby test nie zależał od czasu.
   */
  constructor({ renderer, gotowy = Promise.resolve(true), wczytaj = loadImageBitmap, zamknij = (obraz) => obraz.close?.(), teraz = () => performance.now(), czekaj = (f, ms) => setTimeout(f, ms) }) {
    Object.assign(this, { renderer, gotowy, wczytaj, zamknij, teraz, czekaj });
    this.ciala = [];
    this.kolejka = [];
    this.wolne = [];
    this.wPracy = 0;
    this.cel = null;
    this.podroz = false;
    this.px = 1200;
    this.krokT = -Infinity;
    this.pilnuje = false;
  }

  /** Ciało: `polozenie(o)` wpisuje do `o` środek w scenie i promień rysowanej kuli (R = 0 — jeszcze nieznane, wtedy mapy są pełne). */
  dodajCialo(id, polozenie) {
    const c = { id, polozenie, x: 0, y: 0, z: 0, R: 0, h: Infinity, tempo: 0, szer: PELNA, wymus: 0, trzymane: 0, czekaja: [], odT: null, mapy: [] };
    this.ciala.push(c);
    return c;
  }

  /** Mapa ciała z pliku: tekstura od razu, obraz po wczytaniu. */
  mapa(cialo, url) {
    const t = new THREE.Texture();
    t.name = url.slice(url.lastIndexOf('/') + 1);
    // W, H — wymiary z pliku, w — szerokość tego, co leży na karcie (0 — jeszcze nic), stala — nie ma mniejszych stopni
    const m = { url, cialo, tekstura: t, W: 0, H: 0, w: 0, stala: false, praca: false, obraz: null, zasob: null, y: 0, bladT: -Infinity };
    cialo.mapy.push(m);
    this._ruszaj();
    return t;
  }

  /** Pierwsza decyzja, przed pierwszą klatką. */
  startPrzy(x, y, z, pxNaRadian) { this.px = pxNaRadian; this._zmierz(x, y, z, 0); }

  /** Dokąd leci gracz: id ciała albo null; `podroz` — trwa podróż automatu. */
  zapowiedz(id, podroz = id !== null) { this.cel = id; this.podroz = podroz; }

  /**
   * Pełne mapy na czas wypieku, który czyta je raz (pogoda z mapy chmur): czeka, aż wejdą, i oddaje funkcję, która je puszcza.
   * Po błędzie pliku wypiek idzie z tego, co jest.
   */
  async trzymaj(id) {
    const c = this.ciala.find((q) => q.id === id);
    if (!c) return () => {};
    c.trzymane++; c.szer = PELNA;
    this._ruszaj();
    if (!this._komplet(c)) await new Promise((ok) => c.czekaja.push(ok));
    return () => { c.trzymane--; };
  }

  _komplet(c) { return c.mapy.every((m) => (m.w > 0 && m.w === m.W) || m.bladT > -Infinity); }

  /** Co klatkę, przed rysunkiem. Oko w scenie, `pxNaRadian` — skala kadru. */
  krok(x, y, z, pxNaRadian) {
    const t = this.teraz(), dt = (t - this.krokT) / 1000;
    if (this.krokT === -Infinity) this._zalozRezerwe();
    this.krokT = t;
    this.px = pxNaRadian;
    this._zmierz(x, y, z, dt < 0.5 ? dt : 0);
    // Jedna rzecz na klatkę: zakładanie pięciu tekstur naraz zatrzymałoby obraz.
    const m = this.kolejka.length ? null : this._zaDuza();
    if (m) this._zmniejsz(m); else if (this.kolejka.length) this._pas(this.kolejka[0]);
    this._ruszaj();
  }

  /** Szerokość map każdego ciała z odległości oka. `dt` [s] = 0: przed pierwszą klatką albo po przerwie, bez prędkości zbliżania. */
  _zmierz(x, y, z, dt) {
    const t = this.teraz(), start = this.krokT === -Infinity;
    for (let i = 0; i < this.ciala.length; i++) {
      const c = this.ciala[i];
      c.polozenie(c);
      if (!(c.R > 0)) continue;
      const dx = c.x - x, dy = c.y - y, dz = c.z - z, h = Math.sqrt(dx * dx + dy * dy + dz * dz) / c.R - 1;
      // Zbliżanie [promienie / s] musi się potwierdzić w dwóch klatkach: przestawienie okrętu to nie lot.
      const tempo = dt > 0 ? Math.max(0, (c.h - h) / dt) : 0, zblizanie = Math.min(tempo, c.tempo);
      c.h = h; c.tempo = tempo;
      const cel = this.cel === c.id || c.trzymane > 0, mijana = this.podroz && !cel;
      const potem = mijana ? h : Math.max(0, h - zblizanie * WYPRZEDZENIE_S);
      const chce = c.wymus || (cel ? PELNA : stopien(potrzebnaSzerokosc(potem / (mijana ? WCZYTAJ_MIJANA : WCZYTAJ), this.px)));
      const zostaje = c.wymus || Math.max(chce, cel ? PELNA : stopien(potrzebnaSzerokosc(h / (mijana ? ZOSTAW_MIJANA : ZOSTAW), this.px)));
      if (chce > c.szer) { c.szer = chce; c.odT = null; } else if (zostaje >= c.szer) c.odT = null;
      else {
        c.odT ??= t;
        if (start || c.wymus || t - c.odT >= POSTOJ_MS) { c.szer = zostaje; c.odT = null; }
      }
    }
  }

  /** Jedna mapa szersza od tego, czego potrzebuje jej ciało, albo null. */
  _zaDuza() {
    for (let i = 0; i < this.ciala.length; i++) {
      const { mapy, szer } = this.ciala[i];
      for (let k = 0; k < mapy.length; k++) if (mapy[k].w > szer && !mapy[k].stala) return mapy[k];
    }
    return null;
  }

  /** Następne wczytania: najpierw mapy, których w ogóle nie ma, od najbliższego ciała. */
  _ruszaj() {
    const wLocie = this.teraz() - this.krokT < BEZ_KLATKI_MS;
    while (this.wPracy < (wLocie ? NARAZ_LOT : NARAZ_LADOWANIE)) {
      let naj = null, miara = Infinity;
      for (let i = 0; i < this.ciala.length; i++) {
        const c = this.ciala[i];
        for (let k = 0; k < c.mapy.length; k++) {
          const m = c.mapy[k], brak = m.w === 0;
          if (m.praca || !(brak || (!m.stala && m.w < Math.min(m.W, c.szer))) || (m.bladT > -Infinity && this.teraz() - m.bladT < PONOW_MS)) continue;
          const q = (brak ? 0 : 1e9) + Math.min(c.h, 1e8);
          if (q < miara) { miara = q; naj = m; }
        }
      }
      if (!naj) return;
      this._wczytaj(naj);
    }
  }

  _wczytaj(m) {
    m.praca = true;
    this.wPracy++;
    Promise.all([this.wczytaj(m.url), this.gotowy]).then(([obraz, jest]) => {
      if (!jest || m.usunieta) { m.bladT = this.teraz(); this.zamknij(obraz); this._koniecPracy(m); return; }
      m.obraz = obraz; m.W = obraz.width; m.H = obraz.height; m.y = 0;
      m.stala = !Number.isInteger(Math.log2(m.W / MALA)) || m.W < MALA;
      this.kolejka.push(m);
      this._pilnuj();
    }).catch((e) => {
      if (m.bladT === -Infinity) console.error(`[mapy planet] ${m.url}:`, e);
      m.bladT = this.teraz();
      this._koniecPracy(m);
    });
  }

  _koniecPracy(m) {
    if (m.obraz) this.zamknij(m.obraz);
    m.obraz = null; m.praca = false;
    this.wPracy--;
    const { cialo } = m;
    if (cialo.czekaja.length && this._komplet(cialo)) for (const ok of cialo.czekaja.splice(0)) ok();
    this._ruszaj();
  }

  /** Ekran ładowania nie ma klatek, więc pasy idą między jego zadaniami. W locie robi to `krok`. */
  _pilnuj() {
    if (this.pilnuje || !this.kolejka.length) return;
    this.pilnuje = true;
    const stoi = this.teraz() - this.krokT >= BEZ_KLATKI_MS;
    this.czekaj(() => {
      this.pilnuje = false;
      if (this.teraz() - this.krokT >= BEZ_KLATKI_MS) for (let i = 0; i < PASOW_NA_OBROT && this.kolejka.length; i++) this._pas(this.kolejka[0]);
      this._pilnuj();
    }, stoi ? 0 : BEZ_KLATKI_MS);
  }

  _zasob(m, w, h) {
    const format = m.tekstura.colorSpace === THREE.SRGBColorSpace ? 'rgba8unorm-srgb' : 'rgba8unorm';
    const i = this.wolne.findIndex((z) => z.width === w && z.height === h && z.format === format);
    return i >= 0 ? this.wolne.splice(i, 1)[0] : this._nowyZasob(w, h, format);
  }

  _nowyZasob(w, h, format) {
    return this.renderer().backend.device.createTexture({ label: `mapa planety ${w}`, size: { width: w, height: h }, mipLevelCount: poziomy(w, h), format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT });
  }

  _oddaj(zasob) {
    if (!zasob) return;
    if (zasob.width === PELNA && this.wolne.filter((z) => z.format === zasob.format).length < REZERWA[zasob.format]) this.wolne.push(zasob);
    else zasob.destroy();
  }

  /** Raz, pod kurtyną ładowania: rezerwa takiej wielkości, jaką ma największy komplet pełnych map jednego ciała, od razu użyta przez kartę. */
  _zalozRezerwe() {
    for (const format of Object.keys(REZERWA)) {
      const srgb = format.endsWith('srgb');
      const ile = this.ciala.reduce((n, c) => Math.max(n, c.mapy.filter((m) => m.W === PELNA && (m.tekstura.colorSpace === THREE.SRGBColorSpace) === srgb).length), 0);
      for (let n = this.wolne.filter((z) => z.format === format).length; n < Math.min(ile, REZERWA[format]); n++) {
        const z = this._nowyZasob(PELNA, PELNA / 2, format);
        this.renderer().backend.textureUtils._generateMipmaps(z);
        this.wolne.push(z);
      }
    }
  }

  /** Kolejny pas mapy, a po ostatnim mipmapy i podmiana. Jedno wołanie to jedna z tych rzeczy. */
  _pas(m) {
    const r = this.renderer(), t = m.tekstura;
    if (m.usunieta) { this._zdejmij(m); return; }
    if (m.y < m.H) {
      m.zasob ??= this._zasob(m, m.W, m.H);
      const n = Math.min(Math.max(1, Math.floor(PAS / (m.W * 4))), m.H - m.y);
      r.backend.device.queue.copyExternalImageToTexture({ source: m.obraz, origin: { x: 0, y: m.y }, flipY: t.flipY },
        { texture: m.zasob, origin: { x: 0, y: t.flipY ? m.H - m.y - n : m.y, z: 0 }, premultipliedAlpha: t.premultiplyAlpha }, { width: m.W, height: n, depthOrArrayLayers: 1 });
      m.y += n;
      return;
    }
    r.backend.textureUtils._generateMipmaps(m.zasob);
    const nowy = m.zasob;
    m.zasob = null;
    if (m.w === 0) {
      // Pierwszy raz zakłada teksturę samo three: własny pusty zasób, próbnik i nasłuch `dispose`. Danych nie ma skąd wysłać.
      t.image = { width: 1, height: 1 };
      t.source.dataReady = false;
      t.needsUpdate = true;
      r.initTexture(t);
    }
    this._oddaj(podmienZasob(r, t, nowy));
    m.w = m.W;
    m.bladT = -Infinity;
    if (m.w > m.cialo.szer && !m.stala) this._zmniejsz(m);
    this._zdejmij(m);
  }

  _zdejmij(m) {
    this.kolejka.splice(this.kolejka.indexOf(m), 1);
    this._oddaj(m.zasob); m.zasob = null;
    this._koniecPracy(m);
  }

  /** Mapa do szerokości ciała: kopia dalszych poziomów mipmap na karcie. */
  _zmniejsz(m) {
    const r = this.renderer(), d = r.backend.device, stara = r.backend.get(m.tekstura).texture, s = Math.log2(m.w / m.cialo.szer) | 0;
    const mala = this._zasob(m, stara.width >> s, stara.height >> s), e = d.createCommandEncoder({ label: 'mniejsza mapa planety' });
    for (let k = 0; k < mala.mipLevelCount; k++) {
      e.copyTextureToTexture({ texture: stara, mipLevel: k + s }, { texture: mala, mipLevel: k },
        { width: Math.max(1, mala.width >> k), height: Math.max(1, mala.height >> k), depthOrArrayLayers: 1 });
    }
    d.queue.submit([e.finish()]);
    this._oddaj(podmienZasob(r, m.tekstura, mala));
    m.w = mala.width;
  }

  /** Nowa lista planet: stare mapy oddają pamięć. */
  wyczysc() {
    for (const c of this.ciala) {
      for (const m of c.mapy) { m.usunieta = true; m.tekstura.dispose(); }
      for (const ok of c.czekaja.splice(0)) ok();
    }
    for (const z of this.wolne.splice(0)) z.destroy();
    this.ciala.length = 0;
    this.krokT = -Infinity;
    this.cel = null; this.podroz = false;
  }

  /** Dla narzędzi pomiaru. */
  narzedzia() {
    const cialo = (id) => this.ciala.find((c) => c.id === id);
    const gotowe = (c) => c.mapy.every((m) => m.w > 0 && !m.praca && (m.stala || m.w === Math.min(m.W, c.szer)));
    return {
      stan: () => ({ wToku: this.wPracy, praca: this.ciala.flatMap((c) => c.mapy.filter((m) => m.praca).map((m) => `${c.id}:${m.tekstura.name}:${m.y}`)).join(' '), cel: this.cel, rezerwa: this.wolne.length, ciala: this.ciala.map((c) => ({ id: c.id, h: +c.h.toFixed(2), szer: c.szer, mapy: c.mapy.map((m) => `${m.W}:${m.w}`).join(' ') })) }),
      wToku: () => this.wPracy,
      gotowe: () => this.ciala.every(gotowe),
      pelne: (id) => { const c = cialo(id); return !c || c.mapy.every((m) => m.w > 0 && m.w === m.W); },
      /** Odległość od środka ciała [promienie], od której wystarcza mapa szeroka na `w`. */
      progR: (w = MALA) => 1 + potrzebnaSzerokosc(1, this.px) / w,
      /** Szerokość na siłę, 0 oddaje decyzję odległości. Czeka, aż mapy wejdą. */
      wymus: async (id, szer) => {
        const c = cialo(id);
        c.wymus = szer;
        for (let i = 0; i < 600; i++) { await new Promise((ok) => setTimeout(ok, 25)); if (gotowe(c) && (!szer || c.szer === szer)) return true; }
        return false;
      }
    };
  }
}

/** Mapy ciał gry. */
export const mapyPlanet = new MapyPlanet({ renderer: () => Core3D.renderer, gotowy: Core3D.ready, ...dekoderWTle() });

/** Krok map z kamerą klatki (`Core3D.cameraPersp` po `syncCamera`). */
export function krokMapPlanet() {
  if (!mapyPlanet.ciala.length || !Core3D.gpuReady) return;
  const k = Core3D.cameraPersp, p = k.position;
  mapyPlanet.krok(p.x, p.y, p.z, k.projectionMatrix.elements[5] * Core3D.composerTarget.height / 2);
}

/** Mapy przed pierwszą klatką: oko w miejscu kamery startu, kąt widzenia kamery gry (50°). */
export function startMapPlanet(x, y) {
  mapyPlanet.startPrzy(x, y, 0, Core3D.composerTarget.height / (2 * Math.tan(25 * Math.PI / 180)));
}
