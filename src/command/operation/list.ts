import { Operation } from "../../libs/obnizio/operation.js";
import { checkOperationPermission } from "../common/prepare_config_from_operation.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { tokenOption } from "../options.js";

export const OperationListCommand = defineCommand({
  name: "operation:list",
  summary: "List your operations",
  group: "Operations:",
  options: tokenOption,
  async run(args) {
    const token = PrepareToken(args);
    await checkOperationPermission(token);
    console.log(`Contacting to obniz Cloud...`);
    for (const operation of await Operation.getList(token)) {
      console.log(` - ${operation?.node?.name} (${operation?.facilityName})`);
    }
  },
});
