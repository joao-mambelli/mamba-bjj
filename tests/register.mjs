/** In the tests, swaps the browser Firebase bundle (js/vendor/firebase.js) for the SDK installed in Node. */
import { register } from 'node:module';

register('./loader.mjs', import.meta.url);
