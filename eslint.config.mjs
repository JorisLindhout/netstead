import tseslint from 'typescript-eslint';
// The engine rounds these differently on arm64 and x64, which breaks simulation parity.
const engineMath = [
  ...['pow', 'exp', 'expm1', 'log', 'log2', 'log10', 'log1p', 'cbrt'],
  ...['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2'],
  ...['sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'],
];
const portable = 'Results differ between CPU architectures. Use or extend sim/numeric.';
export default [
  { ignores: ['dist/**', 'node_modules/**', 'reports/**', 'public/**'] },
  {
    files: ['**/*.ts', 'scripts/**/*.mjs'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      'no-debugger': 'error',
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'no-fallthrough': 'error',
      'no-duplicate-case': 'error',
      'no-constant-condition': 'error',
      'no-unsafe-finally': 'error',
      'no-self-assign': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/sim/**/*.ts', 'src/config/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'performance',
        'Date',
        'requestAnimationFrame',
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use seeded random numbers.' },
        ...engineMath.map((property) => ({ object: 'Math', property, message: portable })),
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "BinaryExpression[operator='**']", message: portable },
        { selector: "AssignmentExpression[operator='**=']", message: portable },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'three',
            'three/*',
            '**/ui/*',
            '**/content/**',
            '**/app/**',
            '**/render/*',
            '**/main',
            '**/controls',
            '**/persistence',
            '**/session',
          ],
        },
      ],
    },
  },
];
