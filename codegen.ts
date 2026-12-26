import type { CodegenConfig } from "@graphql-codegen/cli";

// Run "npm run codegen" after changing a file in graphql/.
const config: CodegenConfig = {
  schema: "https://api.obniz.com/v1/graphql",
  documents: "graphql/**/*.graphql",
  generates: {
    "src/libs/generated/client.ts": {
      plugins: ["typescript-operations", "./graphql/documents-plugin.js"],
    },
  },
};

export default config;
