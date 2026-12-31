// Writes each document as a plain string that carries the types of its result and variables, so
// that the published package needs no GraphQL library.

import { print } from "graphql";

const typeDefinition = `
export type Document<Result, Variables> = string & {
  __types?: { result: Result; variables: Variables };
};`;

const upperFirst = (name) => name[0].toUpperCase() + name.slice(1);

export const plugin = (_schema, files) => {
  const operations = files.flatMap(({ document }) => document.definitions);
  const constants = operations.map((operation) => {
    const name = upperFirst(operation.name.value);
    const types = name + upperFirst(operation.operation);
    return `
export const ${name}Document: Document<
  ${types},
  ${types}Variables
> = /* GraphQL */ \`${print(operation)}\`;`;
  });
  return [typeDefinition, ...constants].join("\n");
};
