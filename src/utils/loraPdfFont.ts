import type { jsPDF } from 'jspdf';

let cachedFonts: {
  regular: string;
  bold: string;
  italic: string;
} | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch font: ${url}`);
  }
  const buf = await resp.arrayBuffer();
  return arrayBufferToBase64(buf);
}

/**
 * Registers static Lora TrueType fonts (/public/fonts/Lora-*.ttf) onto a jsPDF instance.
 * Falls back cleanly to 'times' when offline without cached font assets.
 */
export async function registerLoraPdfFont(doc: jsPDF): Promise<'Lora' | 'times'> {
  try {
    if (!cachedFonts) {
      const [regular, bold, italic] = await Promise.all([
        fetchFontBase64('/fonts/Lora-Regular.ttf'),
        fetchFontBase64('/fonts/Lora-Bold.ttf'),
        fetchFontBase64('/fonts/Lora-Italic.ttf'),
      ]);
      cachedFonts = { regular, bold, italic };
    }

    doc.addFileToVFS('Lora-Regular.ttf', cachedFonts.regular);
    doc.addFont('Lora-Regular.ttf', 'Lora', 'normal');

    doc.addFileToVFS('Lora-Bold.ttf', cachedFonts.bold);
    doc.addFont('Lora-Bold.ttf', 'Lora', 'bold');

    doc.addFileToVFS('Lora-Italic.ttf', cachedFonts.italic);
    doc.addFont('Lora-Italic.ttf', 'Lora', 'italic');

    return 'Lora';
  } catch {
    return 'times';
  }
}
