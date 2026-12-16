import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { embedData } from './pdfdata';

/** px del foglio → mm (l'A4 orizzontale è 1123 × 794 px). */
const PX_MM = 297 / 1123;

/** Un SVG per pagina (ogni pagina con la sua misura: A4/A3, orizzontale o verticale) → PDF vettoriale con i dati nascosti dentro. */
export async function exportPdf(svgs: string[], data: string, title: string): Promise<Uint8Array> {
  let pdf: any = null;
  for (const svg of svgs) {
    const el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const wpx = parseFloat(el.getAttribute('width') || '1123'), hpx = parseFloat(el.getAttribute('height') || '794');
    const w = Math.round(wpx * PX_MM), h = Math.round(hpx * PX_MM);
    const orientation = w > h ? 'landscape' : 'portrait';
    if (!pdf) pdf = new jsPDF({ orientation, unit: 'mm', format: [w, h], compress: true });
    else pdf.addPage([w, h], orientation);
    // svg2pdf misura meglio se l'SVG è nel documento
    const host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-99999px;top:0;width:${wpx}px;height:${hpx}px;visibility:hidden`;
    host.appendChild(el);
    document.body.appendChild(host);
    try {
      await pdf.svg(el, { x: 0, y: 0, width: w, height: h });
    } finally {
      host.remove();
    }
  }
  if (!pdf) pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  return embedData(pdf.output('arraybuffer'), data, title);
}

/** SVG → PNG (scala 2 = nitido anche stampato). */
export function svgToPngBlob(svg: string, w: number, h: number, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('PNG non creato'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG non valido')); };
    img.src = url;
  });
}
