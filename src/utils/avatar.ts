/**
 * Returns true when avatarUrl holds an actual uploaded or remote image URL
 * (ignoring legacy short emoji badges so clean icon placeholders show instead).
 */
export function isImageAvatar(avatarUrl?: string | null): avatarUrl is string {
  if (!avatarUrl || typeof avatarUrl !== 'string') return false;
  const trimmed = avatarUrl.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/')
  );
}

/**
 * Compresses an uploaded user profile picture to a compact square-fitted JPEG data URL
 * so it syncs reliably in Firestore and local IndexedDB/localStorage.
 */
export function compressProfilePhoto(
  file: File,
  maxDim = 220,
  initialQuality = 0.8,
  maxChars = 90000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format. Please choose PNG or JPEG.'));
      img.onload = () => {
        const size = Math.min(img.width || 1, img.height || 1);
        const sx = Math.max(0, Math.floor(((img.width || size) - size) / 2));
        const sy = Math.max(0, Math.floor(((img.height || size) - size) / 2));
        const target = Math.min(maxDim, size);
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, sx, sy, size, size, 0, 0, target, target);
        let q = initialQuality;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length > maxChars && q > 0.35) {
          q -= 0.1;
          out = canvas.toDataURL('image/jpeg', q);
        }
        if (out.length > maxChars) {
          reject(new Error('Photo is still too large after compression. Choose a smaller image.'));
          return;
        }
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
