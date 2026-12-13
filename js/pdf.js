/**
 * PDFs generated on the device with pdfmake (nothing is stored on a server): the graduation certificate.
 * Ported from mambelli-odontec (js/gerar-pdf.js and js/pdf-certificado.js).
 *
 * - pdfmake (~900 KB) and the fonts are loaded only the first time a PDF is generated (then the service worker
 *   keeps them on the device). They are not in the sw.js pre-cache list on purpose.
 * - The certificate layout is a template: page size, art (SVG) and text fields with {{placeholders}}. The default
 *   template below is generic. In odontec the real templates (with the client's art) live in Firestore, never in
 *   the public repo; do the same here when gyms upload their own art and logos (see docs/architecture.md).
 */
import { belt, rankText } from './model.js';
import { formatDate } from './rules.js';

let loadingPdfMake = null;

function base64FromBytes(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function loadScript(src) {
  return new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = ok;
    el.onerror = () => fail(new Error('Could not load the PDF generator. Check the internet and try again.'));
    document.head.appendChild(el);
  });
}

/** pdfmake with the Inter font (400 and 700). pdfmake needs .woff/.ttf: the .woff2 used by the CSS does not work. */
export function pdfMake() {
  if (!loadingPdfMake) {
    loadingPdfMake = (async () => {
      if (!window.pdfMake) await loadScript('./js/vendor/pdfmake.min.js');
      const vfs = {};
      await Promise.all([400, 700].map(async (weight) => {
        const r = await fetch(`./fonts/inter-latin-${weight}-normal.woff`);
        if (!r.ok) throw new Error('Could not load the PDF font.');
        vfs[`Inter-${weight}.woff`] = base64FromBytes(await r.arrayBuffer());
      }));
      const pm = window.pdfMake;
      pm.addVirtualFileSystem(vfs);
      pm.addFonts({ Inter: { normal: 'Inter-400.woff', bold: 'Inter-700.woff', italics: 'Inter-400.woff', bolditalics: 'Inter-700.woff' } });
      return pm;
    })().catch((error) => { loadingPdfMake = null; throw error; });
  }
  return loadingPdfMake;
}

/**
 * Characters the phone keyboard offers but the PDF font (Inter latin) does not have: they would print as a box.
 * "N⁰" (superscript zero, long press on 0) becomes "Nº".
 */
const PDF_SWAPS = { '⁰': 'º', 'ᵒ': 'º', 'ᵃ': 'ª' };
const OUTSIDE_FONT = new RegExp('[' + Object.keys(PDF_SWAPS).join('') + ']', 'g');
export const textForPdf = (s) => s.replace(OUTSIDE_FONT, (c) => PDF_SWAPS[c]);

/** Applies textForPdf to every text of a pdfmake definition (images and SVG stay as they are). */
export function definitionForPdf(v) {
  if (typeof v === 'string') return textForPdf(v);
  if (Array.isArray(v)) return v.map(definitionForPdf);
  if (!v || typeof v !== 'object') return v;
  const r = {};
  Object.keys(v).forEach((k) => { r[k] = k === 'image' || k === 'svg' || typeof v[k] === 'function' ? v[k] : definitionForPdf(v[k]); });
  return r;
}

// ---------- Template ----------

/** {{Name}} → value (missing values become empty). */
export function fill(text, values) {
  return String(text || '').replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * Default certificate template (A4 landscape, points from the top-left corner). {{BeltColor}} in the art is the
 * color of the new belt. Fields: text, x, y, width, size, bold, align, color.
 */
export const DEFAULT_TEMPLATE = {
  page: { width: 842, height: 595 },
  font: 'Inter',
  art: `<svg xmlns="http://www.w3.org/2000/svg" width="842" height="595">
    <rect x="18" y="18" width="806" height="559" fill="none" stroke="#1F4E79" stroke-width="6"/>
    <rect x="30" y="30" width="782" height="535" fill="none" stroke="#DCE6F2" stroke-width="2"/>
    <rect x="221" y="300" width="400" height="34" rx="4" fill="{{BeltColor}}" stroke="#141414" stroke-width="1.5"/>
    <rect x="531" y="300" width="60" height="34" fill="{{BarColor}}"/>
  </svg>`,
  fields: [
    { text: 'CERTIFICATE OF GRADUATION', x: 0, y: 80, width: 842, size: 30, bold: true, align: 'center', color: '#1F4E79' },
    { text: 'This certifies that', x: 0, y: 150, width: 842, size: 14, align: 'center' },
    { text: '{{Student}}', x: 71, y: 178, width: 700, size: 26, bold: true, align: 'center' },
    { text: 'was promoted to', x: 0, y: 228, width: 842, size: 14, align: 'center' },
    { text: '{{Rank}}', x: 71, y: 252, width: 700, size: 20, bold: true, align: 'center' },
    { text: '{{Gym}}', x: 71, y: 370, width: 700, size: 14, align: 'center' },
    { text: '{{Date}}', x: 71, y: 392, width: 700, size: 12, align: 'center', color: '#56605B' },
    { text: '______________________________', x: 471, y: 470, width: 300, size: 12, align: 'center' },
    { text: '{{Teacher}}', x: 471, y: 490, width: 300, size: 12, bold: true, align: 'center' },
    { text: 'Teacher', x: 471, y: 507, width: 300, size: 10, align: 'center', color: '#56605B' },
  ],
};

/** A text box at a fixed position (a 1-cell table, to have width and alignment). */
function box(field, text, font) {
  return {
    absolutePosition: { x: field.x, y: field.y },
    table: { widths: [field.width], body: [[{
      text, font, fontSize: field.size, bold: !!field.bold, alignment: field.align || 'left', color: field.color || '#000000',
    }]] },
    layout: {
      hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
    },
  };
}

/** pdfmake definition of a certificate from a template and its values. */
export function certificateDefinition(template, values, title = 'Certificate') {
  const { width, height } = template.page;
  const content = [];
  if (template.art) content.push({ svg: fill(template.art, values), width, height, absolutePosition: { x: 0, y: 0 } });
  for (const field of template.fields || []) {
    const text = fill(field.text, values);
    if (text.trim()) content.push(box(field, text, template.font));
  }
  return {
    pageSize: { width, height },
    pageMargins: [0, 0, 0, 0],
    info: { title },
    defaultStyle: { font: template.font },
    content,
  };
}

/** Values printed on the certificate of a graduation (pure: tested in tests/model.test.mjs). */
export function certificateValues({ person, graduation }) {
  const b = belt(graduation.belt);
  return {
    Student: person.name,
    Rank: rankText(graduation.belt, graduation.stripes).toUpperCase(),
    Gym: graduation.gymName || '',
    Date: formatDate(graduation.date),
    Teacher: graduation.teacherName || '',
    BeltColor: b.color,
    BarColor: b.id === 'black' ? '#C81E1E' : '#141414',
  };
}

const cleanName = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

/** The certificate as a File, ready for the viewer or the Android share sheet. */
export async function certificatePdf({ person, graduation }, template = DEFAULT_TEMPLATE) {
  const pm = await pdfMake();
  const values = certificateValues({ person, graduation });
  const name = cleanName(`Certificate - ${person.name} - ${values.Rank} - ${graduation.date}`) + '.pdf';
  const def = certificateDefinition(template, values, name.replace(/\.pdf$/, ''));
  const bytes = await pm.createPdf(definitionForPdf(def)).getBuffer();
  return new File([bytes], name, { type: 'application/pdf' });
}
