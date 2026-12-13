/** Pieces shared by the screens. */
import { esc } from '../ui.js';
import { belt, rankText } from '../model.js';

/** Belt badge: the belt color with its black (or red, on black belts) bar and the stripes. */
export function beltBadge(beltId, stripes = 0, { size = 'normal' } = {}) {
  const b = belt(beltId);
  const n = Math.min(Number(stripes) || 0, b.stripes);
  const marks = Array.from({ length: n }, () => '<i></i>').join('');
  return `<span class="belt belt-${size}" style="--belt:${b.color}" role="img" aria-label="${esc(rankText(b.id, n))}">
    <span class="belt-bar${b.id === 'black' ? ' belt-bar-red' : ''}">${marks}</span></span>`;
}

/** Labeled field. input: the HTML of the control. */
export function field(label, input, { id = '', hint = '' } = {}) {
  return `<div class="field-group">
    <label class="label"${id ? ` for="${id}"` : ''}>${esc(label)}</label>
    ${input}
    ${hint ? `<span class="hint">${esc(hint)}</span>` : ''}
  </div>`;
}
