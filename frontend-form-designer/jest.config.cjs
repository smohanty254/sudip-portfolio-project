module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/**/*.test.ts'],
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { compiler: require.resolve('typescript', { paths: [require('path').resolve(__dirname, '..')] }), useESM: true, tsconfig: { module: 'ESNext', moduleResolution: 'Node', target: 'ES2022', jsx: 'react-jsx', esModuleInterop: true, strict: true, skipLibCheck: true } }] },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/main.tsx'],
  coverageThreshold: { global: { branches: 80, functions: 80, lines: 80, statements: 80 } },
}
