import ts from 'typescript-eslint'
export default [
  { ignores: ['dist/**', 'compiled/**', '.local/**', 'test-results/**'] },
  ...ts.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
]
