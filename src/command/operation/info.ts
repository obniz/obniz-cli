import { z } from "zod";
import { OperationSetting } from "../../libs/obnizio/operation_setting.js";
import {
  checkOperationPermission,
  findOperation,
} from "../common/prepare_config_from_operation.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand, option } from "../define.js";
import { tokenOption } from "../options.js";

const status: Record<number, string> = {
  [OperationSetting.status.Todo]: "Todo",
  [OperationSetting.status.WorkInProgress]: "Work in progress",
  [OperationSetting.status.Finished]: "Finished",
};

export const OperationInfoCommand = defineCommand({
  name: "operation:info",
  summary: "List the indications of an operation and how far they are",
  group: "Operations:",
  options: {
    operation: option(
      { flags: "-o, --operation <name>", help: "name of the operation" },
      z.string({ error: "is required" }),
    ),
    ...tokenOption,
  },
  async run(args) {
    const token = PrepareToken(args);
    await checkOperationPermission(token);
    console.log(`Contacting to obniz Cloud...`);
    const operation = await findOperation(token, args.operation);
    const settings = await OperationSetting.getList(token, operation.node.id);
    for (const setting of settings) {
      if (!setting?.node) continue;
      console.log(
        ` - ${setting.node.indicationId} (${status[setting.node.status]})`,
      );
    }
  },
});
