import { loadLibrary } from './LibraryLoader.js';

/** Imagen SVG de un código QR (la librería se descarga solo la primera vez que se pide). */
export async function qrSvg(text) {
  const qrcode = await loadLibrary('lib/qrcode.js', 'qrcode');
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; // admite tildes y ñ
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
