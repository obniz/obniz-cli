import { CliError, ExitCode } from "../../errors.js";
import type { Document } from "../generated/client.js";
import { version } from "../version.js";
import { GraphQLURL, ObnizIOURL } from "./url.js";

const TIMEOUT = 30 * 1000;

interface Answer<Result> {
  data?: Result | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/** obniz Cloud has answered, and refused the request. */
export class ApiError extends CliError {}

/** Sends one query or mutation to the API of obniz Cloud. */
export async function request<Result, Variables>(
  document: Document<Result, Variables>,
  variables: Variables,
  token?: string | null,
): Promise<Result> {
  const answer = await ask<Result>(document, variables, token);
  throwErrorOf(answer);
  return answer.data as Result;
}

/** The same, but leaves it to the caller to look for errors in the answer. */
export async function ask<Result>(
  query: string,
  variables: unknown,
  token?: string | null,
): Promise<Answer<Result>> {
  const response = await contact(GraphQLURL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT),
  });

  const answer = await response
    .json()
    .then((json) => json as Answer<Result>)
    .catch(() => null);
  if (!answer?.errors?.length && !(response.ok && answer?.data)) {
    throw new CliError(
      `obniz Cloud gave no usable answer (HTTP ${response.status}).`,
    );
  }
  return answer;
}

export function throwErrorOf({ errors }: Answer<unknown>): void {
  const error = errors?.[0];
  if (!error) return;
  const code = error.extensions?.code ?? "";
  throw new ApiError(
    `obniz Cloud answered: ${error.message}${hintFor(code)}`,
    exitCodeFor(code),
  );
}

/** fetch() with an error message that says what could not be reached. */
export async function contact(
  url: string | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = {
    "user-agent": `obniz-cli/${version}`,
    ...(init.headers as Record<string, string>),
  };
  try {
    return await fetch(url, { ...init, headers });
  } catch (error) {
    const { name, message, cause } = error as Error;
    const reason =
      name === "TimeoutError"
        ? "no answer in time"
        : cause instanceof Error
          ? cause.message || (cause as NodeJS.ErrnoException).code
          : message;
    throw new CliError(
      `Cannot reach ${new URL(url).host}: ${reason}`,
      ExitCode.Failure,
      { cause: error },
    );
  }
}

const SIGN_IN =
  "Run 'obniz auth login' again, or check the API key and its permissions.";

/** The errors of obniz Cloud that mean more than "something went wrong". */
const known: Record<string, { exitCode?: ExitCode; hint?: string }> = {
  BAD_TOKEN_TYPE: { exitCode: ExitCode.Auth, hint: SIGN_IN },
  UNAUTHORIZED: { exitCode: ExitCode.Auth, hint: SIGN_IN },
  PERMISSION_DENIED: { exitCode: ExitCode.Auth, hint: SIGN_IN },
  OAUTH_UNAUTHORIZED: {
    exitCode: ExitCode.Auth,
    hint: `This app wants your approval first. Install it once in the browser: ${ObnizIOURL}`,
  },
  OBNIZ_UNREGISTERED: {
    exitCode: ExitCode.NotFound,
    hint: "The device is not one of your devices.",
  },
  OBNIZ_OFFLINE: { exitCode: ExitCode.Offline },
  OBNIZ_INVALID_METADATA: {
    hint: "A device has at most 5 items, each with at most 256 characters.",
  },
};

const exitCodeFor = (code: string) =>
  known[code]?.exitCode ??
  (code.endsWith("NOT_FOUND") ? ExitCode.NotFound : ExitCode.Failure);

const hintFor = (code: string) => {
  const hint = known[code]?.hint;
  return hint ? `\n${hint}` : "";
};
