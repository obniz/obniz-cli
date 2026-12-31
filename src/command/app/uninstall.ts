import { getClientSdk } from "../../libs/obnizio/sdk.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";

export const AppUninstallCommand = defineCommand({
  name: "app uninstall",
  summary: "Uninstall the app from a device",
  group: "Apps:",
  options: { ...deviceArgument, ...tokenOption },
  question: ({ id }) =>
    `Uninstall the app from ${id}? Its settings and its event logs are deleted.`,
  async run({ id, ...args }) {
    await getClientSdk(PrepareToken(args)).uninstallApp({ id });
    return { id };
  },
  show: ({ id }) => console.log(`${id} has no app any more.`),
});
