// Wspólne kodowanie pól wypieku dla generatora, obrazu i fizyki Planety 21.
export const PLACE_T = Object.freeze({ lo: -1, hi: 2 });
export const PLACE_M = Object.freeze({ lo: -0.5, hi: 2 });
export const decodeClimate = (b, R) => R.lo + b / 255 * (R.hi - R.lo);
export const DRAIN_CODE_STEP = 25;
export const DRAIN_FLOW_K = 12;
export const drainFlowEncode = (flow) => Math.min(255, Math.round(Math.log2(1 + flow) * DRAIN_FLOW_K));
export const drainFlowDecode = (g) => Math.pow(2, g / DRAIN_FLOW_K) - 1;
