import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  fakeCloud,
  readStorage,
  runCli,
  startCli,
  storageFile,
  temporaryDir,
} from "./support/cli.js";
import { TOKEN } from "./support/fake_cloud.mjs";

async function startSignIn() {
  const cloud = await fakeCloud();
  const home = temporaryDir();
  const cli = startCli(["signin", "--no-browser"], { cloud, home });
  const address = new URL(await cli.waitFor(/http\S+authorize\S+(?=\s)/));
  const redirect = new URL(address.searchParams.get("redirect_uri") ?? "");
  // What the browser does after the user has approved.
  const comeBack = (values: Record<string, string>) => {
    const url = new URL(redirect);
    for (const [k, v] of Object.entries(values)) url.searchParams.set(k, v);
    url.hostname = "127.0.0.1";
    return fetch(url);
  };
  return { cloud, home, cli, address, redirect, comeBack };
}

describe.concurrent("signin", () => {
  test("keeps the sign-in for the next commands", async () => {
    const { cloud, home, cli, address, comeBack } = await startSignIn();
    expect(address.origin).toBe(cloud.url);
    expect((await comeBack({ code: "good-code" })).status).toBe(200);

    const { code, stderr } = await cli.finished;
    expect(code).toBe(0);
    expect(stderr).toContain(`Signed in as "t@example.com"`);
    expect(readStorage(home)).toEqual({ token: TOKEN });
    if (process.platform !== "win32") {
      const mode = (file: string) => fs.statSync(file).mode & 0o777;
      expect(mode(storageFile(home))).toBe(0o600);
      expect(mode(path.dirname(storageFile(home)))).toBe(0o700);
    }

    const next = await runCli(["user:info"], { cloud, home });
    expect(next.code).toBe(0);
    expect(cloud.requests.at(-1)?.token).toBe(TOKEN);
  });

  test("ignores a page that is not from this sign-in", async () => {
    const { cloud, cli, redirect, comeBack } = await startSignIn();
    const state = redirect.searchParams.get("state");
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    const wrong = await comeBack({ code: "good-code", state: "0".repeat(32) });
    expect(wrong.status).toBe(400);
    expect(cloud.fields()).toEqual([]);

    // The real one still works.
    expect((await comeBack({ code: "good-code" })).status).toBe(200);
    expect((await cli.finished).code).toBe(0);
  });

  test("ends with 3 if obniz Cloud refuses the code", async () => {
    const { home, cli, comeBack } = await startSignIn();
    expect((await comeBack({ code: "bad-code" })).status).toBe(500);
    const { code, stderr } = await cli.finished;
    expect(stderr).toContain("refused the sign-in");
    expect(code).toBe(3);
    expect(fs.existsSync(storageFile(home))).toBe(false);
  });
});
