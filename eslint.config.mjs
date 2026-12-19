import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextCoreWebVitals,
  {
    rules: {
      // These effects intentionally synchronize fetch/browser state after hydration.
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores(["coverage/**", "archive/**", ".agents/**", ".amp/**", ".claude/**"]),
]);
