import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll } from "vitest";
import { startFakeCloud } from "./fake_cloud.mjs";
import { startOnlineDevice } from "./online_device.mjs";

export const CLI = fileURLToPath(new URL("../../dist/cli.js", import.meta.url));
const FAKE_DEVICE = fileURLToPath(
  new URL("./fake_device.mjs", import.meta.url),
);

export const PORT = "/dev/ttyUSB-fake";

type FakeCloud = Awaited<ReturnType<typeof startFakeCloud>>;
type OnlineDevice = Awaited<ReturnType<typeof startOnlineDevice>>;

export interface DeviceEvent {
  at: number;
  type: string;
  [detail: string]: unknown;
}

// After all tests of a file: with tests that run at the same time, vitest cannot tell which of
// them has asked for something to be cleaned up.
const cleanups: (() => unknown)[] = [];
afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
});

/** An empty folder. */
export function temporaryDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "obniz-cli-test-"));
  cleanups.push(() =>
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }),
  );
  return dir;
}

/** A fake obniz Cloud. */
export async function fakeCloud(
  ...args: Parameters<typeof startFakeCloud>
): Promise<FakeCloud> {
  const cloud = await startFakeCloud(...args);
  cleanups.push(() => cloud.close());
  return cloud;
}

/** A simulated device that is connected to obniz Cloud. */
export async function onlineDevice(
  ...args: Parameters<typeof startOnlineDevice>
): Promise<OnlineDevice> {
  const device = await startOnlineDevice(...args);
  cleanups.push(() => device.close());
  return device;
}

interface Options {
  /** Without it, no server can be reached. */
  cloud?: FakeCloud;
  /** The device that obniz.js reaches. */
  online?: OnlineDevice;
  /** Start state of a simulated device. Without it, the real serial ports are used. */
  device?: object;
  /** Runs the CLI in a terminal, where it can ask questions. stdout then has everything. */
  terminal?: boolean;
  /** What the CLI gets on stdin. */
  input?: string;
  /** Where the CLI keeps its files. Give the same one to run commands after each other. */
  home?: string;
  env?: Record<string, string | undefined>;
}

// Passes everything between this process and a new terminal in which the program runs.
const TERMINAL = `
import os, pty, sys
code = os.waitstatus_to_exitcode(pty.spawn(sys.argv[1:]))
sys.exit(code if code >= 0 else 128 - code)
`;

/** Starts the built CLI as a program of its own. */
export function startCli(args: string[], options: Options = {}) {
  const home = options.home ?? temporaryDir();
  const deviceLog = path.join(temporaryDir(), "device.jsonl");
  const command = [
    ...(options.terminal ? ["python3", "-c", TERMINAL] : []),
    process.execPath,
    ...(options.device ? ["--import", pathToFileURL(FAKE_DEVICE).href] : []),
    CLI,
    ...args,
  ];
  const child = spawn(command[0], command.slice(1), {
    cwd: home,
    stdio: [
      options.terminal || options.input ? "pipe" : "ignore",
      "pipe",
      "pipe",
    ],
    env: {
      ...process.env,
      NODE_USE_SYSTEM_CA: undefined,
      FORCE_COLOR: undefined,
      OBNIZ_TOKEN: undefined,
      API_HOST: "http://127.0.0.1:9/graphql",
      OBNIZIO_HOST: "http://127.0.0.1:9",
      OBNIZ_SERVER: "ws://127.0.0.1:9",
      ...options.cloud?.env,
      ...options.online?.env,
      XDG_CONFIG_HOME: path.join(home, "config"),
      APPDATA: path.join(home, "config"),
      XDG_CACHE_HOME: path.join(home, "cache"),
      LOCALAPPDATA: path.join(home, "cache"),
      FAKE_DEVICE: JSON.stringify(options.device),
      FAKE_DEVICE_LOG: deviceLog,
      ...options.env,
    },
  });
  cleanups.push(() => child.kill("SIGKILL"));
  if (options.input) child.stdin?.end(options.input);

  const output = { stdout: "", stderr: "" };
  child.stdout?.setEncoding("utf8").on("data", (data) => {
    output.stdout += data;
    child.emit("output");
  });
  child.stderr?.setEncoding("utf8").on("data", (data) => {
    output.stderr += data;
    child.emit("output");
  });

  const device = (): DeviceEvent[] =>
    fs.existsSync(deviceLog)
      ? fs
          .readFileSync(deviceLog, "utf8")
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line))
      : [];

  return {
    child,
    /** Presses keys. Only in a terminal. */
    press: (keys: string) => child.stdin?.write(keys),
    finished: new Promise<
      { code: number | null; device: DeviceEvent[] } & typeof output
    >((resolve) =>
      child.on("close", (code) =>
        resolve({ code, ...output, device: device() }),
      ),
    ),
    /** Waits until the CLI has written something that matches. */
    waitFor: (pattern: RegExp) =>
      new Promise<string>((resolve, reject) => {
        const look = () => {
          const match =
            pattern.exec(output.stdout) ?? pattern.exec(output.stderr);
          if (match) resolve(match[0]);
        };
        child.on("output", look);
        child.on("close", () =>
          reject(new Error(`No ${pattern} in: ${JSON.stringify(output)}`)),
        );
        look();
      }),
  };
}

export const runCli = (args: string[], options?: Options) =>
  startCli(args, options).finished;

export const storageFile = (home: string) =>
  path.join(home, "config", "obniz", "storage.json");

export const readStorage = (home: string) =>
  JSON.parse(fs.readFileSync(storageFile(home), "utf8"));
