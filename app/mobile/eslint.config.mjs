import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  // The mobile client only targets Android, so the .web files of the template are ignored
  globalIgnores(['dist', '.expo', 'android', 'ios', 'scripts', '**/*.web.{ts,tsx}']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      globals: { ...globals.browser, __DEV__: 'readonly' },
    },
    rules: {
      // React Native loads images and fonts with require()
      '@typescript-eslint/no-require-imports': ['error', { allow: ['\\.(png|jpg|jpeg|webp|gif|ttf)$'] }],
    },
  },
])