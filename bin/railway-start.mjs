#!/usr/bin/env node
// Railway entry point for the Trac Testnet Challenge wallet service.
// Safety: never generate a new wallet. The existing Challenge wallet must
// be restored from a secure backup before the Challenge is started.
// Restore options (set as Railway service variables, never commit them):
//   CHALLENGE_WALLET_KEYPAIR_B64 - base64 of the existing keypair.json file
//   CHALLENGE_WALLET_PASSWORD    - only if that keypair file is encrypted
// Data (including node/keypair.json) lives on the Railway volume at /data.
import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const data = process.env.CHALLENGE_DATA || '/data';
const budget = process.env.CHALLENGE_TNK_BUDGET || '0.32';
const keypairPath = path.join(data, 'node', 'keypair.json');

async function exists(file) {
  try { await access(file); return true; } catch { return false; }
}

if (!(await exists(keypairPath)) && process.env.CHALLENGE_WALLET_KEYPAIR_B64) {
  await mkdir(path.dirname(keypairPath), { recursive: true });
  const contents = Buffer.from(process.env.CHALLENGE_WALLET_KEYPAIR_B64, 'base64');
  JSON.parse(contents.toString('utf8'));
  await writeFile(keypairPath, contents, { mode: 0o600 });
  console.log('Restored existing Challenge wallet keypair from secure variable.');
}
delete process.env.CHALLENGE_WALLET_KEYPAIR_B64;

if (!(await exists(keypairPath))) {
  console.error('WAITING_FOR_EXISTING_WALLET: no keypair at ' + keypairPath + '.');
  console.error('Restore the existing Challenge wallet from secure backup by setting the CHALLENGE_WALLET_KEYPAIR_B64 Railway variable (base64 of keypair.json), then redeploy. A new wallet will NOT be generated.');
  setInterval(() => console.error('WAITING_FOR_EXISTING_WALLET: still waiting for wallet restore.'), 60000);
  await new Promise(() => {});
}

const challengeBin = path.join(path.dirname(fileURLToPath(import.meta.url)), 'challenge.mjs');
console.log('Starting Trac Challenge wallet service on testnet with TNK budget cap ' + budget + ' and data ' + data + '.');
const child = spawn(process.execPath, [challengeBin, 'start', '--foreground', '--network', 'testnet', '--data', data, '--tnk-budget', budget], { stdio: 'inherit', env: process.env });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
