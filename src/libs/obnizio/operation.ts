import { CliError } from "../../errors.js";
import { getClientSdk } from "./sdk.js";

export type OperationEdge = Awaited<
  ReturnType<(typeof Operation)["getList"]>
>[number];

export class Operation {
  public static async getList(token?: string) {
    const { operations } = await getClientSdk(token).getOperations();
    return operations?.edges ?? [];
  }

  public static async getByOperationName(token: string, name: string) {
    const list = await this.getList(token);
    return list.find((e) => e?.node?.name === name);
  }

  public static async checkPermission(token: string) {
    const permission = await getClientSdk(token).getTokenPermission();
    return permission.token?.facility === "full";
  }

  public static checkCanWriteFromCli(operation: OperationEdge) {
    if (!operation?.node) {
      throw new CliError("operation not found");
    }
    if (operation.node.needLocationNote) {
      throw new CliError("Cannot use location note from obniz-cli");
    }
    if (operation.node.needPicEvidence) {
      throw new CliError("Cannot use evidence picture from obniz-cli");
    }
    if (operation.node.completionLevel !== 0) {
      throw new CliError(
        "obniz-cli only support operation criteria of completion for 'App and network settings are being written'.",
      );
    }
  }
}
