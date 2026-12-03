// One MapLibre setup for every map on the site (pins and live tracking).
import { setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";

// MapLibre resolves its worker next to its own bundle, which Vite's
// pre-bundling breaks: point it at the file Vite serves.
setWorkerUrl(maplibreWorkerUrl);

// CARTO's free vector basemap (as KitchenLink uses), no key needed.
export const STYLE_URL = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
export const KIGALI = { lat: -1.9441, lng: 30.0619 };
let webgl;
/**
 * Whether this browser can draw a map at all. MapLibre needs WebGL2, which is missing when
 * hardware acceleration is off or the graphics driver (or a remote/virtual display) lacks it.
 * Without this check the map throws while React renders and the whole page goes blank.
 */
export function webglAvailable() {
  if (webgl === undefined) {
    try {
      webgl = Boolean(document.createElement("canvas").getContext("webgl2"));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
export const NO_WEBGL_TEXT = "This browser can't draw the map (graphics acceleration, WebGL, is turned off or unsupported). Turn on hardware acceleration in the browser settings, or try another browser.";
export { Map, Marker, NavigationControl, LngLatBounds } from "maplibre-gl";
