import { getClientSdk } from "./sdk.js";

export class OperationResult {
  public static async createWriteSuccess(
    token: string,
    operationSettingId: string,
    obnizId: string,
  ) {
    await getClientSdk(token).createOperationResult({
      createOperationResultOperationResult: {
        obnizId,
        successfullyWrittenAt: new Date().toISOString(),
        typeError: 0,
        operationSettingId,
      },
    });
  }
}
