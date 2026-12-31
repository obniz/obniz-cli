import { getLogger } from "../../libs/logger/index.js";
import { Operation } from "../../libs/obnizio/operation.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { tokenOption } from "../options.js";

export const OperationListCommand = defineCommand({
  name: "operation list",
  formerName: "operation:list",
  summary: "List your operations",
  group: "Operations:",
  options: tokenOption,
  async run(args) {
    const edges = await Operation.getList(PrepareToken(args));
    return edges
      .filter((edge) => edge !== null)
      .map(({ node, ...edge }) => ({ ...node, ...edge }));
  },
  show(operations) {
    if (!operations.length) getLogger().log("No operations.");
    for (const { name, facilityName } of operations) {
      console.log(` - ${name} (${facilityName})`);
    }
  },
});
