/**
 * First access of an allowed account: the teacher's name and CPF. The CPF is claimed for this account (once): if the
 * person is already registered (e.g. as a student), the existing record is linked.
 */
import { esc } from '../ui.js';
import { run } from '../actions.js';
import { attempt } from '../app.js';
import { field } from './common.js';

export function onboardingScreen(root, { email, onDone, onSignOut }) {
  root.innerHTML = `<div class="screen screen-center">
    <h1 class="center-title">Welcome</h1>
    <p class="center-text">Signed in as ${esc(email)}. Tell us who you are to start.</p>
    ${field('Full name', '<input id="ob-name" class="input upper" autocomplete="name" data-req>', { id: 'ob-name' })}
    ${field('CPF', '<input id="ob-cpf" class="input" type="text" inputmode="none" data-keypad="cpf" placeholder="000.000.000-00" data-req>', { id: 'ob-cpf', hint: 'Your CPF links you to your graduation history. It is never shown whole.' })}
    <button type="button" class="btn btn-primary" data-save>Continue</button>
    <button type="button" class="btn btn-text" data-out>Sign out</button>
  </div>`;
  root.querySelector('[data-out]').addEventListener('click', onSignOut);
  root.querySelector('[data-save]').addEventListener('click', async () => {
    const name = root.querySelector('#ob-name').value;
    const cpf = root.querySelector('#ob-cpf').value;
    if (await attempt(() => run('createProfile', { name, cpf }))) onDone();
  });
  document.title = 'Welcome · Mamba BJJ';
}
