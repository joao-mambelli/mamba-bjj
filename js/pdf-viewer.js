/**
 * Showing and sharing a generated PDF (ported from mambelli-odontec, js/telas/arquivos.js).
 *
 * - The viewer is pdf.js, loaded only the first time. It renders each page to a canvas at 2× the screen density,
 *   so pinch-zoom stays sharp. It is a popup: Android back closes it.
 * - Sharing uses the Web Share API with files (Android share sheet → WhatsApp, Drive, print...). Android only opens
 *   the share sheet right after a tap: if generating the PDF took long, the tap "expired", so a sheet with a
 *   "Share" button asks for a new tap. Browsers that cannot share files download the PDF instead.
 */
import {
  esc, icon, openSheet, registerPopup, showError, showLoading, hideLoading,
} from './ui.js';

let pdfjs = null;
function loadPdfjs() {
  if (!pdfjs) {
    pdfjs = import('./vendor/pdfjs/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    }).catch((error) => {
      pdfjs = null;
      console.error('pdf.js', error);
      throw new Error('Could not load the PDF viewer. Check the internet and try again.');
    });
  }
  return pdfjs;
}

/** Opens a full-screen viewer over the app (view only: sharing stays in the screen's buttons). make: () => File. */
export async function viewPdf(make, title) {
  let file;
  let lib;
  showLoading();
  try {
    [lib, file] = await Promise.all([loadPdfjs(), make()]);
  } catch (error) {
    console.error(error);
    hideLoading();
    showError((error && error.message) || String(error));
    return;
  }
  hideLoading();

  const el = document.createElement('div');
  el.className = 'viewer';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', title);
  el.innerHTML = `<header class="viewer-hdr">
      <button type="button" class="btn-back" data-close aria-label="Close">${icon.back()}</button>
      <span class="viewer-title">${esc(title)}</span>
      <span aria-hidden="true"></span>
    </header>
    <div class="viewer-pages"><div class="viewer-spinner" aria-hidden="true"></div></div>`;
  const previous = document.activeElement;
  let release = null;
  let doc = null;
  const close = () => {
    if (!el.isConnected) return;
    el.remove();
    window.removeEventListener('hashchange', close);
    if (doc) doc.destroy();
    release();
    if (previous && previous.focus) previous.focus({ preventScroll: true });
  };
  release = registerPopup(close);
  window.addEventListener('hashchange', close);
  el.querySelector('[data-close]').addEventListener('click', close);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.getElementById('app').appendChild(el);
  el.querySelector('[data-close]').focus({ preventScroll: true });

  const area = el.querySelector('.viewer-pages');
  try {
    doc = await lib.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', import.meta.url).href,
    }).promise;
    area.innerHTML = '';
    const width = area.clientWidth - 16;
    const density = Math.min(3, (window.devicePixelRatio || 1) * 2);
    for (let n = 1; n <= doc.numPages && el.isConnected; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = width / base.width;
      const vp = page.getViewport({ scale: scale * density });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = Math.floor(base.width * scale) + 'px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
      area.appendChild(canvas);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }
  } catch (error) {
    console.error('Viewer', error);
    if (el.isConnected) area.innerHTML = '<p class="empty">Could not show the PDF. Use the Share button to open it in another app.</p>';
  }
}

const canShare = (files) => !!(navigator.canShare && navigator.canShare({ files }));

/** Opens the share sheet. true: shared; false: canceled; throws if it did not open. */
async function openShare(files) {
  try {
    await navigator.share({ files });
    return true;
  } catch (error) {
    if (error && error.name === 'AbortError') return false;
    throw error;
  }
}

function download(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/**
 * Shares the PDF made by make(). ready: a File generated in advance (prepare it when the screen opens, so the
 * share sheet opens still inside the tap). Returns true when shared.
 */
export async function sharePdf(make, ready = null) {
  if (ready && canShare([ready])) {
    try { return await openShare([ready]); } catch { /* falls through */ }
  }
  let file;
  showLoading();
  try {
    file = await make();
  } catch (error) {
    hideLoading();
    showError((error && error.message) || String(error));
    return false;
  }
  hideLoading();
  if (!canShare([file])) {
    download(file);
    showError('This browser cannot share files. The PDF was downloaded to the device.', 'PDF downloaded');
    return true;
  }
  try {
    return await openShare([file]);
  } catch {
    // Android only opens the share sheet right after a tap; generating took too long. Ask for a new tap.
    return new Promise((resolve) => {
      const s = openSheet(`<h2 id="t-ready" class="sheet-title">File ready</h2>
        <p class="sheet-text">${esc(file.name)}</p>
        <button type="button" class="btn btn-primary" data-now>${icon.share()}Share</button>
        <button type="button" class="btn btn-text" data-no>Cancel</button>`, { label: 't-ready' });
      s.el.querySelector('[data-no]').addEventListener('click', () => { s.close(); resolve(false); });
      s.el.querySelector('[data-now]').addEventListener('click', async () => {
        s.close();
        try { resolve(await openShare([file])); } catch (e) { showError('Could not open the share sheet: ' + ((e && e.message) || e)); resolve(false); }
      });
    });
  }
}
