import { CliError, ExitCode } from "../../errors.js";
import { configure, prepareConfiguration } from "../common/configuration.js";
import { PreparePort } from "../common/prepare_port.js";
import { type CommandArgs, defineCommand } from "../define.js";
import {
  deviceOptions,
  networkOptions,
  serialOptions,
  tokenOption,
} from "../options.js";

export const ConfigCommand = defineCommand({
  name: "os config",
  formerName: "os:config",
  summary: "Configure a device that already has obnizOS",
  group: "obnizOS:",
  options: {
    ...serialOptions,
    ...deviceOptions,
    ...networkOptions,
    ...tokenOption,
  },
  async run(args) {
    const configuration = await prepareConfiguration(args);
    if (!configuration) {
      throw new CliError(
        "Nothing to configure. Give --id or --devicekey, or --config or --operation, or both kinds.",
        ExitCode.Usage,
      );
    }
    const port = await PreparePort(args);
    await configure(port, configuration);
    return { port: port.portname };
  },
  show: ({ port }) => console.log(`${port} is configured.`),
});

export type ConfigCommandArgs = CommandArgs<typeof ConfigCommand>;
