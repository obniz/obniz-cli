import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import open from "open";
import { CliError, ExitCode } from "../../errors.js";
import { contact } from "./request.js";
import { ObnizIOURL } from "./url.js";

const WebAppId = process.env.APP_ID || `wa_MjI`;
const WebAppToken =
  process.env.APP_TOKEN ||
  `apptoken_X9jp0G6pbmG_XzC5yIKg9_oo7jMIUA3I2IPG58viAsAVyfHmJWmJYgaxnGzcg1kf`;

const TIMEOUT = 3 * 60 * 1000;

/**
 * Lets the user approve this program in the browser. obniz Cloud then sends the browser back to a
 * small web server on this machine with a code, which is exchanged for a token.
 */
export const Login = async (
  showAddress: (url: string) => void,
  app?: { id: string; token: string },
  { browser = true } = {},
): Promise<string> => {
  const { promise: token, resolve, reject } = Promise.withResolvers<string>();
  // Only the page that is opened here knows this value, so a request without it is not for us.
  const state = randomBytes(16).toString("hex");

  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(
      request.url ?? "/",
      "http://localhost",
    );
    const answer = (status: number, text: string, then?: () => void) => {
      response.writeHead(status, {
        "content-type": "text/plain; charset=utf-8",
        connection: "close",
      });
      response.end(text, then);
    };
    if (pathname !== "/code") {
      return answer(404, "Not found.");
    }
    if (searchParams.get("state") !== state) {
      return answer(400, "This page is not from the sign-in in progress.");
    }
    getToken(searchParams.get("code") ?? "", app?.token || WebAppToken).then(
      (token) =>
        answer(
          200,
          "Signed in. Close this page and go back to your terminal.",
          () => resolve(token),
        ),
      (error) =>
        answer(500, "Sign-in failed. See your terminal.", () => reject(error)),
    );
  });
  server.on("error", reject);
  // Reachable from this machine only.
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    const url = new URL("/login/oauth/authorize", ObnizIOURL);
    url.searchParams.set("webapp_id", app?.id || WebAppId);
    url.searchParams.set(
      "redirect_uri",
      `http://localhost:${port}/code?state=${state}`,
    );
    showAddress(url.href);
    if (browser) {
      // The address is on the screen, so the user can go on without this.
      open(url.href).catch(() => {});
    }
  });
  const timer = setTimeout(
    () => reject(new CliError("The sign-in was not approved in time.")),
    TIMEOUT,
  );

  try {
    return await token;
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  }
};

async function getToken(code: string, appToken: string): Promise<string> {
  const url = new URL("/login/oauth/token", ObnizIOURL);
  url.searchParams.set("code", code);
  const response = await contact(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${appToken}`,
      "content-type": "application/json",
    },
  });
  const answer = await response
    .json()
    .then((json) => json as { token?: string })
    .catch(() => null);
  if (!response.ok || !answer?.token) {
    throw new CliError(
      `obniz Cloud refused the sign-in (HTTP ${response.status}).`,
      ExitCode.Auth,
    );
  }
  return answer.token;
}
