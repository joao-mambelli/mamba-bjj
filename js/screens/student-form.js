/**
 * Add a student (by CPF) or edit one.
 * New: the CPF comes first. When it is complete the app looks it up: an already registered person (enrolled in
 * another gym, or a teacher) is reused as it is; otherwise the form asks for the rest.
 */
import { esc, header, chip, snapshot } from '../ui.js';
import * as data from '../data.js';
import { run } from '../actions.js';
import { attempt, go } from '../app.js';
import { BELTS, belt, rankText } from '../model.js';
import {
  onlyDigits, validCpf, formatDate, maskDate, dateFromDigits,
} from '../rules.js';
import { beltBadge, field } from './common.js';

export function studentFormScreen({ id, root, mode }) {
  const gym = data.currentGym();
  if (!gym) { go('students', { replace: true }); return {}; }
  const editing = mode === 'edit';
  const p = editing ? data.person(id) : null;
  const state = {
    cpf: editing ? id : '', name: p ? p.name : '', birthDate: p && p.birthDate ? maskDate(formatDate(p.birthDate)) : '', belt: 'white', stripes: 0,
  };
  const initial = snapshot(state);
  let found; // undefined: not looked up; null: new person; object: registered person
  let lookingUp = '';

  const paint = () => {
    const cpfOk = editing || validCpf(state.cpf);
    const b = belt(state.belt);
    let body = '';
    if (!editing) {
      body += field('CPF', `<input id="sf-cpf" class="input" type="text" inputmode="none" data-keypad="cpf" placeholder="000.000.000-00" value="${esc(state.cpf)}" data-req>`, { id: 'sf-cpf' });
      if (onlyDigits(state.cpf).length === 11 && !validCpf(state.cpf)) body += '<p class="error-text">This CPF is not valid. Check the numbers.</p>';
    }
    if (cpfOk && found) {
      body += `<section class="card card-pad rank-card">${beltBadge(found.belt, found.stripes, { size: 'large' })}
        <span class="card-title">${esc(found.name)}</span><span class="muted">${esc(rankText(found.belt, found.stripes))}</span>
        <span class="muted">Already registered. The same record is shared by every gym.</span></section>
        <button type="button" class="btn btn-primary" data-save>Add to ${esc(gym.name)}</button>`;
    } else if (cpfOk && (editing || found === null)) {
      body += field('Full name', `<input id="sf-name" class="input upper" value="${esc(state.name)}" data-req>`, { id: 'sf-name' });
      body += field('Birth date', `<input id="sf-birth" class="input" type="text" inputmode="none" data-keypad="date" placeholder="dd/mm/yyyy" value="${esc(state.birthDate)}">`, { id: 'sf-birth' });
      if (!editing) {
        body += `<div class="field-group"><span class="label">Current belt</span>
          <div class="chips">${BELTS.map((x) => chip(x.label, x.id === state.belt, `data-belt="${x.id}"`)).join('')}</div></div>
          <div class="field-group"><span class="label">${b.id === 'black' ? 'Degree' : 'Stripes'}</span>
          <div class="chips">${Array.from({ length: b.stripes + 1 }, (_, n) => chip(String(n), n === state.stripes, `data-stripes="${n}"`)).join('')}</div></div>`;
      }
      body += `<button type="button" class="btn btn-primary" data-save>${editing ? 'Save' : 'Add student'}</button>`;
    } else if (cpfOk) {
      body += '<p class="muted">Looking up this CPF…</p>';
    }
    root.innerHTML = `<div class="screen">
      ${header(editing ? 'Edit student' : 'Add student', { subtitle: gym.name })}
      <main class="content form">${body}</main>
    </div>`;
    const cpf = root.querySelector('#sf-cpf');
    if (cpf) cpf.addEventListener('input', () => {
      state.cpf = cpf.value;
      const d = onlyDigits(state.cpf);
      if (d.length === 11 && validCpf(d) && lookingUp !== d) {
        lookingUp = d;
        found = undefined;
        cpf.blur();
        paint();
        attempt(async () => { found = await data.lookupPerson(d); }).then(() => { if (found === undefined) found = null; paint(); });
      } else if (d.length < 11 && found !== undefined) {
        found = undefined;
        lookingUp = '';
        paint();
        root.querySelector('#sf-cpf').focus();
      }
    });
    const name = root.querySelector('#sf-name');
    if (name) name.addEventListener('input', () => { state.name = name.value; });
    const birth = root.querySelector('#sf-birth');
    if (birth) birth.addEventListener('input', () => { state.birthDate = birth.value; });
    root.querySelectorAll('[data-belt]').forEach((x) => x.addEventListener('click', () => {
      state.belt = x.dataset.belt;
      state.stripes = Math.min(state.stripes, belt(state.belt).stripes);
      paint();
    }));
    root.querySelectorAll('[data-stripes]').forEach((x) => x.addEventListener('click', () => { state.stripes = Number(x.dataset.stripes); paint(); }));
    const save = root.querySelector('[data-save]');
    if (save) save.addEventListener('click', save_);
  };

  async function save_() {
    const birthDate = state.birthDate ? dateFromDigits(state.birthDate) || 'invalid' : '';
    if (editing) {
      if (await attempt(() => run('updateStudent', { gymId: gym.id, cpf: id, name: state.name, birthDate }))) go('student/' + id, { replace: true });
      return;
    }
    const student = found ? { ...found } : { ...state, cpf: onlyDigits(state.cpf), birthDate };
    let cpf;
    if (await attempt(async () => { ({ cpf } = await run('enrollStudent', { gymId: gym.id, student })); })) go('student/' + cpf, { replace: true });
  }

  paint();
  return { parent: editing ? 'student/' + id : 'students', changed: () => snapshot(state) !== initial };
}
