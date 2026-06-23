import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import storybook from "eslint-plugin-storybook";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...storybook.configs["flat/recommended"],
  {
    rules: {
      // Regras de hooks tratadas como erro — projeto está em zero ocorrências
      // após refactor em 2026-05-21. Casos legítimos de sync com sistema
      // externo usam `eslint-disable-next-line` com justificativa.
      "react-hooks/set-state-in-effect": "error",
      "react-hooks/exhaustive-deps": "error",
      // Regras novas do react-hooks v6 com muito falso-positivo em código
      // legitimamente complexo (hooks genéricos, state machines). Reabrir
      // caso a caso quando for tocar nos arquivos.
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/globals": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "node_modules/**",
  ]),
]);

export default eslintConfig;
