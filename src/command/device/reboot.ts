import { CliError, ExitCode } from "../../errors.js";
import { control } from "../../libs/obnizio/control.js";
import { wait } from "../../libs/wait.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";

/** Seconds. A device with a mobile network needs much longer than one with Wi-Fi. */
const TIMEOUT = 180;

export const DeviceRebootCommand = defineCommand({
  name: "device reboot",
  summary: "Restart an online device, and wait until it is back",
  group: "Devices:",
  options: { ...deviceArgument, ...tokenOption },
  async run({ id, ...args }) {
    const target = { token: PrepareToken(args), id, keepState: true };
    const end = Date.now() + TIMEOUT * 1000;
    const late = new CliError(
      `${id} was not back within ${TIMEOUT} seconds. To wait for it: obniz device watch ${id} --until online`,
      ExitCode.Timeout,
    );

    let isRestarting = false;
    await control({ ...target, timeout: TIMEOUT }, (obniz) => {
      obniz.reboot();
      isRestarting = true;
      return new Promise<never>(() => {});
    }).catch((error: CliError) => {
      if (!isRestarting) throw error;
      if (error.exitCode === ExitCode.Timeout) throw late;
      // obniz Cloud has closed the connection, because the device has connected again.
    });

    while (!(await isBack(target))) {
      if (Date.now() > end) throw late;
      await wait(2000);
    }
    return { id };
  },
  show: ({ id }) => console.log(`${id} has restarted.`),
});

async function isBack(target: {
  token: string;
  id: string;
  keepState: boolean;
}) {
  try {
    await control({ ...target, timeout: 30 }, async () => {});
    return true;
  } catch (error) {
    const { exitCode } = error as CliError;
    // Another program was faster.
    if (exitCode === ExitCode.InUse) return true;
    if (exitCode === ExitCode.Offline || exitCode === ExitCode.Timeout) {
      return false;
    }
    throw error;
  }
}
