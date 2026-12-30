// Writes each document as a plain string that carries the types of its result and variables, so
// that the published package needs no GraphQL library.

import { Kind, print } from "graphql";

const typeDefinition = `
export type Document<Result, Variables> = string & {
  __types?: { result: Result; variables: Variables };
};`;

const upperFirst = (name) => name[0].toUpperCase() + name.slice(1);

export const plugin = (_schema, files) => {
  const definitions = files.flatMap(({ document }) => document.definitions);
  const ofKind = (kind) => definitions.filter((d) => d.kind === kind);

  const fragments = ofKind(Kind.FRAGMENT_DEFINITION);
  const fragmentConstants = fragments.map(
    (fragment) => `
const ${fragment.name.value} = /* GraphQL */ \`${print(fragment)}\`;`,
  );

  const constants = ofKind(Kind.OPERATION_DEFINITION).map((operation) => {
    const name = upperFirst(operation.name.value);
    const types = name + upperFirst(operation.operation);
    const text = print(operation);
    // A fragment that uses another one would need more than this.
    const used = fragments
      .filter((fragment) => text.includes(`...${fragment.name.value}`))
      .map((fragment) => `\n\${${fragment.name.value}}`);
    return `
export const ${name}Document: Document<
  ${types},
  ${types}Variables
> = /* GraphQL */ \`${text}${used.join("")}\`;`;
  });
  return [typeDefinition, ...fragmentConstants, ...constants].join("\n");
};
