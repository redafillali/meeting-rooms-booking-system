const types = [
  'feat',
  'fix',
  'docs',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'security',
  'deps',
];
const scopes = [
  'auth',
  'users',
  'rooms',
  'bookings',
  'notifications',
  'ui',
  'db',
  'i18n',
  'docker',
  'ci',
  'docs',
  'config',
  'deps',
  'deps-dev',
];

const config = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [2, 'always', types],
    'scope-enum': [2, 'always', scopes],
    'header-max-length': [2, 'always', 72],
    'signed-off-by': [2, 'always', 'Signed-off-by:'],
  },
};

export default config;
