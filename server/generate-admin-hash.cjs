'use strict';

const crypto = require('node:crypto');
const readline = require('node:readline/promises');
const { Writable } = require('node:stream');
const { stdin, stdout, stderr } = require('node:process');

async function main() {
  if (process.argv.length > 2) {
    throw new Error('Run this command without arguments and enter the password at the hidden prompt.');
  }
  const hidden = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const prompt = readline.createInterface({ input: stdin, output: hidden, terminal: Boolean(stdin.isTTY) });
  let password;
  try {
    if (stdin.isTTY) stderr.write('Admin password (input hidden): ');
    password = await prompt.question('');
  } finally {
    prompt.close();
    if (stdin.isTTY) stderr.write('\n');
  }
  if (password.length < 12 || password.length > 1024) {
    throw new Error('Use a password between 12 and 1024 characters.');
  }
  const salt = crypto.randomBytes(24).toString('hex');
  stdout.write(salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex') + '\n');
}

main().catch(error => {
  stderr.write(error.message + '\n');
  process.exitCode = 1;
});
