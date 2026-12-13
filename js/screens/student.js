/** A student: rank, data, graduation history with the certificate of each graduation, and the graduate form. */
import {
  esc, header, chip, icon, snapshot, confirmSheet,
} from '../ui.js';
import * as data from '../data.js';
import { run } from '../actions.js';
import { attempt, go } from '../app.js';
import { BELTS, belt, rankText } from '../model.js';
import {
  formatDate, hideCpf, isoDate, todayNoon, maskDate, dateFromDigits,
} from '../rules.js';
import { certificatePdf } from '../pdf.js';
import { viewPdf, sharePdf } from '../pdf-viewer.js';
import { beltBadge, field } from './common.js';

export function studentScreen({ id: cpf, root, params }) {
  const p = data.person(cpf);
  const gym = data.gym(params.get('gym')) || data.currentGym();
  if (!p) {
    root.innerHTML = `<div class="screen">${header('Student')}<main class="content"><p class="empty">Student not found.</p></main></div>`;
    return { parent: 'students' };
  }
  const enr = gym ? data.enrollment(gym.id, cpf) : null;
  const hist = data.history(cpf);
  root.innerHTML = `<div class="screen">
    ${header(p.name, { subtitle: 'CPF ' + hideCpf(cpf), right: `<a href="#/student/${cpf}/edit" class="link-hdr">Edit</a>` })}
    <main class="content">
      <section class="card card-pad rank-card">
        ${beltBadge(p.belt, p.stripes, { size: 'large' })}
        <span class="card-title">${esc(rankText(p.belt, p.stripes))}</span>
        ${p.birthDate ? `<span class="muted">Born ${esc(formatDate(p.birthDate))}</span>` : ''}
        ${enr ? `<span class="muted">At ${esc(gym.name)} since ${esc(formatDate(enr.since))}</span>` : ''}
      </section>
      ${enr && enr.active ? `<a href="#/student/${cpf}/graduate" class="btn btn-primary">Graduate</a>` : ''}
      <section aria-labelledby="h-hist" class="section">
        <h2 id="h-hist" class="section-title">Graduations</h2>
        ${hist.length ? hist.map((g, i) => `<div class="card card-pad hist">
          <div class="card-row-plain">${beltBadge(g.belt, g.stripes, { size: 'small' })}
            <div class="card-texts"><span class="card-title">${esc(rankText(g.belt, g.stripes))}</span>
            <span class="muted">${esc(formatDate(g.date))} · ${esc(g.gymName)} · ${esc(g.teacherName)}</span></div></div>
          <div class="row-buttons">
            <button type="button" class="btn-small" data-view="${i}">${icon.doc()}Certificate</button>
            <button type="button" class="btn-small" data-share="${i}">${icon.share()}Share</button>
          </div>
        </div>`).join('') : '<p class="empty">No graduation recorded in the app yet.</p>'}
      </section>
      ${enr && enr.active ? '<button type="button" class="btn btn-danger-outline" data-leave>Remove from this gym</button>' : ''}
    </main>
  </div>`;
  // Each certificate is generated ahead of time when the button is pressed the first time, and kept, so a second
  // share opens the share sheet still inside the tap (see pdf-viewer.js).
  const made = new Map();
  const make = (i) => {
    if (!made.has(i)) made.set(i, certificatePdf({ person: p, graduation: hist[i] }).catch((e) => { made.delete(i); throw e; }));
    return made.get(i);
  };
  root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => viewPdf(() => make(Number(b.dataset.view)), 'Certificate')));
  root.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', async () => {
    const i = Number(b.dataset.share);
    let ready = null;
    try { ready = made.has(i) ? await Promise.race([make(i), null]) : null; } catch { ready = null; }
    sharePdf(() => make(i), ready);
  }));
  const leave = root.querySelector('[data-leave]');
  if (leave) leave.addEventListener('click', async () => {
    const ok = await confirmSheet({
      title: 'Remove from this gym?', text: `${p.name} leaves the list of ${gym.name}. The graduation history is kept.`, ok: 'Remove', danger: true,
    });
    if (ok && await attempt(() => run('leaveGym', { gymId: gym.id, cpf }))) go('students', { replace: true });
  });
  return { parent: 'students' };
}

export function graduateScreen({ id: cpf, root }) {
  const p = data.person(cpf);
  const gym = data.currentGym();
  if (!p || !gym) { go('students', { replace: true }); return {}; }
  const state = { belt: p.belt, stripes: Math.min(Number(p.stripes || 0) + 1, belt(p.belt).stripes), date: maskDate(formatDate(isoDate(todayNoon()))) };
  const initial = snapshot(state);
  const paint = () => {
    const b = belt(state.belt);
    root.innerHTML = `<div class="screen">
      ${header('Graduate', { subtitle: p.name })}
      <main class="content form">
        <p class="muted">Now: ${esc(rankText(p.belt, p.stripes))}</p>
        <div class="field-group"><span class="label">New belt</span>
          <div class="chips">${BELTS.map((x) => chip(x.label, x.id === state.belt, `data-belt="${x.id}"`)).join('')}</div></div>
        <div class="field-group"><span class="label">${b.id === 'black' ? 'Degree' : 'Stripes'}</span>
          <div class="chips">${Array.from({ length: b.stripes + 1 }, (_, n) => chip(String(n), n === state.stripes, `data-stripes="${n}"`)).join('')}</div></div>
        <div class="preview-rank">${beltBadge(state.belt, state.stripes, { size: 'large' })}<span>${esc(rankText(state.belt, state.stripes))}</span></div>
        ${field('Date', `<input id="gr-date" class="input" type="text" inputmode="none" data-keypad="date" placeholder="dd/mm/yyyy" value="${esc(state.date)}" data-req>`, { id: 'gr-date' })}
        <button type="button" class="btn btn-primary" data-save>Save graduation</button>
      </main>
    </div>`;
    root.querySelectorAll('[data-belt]').forEach((x) => x.addEventListener('click', () => {
      state.belt = x.dataset.belt;
      state.stripes = Math.min(state.stripes, belt(state.belt).stripes);
      paint();
    }));
    root.querySelectorAll('[data-stripes]').forEach((x) => x.addEventListener('click', () => { state.stripes = Number(x.dataset.stripes); paint(); }));
    root.querySelector('#gr-date').addEventListener('input', (e) => { state.date = e.target.value; });
    root.querySelector('[data-save]').addEventListener('click', async () => {
      const ok = await attempt(() => run('graduate', {
        gymId: gym.id, cpf, belt: state.belt, stripes: state.stripes, date: dateFromDigits(state.date),
      }));
      if (ok) go('student/' + cpf, { replace: true });
    });
  };
  paint();
  return { parent: 'student/' + cpf, changed: () => snapshot(state) !== initial };
}
