/* Hilfen für Browser-Tests (Playwright mit dem installierten Chrome) */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
export const chromium = pw.chromium;
export async function browserStarten() {
  return chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
}
// Uhr im Browser vorstellen: Jeder Aufruf von Date.now() springt 10 s weiter – so greift die Lese-Mindestzeit nicht.
export const SCHNELLE_UHR = 'let __t = Date.now(); Date.now = () => (__t += 10000);';
