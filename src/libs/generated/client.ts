/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends " $fragmentName" | "__typename" ? T[P] : never;
    };
export type CreateOperationResultInput = {
  /** Time when an obniz became online. */
  becomeOnlineAt?: unknown;
  /** Location note. */
  locationNote?: string | null | undefined;
  /** Obniz ID. Format can be both xxxx-xxxx and xxxxxxxx. */
  obnizId?: string | null | undefined;
  /** Operation setting ID. */
  operationSettingId: string | number;
  /** Binary data of operation picture. */
  picBinary?: unknown;
  /** Time when a device setting is written onto an obniz. */
  successfullyWrittenAt?: unknown;
  /**
   * Type of operation error. Possibities:
   *
   *             - No error -> 0
   *             - Gateway not found -> 1
   *             - Found multi gateway -> 2
   *             - Cannot connect to gateway -> 3
   *             - Gateway cannot connect the wifi -> 4
   *
   *             - Invalid ssid or password -> 5
   *             - Cannot resolve dns -> 6
   *             - Cannot go out to the internet -> 7
   *             - Cannot communicate with gateway -> 8
   *
   */
  typeError: number;
};

export type DeviceCreateInput = {
  /**
   * Description
   *
   *       User Defined Metadata. Useful for labeling device location or attached machine.
   *
   */
  description?: string | null | undefined;
  /**
   * Hardware Identifier
   *
   *       'esp32w': obnizOS for ESP32
   *
   *       'esp32p': obnizOS for ESP32 on ESP32-PICO
   */
  hardware: string;
  /**
   * Server Region
   *
   *       'jp': Japan(East Asia)
   *
   *       'us': United States of America(West-America)
   *
   *
   */
  region?: string | null | undefined;
  /**
   * Description
   *
   *       Option for manufacturer
   *
   */
  serialdata?: string | null | undefined;
};

export type CreateDeviceMutationVariables = Exact<{
  createDeviceDevice: DeviceCreateInput;
}>;

export type CreateDeviceMutation = {
  createDevice: {
    id: string;
    createdAt: unknown;
    devicekey: string | null;
    region: string;
    hardware: string;
    description: string;
  } | null;
};

export type GetDeviceByIdQueryVariables = Exact<{
  deviceId?: string | null | undefined;
}>;

export type GetDeviceByIdQuery = {
  devices: {
    totalCount: number;
    pageInfo: { hasNextPage: boolean; hasPreviousPage: boolean };
    edges: Array<{
      node: {
        id: string;
        createdAt: unknown;
        description: string;
        devicekey: string | null;
        hardware: string;
        status: string;
      } | null;
    } | null>;
  } | null;
};

export type CreateOperationResultMutationVariables = Exact<{
  createOperationResultOperationResult: CreateOperationResultInput;
}>;

export type CreateOperationResultMutation = {
  createOperationResult: {
    id: string;
    operationSettingId: string;
    indicationId: string;
    obnizId: number | null;
    successfullyWrittenAt: unknown;
    becomeOnlineAt: unknown;
    picUrl: string | null;
    locationNote: string | null;
    typeError: number | null;
  } | null;
};

export type GetOperationSettingsQueryVariables = Exact<{
  operationSettingsOperationId?: string | number | null | undefined;
}>;

export type GetOperationSettingsQuery = {
  operationSettings: {
    totalCount: number;
    edges: Array<{
      node: {
        operationId: string;
        id: string;
        indicationId: string;
        networkConfigs: string;
        appId: number | null;
        appConfigs: string;
        description: string;
        status: number;
      } | null;
      operationResult: {
        obnizId: number | null;
        successfullyWrittenAt: unknown;
        becomeOnlineAt: unknown;
        picUrl: string | null;
        locationNote: string | null;
        typeError: number | null;
      } | null;
    } | null>;
  } | null;
};

export type GetOperationsQueryVariables = Exact<{ [key: string]: never }>;

export type GetOperationsQuery = {
  operations: {
    edges: Array<{
      facilityName: string | null;
      amountExpectedDevices: number | null;
      amountOperatedDevices: number | null;
      amountReport: number | null;
      errorLevelReport: string | null;
      node: {
        name: string;
        id: string;
        facilityId: number;
        completionLevel: number;
        needPicEvidence: boolean;
        needLocationNote: boolean;
        dueDate: unknown;
        operationKey: string;
        createdAt: unknown;
      } | null;
    } | null>;
  } | null;
};

export type UpdateOperationSettingStatusMutationVariables = Exact<{
  updateStatusOperationSettingOperationSettingId: string | number;
}>;

export type UpdateOperationSettingStatusMutation = {
  updateStatusOperationSetting: { updated: boolean } | null;
};

export type GetHardwaresQueryVariables = Exact<{ [key: string]: never }>;

export type GetHardwaresQuery = {
  hardwares: Array<{ hardware: string } | null>;
};

export type GetOsVersionsQueryVariables = Exact<{
  hardware: string;
}>;

export type GetOsVersionsQuery = {
  os: Array<{
    version: string;
    app_url: string;
    bootloader_url: string;
    partition_url: string;
    isPublic: boolean;
  } | null>;
};

export type GetTokenPermissionQueryVariables = Exact<{ [key: string]: never }>;

export type GetTokenPermissionQuery = {
  token: {
    device: string;
    device_control: string;
    event: string;
    facility: string;
    type: string;
    user: string;
  } | null;
};

export type CurrentUserQueryVariables = Exact<{ [key: string]: never }>;

export type CurrentUserQuery = {
  user: { id: string; name: string | null; email: string | null } | null;
};

export type Document<Result, Variables> = string & {
  __types?: { result: Result; variables: Variables };
};

export const CreateDeviceDocument: Document<
  CreateDeviceMutation,
  CreateDeviceMutationVariables
> = /* GraphQL */ `
  mutation createDevice($createDeviceDevice: deviceCreateInput!) {
    createDevice(device: $createDeviceDevice) {
      id
      createdAt
      devicekey
      region
      hardware
      description
    }
  }
`;

export const GetDeviceByIdDocument: Document<
  GetDeviceByIdQuery,
  GetDeviceByIdQueryVariables
> = /* GraphQL */ `
  query getDeviceById($deviceId: String) {
    devices(id: $deviceId) {
      totalCount
      pageInfo {
        hasNextPage
        hasPreviousPage
      }
      edges {
        node {
          id
          createdAt
          description
          devicekey
          hardware
          status
        }
      }
    }
  }
`;

export const CreateOperationResultDocument: Document<
  CreateOperationResultMutation,
  CreateOperationResultMutationVariables
> = /* GraphQL */ `
  mutation createOperationResult(
    $createOperationResultOperationResult: createOperationResultInput!
  ) {
    createOperationResult(
      operationResult: $createOperationResultOperationResult
    ) {
      id
      operationSettingId
      indicationId
      obnizId
      successfullyWrittenAt
      becomeOnlineAt
      picUrl
      locationNote
      typeError
    }
  }
`;

export const GetOperationSettingsDocument: Document<
  GetOperationSettingsQuery,
  GetOperationSettingsQueryVariables
> = /* GraphQL */ `
  query getOperationSettings($operationSettingsOperationId: ID) {
    operationSettings(operationId: $operationSettingsOperationId) {
      totalCount
      edges {
        node {
          operationId
          id
          indicationId
          networkConfigs
          appId
          appConfigs
          description
          status
        }
        operationResult {
          obnizId
          successfullyWrittenAt
          becomeOnlineAt
          picUrl
          locationNote
          typeError
        }
      }
    }
  }
`;

export const GetOperationsDocument: Document<
  GetOperationsQuery,
  GetOperationsQueryVariables
> = /* GraphQL */ `
  query getOperations {
    operations {
      edges {
        node {
          name
          id
          facilityId
          completionLevel
          needPicEvidence
          needLocationNote
          dueDate
          operationKey
          createdAt
        }
        facilityName
        amountExpectedDevices
        amountOperatedDevices
        amountReport
        errorLevelReport
      }
    }
  }
`;

export const UpdateOperationSettingStatusDocument: Document<
  UpdateOperationSettingStatusMutation,
  UpdateOperationSettingStatusMutationVariables
> = /* GraphQL */ `
  mutation updateOperationSettingStatus(
    $updateStatusOperationSettingOperationSettingId: ID!
  ) {
    updateStatusOperationSetting(
      operationSettingId: $updateStatusOperationSettingOperationSettingId
    ) {
      updated
    }
  }
`;

export const GetHardwaresDocument: Document<
  GetHardwaresQuery,
  GetHardwaresQueryVariables
> = /* GraphQL */ `
  query getHardwares {
    hardwares {
      hardware
    }
  }
`;

export const GetOsVersionsDocument: Document<
  GetOsVersionsQuery,
  GetOsVersionsQueryVariables
> = /* GraphQL */ `
  query getOsVersions($hardware: String!) {
    os(hardware: $hardware) {
      version
      app_url
      bootloader_url
      partition_url
      isPublic
    }
  }
`;

export const GetTokenPermissionDocument: Document<
  GetTokenPermissionQuery,
  GetTokenPermissionQueryVariables
> = /* GraphQL */ `
  query getTokenPermission {
    token {
      device
      device_control
      event
      facility
      type
      user
    }
  }
`;

export const CurrentUserDocument: Document<
  CurrentUserQuery,
  CurrentUserQueryVariables
> = /* GraphQL */ `
  query currentUser {
    user {
      id
      name
      email
    }
  }
`;
