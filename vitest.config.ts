import { defineConfig } from 'vitest/config';
import { availableParallelism, totalmem } from 'node:os';

const chromeTests = [
  'src/core/gig-card-layout.test.ts',
  'src/core/winterlight-ui-layout.test.ts',
  'src/world/viewer/chrome-profile.test.ts',
  // Include this CI smoke test automatically if it lands on main.
  'src/core/browser-smoke.test.ts',
];

export default defineConfig({
  test: {
    environment: 'node',
    // Each parallel island suite loads Rapier, Three and a production terrain fixture.
    maxWorkers: Math.max(1, Math.min(availableParallelism(), Math.floor(totalmem() / (4 * 1024 ** 3)))),
    testTimeout: 20000,
    projects: [
      {
        test: {
          name: 'unit',
          // Setting up an island can take over ten seconds on a busy runner.
          hookTimeout: 60000,
          include: ['src/**/*.test.ts'],
          exclude: chromeTests,
        },
      },
      {
        test: {
          name: 'chrome',
          css: { include: [/(?:island-menus|field-guide)\.css(?:\?|$)/] },
          include: chromeTests,
          pool: 'forks',
          fileParallelism: false,
          maxWorkers: 1,
          testTimeout: 420000,
          hookTimeout: 60000,
        },
      },
    ],
  },
});
