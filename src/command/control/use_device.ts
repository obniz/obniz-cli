import type Obniz from "obniz";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { control } from "../../libs/obnizio/control.js";
import { explainFailure } from "../../libs/obnizio/device_files.js";
import { PrepareToken } from "../common/prepare_token.js";

export const TIMEOUT = 30;

/** What setTimeout() can wait for. */
export const MAX_SECONDS = Math.floor((2 ** 31 - 1) / 1000);

export const GROUP = "Device control:";

export const number = () => z.coerce.number({ error: "must be a number" });

export const pin = () =>
  z.coerce.number({ error: "must be the number of a pin" }).int().min(0);

/** Does one thing with a device, and leaves its outputs as they are then. */
export async function useDevice<Result>(
  { id, token, seconds = 0 }: { id: string; token?: string; seconds?: number },
  work: (obniz: Obniz, fail: (error: Error) => void) => Promise<Result>,
): Promise<Result> {
  return await control(
    {
      token: PrepareToken({ token }),
      id,
      timeout: TIMEOUT + seconds,
      keepState: true,
    },
    async (obniz, fail) => {
      // What the device reports, such as an output with too much load. It may send nothing else, so
      // there is no use in waiting for an answer.
      obniz.onerror = (_, error) =>
        fail(
          new CliError(explainFailure(error.message.replace(/^Error: /, ""))),
        );
      return await work(obniz, fail);
    },
  );
}

/** Which pins there are depends on the hardware, which is only known after connecting. */
export function checkPins(obniz: Obniz, pins: number[], kind = "io") {
  const all = Object.keys(obniz)
    .filter((name) => new RegExp(`^${kind}\\d+$`).test(name))
    .map((name) => Number(name.slice(kind.length)));
  const wrong = pins.find((pin) => !all.includes(pin));
  if (wrong === undefined) return;
  const others = all.map((pin) => kind + pin).join(", ");
  throw new CliError(
    `${obniz.id} (${obniz.hw}) has no ${kind}${wrong}${others && `, only ${others}`}.`,
    ExitCode.Usage,
  );
}
