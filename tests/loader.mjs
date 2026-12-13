/** Module resolution hook: js/vendor/firebase.js → tests/firebase-node.mjs (see register.mjs). */
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  if (r.url.endsWith('/js/vendor/firebase.js')) return { ...r, url: new URL('./firebase-node.mjs', import.meta.url).href };
  return r;
}
