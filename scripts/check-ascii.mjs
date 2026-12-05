// Language policy (plan section 10): no non-ASCII letters outside the allow-list.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const allow = [
  /^\.gitignore$/,
  /^messages\//,
  /^tests\/fixtures\/i18n\//,
  /pnpm-lock\.yaml$/,
  /\.ico$/,
];
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f && !allow.some((r) => r.test(f)));

let bad = 0;
for (const f of files) {
  let text;
  try {
    text = readFileSync(f, 'utf8');
  } catch {
    continue;
  }
  text.split('\n').forEach((line, i) => {
    if (/[^\x00-\x7F]/.test(line)) {
      console.error(`${f}:${i + 1}: non-ASCII character`);
      bad++;
    }
  });
}
process.exit(bad ? 1 : 0);
