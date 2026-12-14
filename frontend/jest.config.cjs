module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  moduleNameMapper: { '^form_designer/mount$': '<rootDir>/test/remote-fixture.ts' },
  transform: { '^.+\\.tsx?$': ['ts-jest', { compiler: require.resolve('typescript', { paths: [require('path').resolve(__dirname, '..')] }), useESM: true, tsconfig: '<rootDir>/tsconfig.jest.json' }] },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/main.tsx'],
  coverageThreshold: { global: { branches: 80, functions: 80, lines: 80, statements: 80 } },
}
