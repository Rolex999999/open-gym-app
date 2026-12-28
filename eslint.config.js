const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: __dirname } },
    // Work that is not waited for can fail unseen, or be used before it is done.
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  { ignores: ['dist/*', 'android/*', '.superpowers/*'] },
]);
