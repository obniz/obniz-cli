import { chalkStderr as chalk } from "chalk";
import { DefaultParams } from "../../defaults.js";
import { getLogger } from "../../libs/logger/index.js";
import OS from "../../libs/obnizio/os.js";
import type { ObnizOsSelect } from "../../types.js";

export const PrepareOs = async (input: {
  hardware?: string;
  version?: string;
}): Promise<ObnizOsSelect> => {
  const logger = getLogger();
  const hardware = input.hardware || DefaultParams.HARDWARE;
  if (!input.hardware) {
    logger.log(
      `no input of hardware. Using default hardware=${chalk.green(hardware)}`,
    );
  }
  if (!input.version) {
    logger.log(
      `no input of version. Connecting obnizCloud to Public Latest Version of hardware=${chalk.green(hardware)}`,
    );
  }
  const version = input.version || (await OS.latestPublic(hardware));

  logger.log(
    `obnizOS: decided hardware=${chalk.green(hardware)} version=${chalk.green(version)}`,
  );
  return { hardware, version };
};
