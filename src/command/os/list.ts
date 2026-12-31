import chalk from "chalk";
import { DefaultParams } from "../../defaults.js";
import OS from "../../libs/obnizio/os.js";
import { defineCommand } from "../define.js";
import { hardwareOption, tokenOption } from "../options.js";

export const ListCommand = defineCommand({
  name: "os:list",
  summary: "List the kinds of hardware and the versions of obnizOS",
  group: "obnizOS:",
  options: { ...hardwareOption, ...tokenOption },
  async run({ hardware, token }) {
    if (!hardware) {
      console.log(`
Available Hardwares on obnizCloud
`);
      for (const h of await OS.hardwares(null, token)) {
        console.log(`  ${h.hardware}`);
      }
      hardware = DefaultParams.HARDWARE;
    }
    console.log(`
Versions for hardware=${chalk.green(hardware)}
`);
    for (const v of await OS.list(hardware, null, token)) {
      console.log(`  ${v.version}`);
    }
  },
});
