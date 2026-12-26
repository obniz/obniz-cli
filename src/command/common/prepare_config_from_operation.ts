import { CliError, ExitCode } from "../../errors.js";
import { Operation } from "../../libs/obnizio/operation.js";
import { OperationSetting } from "../../libs/obnizio/operation_setting.js";
import type { NetworkConfig } from "../../libs/os/configure/index.js";
import { PrepareToken } from "./prepare_token.js";

export interface OperationWork {
  token: string;
  operationSettingId: string;
  networkConfig: NetworkConfig;
}

/** Finds the indication to work on. Null when no operation is given. */
export const PrepareConfigFromOperation = async (input: {
  operation?: string;
  indication?: string;
  token?: string;
}): Promise<OperationWork | null> => {
  const { operation: operationName, indication: indicationName } = input;
  if (!operationName && !indicationName) return null;
  if (!operationName || !indicationName) {
    throw new CliError(
      "If you want to use operation, set both param of operation and indication.",
      ExitCode.Usage,
    );
  }

  const token = PrepareToken(input);
  await checkOperationPermission(token);
  const operation = await findOperation(token, operationName);
  Operation.checkCanWriteFromCli(operation);

  const next = indicationName === "next";
  const setting = next
    ? await OperationSetting.getFirstTodoOrWipOne(token, operation.node.id)
    : await OperationSetting.getByIndication(
        token,
        operation.node.id,
        indicationName,
      );
  if (!setting?.node) {
    throw new CliError(
      next
        ? `Todo indication not found`
        : `Indication not found  '${indicationName}'`,
      ExitCode.NotFound,
    );
  }
  if (setting.node.status === OperationSetting.status.Finished) {
    throw new CliError(`Indication already finished  '${indicationName}'`);
  }

  return {
    token,
    operationSettingId: setting.node.id,
    networkConfig: JSON.parse(setting.node.networkConfigs),
  };
};

export const checkOperationPermission = async (token: string) => {
  if (await Operation.checkPermission(token)) return;
  throw new CliError(
    "You don't have the permission for facilities, which operations need. Run 'obniz-cli signin' again, or use an API key that has it.",
    ExitCode.Auth,
  );
};

export const findOperation = async (token: string, name: string) => {
  const operation = await Operation.getByOperationName(token, name);
  if (!operation?.node) {
    throw new CliError(`Operation not found  '${name}'`, ExitCode.NotFound);
  }
  return { ...operation, node: operation.node };
};
