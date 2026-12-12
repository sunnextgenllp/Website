// Create or change a back-office login. The password is typed in (hidden) and stored
// only as a scrypt hash in the database - never in code or files.
//   npm run set-admin -- you@example.com
// Non-interactive (e.g. on a host): ADMIN_PASSWORD=... npm run set-admin -- you@example.com
'use strict';
const path = require('node:path');
const readline = require('node:readline');
const { open } = require('./db.js');

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('Usage: npm run set-admin -- you@example.com'); process.exit(1); }

function ask(q) {
  return new Promise(ok => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) process.stdout.write(s); };   // hide what is typed
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); ok(a); });
  });
}

(async () => {
  const pw = process.env.ADMIN_PASSWORD || await ask('New password for ' + email + ': ');
  if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) { console.error('Use at least 10 characters with letters and numbers.'); process.exit(1); }
  const repo = open({ file: process.env.DB_FILE || path.join(__dirname, '..', 'data', 'store.db'), secret: 'x' });
  repo.admins.setPassword(email, pw);
  console.log('Saved. ' + email + ' can now log in at /admin.html (other sessions for it were signed out).');
})();
