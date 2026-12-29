// src/3d/three/znacznikiGpu.js — czas pracy karty ze znaczników (cecha `timestamp-query`), osobno dla passów renderu i list compute.
//
// three od r188 mierzy czas karty klasą `GPUTimer`: jeden wynik od pierwszego do ostatniego passa, bez podziału na render i compute i bez
// czasu pojedynczego passa. Zegar klatki (`zegarGpuKlatki.js`), nakładka wydajności, narzędzia i dema potrzebują tego podziału, więc pula
// pomiarów jest tutaj — z tym samym API, które three miało do r187: `backend.trackTimestamp`, `backend.timestampQueryPool.render / .compute`
// (`timestamps`: uid → ms) i `renderer.resolveTimestampsAsync('render' | 'compute')`.
//
// `GPUTimer` three przy włączonych znacznikach nie mierzy (oddaje null): pass ma tylko jedną parę znaczników.

const PAR_ZAPYTAN = 2048;            // zapytań w puli, dwa na pass

class Pula {
  constructor(device, typ) {
    this.typ = typ;
    this.device = device;
    this.maxQueries = PAR_ZAPYTAN;
    this.trackTimestamp = true;
    this.currentQueryIndex = 0;
    this.queryOffsets = new Map();   // uid passa → przesunięcie pary w puli
    this.timestamps = new Map();     // uid passa → ms (czyści odbiorca)
    this.lastValue = 0;
    this.pendingResolve = null;
    this.querySet = device.createQuerySet({ type: 'timestamp', count: PAR_ZAPYTAN, label: `znaczniki ${typ}` });
    this.resolveBuffer = device.createBuffer({ label: `znaczniki ${typ}: rozwiązanie`, size: PAR_ZAPYTAN * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.resultBuffer = device.createBuffer({ label: `znaczniki ${typ}: wynik`, size: PAR_ZAPYTAN * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  }

  /** Para zapytań dla passa `uid`; null, gdy pula jest pełna albo wyłączona. */
  przydziel(uid) {
    if (!this.trackTimestamp || this.currentQueryIndex + 2 > this.maxQueries) return null;
    const od = this.currentQueryIndex;
    this.currentQueryIndex += 2;
    this.queryOffsets.set(uid, od);
    return od;
  }

  /** Zlecenie odczytu. Zabiera zapytania puli synchronicznie; oddaje ms ostatniego `info.frame` w paczce. */
  resolveQueriesAsync() {
    if (this.pendingResolve) return this.pendingResolve;
    if (!this.trackTimestamp || this.currentQueryIndex === 0) return Promise.resolve(this.lastValue);
    this.pendingResolve = this._rozwiaz().finally(() => { this.pendingResolve = null; });
    return this.pendingResolve;
  }

  async _rozwiaz() {
    const wynik = this.resultBuffer;
    try {
      if (wynik.mapState !== 'unmapped') return this.lastValue;
      const pary = new Map(this.queryOffsets), ile = this.currentQueryIndex;
      this.currentQueryIndex = 0;
      this.queryOffsets.clear();
      const enkoder = this.device.createCommandEncoder();
      enkoder.resolveQuerySet(this.querySet, 0, ile, this.resolveBuffer, 0);
      enkoder.copyBufferToBuffer(this.resolveBuffer, 0, wynik, 0, ile * 8);
      this.device.queue.submit([enkoder.finish()]);
      if (wynik.mapState !== 'unmapped') return this.lastValue;
      await wynik.mapAsync(GPUMapMode.READ, 0, ile * 8);
      const czasy = new BigUint64Array(wynik.getMappedRange(0, ile * 8));
      let klatka = NaN, suma = 0;
      for (const [uid, od] of pary) {
        const ms = Number(czasy[od + 1] - czasy[od]) / 1e6, nr = Number(uid.slice(uid.lastIndexOf(':f') + 2));
        this.timestamps.set(uid, ms);
        if (nr !== klatka) { klatka = nr; suma = 0; }
        suma += ms;
      }
      wynik.unmap();
      return this.lastValue = suma;
    } catch (err) {
      console.warn(`[znaczniki GPU] odczyt (${this.typ}) nie wyszedł:`, err?.message || err);
      if (wynik.mapState === 'mapped') wynik.unmap();
      return this.lastValue;
    }
  }

  dispose() {
    this.trackTimestamp = false;
    for (const zasob of [this.querySet, this.resolveBuffer, this.resultBuffer]) zasob.destroy();
  }
}

/** Miejsce puli three (`backend.timestampQueryPool`): dwie pule i puste metody, które woła three. */
class Pule {
  constructor() { this.render = null; this.compute = null; }
  beginTimer() { return null; }
  resolveQueries() {}
  async dispose() { this.render?.dispose(); this.compute?.dispose(); this.render = this.compute = null; }
}

/**
 * Włącza pomiar na gotowym rendererze (po `init()`). Zwraca false, gdy karta nie ma cechy `timestamp-query`.
 * `backend.przydzielZnacznik(typ, uid, opis)` — przydział pary dla jednego passa; owijają go zegar klatki i narzędzia.
 */
export function wlaczZnaczniki(renderer) {
  const backend = renderer?.backend;
  if (!backend || backend.hasTimestamp !== true) { if (backend) backend.trackTimestamp = false; return false; }
  if (backend.przydzielZnacznik) return true;
  backend.trackTimestamp = true;
  backend.timestampQueryPool = new Pule();
  backend.przydzielZnacznik = function (typ, uid, opis) {
    if (!this.trackTimestamp) { opis.timestampWrites = undefined; return; }
    const pula = this.timestampQueryPool[typ] ??= new Pula(this.device, typ);
    const od = pula.przydziel(uid);
    opis.timestampWrites = od === null ? undefined : { querySet: pula.querySet, beginningOfPassWriteIndex: od, endOfPassWriteIndex: od + 1 };
  };
  backend.initTimestampQuery = function (kontekst, opis) {
    this.przydzielZnacznik(kontekst.isRenderContext === true ? 'render' : 'compute', this.getTimestampUID(kontekst), opis);
  };
  renderer.resolveTimestampsAsync = async function (typ = 'render') {
    const pula = this.backend.trackTimestamp ? this.backend.timestampQueryPool[typ] : null;
    if (!pula) return undefined;
    const ms = await pula.resolveQueriesAsync();
    this.info[typ].timestamp = ms;
    return ms;
  };
  return true;
}
