// Szerokość piksela na jednostkę odległości od oka (układ silnika): drobne smugi gazu gasną, zanim zejdą poniżej piksela i zaczną migotać.
import { cameraProjectionMatrix, float, screenSize } from 'three/tsl';

export const pikselNaOdleglosc = () => float(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y));
