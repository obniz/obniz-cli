import semver from "semver";
import Device from "../../libs/obnizio/device.js";
import OS from "../../libs/obnizio/os.js";
import { getClientSdk } from "../../libs/obnizio/sdk.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { deviceArgument, osOptions, tokenOption } from "../options.js";

export const DeviceOtaCommand = defineCommand({
  name: "device ota",
  summary: "Update obnizOS of an online device through the network",
  group: "Devices:",
  options: { ...deviceArgument, version: osOptions.version, ...tokenOption },
  question: ({ id, version }) =>
    `Update ${id} to ${version ? `obnizOS ${version}` : "the latest obnizOS"}? It restarts after that.`,
  async run({ id, version, ...args }) {
    const token = PrepareToken(args);
    const { os, osVersion: from } = await Device.info(token, id);
    const to = version ?? (await OS.latestPublic(os));
    // Without a version, never go back to an older one.
    const isThere = version
      ? from === version
      : Boolean(semver.valid(from)) && semver.gte(from, to);
    if (!isThere) await getClientSdk(token).otaDevice({ id, version: to });
    return { id, from, to: isThere ? from : to, started: !isThere };
  },
  show({ id, from, to, started }) {
    console.log(
      started
        ? `${id} is updating from obnizOS ${from} to ${to}. To follow it: obniz device watch ${id}`
        : `${id} already has obnizOS ${from}.`,
    );
  },
});
