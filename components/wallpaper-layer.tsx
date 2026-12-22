"use client";

import { useWallpaper } from "@/core/appearance/use-wallpaper";

/**
 * Ambient background behind the liquid-glass panels. Rendered as real DOM nodes (not a
 * pseudo-element) so the saved wallpaper can be applied directly via inline style — no
 * CSS custom-property indirection to go wrong.
 */
export function WallpaperLayer() {
  const { dataUrl } = useWallpaper();

  return (
    <div aria-hidden className="wallpaper-layer">
      <div className="wallpaper-layer__blobs" />
      {/* No saved wallpaper → no image layer; the gradient blobs above are the default background. */}
      {dataUrl && <div className="wallpaper-layer__image" style={{ backgroundImage: `url("${dataUrl}")` }} />}
      <div className="wallpaper-layer__tint" />
    </div>
  );
}
