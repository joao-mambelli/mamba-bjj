/**
 * Students of the current gym: gym chooser, search by the start of any word of the name, and a list paged 20 at a
 * time with infinite scroll (the next page loads when the end of the list comes into view).
 */
import { esc, bottomBar, chip, icon } from '../ui.js';
import * as data from '../data.js';
import { go, attempt } from '../app.js';
import { rankText } from '../model.js';
import { beltBadge } from './common.js';

let search = '';
export function resetStudents() { search = ''; }

function row(e) {
  return `<a href="#/student/${esc(e.cpf)}" class="card card-row">
    ${beltBadge(e.belt, e.stripes, { size: 'small' })}
    <div class="card-texts"><span class="card-title">${esc(e.name)}</span><span class="muted">${esc(rankText(e.belt, e.stripes))}</span></div>
    ${icon.chevron()}
  </a>`;
}

export function studentsScreen({ root, params }) {
  const gyms = data.myGyms();
  const gym = data.currentGym();
  search = params.get('q') || '';
  if (!gym) {
    root.innerHTML = `<div class="screen">
      <header class="hdr-main"><h1>Students</h1></header>
      <main class="content"><p class="empty">Create your gym first: students are registered in a gym.</p>
        <a href="#/gyms/new" class="btn btn-primary">Create a gym</a></main>
      ${bottomBar('students')}
    </div>`;
    return {};
  }
  const list = data.studentList();
  root.innerHTML = `<div class="screen">
    <header class="hdr-main"><h1>Students</h1>
      <a href="#/students/new" class="btn-square btn-square-primary" aria-label="Add student">${icon.plus()}</a></header>
    ${gyms.length > 1 ? `<div class="chips chips-scroll">${gyms.map((g) => chip(g.name, g.id === gym.id, `data-gym="${esc(g.id)}"`)).join('')}</div>` : ''}
    <div class="search-row"><label class="search">${icon.search()}<input type="search" class="search-input" placeholder="Search by name" value="${esc(search)}" aria-label="Search by name"></label></div>
    <main class="list">
      ${list.items.length ? list.items.map(row).join('') : `<p class="empty">${search ? 'No student found.' : 'No students yet. Add the first one with the + button.'}</p>`}
      ${list.done ? '' : '<div class="list-end" aria-hidden="true"></div>'}
    </main>
    ${bottomBar('students')}
  </div>`;
  root.querySelectorAll('[data-gym]').forEach((b) => b.addEventListener('click', () => {
    data.setCurrentGym(b.dataset.gym);
    go('students', { replace: true });
  }));
  // Search after a short pause in typing; the route keeps it (?q=), so back and the tab memory restore it.
  let timer = 0;
  root.querySelector('.search-input').addEventListener('input', (e) => {
    clearTimeout(timer);
    const q = e.target.value.trim();
    timer = setTimeout(() => {
      go('students' + (q ? '?q=' + encodeURIComponent(q) : ''), { replace: true });
      setTimeout(() => {
        const input = document.querySelector('#screen .search-input');
        if (input) { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); }
      }, 0);
    }, 400);
  });
  // Infinite scroll: when the end marker shows up, load the next page and append it.
  const end = root.querySelector('.list-end');
  if (end && 'IntersectionObserver' in window) {
    const obs = new IntersectionObserver(async (entries) => {
      if (!entries.some((x) => x.isIntersecting)) return;
      obs.disconnect();
      const before = data.studentList().items.length;
      await attempt(() => data.loadStudents(gym.id, { search, more: true }));
      const now = data.studentList();
      end.insertAdjacentHTML('beforebegin', now.items.slice(before).map(row).join(''));
      if (now.done) end.remove(); else obs.observe(end);
    }, { root: root.querySelector('main') });
    obs.observe(end);
  }
  return {};
}
