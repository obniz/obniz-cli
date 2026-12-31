import {
  ConfigureAppDocument,
  CreateDeviceDocument,
  CreateOperationResultDocument,
  CurrentUserDocument,
  type Document,
  GetDeviceByIdDocument,
  GetDeviceConnectionDocument,
  GetDeviceDocument,
  GetDevicesDocument,
  GetHardwaresDocument,
  GetOperationSettingsDocument,
  GetOperationsDocument,
  GetOsVersionsDocument,
  GetTokenPermissionDocument,
  InstallAppDocument,
  OtaDeviceDocument,
  RegisterDeviceDocument,
  UninstallAppDocument,
  UpdateDeviceDocument,
  UpdateOperationSettingStatusDocument,
} from "../generated/client.js";
import { getDefaultStorage } from "../storage.js";
import { request } from "./request.js";

/** The API key or sign-in to use: the given one, then OBNIZ_TOKEN, then the sign-in. */
export const findToken = (given?: string | null) =>
  given || process.env.OBNIZ_TOKEN || getDefaultStorage().get("token");

/** The API of obniz Cloud. Pass null as the token to ask as nobody. */
export function getClientSdk(token?: string | null) {
  const authorization = token === null ? null : findToken(token);
  const call =
    <Result, Variables>(document: Document<Result, Variables>) =>
    (variables: Variables) =>
      request(document, variables, authorization);
  const callWithout =
    <Result>(document: Document<Result, Record<string, never>>) =>
    () =>
      request(document, {}, authorization);

  return {
    configureApp: call(ConfigureAppDocument),
    createDevice: call(CreateDeviceDocument),
    createOperationResult: call(CreateOperationResultDocument),
    currentUser: callWithout(CurrentUserDocument),
    getDevice: call(GetDeviceDocument),
    getDeviceById: call(GetDeviceByIdDocument),
    getDeviceConnection: call(GetDeviceConnectionDocument),
    getDevices: call(GetDevicesDocument),
    getHardwares: callWithout(GetHardwaresDocument),
    getOperationSettings: call(GetOperationSettingsDocument),
    getOperations: callWithout(GetOperationsDocument),
    getOsVersions: call(GetOsVersionsDocument),
    getTokenPermission: callWithout(GetTokenPermissionDocument),
    installApp: call(InstallAppDocument),
    otaDevice: call(OtaDeviceDocument),
    registerDevice: call(RegisterDeviceDocument),
    uninstallApp: call(UninstallAppDocument),
    updateDevice: call(UpdateDeviceDocument),
    updateOperationSettingStatus: call(UpdateOperationSettingStatusDocument),
  };
}
