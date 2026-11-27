// What the island needs only once there is a result: loaded with import() so a first visit doesn't download it
// (R4, SC-005). The island starts loading it as soon as a photo is chosen, well before a result can arrive.
export { LayerToggles } from "./layer-toggles";
export { OverlayLabels } from "./overlay-labels";
export { OverlayLayer } from "./overlay-layer";
export { ResultSingle } from "./result-single";
