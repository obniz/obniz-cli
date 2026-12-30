import fs from "node:fs";
import { text } from "node:stream/consumers";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { ask, throwErrorOf } from "../../libs/obnizio/request.js";
import { findToken } from "../../libs/obnizio/sdk.js";
import { defineCommand, option, printJson } from "../define.js";
import { tokenOption } from "../options.js";

const requestOptions = {
  document: option(
    {
      flags: "<document>",
      help: "the GraphQL text, @file to read it from a file, or - to read it from stdin",
    },
    z.string(),
  ),
  variables: option(
    {
      flags: "--variables <json>",
      help: "the variables as a JSON object, or @file",
    },
    z.string().default("{}"),
  ),
  json: option(
    { flags: "--json", help: "the answer is always JSON", hidden: true },
    z.unknown().optional(),
  ),
  ...tokenOption,
};

const DESCRIPTION =
  "Prints the answer as JSON, with everything that you ask for: be careful with fields such as access_token and devicekey.\nOpen https://api.obniz.com/v1/graphql in a browser to see what the API can do.";

export const ApiQueryCommand = defineCommand({
  name: "api query",
  summary: "Send a GraphQL query, which only reads",
  description: `Sends a GraphQL query to the API of obniz Cloud. ${DESCRIPTION}`,
  group: "Everything else on obniz Cloud:",
  options: requestOptions,
  async run(args) {
    const document = await read(args.document);
    // Someone who allows only this command must be able to rely on it.
    if (/\bmutation\b/.test(document)) {
      throw new CliError(
        "This has the word mutation in it. Use 'obniz api mutate' for everything that changes something.",
        ExitCode.Usage,
      );
    }
    await send(document, args);
  },
});

export const ApiMutateCommand = defineCommand({
  name: "api mutate",
  summary: "Send a GraphQL mutation, which changes something",
  description: `Sends a GraphQL mutation to the API of obniz Cloud. It does not ask before it changes something. ${DESCRIPTION}`,
  group: "Everything else on obniz Cloud:",
  options: requestOptions,
  run: async (args) => send(await read(args.document), args),
});

async function send(
  document: string,
  args: { variables: string; token?: string },
) {
  let variables: unknown;
  try {
    variables = JSON.parse(await read(args.variables));
  } catch (cause) {
    if (cause instanceof CliError) throw cause;
    throw new CliError(
      `--variables: is not valid JSON: ${(cause as Error).message}`,
      ExitCode.Usage,
      { cause },
    );
  }
  // Some of the API works without a sign-in.
  const answer = await ask(document, variables, findToken(args.token));
  printJson(answer);
  throwErrorOf(answer);
}

async function read(given: string): Promise<string> {
  if (given === "-") return await text(process.stdin);
  if (!given.startsWith("@")) return given;
  const file = given.slice(1);
  try {
    return fs.readFileSync(file, "utf8");
  } catch (cause) {
    throw new CliError(
      `${file} cannot be read: ${(cause as Error).message}`,
      ExitCode.Usage,
      { cause },
    );
  }
}
