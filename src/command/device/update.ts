import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import Device from "../../libs/obnizio/device.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import { deviceArgument, pairs, tokenOption } from "../options.js";
import { showDevice } from "./show_device.js";

const MINUTES = "must be auto, or minutes from 1 to 30";

export const DeviceUpdateCommand = defineCommand({
  name: "device update",
  summary: "Change the settings of a device",
  description:
    "Changes the settings of a device on obniz Cloud. Everything that is not given stays as it is.",
  group: "Devices:",
  options: {
    ...deviceArgument,
    description: option(
      { flags: "--description <text>", help: "description" },
      z.string().optional(),
    ),
    metadata: option(
      {
        flags: "--metadata <key=value>",
        help: "set an item of the metadata. Can be given several times",
        repeatable: true,
      },
      pairs(),
    ),
    removeMetadata: option(
      {
        flags: "--remove-metadata <key>",
        help: "remove an item of the metadata, or the description. Can be given several times",
        repeatable: true,
      },
      z.array(z.string()).default([]),
    ),
    status: option(
      {
        flags: "--status <active|inactive>",
        help: "whether the device can be used",
      },
      z
        .enum(["active", "inactive"], { error: "must be active or inactive" })
        .optional(),
    ),
    region: option(
      { flags: "--region <region>", help: "region of the server, such as jp" },
      z.string().optional(),
    ),
    pingInterval: option(
      {
        flags: "--ping-interval <minutes|auto>",
        help: "how often obniz Cloud checks that the device is online",
      },
      z
        .literal("auto")
        .transform(() => null)
        .or(
          z.coerce
            .number(MINUTES)
            .int(MINUTES)
            .min(1, MINUTES)
            .max(30, MINUTES),
        )
        .optional(),
    ),
    webhookUrl: option(
      {
        flags: "--webhook-url <url|none>",
        help: "http, https or mailto address that is told when the device goes offline",
      },
      z
        .string()
        .transform((url) => (url === "none" ? null : url))
        .optional(),
    ),
    offlineDetectDuration: option(
      {
        flags: "--offline-detect-duration <seconds>",
        help: "how long the device may be offline before that address is told",
      },
      z.coerce
        .number({ error: "must be a number" })
        .int()
        .min(0)
        .max(24 * 60 * 60)
        .optional(),
    ),
    ...tokenOption,
  },
  async run({ id, token, description, metadata, removeMetadata, ...settings }) {
    // The description is one of the items.
    const items = { ...metadata };
    if (description !== undefined) items.description = description;
    const changesItems =
      Object.keys(items).length > 0 || removeMetadata.length > 0;
    if (
      !changesItems &&
      Object.values(settings).every((value) => value === undefined)
    ) {
      throw new CliError(
        "Nothing to change. Give at least one setting, such as --description.",
        ExitCode.Usage,
      );
    }

    const authorization = PrepareToken({ token });
    if (!changesItems) {
      return await Device.update(authorization, { id, ...settings });
    }
    // obniz Cloud replaces all items with the ones it gets.
    const device = await Device.info(authorization, id);
    const all = { ...device.metadata, ...items };
    for (const key of removeMetadata) delete all[key];
    return await Device.update(authorization, {
      id,
      ...settings,
      metadata: JSON.stringify(all),
    });
  },
  show: showDevice,
});
