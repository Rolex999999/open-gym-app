// Fails when something private is about to be shared:  node scripts/check-public.mjs [folder]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2] ?? '.';
const git = (...args) => execFileSync('git', args, { cwd: folder, encoding: 'utf8', maxBuffer: 1e8 });

const FORBIDDEN_FILES = /\.(jks|keystore|p12|pem|apk|aab|db|sqlite)$|(^|\/)(\.env(?!\.example)|\.claude|\.superpowers|\.expo|docs\/superpowers|credentials\.json|google-services\.json)/i;
/** License texts name their authors, and the lock file only lists libraries. */
const NAMES_OTHERS = /^(src\/licenses\/licenses\.json|scripts\/licenses\/.*|package-lock\.json)$/;
const PRIVATE = [
  ['an email address', /[\w.+-]+@(?!users\.noreply\.github\.com|noreply\.)[a-z\d-]+(\.[a-z\d-]+)*\.(com|org|net|in|io|dev|co|me|app|edu|info)\b/i, NAMES_OTHERS],
  ['a home folder', /[a-z]:[\\/]+users[\\/]+\w|\/(home|Users)\/[a-z]\w+\//i],
  ['an AI key', /\bsk-(ant-|or-|proj-)?[\w-]{24,}|\bAIza[\w-]{30,}/],
  ['another secret', /\bgh[pousr]_\w{30,}|\bgithub_pat_\w{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const BINARY = /\.(png|jpe?g|ttf|webp|ico)$/i;

const problems = [];
const files = git('ls-files', '-z').split('\0').filter(Boolean);
for (const file of files) {
  if (FORBIDDEN_FILES.test(file)) problems.push(`${file}: this kind of file must stay private`);
  if (BINARY.test(file)) {
    // Phones and editors can write places, names and dates into pictures.
    const text = readFileSync(join(folder, file), 'latin1');
    if (/Exif\0|eXIf|GPSLatitude/.test(text)) problems.push(`${file}: has hidden picture details`);
    continue;
  }
  readFileSync(join(folder, file), 'utf8').split('\n').forEach((line, index) => {
    for (const [what, pattern, except] of PRIVATE) {
      // Never prints what it found, because this output may be shared too.
      if (pattern.test(line) && !except?.test(file)) problems.push(`${file}:${index + 1}: ${what}`);
    }
  });
}
for (const email of new Set(git('log', '--format=%ae%n%ce').trim().split('\n'))) {
  if (!/@users\.noreply\.github\.com$|^noreply@/.test(email)) problems.push('A commit has a real email address');
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${files.length} files and ${git('rev-list', '--count', 'HEAD').trim()} commits: nothing private found`);
