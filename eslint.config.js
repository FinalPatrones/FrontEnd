// @ts-check
// Linter 1 del frontend (además de Prettier y del chequeo de tipos de `ng build`):
// reglas de TypeScript y de Angular para componentes y plantillas.
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = tseslint.config(
  { ignores: ['dist/**', '.angular/**', 'coverage/**', 'node_modules/**'] },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'aud', style: 'camelCase' },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'aud', style: 'kebab-case' },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      // Controles propios de compartido/formulario: un <label> que los envuelve nombra a su
      // botón o campo interno (CMP-23, CMP-26, CMP-27, CMP-28).
      '@angular-eslint/template/label-has-associated-control': [
        'error',
        {
          controlComponents: [
            'aud-selector',
            'aud-selector-accion',
            'aud-fecha',
            'aud-hora',
            'aud-fecha-hora',
          ],
        },
      ],
    },
  },
);
