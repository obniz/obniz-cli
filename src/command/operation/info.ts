import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { OperationSetting } from "../../libs/obnizio/operation_setting.js";
import { findOperation } from "../common/prepare_config_from_operation.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import { tokenOption } from "../options.js";

const status: Record<number, string> = {
  [OperationSetting.status.Todo]: "Todo",
  [OperationSetting.status.WorkInProgress]: "Work in progress",
  [OperationSetting.status.Finished]: "Finished",
};

export const OperationInfoCommand = defineCommand({
  name: "operation show",
  formerName: "operation:info",
  summary: "List the indications of an operation and how far they are",
  group: "Operations:",
  options: {
    name: option(
      { flags: "[name]", help: "name of the operation" },
      z.string().optional(),
    ),
    operation: option(
      { flags: "-o, --operation <name>", help: "same as [name]", hidden: true },
      z.string().optional(),
    ),
    ...tokenOption,
  },
  async run({ name, operation: formerName, ...args }) {
    const wanted = name ?? formerName;
    if (!wanted) {
      throw new CliError(
        "Give the name of the operation. 'obniz operation list' shows them.",
        ExitCode.Usage,
      );
    }
    const token = PrepareToken(args);
    const { node, ...edge } = await findOperation(token, wanted);
    const settings = await OperationSetting.getList(token, node.id);
    return {
      ...node,
      ...edge,
      indications: settings.flatMap((setting) => {
        if (!setting?.node) return [];
        const { operationResult } = setting;
        // Not the network settings: they hold the password of the Wi-Fi.
        return {
          id: setting.node.id,
          indicationId: setting.node.indicationId,
          status: status[setting.node.status],
          description: setting.node.description,
          appId: setting.node.appId,
          appConfigs: JSON.parse(setting.node.appConfigs) as unknown,
          operationResult: operationResult && {
            ...operationResult,
            obnizId: toObnizId(operationResult.obnizId),
          },
        };
      }),
    };
  },
  show({ indications }) {
    for (const { indicationId, status } of indications) {
      console.log(` - ${indicationId} (${status})`);
    }
  },
});

/** The API has a number here: 12345678 for 1234-5678. */
const toObnizId = (id: number | null) =>
  id === null
    ? null
    : String(id)
        .padStart(8, "0")
        .replace(/^(\d{4})/, "$1-");
