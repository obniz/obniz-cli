import { CliError, ExitCode } from "../../errors.js";
import type { Document } from "../generated/client.js";
import { version } from "../version.js";
import { GraphQLURL } from "./url.js";

const TIMEOUT = 30 * 1000;

interface Answer<Result> {
  data?: Result;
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
  const response = await contact(GraphQLURL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query: document, variables }),
    signal: AbortSignal.timeout(TIMEOUT),
  });

  const answer = await response
    .json()
    .then((json) => json as Answer<Result>)
    .catch(() => null);
  const error = answer?.errors?.[0];
  if (error) {
    const code = error.extensions?.code ?? "";
    throw new ApiError(
      `obniz Cloud answered: ${error.message}${hintFor(code)}`,
      exitCodeFor(code),
    );
  }
  if (!response.ok || !answer?.data) {
    throw new CliError(
      `obniz Cloud gave no usable answer (HTTP ${response.status}).`,
    );
  }
  return answer.data;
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

function exitCodeFor(code: string): ExitCode {
  if (isAuth(code)) return ExitCode.Auth;
  return code.endsWith("NOT_FOUND") ? ExitCode.NotFound : ExitCode.Failure;
}

function hintFor(code: string): string {
  return isAuth(code)
    ? "\nRun 'obniz-cli signin' again, or check the API key and its permissions."
    : "";
}

const isAuth = (code: string) =>
  ["BAD_TOKEN_TYPE", "UNAUTHORIZED", "PERMISSION_DENIED"].includes(code);
