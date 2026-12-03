/** GPU budgets controlled by core. Draw distance is in island metres. */
export type GraphicsQuality = 'low' | 'medium' | 'high';
export const DEFAULT_FIELD_OF_VIEW = 67;
export interface QualityPreset {
  readonly triangleBudget: number;
  readonly maxPixelRatio: number;
  readonly minPixelRatio: number;
  readonly shadowMapSize: number;
  readonly shadowDistance: number;
  readonly maxShadowCasters: number;
  readonly drawDistance: number;
}

export const GRAPHICS_PRESETS: Readonly<Record<GraphicsQuality, Readonly<QualityPreset>>> =
  Object.freeze({
    low: Object.freeze({
      triangleBudget: 500_000, maxPixelRatio: 0.8, minPixelRatio: 0.6,
      shadowMapSize: 0, shadowDistance: 0, maxShadowCasters: 0, drawDistance: 160,
    }),
    medium: Object.freeze({
      triangleBudget: 500_000, maxPixelRatio: 1, minPixelRatio: 0.7,
      shadowMapSize: 512, shadowDistance: 29, maxShadowCasters: 6, drawDistance: 235,
    }),
    high: Object.freeze({
      triangleBudget: 650_000, maxPixelRatio: 1.25, minPixelRatio: 0.78,
      shadowMapSize: 1024, shadowDistance: 40, maxShadowCasters: 12, drawDistance: 340,
    }),
  });

/** A DPR=1 display stays at full native CSS resolution on High. */
export function qualityPixelRatio(quality: GraphicsQuality, devicePixelRatio: number): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio : 1;
  return Math.min(dpr, GRAPHICS_PRESETS[quality].maxPixelRatio);
}

/** A wider frustum makes distant props smaller while admitting more of the island. */
export function sceneryDetailScale(verticalFov: number, aspect: number): number {
  const lens = Math.tan(DEFAULT_FIELD_OF_VIEW * Math.PI / 360) / Math.tan(verticalFov * Math.PI / 360);
  return Math.min(1, lens) * Math.min(1, (16 / 9) / aspect);
}

/** Spend High's extra geometry on the near field while adaptive resolution has headroom. */
export function nearSceneryBoost(quality: GraphicsQuality, ratio: number, maximum: number): number {
  if (quality !== 'high' || maximum <= 0) return 1;
  const headroom = Math.max(0, Math.min(1, (ratio / maximum - .85) / .15));
  return 1 + .30 * headroom;
}
