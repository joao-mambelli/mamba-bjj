/** The teacher's gyms and the form to create one. */
import { esc, bottomBar, header, snapshot } from '../ui.js';
import * as data from '../data.js';
import { run } from '../actions.js';
import { attempt, go } from '../app.js';
import { field } from './common.js';

const ROLE = { owner: 'Owner', teacher: 'Teacher' };

export function gymsScreen({ root }) {
  const gyms = data.myGyms();
  root.innerHTML = `<div class="screen">
    <header class="hdr-main"><h1>Gyms</h1>
      <a href="#/gyms/new" class="btn-square btn-square-primary" aria-label="New gym">+</a></header>
    <main class="list">
      ${gyms.length ? gyms.map((g) => `<div class="card card-row">
        <div class="card-texts"><span class="card-title">${esc(g.name)}</span>
        <span class="muted">${esc([g.city, ROLE[data.myRole(g)] || ''].filter(Boolean).join(' · '))}</span></div>
      </div>`).join('') : '<p class="empty">You are not in any gym yet. Create yours with the + button.</p>'}
      <p class="muted">To join a gym you teach at, ask its owner to add you (coming in a next version).</p>
    </main>
    ${bottomBar('gyms')}
  </div>`;
  return {};
}

export function gymFormScreen({ root }) {
  root.innerHTML = `<div class="screen">
    ${header('New gym')}
    <main class="content form">
      ${field('Name', '<input id="g-name" class="input upper" data-req>', { id: 'g-name' })}
      ${field('City', '<input id="g-city" class="input upper">', { id: 'g-city' })}
      <button type="button" class="btn btn-primary" data-save>Create gym</button>
    </main>
  </div>`;
  const read = () => ({ name: root.querySelector('#g-name').value, city: root.querySelector('#g-city').value });
  const initial = snapshot(read());
  root.querySelector('[data-save]').addEventListener('click', async () => {
    let id;
    if (await attempt(async () => { ({ id } = await run('createGym', read())); })) {
      data.setCurrentGym(id);
      go('students', { replace: true });
    }
  });
  return { parent: 'gyms', changed: () => snapshot(read()) !== initial };
}
