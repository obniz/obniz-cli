import type Obniz from "obniz";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../logger/index.js";
import { wait } from "../wait.js";
import Device from "./device.js";
import { ObnizIOURL, ObnizServerURL } from "./url.js";

interface Target {
  token: string;
  id: string;
  /** After this many seconds it is over, wherever it is then. */
  timeout: number;
  /** Leaves the outputs as they are. Otherwise the device is reset when the last program leaves. */
  keepState: boolean;
}

/** Connects to a device with obniz.js, lets `work` use it, and disconnects. `fail` ends it at once. */
export async function control<Result>(
  { token, id, timeout, keepState }: Target,
  work: (obniz: Obniz, fail: (error: Error) => void) => Promise<Result>,
): Promise<Result> {
  const obniz = await open(token, id);

  const end = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    const message = `${id} was not done within ${timeout} seconds.`;
    end.reject(new CliError(message, ExitCode.Timeout));
  }, timeout * 1000);
  obniz.on("close", () => {
    if (obniz.isLeaving) return;
    const message = `The connection to ${id} was lost.`;
    end.reject(new CliError(message, ExitCode.Offline));
  });
  // obniz.js itself would wait for some things without an end.
  const orEnd = <T>(promise: Promise<T>) =>
    Promise.race([promise, end.promise]);

  try {
    if (!(await orEnd(obniz.connectWait()))) {
      throw await orEnd(explain(obniz.refusal, token, id));
    }
    obniz.resetOnDisconnect(!keepState);
    const result = await orEnd(work(obniz as Obniz, end.reject));
    // Closing drops what has not been sent yet. The answer also shows that the device has done
    // everything before it.
    if (!obniz.isLeaving) await orEnd(obniz.pingWait());
    return result;
  } finally {
    clearTimeout(timer);
    await Promise.race([obniz.closeWait(), wait(3000)]);
  }
}

type Refusal = number | string | undefined;

/** obniz.js, which does not say by itself why it could not connect. */
async function open(token: string, id: string) {
  // Early versions of Node.js 22 warn about a module that obniz.js needs. With --no-deprecation
  // they do not, and this property is read-only.
  const warns = !process.noDeprecation;
  if (warns) process.noDeprecation = true;
  const { default: Obniz } = await import("obniz");
  if (warns) process.noDeprecation = false;

  class Connection extends Obniz {
    /** HTTP status, code of obniz Cloud or message of the first thing that went wrong. */
    refusal: Refusal;
    /** The connection is closed on purpose. */
    isLeaving = false;

    protected override wsOnUnexpectedResponse(
      request: unknown,
      response?: { statusCode?: number },
    ) {
      this.refusal ??= response?.statusCode;
      super.wsOnUnexpectedResponse(request, response);
    }

    protected override wsOnError(error: Error & { code?: string }) {
      this.refusal ??= error.message || error.code;
      super.wsOnError(error);
    }

    protected override _notifyToModule(message: {
      debug?: { error?: { code?: string } };
    }) {
      const code = message.debug?.error?.code;
      if (code === IN_USE) this.refusal = code;
      else super._notifyToModule(message);
    }

    override async closeWait() {
      this.isLeaving = true;
      await super.closeWait();
    }

    /** By default it goes to stdout, which is for results. */
    override log(...args: unknown[]) {
      getLogger().error(...args);
    }
  }

  return new Connection(id, {
    access_token: token,
    obniz_server: ObnizServerURL,
    auto_connect: false,
    local_connect: false,
    // Sends nothing when it is false, so that it is always sent later.
    reset_obniz_on_ws_disconnection: false,
  });
}

const IN_USE = "NO_AVAILABLE_WS";

async function explain(
  refusal: Refusal,
  token: string,
  id: string,
): Promise<CliError> {
  if (refusal === IN_USE) {
    return new CliError(
      `${id} is in use: another program is connected to it, and it takes no more connections. End that program, or allow more of them with "API Max Concurrent" in the settings of the device on ${ObnizIOURL}`,
      ExitCode.InUse,
    );
  }
  if (refusal === 401) {
    return new CliError(
      `You may not control ${id}. It must be your device, and the sign-in or API key needs the permission device_control, which "obniz auth status" shows. API keys are made on ${ObnizIOURL}`,
      ExitCode.Auth,
    );
  }
  // Without a refusal, obniz Cloud has lost the device just now.
  if (refusal !== undefined && refusal !== 404) {
    const reason = typeof refusal === "number" ? `HTTP ${refusal}` : refusal;
    return new CliError(
      `Cannot reach ${new URL(ObnizServerURL).host}: ${reason}`,
    );
  }
  // The same answer for a device that is offline and for one that does not exist.
  try {
    const { otaProgress } = await Device.connection(token, id);
    if (otaProgress !== null) {
      return new CliError(
        `${id} is updating its obnizOS. To follow it: obniz device watch ${id}`,
        ExitCode.Offline,
      );
    }
  } catch (error) {
    // The access token of a device can control it, but not ask about it.
    if (error instanceof CliError && error.exitCode === ExitCode.NotFound) {
      return error;
    }
  }
  return new CliError(
    `${id} is offline. To wait for it: obniz device watch ${id} --until online`,
    ExitCode.Offline,
  );
}
