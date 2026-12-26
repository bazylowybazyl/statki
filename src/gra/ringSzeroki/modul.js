import { przylotRingu } from '../naped/probaRingu.js';
import { przelaczTryb, zoomStartu } from '../kamera.js';
import { startPrzyRingu } from '../stocznia/stanStoczni.js';

const ringZiemi = ctx => ctx.uklad.planets.find(p => p.ringTN)?.ringTN;

export function ustawPrzylot(ctx) {
  const p = przylotRingu(ringZiemi(ctx)), k = ctx.kam;
  przelaczTryb(k, 'zablokowana');
  k.powrotT = -1;
  k.zoom = k.zoomCel = zoomStartu(k);
  return ctx.F.ustawGracza(p.x - ctx.u.X, -p.y - ctx.u.Y, p.z, p.kurs);
}

export const modulSzerokiegoRingu = {
  nazwa: 'ringSzeroki',
  async start(ctx) {
    const ring = ringZiemi(ctx);
    if (!ring?.proba) return;
    const [{ utworzLad }, { obrazLadu }, siec, { mapaPodloza }, { osadyLadu }] = await Promise.all([
      import('../../game/ringSzeroki/teren.js'), import('../../3d/ringSzeroki/obraz.js'),
      import('../../game/ringSzeroki/siatka.js'), import('../../../dema/planeta-seamless/podloze.js'),
      import('../../game/ringSzeroki/osady.js')
    ]);
    this.lad = utworzLad(ring.plan.orbita);
    this.obraz = obrazLadu(ctx.Core3D, this.lad, ring.plan.srodek, ctx.okr3d.kierunekSlonca, siec, mapaPodloza(true), osadyLadu(this.lad));
    if (this.lad.pion && startPrzyRingu(ctx.uklad)) await ustawPrzylot(ctx);
  },
  akcja(id, ctx) {
    if (id !== 'scena.reset' || !this.lad?.pion || !startPrzyRingu(ctx.uklad)) return false;
    ctx.F.reset();
    ustawPrzylot(ctx);
    return true;
  },
  przedRenderem(ctx, t) {
    this.obraz?.ustaw(t.cam.position);
  },
  hak() {
    if (!this.lad) return null;
    const { lad, obraz } = this;
    return {
      stan: () => obraz.stan(),
      wysokosc: (s, g) => lad.probka(lad.przekroj(s), g * lad.szerokosc, {}).h
    };
  }
};
