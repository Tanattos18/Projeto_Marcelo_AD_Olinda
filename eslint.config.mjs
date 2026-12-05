import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/.next/**', '**/node_modules/**', 'apps/mobile/**', '**/*.config.*', '**/next-env.d.ts'] },
  ...tseslint.configs.recommended,
  prettier,
);
