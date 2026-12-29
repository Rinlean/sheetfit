/**
 * Generates a lightweight downscaled object URL for the left photo tray
 * so 30+ full-resolution originals stay responsive and use minimal RAM.
 */
export async function createDownscaledThumbUrl(
  img: HTMLImageElement,
  fallbackUrl: string,
  maxEdgePx = 192
): Promise<{ url: string; ownsUrl: boolean }> {
  const natW = img.naturalWidth || 0;
  const natH = img.naturalHeight || 0;
  if (natW <= 0 || natH <= 0 || (natW <= maxEdgePx && natH <= maxEdgePx)) {
    return { url: fallbackUrl, ownsUrl: false };
  }

  const scale = maxEdgePx / Math.max(natW, natH);
  const targetW = Math.max(1, Math.round(natW * scale));
  const targetH = Math.max(1, Math.round(natH * scale));

  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { url: fallbackUrl, ownsUrl: false };
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.8)
    );
    if (!blob) return { url: fallbackUrl, ownsUrl: false };
    return { url: URL.createObjectURL(blob), ownsUrl: true };
  } catch {
    return { url: fallbackUrl, ownsUrl: false };
  }
}
