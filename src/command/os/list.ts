import chalk from "chalk";
import { DefaultParams } from "../../defaults.js";
import OS from "../../libs/obnizio/os.js";
import { defineCommand } from "../define.js";
import { hardwareOption, tokenOption } from "../options.js";

export const ListCommand = defineCommand({
  name: "os list",
  formerName: "os:list",
  summary: "List the kinds of hardware and the versions of obnizOS",
  group: "obnizOS:",
  options: { ...hardwareOption, ...tokenOption },
  async run({ hardware, token }) {
    const hardwares = hardware ? undefined : await OS.hardwares(null, token);
    hardware ??= DefaultParams.HARDWARE;
    const versions = await OS.list(hardware, null, token);
    return {
      hardwares: hardwares?.map((h) => h.hardware),
      hardware,
      versions: versions.map((v) => v.version),
    };
  },
  show({ hardwares, hardware, versions }) {
    if (hardwares) {
      console.log(`
Available Hardwares on obnizCloud
`);
      for (const name of hardwares) console.log(`  ${name}`);
    }
    console.log(`
Versions for hardware=${chalk.green(hardware)}
`);
    for (const version of versions) console.log(`  ${version}`);
  },
});
