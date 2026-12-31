import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "src/libs/generated"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // Would need a list of everything that Node.js provides. TypeScript has one.
    rules: { "no-undef": "off" },
  },
  {
    // The settings page of old obnizOS versions, which cannot be tried here any more.
    files: ["src/libs/os/wifi/index.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    files: ["src/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
    },
  },
);
