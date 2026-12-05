// Fails when messages/en.json and messages/fr.json do not have identical keys.
import { readFileSync } from 'node:fs';

const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? flat(v, `${p}${k}.`) : [`${p}${k}`],
  );
const keys = (f) => new Set(flat(JSON.parse(readFileSync(`messages/${f}.json`, 'utf8'))));
const [en, fr] = [keys('en'), keys('fr')];
const missing = [
  ...[...en].filter((k) => !fr.has(k)).map((k) => `missing in fr: ${k}`),
  ...[...fr].filter((k) => !en.has(k)).map((k) => `missing in en: ${k}`),
];
missing.forEach((m) => console.error(m));
process.exit(missing.length ? 1 : 0);
