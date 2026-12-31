export const MAX_ZOOM = 5;

/** The square part of a picture that is kept: its middle and its zoom. */
export type Crop = { width: number; height: number; x: number; y: number; zoom: number };

export const wholeOf = (width: number, height: number): Crop => ({ width, height, x: width / 2, y: height / 2, zoom: 1 });

export const sideOf = (crop: Crop) => Math.min(crop.width, crop.height) / crop.zoom;

const within = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Moves by parts of the frame and zooms, but never past the edge of the picture. */
export function changedCrop(crop: Crop, moveX: number, moveY: number, zoom = crop.zoom): Crop {
  const next = { ...crop, zoom: within(zoom, 1, MAX_ZOOM) };
  const half = sideOf(next) / 2;
  return {
    ...next,
    x: within(crop.x - moveX * sideOf(crop), half, crop.width - half),
    y: within(crop.y - moveY * sideOf(crop), half, crop.height - half),
  };
}

/** The same part after the picture is turned a quarter to the right. */
export const turnedCrop = (crop: Crop): Crop => ({
  width: crop.height, height: crop.width, x: crop.height - crop.y, y: crop.x, zoom: crop.zoom,
});
