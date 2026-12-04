import { existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve('.');
const playHtml = resolve(root, 'play.html');
const sourceCs = resolve(root, 'scripts/launcher.cs');
const outExe = resolve(root, 'BenSuongSurvival.exe');

if (!existsSync(playHtml)) {
  throw new Error('play.html not found — run `node build.mjs` first.');
}

const cscCandidates = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
];
const csc = cscCandidates.find(p => existsSync(p));
if (!csc) {
  throw new Error('Could not locate .NET Framework csc.exe compiler.');
}

execFileSync(
  csc,
  [
    '/nologo',
    '/optimize+',
    '/platform:anycpu',
    '/target:winexe',
    `/out:${outExe}`,
    `/resource:${playHtml},play.html`,
    '/r:System.Windows.Forms.dll',
    sourceCs,
  ],
  { stdio: 'inherit' }
);

const sizeMb = (statSync(outExe).size / (1024 * 1024)).toFixed(2);
console.log(`Built ${outExe} (${sizeMb} MB)`);
