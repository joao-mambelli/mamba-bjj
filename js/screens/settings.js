/** Settings: the teacher's profile, the app version and sign out. */
import { esc, bottomBar, APP_VERSION, confirmSheet } from '../ui.js';
import * as data from '../data.js';
import { signOutUser } from '../firebase.js';
import { hideCpf } from '../rules.js';

export function settingsScreen({ root }) {
  const me = data.profile() || {};
  root.innerHTML = `<div class="screen">
    <header class="hdr-main"><h1>Settings</h1></header>
    <main class="content">
      <section class="card card-pad">
        <span class="card-title">${esc(me.name)}</span>
        <span class="muted">CPF ${esc(hideCpf(me.cpf))}</span>
      </section>
      <button type="button" class="btn btn-secondary" data-out>Sign out</button>
      <p class="muted center">Version ${APP_VERSION}</p>
    </main>
    ${bottomBar('settings')}
  </div>`;
  root.querySelector('[data-out]').addEventListener('click', async () => {
    if (await confirmSheet({ title: 'Sign out?', text: 'You will need your Google account to come back.', ok: 'Sign out' })) signOutUser();
  });
  return {};
}
