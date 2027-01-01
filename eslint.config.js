// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');
const reactCompiler = require('eslint-plugin-react-compiler');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    plugins: {
      'react-compiler': reactCompiler,
    },
    rules: {
      'react-compiler/react-compiler': 'error',
      // Enabled by eslint-config-expo 57 (eslint-plugin-react-hooks v7.1.1),
      // flagged pre-existing intentional patterns on upgrade:
      // - set-state-in-effect: deferred one-shot init and async data loading
      //   in effects used across the app
      // - immutability: false positives on Reanimated shared value writes
      //   (AnimatedList.tsx) - .value assignment is the only API
      // Re-enable after migrating those patterns (e.g. to a caching data layer).
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/immutability': 'off',
    },
  },
  {
    // Runs inside Jest but sits outside the test-file patterns that get its globals.
    files: ['jest.setup.js'],
    languageOptions: {
      globals: { jest: 'readonly' },
    },
  },
  {
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*'],
  },
]);
