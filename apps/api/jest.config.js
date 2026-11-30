/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  roots: ['<rootDir>/src'],
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': 'ts-jest',
    // The Vercel AI SDK (`ai`, `@ai-sdk/*`) and its deps `@workflow/serde` + `eventsource-parser` ship ESM only; Jest's CJS runtime can't
    // load them, so ts-jest transpiles just those files to CJS. In production Node loads them via
    // require(esm), unflagged only from Node 22.12 — hence "engines": { "node": ">=22.12" }.
    '^.+\\.js$': ['ts-jest', { tsconfig: { allowJs: true }, isolatedModules: true }],
  },
  transformIgnorePatterns: ['/node_modules/(?!(\\.pnpm/)?(ai|@ai-sdk|@workflow|eventsource-parser)[@/+])'],
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/web-globals.js'],
  // pnpm symlinks + @prisma/client's conditional exports confuse jest-resolve; pin it explicitly.
  moduleNameMapper: {
    '^@prisma/client$': require.resolve('@prisma/client'),
    // @ai-sdk/provider-utils imports this ESM file by its exact name; point Jest at zod's CJS twin.
    '^zod/v4/locales/en\\.js$': require.resolve('zod/v4/locales/en.cjs'),
  },
};
