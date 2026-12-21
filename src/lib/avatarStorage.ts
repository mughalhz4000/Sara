const STORAGE_KEY = 'sara_custom_avatar';

export function getSavedSaraAvatar(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw && raw.startsWith('data:image/')) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearSavedSaraAvatar(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function saveSaraAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image data.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Could not process this image file.'));
      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas is unavailable in this browser.'));
            return;
          }

          // Center-crop to square so portrait avatars stay well-framed
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          localStorage.setItem(STORAGE_KEY, dataUrl);
          resolve(dataUrl);
        } catch {
          reject(new Error('Could not save the image. Try a smaller photo.'));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
