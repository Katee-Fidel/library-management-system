import process from 'node:process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Newer Node has its own localStorage global, which is unset by default and hides the one
// jsdom provides to the tests. Older Node does not know the flag, so it is only passed
// where it is recognised.
const execArgv = process.allowedNodeEnvironmentFlags.has('--no-experimental-webstorage')
  ? ['--no-experimental-webstorage']
  : [];

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', execArgv },
});
