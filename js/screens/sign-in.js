/** Sign-in screen (Google account). wrongAccount: the signed account is not on the allowlist. */
import { esc, icon } from '../ui.js';

export function signInScreen(root, { wrongAccount = '', message = '', onSignIn }) {
  root.innerHTML = `<div class="screen screen-center screen-sign-in">
    <span class="badge-key" aria-hidden="true">${icon.key()}</span>
    <h1 class="center-title">Mamba BJJ</h1>
    ${wrongAccount
    ? `<p class="center-text">The account <strong>${esc(wrongAccount)}</strong> is not allowed to use the app yet.</p>
       <button type="button" class="btn btn-primary" data-switch>Use another Google account</button>`
    : `<p class="center-text">Students, gyms and graduations in one place.</p>
       <button type="button" class="btn btn-primary" data-in>Sign in with Google</button>`}
    ${message ? `<p class="center-text error-text" role="alert">${esc(message)}</p>` : ''}
  </div>`;
  const b = root.querySelector('[data-in], [data-switch]');
  b.addEventListener('click', () => onSignIn(!!wrongAccount));
  document.title = 'Mamba BJJ';
}
