/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends " $fragmentName" | "__typename" ? T[P] : never;
    };
export type AppConfigInput = {
  key: string;
  value: string;
};

export type CreateOperationResultInput = {
  /** Time when an obniz became online. */
  becomeOnlineAt?: string | number | null | undefined;
  /** Location note. */
  locationNote?: string | null | undefined;
  /** Obniz ID. Format can be both xxxx-xxxx and xxxxxxxx. */
  obnizId?: string | null | undefined;
  /** Operation setting ID. */
  operationSettingId: string | number;
  /** Binary data of operation picture. */
  picBinary?: unknown;
  /** Time when a device setting is written onto an obniz. */
  successfullyWrittenAt?: string | number | null | undefined;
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

export type DeviceUpdateInput = {
  /**
   * Use Defined Description
   *
   *       Same value are exist on metadata.description
   *
   */
  description?: string | null | undefined;
  /** obnizID */
  id: string | number;
  /**
   * User Defined Metadata key-value JSON string
   *
   *       Only key:string and value:string is accepted
   *       Useful for labeling device location or attached machine.
   */
  metadata?: string | null | undefined;
  /** Detection period between going offline and alerting. (seconds) */
  offlineDetectDuration?: number | null | undefined;
  /** Online Check Interval in milli seconds. By default it is null and automatic interval under 1 minutes. */
  pingInterval?: number | null | undefined;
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
   * Status
   *
   *       'active': activated
   *
   *       'inactive': inactivated
   *
   *
   */
  status?: string | null | undefined;
  /** URL to be notified when offline, starting with `http://` or `https://` or `mailto:`. */
  webhookUrl?: string | null | undefined;
};

export type ConfigureAppMutationVariables = Exact<{
  id: string | number;
  config: Array<AppConfigInput> | AppConfigInput;
}>;

export type ConfigureAppMutation = {
  updateDeviceSettingsForInstalledApp: {
    id: string;
    description: string;
    hardware: string;
    os: string;
    osVersion: string;
    region: string;
    status: string;
    metadata: string;
    configs: string;
    webhookUrl: string | null;
    pingInterval: number | null;
    imsi: string | null;
    createdAt: string | number;
    registeredAt: string | number | null;
    serialCode: { serialCode: string | null } | null;
    deviceLiveInfo: {
      isOnline: boolean;
      onlineAt: string | number | null;
      offlineAt: string | number | null;
      otaProgress: number | null;
      connectedNetwork: {
        net: string;
        local_ip: string | null;
        global_ip: string | null;
        wifi: {
          ssid: string | null;
          macAddress: string | null;
          rssi: number | null;
        } | null;
        wifimesh: {
          meshid: string | null;
          parent_obniz_id: string | null;
          root_obniz_id: string | null;
          layer: number | null;
          rssi: number;
        } | null;
        cellular: {
          cnum: string | null;
          iccid: string | null;
          imei: string | null;
          imsi: string | null;
          rssi: number | null;
        } | null;
      } | null;
    } | null;
  } | null;
};

export type InstallAppMutationVariables = Exact<{
  id: string | number;
  app: string | number;
  config: Array<AppConfigInput> | AppConfigInput;
}>;

export type InstallAppMutation = {
  installApp: {
    id: string;
    description: string;
    hardware: string;
    os: string;
    osVersion: string;
    region: string;
    status: string;
    metadata: string;
    configs: string;
    webhookUrl: string | null;
    pingInterval: number | null;
    imsi: string | null;
    createdAt: string | number;
    registeredAt: string | number | null;
    serialCode: { serialCode: string | null } | null;
    deviceLiveInfo: {
      isOnline: boolean;
      onlineAt: string | number | null;
      offlineAt: string | number | null;
      otaProgress: number | null;
      connectedNetwork: {
        net: string;
        local_ip: string | null;
        global_ip: string | null;
        wifi: {
          ssid: string | null;
          macAddress: string | null;
          rssi: number | null;
        } | null;
        wifimesh: {
          meshid: string | null;
          parent_obniz_id: string | null;
          root_obniz_id: string | null;
          layer: number | null;
          rssi: number;
        } | null;
        cellular: {
          cnum: string | null;
          iccid: string | null;
          imei: string | null;
          imsi: string | null;
          rssi: number | null;
        } | null;
      } | null;
    } | null;
  } | null;
};

export type UninstallAppMutationVariables = Exact<{
  id: string;
}>;

export type UninstallAppMutation = { uninstallApp: { id: string } | null };

export type CreateDeviceMutationVariables = Exact<{
  createDeviceDevice: DeviceCreateInput;
}>;

export type CreateDeviceMutation = {
  createDevice: {
    id: string;
    createdAt: string | number;
    devicekey: string | null;
    region: string;
    hardware: string;
    description: string;
  } | null;
};

export type DeviceDetailsFragment = {
  id: string;
  description: string;
  hardware: string;
  os: string;
  osVersion: string;
  region: string;
  status: string;
  metadata: string;
  configs: string;
  webhookUrl: string | null;
  pingInterval: number | null;
  imsi: string | null;
  createdAt: string | number;
  registeredAt: string | number | null;
  serialCode: { serialCode: string | null } | null;
  deviceLiveInfo: {
    isOnline: boolean;
    onlineAt: string | number | null;
    offlineAt: string | number | null;
    otaProgress: number | null;
    connectedNetwork: {
      net: string;
      local_ip: string | null;
      global_ip: string | null;
      wifi: {
        ssid: string | null;
        macAddress: string | null;
        rssi: number | null;
      } | null;
      wifimesh: {
        meshid: string | null;
        parent_obniz_id: string | null;
        root_obniz_id: string | null;
        layer: number | null;
        rssi: number;
      } | null;
      cellular: {
        cnum: string | null;
        iccid: string | null;
        imei: string | null;
        imsi: string | null;
        rssi: number | null;
      } | null;
    } | null;
  } | null;
};

export type GetDeviceQueryVariables = Exact<{
  id: string;
}>;

export type GetDeviceQuery = {
  devices: {
    edges: Array<{
      node: {
        id: string;
        description: string;
        hardware: string;
        os: string;
        osVersion: string;
        region: string;
        status: string;
        metadata: string;
        configs: string;
        webhookUrl: string | null;
        pingInterval: number | null;
        imsi: string | null;
        createdAt: string | number;
        registeredAt: string | number | null;
        serialCode: { serialCode: string | null } | null;
        deviceLiveInfo: {
          isOnline: boolean;
          onlineAt: string | number | null;
          offlineAt: string | number | null;
          otaProgress: number | null;
          connectedNetwork: {
            net: string;
            local_ip: string | null;
            global_ip: string | null;
            wifi: {
              ssid: string | null;
              macAddress: string | null;
              rssi: number | null;
            } | null;
            wifimesh: {
              meshid: string | null;
              parent_obniz_id: string | null;
              root_obniz_id: string | null;
              layer: number | null;
              rssi: number;
            } | null;
            cellular: {
              cnum: string | null;
              iccid: string | null;
              imei: string | null;
              imsi: string | null;
              rssi: number | null;
            } | null;
          } | null;
        } | null;
      } | null;
    } | null>;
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
        createdAt: string | number;
        description: string;
        devicekey: string | null;
        hardware: string;
        status: string;
      } | null;
    } | null>;
  } | null;
};

export type GetDeviceConnectionQueryVariables = Exact<{
  id: string;
}>;

export type GetDeviceConnectionQuery = {
  devices: {
    edges: Array<{
      node: {
        id: string;
        osVersion: string;
        deviceLiveInfo: {
          isOnline: boolean;
          onlineAt: string | number | null;
          offlineAt: string | number | null;
          otaProgress: number | null;
        } | null;
      } | null;
    } | null>;
  } | null;
};

export type GetDevicesQueryVariables = Exact<{
  sort: string;
  skip: number;
  hw?: string | null | undefined;
  status?: string | null | undefined;
  serialCode?: string | null | undefined;
}>;

export type GetDevicesQuery = {
  devices: {
    totalCount: number;
    pageInfo: { hasNextPage: boolean };
    edges: Array<{
      node: {
        id: string;
        description: string;
        hardware: string;
        os: string;
        osVersion: string;
        region: string;
        status: string;
        metadata: string;
        configs: string;
        webhookUrl: string | null;
        pingInterval: number | null;
        imsi: string | null;
        createdAt: string | number;
        registeredAt: string | number | null;
        serialCode: { serialCode: string | null } | null;
        deviceLiveInfo: {
          isOnline: boolean;
          onlineAt: string | number | null;
          offlineAt: string | number | null;
          otaProgress: number | null;
          connectedNetwork: {
            net: string;
            local_ip: string | null;
            global_ip: string | null;
            wifi: {
              ssid: string | null;
              macAddress: string | null;
              rssi: number | null;
            } | null;
            wifimesh: {
              meshid: string | null;
              parent_obniz_id: string | null;
              root_obniz_id: string | null;
              layer: number | null;
              rssi: number;
            } | null;
            cellular: {
              cnum: string | null;
              iccid: string | null;
              imei: string | null;
              imsi: string | null;
              rssi: number | null;
            } | null;
          } | null;
        } | null;
      } | null;
    } | null>;
  } | null;
};

export type OtaDeviceMutationVariables = Exact<{
  id: string | number;
  version: string;
}>;

export type OtaDeviceMutation = { otaDevice: { id: string } | null };

export type RegisterDeviceMutationVariables = Exact<{
  url: string;
}>;

export type RegisterDeviceMutation = {
  registrateDevice: { id: string } | null;
};

export type UpdateDeviceMutationVariables = Exact<{
  device: DeviceUpdateInput;
}>;

export type UpdateDeviceMutation = {
  updateDevice: {
    id: string;
    description: string;
    hardware: string;
    os: string;
    osVersion: string;
    region: string;
    status: string;
    metadata: string;
    configs: string;
    webhookUrl: string | null;
    pingInterval: number | null;
    imsi: string | null;
    createdAt: string | number;
    registeredAt: string | number | null;
    serialCode: { serialCode: string | null } | null;
    deviceLiveInfo: {
      isOnline: boolean;
      onlineAt: string | number | null;
      offlineAt: string | number | null;
      otaProgress: number | null;
      connectedNetwork: {
        net: string;
        local_ip: string | null;
        global_ip: string | null;
        wifi: {
          ssid: string | null;
          macAddress: string | null;
          rssi: number | null;
        } | null;
        wifimesh: {
          meshid: string | null;
          parent_obniz_id: string | null;
          root_obniz_id: string | null;
          layer: number | null;
          rssi: number;
        } | null;
        cellular: {
          cnum: string | null;
          iccid: string | null;
          imei: string | null;
          imsi: string | null;
          rssi: number | null;
        } | null;
      } | null;
    } | null;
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
    successfullyWrittenAt: string | number | null;
    becomeOnlineAt: string | number | null;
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
        successfullyWrittenAt: string | number | null;
        becomeOnlineAt: string | number | null;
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
        dueDate: string | number | null;
        createdAt: string | number;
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
    ota_data_initial_url: string | null;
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

const deviceDetails = /* GraphQL */ `
  fragment deviceDetails on device {
    id
    description
    hardware
    os
    osVersion
    region
    status
    serialCode {
      serialCode
    }
    metadata
    configs
    webhookUrl
    pingInterval
    imsi
    createdAt
    registeredAt
    deviceLiveInfo {
      isOnline
      onlineAt
      offlineAt
      otaProgress
      connectedNetwork {
        net
        local_ip
        global_ip
        wifi {
          ssid
          macAddress
          rssi
        }
        wifimesh {
          meshid
          parent_obniz_id
          root_obniz_id
          layer
          rssi
        }
        cellular {
          cnum
          iccid
          imei
          imsi
          rssi
        }
      }
    }
  }
`;

export const ConfigureAppDocument: Document<
  ConfigureAppMutation,
  ConfigureAppMutationVariables
> = /* GraphQL */ `
  mutation configureApp($id: ID!, $config: [appConfigInput!]!) {
    updateDeviceSettingsForInstalledApp(
      edit: { obniz: { id: $id }, app: { config: $config } }
    ) {
      ...deviceDetails
    }
  }
  ${deviceDetails}
`;

export const InstallAppDocument: Document<
  InstallAppMutation,
  InstallAppMutationVariables
> = /* GraphQL */ `
  mutation installApp($id: ID!, $app: ID!, $config: [appConfigInput!]!) {
    installApp(
      install: { obniz: { id: $id }, app: { id: $app, config: $config } }
    ) {
      ...deviceDetails
    }
  }
  ${deviceDetails}
`;

export const UninstallAppDocument: Document<
  UninstallAppMutation,
  UninstallAppMutationVariables
> = /* GraphQL */ `
  mutation uninstallApp($id: String!) {
    uninstallApp(uninstall: { obniz: { id: $id } }) {
      id
    }
  }
`;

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

export const GetDeviceDocument: Document<
  GetDeviceQuery,
  GetDeviceQueryVariables
> = /* GraphQL */ `
  query getDevice($id: String!) {
    devices(id: $id) {
      edges {
        node {
          ...deviceDetails
        }
      }
    }
  }
  ${deviceDetails}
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

export const GetDeviceConnectionDocument: Document<
  GetDeviceConnectionQuery,
  GetDeviceConnectionQueryVariables
> = /* GraphQL */ `
  query getDeviceConnection($id: String!) {
    devices(id: $id) {
      edges {
        node {
          id
          osVersion
          deviceLiveInfo {
            isOnline
            onlineAt
            offlineAt
            otaProgress
          }
        }
      }
    }
  }
`;

export const GetDevicesDocument: Document<
  GetDevicesQuery,
  GetDevicesQueryVariables
> = /* GraphQL */ `
  query getDevices(
    $sort: String!
    $skip: skip!
    $hw: String
    $status: String
    $serialCode: String
  ) {
    devices(
      first: 50
      skip: $skip
      hw: $hw
      status: $status
      serialCode: $serialCode
      sort: $sort
      order: "desc"
    ) {
      totalCount
      pageInfo {
        hasNextPage
      }
      edges {
        node {
          ...deviceDetails
        }
      }
    }
  }
  ${deviceDetails}
`;

export const OtaDeviceDocument: Document<
  OtaDeviceMutation,
  OtaDeviceMutationVariables
> = /* GraphQL */ `
  mutation otaDevice($id: ID!, $version: String!) {
    otaDevice(device: { id: $id, version: $version }) {
      id
    }
  }
`;

export const RegisterDeviceDocument: Document<
  RegisterDeviceMutation,
  RegisterDeviceMutationVariables
> = /* GraphQL */ `
  mutation registerDevice($url: String!) {
    registrateDevice(device: { registrateUrl: $url }) {
      id
    }
  }
`;

export const UpdateDeviceDocument: Document<
  UpdateDeviceMutation,
  UpdateDeviceMutationVariables
> = /* GraphQL */ `
  mutation updateDevice($device: deviceUpdateInput!) {
    updateDevice(device: $device) {
      ...deviceDetails
    }
  }
  ${deviceDetails}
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
      ota_data_initial_url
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
