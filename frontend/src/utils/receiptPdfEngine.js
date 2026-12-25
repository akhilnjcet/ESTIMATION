import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { downloadBlob } from './downloadHelper';
import { PAPER_SIZES, buildReceiptFilename, getPartyInfo } from './receiptHelpers';

/**
 * Ensure Google Fonts (especially Malayalam Noto Serif Malayalam & serif faces)
 * are fully loaded before rasterizing DOM to canvas/PDF.
 */
export const ensureFontsLoaded = async () => {
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    // Small tick to ensure layout settles after font swap
    await new Promise((r) => setTimeout(r, 80));
  } catch {
    // continue silently
  }
};

/**
 * Wait for all <img> elements inside a DOM container to finish loading AND decoding
 * so PDF generation and printing always include the Organisation Seal, logo, and signatures.
 */
export const waitForImages = async (container) => {
  if (!container) return;
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => new Promise((resolve) => {
      const done = () => resolve();
      const timeout = setTimeout(done, 6000); // safe upper bound so export never hangs forever

      const tryDecode = () => {
        if (typeof img.decode === 'function') {
          img.decode()
            .then(() => { clearTimeout(timeout); resolve(); })
            .catch(() => { clearTimeout(timeout); resolve(); });
        } else {
          clearTimeout(timeout);
          resolve();
        }
      };

      if (img.complete) {
        if (img.naturalWidth > 0) {
          tryDecode();
        } else {
          clearTimeout(timeout);
          resolve();
        }
        return;
      }

      img.addEventListener('load', tryDecode, { once: true });
      img.addEventListener('error', () => { clearTimeout(timeout); resolve(); }, { once: true });
    }))
  );
};

/**
 * Resolve page geometry (widthMm, heightMm, orientation, topAligned)
 */
export const resolvePageSpec = (options = {}) => {
  const paperId = options.paperSize || 'a5-landscape';
  const base = PAPER_SIZES[paperId] || PAPER_SIZES['a5-landscape'];

  if (paperId === 'custom') {
    const w = Math.max(100, Math.min(420, Number(options.customWidthMm) || 210));
    const h = Math.max(80, Math.min(420, Number(options.customHeightMm) || 148));
    return {
      id: 'custom',
      widthMm: w,
      heightMm: h,
      orientation: w >= h ? 'landscape' : 'portrait',
      pageCssSize: `${w}mm ${h}mm`,
      topAligned: false
    };
  }
  return base;
};

/**
 * Capture a receipt DOM element to a crisp high-DPI canvas
 */
export const captureReceiptCanvas = async (element, scale = 2.5, bgColor = '#FDF9EE') => {
  await ensureFontsLoaded();
  await waitForImages(element);

  const canvas = await html2canvas(element, {
    scale,
    useCORS: true,
    allowTaint: false,
    logging: false,
    backgroundColor: bgColor || '#FFFFFF',
    imageTimeout: 8000,
    removeContainer: true,
    windowWidth: Math.max(element.scrollWidth, element.offsetWidth, 840)
  });

  return canvas;
};

/**
 * Place a captured receipt canvas onto the current page of a jsPDF instance
 */
const drawCanvasOnPdfPage = (pdf, canvas, spec, fitMode = 'fit', captureScale = 2.5) => {
  const pageW = spec.widthMm;
  const pageH = spec.heightMm;
  const margin = 5; // 5mm safe print margin so borders never crop

  const imgData = canvas.toDataURL('image/jpeg', 0.96);
  const imgRatio = canvas.width / canvas.height;

  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;

  let drawW = availW;
  let drawH = drawW / imgRatio;

  if (fitMode === 'actual') {
    const logicalW = canvas.width / (captureScale || 2.5);
    const logicalH = canvas.height / (captureScale || 2.5);
    const naturalWMm = (logicalW * 25.4) / 96;
    const naturalHMm = (logicalH * 25.4) / 96;

    // Only shrink if actual size would overflow page
    if (naturalWMm <= availW && naturalHMm <= availH) {
      drawW = naturalWMm;
      drawH = naturalHMm;
    } else if (drawH > availH) {
      drawH = availH;
      drawW = drawH * imgRatio;
    }
  } else {
    // Fit to Page while preserving aspect ratio (never crops borders)
    if (spec.topAligned) {
      // For A4 Portrait top-aligned: fill width cleanly, limit height to half page or available height
      const maxTopH = Math.min(availH, 165);
      drawW = availW;
      drawH = drawW / imgRatio;
      if (drawH > maxTopH) {
        drawH = maxTopH;
        drawW = drawH * imgRatio;
      }
    } else {
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * imgRatio;
      }
    }
  }

  const posX = (pageW - drawW) / 2;
  const posY = spec.topAligned ? margin + 2 : (pageH - drawH) / 2;

  pdf.addImage(imgData, 'JPEG', posX, posY, drawW, drawH, undefined, 'FAST');
};

/**
 * Create a jsPDF blob for a single receipt DOM element
 */
export const createReceiptPdfBlob = async (element, options = {}) => {
  const spec = resolvePageSpec(options);
  const bgColor = options.theme === 'white' ? '#FFFFFF' : '#FDF9EE';
  const scale = options.scale || 2.5;
  const canvas = await captureReceiptCanvas(element, scale, bgColor);

  const pdf = new jsPDF({
    orientation: spec.orientation,
    unit: 'mm',
    format: [spec.widthMm, spec.heightMm],
    compress: true
  });

  drawCanvasOnPdfPage(pdf, canvas, spec, options.fitMode || 'fit', scale);
  return pdf.output('blob');
};

/**
 * Direct PDF download for a single receipt (mobile & desktop safe)
 */
export const downloadSingleReceiptPdf = async (element, filename, options = {}) => {
  const blob = await createReceiptPdfBlob(element, options);
  downloadBlob(blob, filename || 'Receipt.pdf');
  return blob;
};

/**
 * Share receipt PDF using Web Share API (Android Chrome, Samsung Internet, Edge, iOS Safari)
 * Falls back gracefully to download + text copy.
 */
export const shareReceiptPdf = async (element, filename, shareMeta = {}, options = {}) => {
  const blob = await createReceiptPdfBlob(element, options);
  const file = new File([blob], filename || 'Receipt.pdf', { type: 'application/pdf' });
  const title = shareMeta.title || 'Transaction Receipt';
  const text = shareMeta.text || '';

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title, text });
    return { method: 'web-share-file' };
  }

  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      downloadBlob(blob, filename);
      return { method: 'web-share-text+download' };
    } catch (err) {
      if (err?.name === 'AbortError') return { method: 'cancelled' };
    }
  }

  // Fallback: download PDF and copy summary text to clipboard
  downloadBlob(blob, filename);
  if (navigator.clipboard && text) {
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
  }
  return { method: 'download-fallback' };
};

/**
 * Print one or more receipt DOM elements cleanly via an isolated hidden iframe.
 * Guarantees:
 *  - ZERO dashboard UI / sidebar / navbar / buttons inside printed page
 *  - Exact @page size (A5 Landscape, A4 Landscape, A4 Portrait top, Custom)
 *  - Crisp Malayalam & serif fonts + cream background (`print-color-adjust: exact`)
 *  - One receipt per page, NO blank pages, NO cropped borders
 */
export const printReceiptHtml = async (htmlContent, options = {}) => {
  const spec = resolvePageSpec(options);
  const isTop = spec.topAligned;
  const isActual = options.fitMode === 'actual';

  // Convert any relative /api/... or /uploads/... image URLs to absolute URLs so the isolated print iframe resolves them cleanly
  let preparedHtml;
  try {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;
    temp.querySelectorAll('img').forEach((img) => {
      const rawSrc = img.getAttribute('src') || '';
      if (rawSrc && rawSrc.startsWith('/')) {
        img.setAttribute('src', new URL(rawSrc, window.location.origin).href);
      }
    });
    preparedHtml = temp.innerHTML;
  } catch {
    preparedHtml = htmlContent;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${options.title || 'Receipt'}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,500;0,600;0,700;0,800;1,500&family=Libre+Baskerville:wght@400;700&family=Noto+Serif+Malayalam:wght@400;500;600;700;800&family=Noto+Serif:ital,wght@0,400;0,600;0,700;0,800;1,400&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: ${spec.pageCssSize};
      margin: 4mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      width: 100%;
    }
    .receipt-print-page {
      width: 100%;
      page-break-after: always;
      break-after: page;
      display: flex;
      justify-content: center;
      align-items: ${isTop ? 'flex-start' : 'center'};
      padding: ${isTop ? '2mm 0 0 0' : '0'};
      min-height: ${isTop ? 'auto' : `calc(${spec.heightMm}mm - 10mm)`};
    }
    .receipt-print-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .receipt-print-scale {
      width: ${isActual ? 'auto' : '100%'};
      max-width: 100%;
    }
    .classic-receipt-root {
      width: 100% !important;
      max-width: 100% !important;
      box-shadow: none !important;
      margin: 0 auto !important;
    }
    @media print {
      html, body { margin: 0 !important; padding: 0 !important; }
    }
  </style>
</head>
<body>${preparedHtml}</body>
</html>`);
  doc.close();

  await new Promise((resolve) => {
    const checkReady = () => {
      try {
        const win = iframe.contentWindow;
        const finish = async () => {
          try {
            if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
          } catch { /* ignore */ }
          await waitForImages(doc.body);
          setTimeout(() => {
            try {
              win.focus();
              win.print();
            } catch (e) {
              console.error('Print failed:', e);
              window.print();
            }
            setTimeout(() => {
              if (document.body.contains(iframe)) document.body.removeChild(iframe);
              resolve();
            }, 1500);
          }, 250);
        };
        if (doc.readyState === 'complete') finish();
        else iframe.onload = finish;
      } catch {
        resolve();
      }
    };
    checkReady();
  });
};

/**
 * Bulk export: Separate PDFs inside one ZIP file
 * elementsList: Array<{ element, receipt, transaction }>
 */
export const exportBulkZip = async (elementsList, options = {}, onProgress = null) => {
  const zip = new JSZip();
  const usedNames = new Set();

  for (let i = 0; i < elementsList.length; i++) {
    const { element, receipt, transaction } = elementsList[i];
    if (typeof onProgress === 'function') {
      onProgress({ current: i + 1, total: elementsList.length, label: receipt?.receiptNumber || `Receipt ${i + 1}` });
    }
    const party = getPartyInfo(transaction);
    let fname = buildReceiptFilename(transaction.type, receipt?.receiptNumber || `RCP-${i + 1}`, party.name);
    if (usedNames.has(fname)) {
      fname = fname.replace(/\.pdf$/, `_${i + 1}.pdf`);
    }
    usedNames.add(fname);

    const pdfBlob = await createReceiptPdfBlob(element, { ...options, scale: 2.0 });
    zip.file(fname, pdfBlob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const stamp = new Date().toISOString().split('T')[0];
  downloadBlob(zipBlob, `Receipts_${stamp}_${elementsList.length}-Files.zip`);
  return zipBlob;
};

/**
 * Bulk export: One combined PDF with EACH transaction receipt on its OWN separate page
 */
export const exportBulkCombinedPdf = async (elementsList, options = {}, onProgress = null) => {
  const spec = resolvePageSpec(options);
  const bgColor = options.theme === 'white' ? '#FFFFFF' : '#FDF9EE';

  const pdf = new jsPDF({
    orientation: spec.orientation,
    unit: 'mm',
    format: [spec.widthMm, spec.heightMm],
    compress: true
  });

  for (let i = 0; i < elementsList.length; i++) {
    const { element, receipt } = elementsList[i];
    if (typeof onProgress === 'function') {
      onProgress({ current: i + 1, total: elementsList.length, label: receipt?.receiptNumber || `Receipt ${i + 1}` });
    }
    if (i > 0) {
      pdf.addPage([spec.widthMm, spec.heightMm], spec.orientation);
    }
    const canvas = await captureReceiptCanvas(element, 2.0, bgColor);
    drawCanvasOnPdfPage(pdf, canvas, spec, options.fitMode || 'fit', 2.0);
  }

  const stamp = new Date().toISOString().split('T')[0];
  const blob = pdf.output('blob');
  downloadBlob(blob, `All_Receipts_${stamp}_${elementsList.length}-Pages.pdf`);
  return blob;
};
