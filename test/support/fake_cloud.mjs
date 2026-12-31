// A stand-in for obniz Cloud: the GraphQL API, the firmware files and the sign-in endpoints.
// It answers in the same format as https://api.obniz.com/v1/graphql.

import { createHash } from "node:crypto";
import http from "node:http";
import { parse, valueFromASTUntyped } from "graphql";

export const TOKEN = "token_test";
export const HARDWARE = "esp32w";
export const VERSION = "7.1.0";

export const page = (nodes, first = 50, skip = 0) => ({
  totalCount: nodes.length,
  pageInfo: {
    hasNextPage: nodes.length > skip + first,
    hasPreviousPage: skip > 0,
  },
  edges: nodes.slice(skip, skip + first).map((node) => ({ node })),
});

/** A device as the API gives it: some fields hold JSON, and the live times are milliseconds. */
export const device = (id, values = {}) => ({
  id,
  access_token: "secret-access-token",
  devicekey: `${id.replace("-", "")}&existingkey`,
  description: "existing",
  hardware: HARDWARE,
  os: HARDWARE,
  osVersion: "7.0.0",
  region: "jp",
  status: "active",
  serialCode: null,
  metadata: JSON.stringify({ description: "existing" }),
  configs: "null",
  webhookUrl: null,
  pingInterval: null,
  imsi: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  registeredAt: null,
  deviceLiveInfo: null,
  ...values,
});

/** The connection of a device. */
export const live = (isOnline, values = {}) => ({
  isOnline,
  onlineAt: Date.parse("2026-01-02T03:04:05Z"),
  offlineAt: Date.parse("2026-01-01T23:59:59Z"),
  otaProgress: null,
  connectedNetwork: null,
  ...values,
});

const operation = (id, name) => ({
  node: {
    id,
    name,
    facilityId: "facility_1",
    completionLevel: 0,
    needPicEvidence: false,
    needLocationNote: false,
    dueDate: null,
    operationKey: "secret-operation-key",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  facilityName: "building",
  amountExpectedDevices: 3,
  amountOperatedDevices: 1,
  amountReport: 0,
  errorLevelReport: 0,
});

const setting = (indicationId, status) => ({
  node: {
    id: `setting_${indicationId}`,
    operationId: "operation_1",
    indicationId,
    networkConfigs: JSON.stringify({
      net: "wirelesslan",
      wifi: [{ ssid: indicationId }],
    }),
    appId: null,
    appConfigs: "{}",
    description: "",
    status,
  },
  // Without a result, all of its fields are empty.
  operationResult: {
    obnizId: status === 2 ? 123456 : null,
    successfullyWrittenAt: null,
    becomeOnlineAt: null,
    picUrl: null,
    locationNote: null,
    typeError: null,
  },
});

/** A partition table with the type, subtype, address and size of each partition. */
const partitionTable = (...partitions) =>
  Buffer.concat([
    ...partitions.map(([type, subtype, address, size]) => {
      const entry = Buffer.alloc(32);
      entry.set([0xaa, 0x50, type, subtype]);
      entry.writeUInt32LE(address, 4);
      entry.writeUInt32LE(size, 8);
      return entry;
    }),
    Buffer.alloc(32, 0xff),
  ]);

// Settings, obnizOS and OTA data. Some old versions have the OTA data behind obnizOS.
const PARTITION_TABLES = {
  partition: partitionTable(
    [1, 2, 0x9000, 0x4000],
    [1, 0, 0xd000, 0x2000],
    [0, 0, 0x10000, 0x140000],
  ),
  partition_old: partitionTable(
    [1, 2, 0x9000, 0x6000],
    [0, 0, 0x10000, 0x150000],
    [1, 0, 0x2b0000, 0x2000],
  ),
};

/** Firmware content that depends on the name, so that mixed-up files are noticed. */
export const firmware = (name) => {
  if (PARTITION_TABLES[name]) return PARTITION_TABLES[name];
  const content = Buffer.concat(
    Array.from({ length: 600 }, (_, i) =>
      createHash("sha256").update(`${name}${i}`).digest(),
    ),
  );
  // Programs say for which chip they are.
  if (/^(app|bootloader)/.test(name)) {
    content[0] = 0xe9;
    content.writeUInt16LE(name.endsWith("_c3") ? 5 : 0, 12);
  }
  return content;
};

/** The settings that the only app has. */
const APP_SETTINGS = ["interval", "place"];

/** Drops what the app does not know, and says nothing about it. */
const toConfigs = (config) =>
  JSON.stringify(
    Object.fromEntries(
      config
        .filter(({ key }) => APP_SETTINGS.includes(key))
        .map(({ key, value }) => [key, value.trim()]),
    ),
  );

/**
 * Starts the server for an account with these devices. `answers` replaces the default answer of a
 * GraphQL field, which gets the arguments of the field.
 */
export async function startFakeCloud(
  answers = {},
  devices = [device("1234-5678"), device("1111-2222")],
) {
  /** @type {{at: number, field: string, variables: any, token: string | null, path: string}[]} */
  const requests = [];

  const defaults = {
    user: () => ({ id: "user_1", name: "Test User", email: "t@example.com" }),
    token: () => ({
      device: "full",
      device_control: "full",
      event: "full",
      facility: "full",
      type: "api_key",
      user: "read",
    }),
    hardwares: () => [{ hardware: HARDWARE }, { hardware: "m5stickc" }],
    os: ({ hardware }) =>
      ["8.0.0-beta.1", VERSION, "7.0.0"].map((version) => {
        const isOld = version === "7.0.0";
        const chip = hardware === "blewifi_gw2" ? "_c3" : "";
        return {
          version,
          app_url: `${url}/firmware/app${chip}`,
          bootloader_url: `${url}/firmware/bootloader${chip}`,
          partition_url: `${url}/firmware/partition${isOld ? "_old" : ""}`,
          ota_data_initial_url: isOld ? null : `${url}/firmware/ota_data`,
          isPublic: true,
        };
      }),
    // Like the real one, it uses only the first condition, and an ID that it cannot read is none.
    devices: ({ first = 5, skip, id, hw, status, serialCode }) => {
      const matches = /^\d{4}-\d{4}$/.test(id)
        ? (device) => device.id === id
        : hw
          ? (device) => device.hardware === hw
          : status
            ? (device) => device.status === status
            : (device) =>
                !serialCode || device.serialCode?.serialCode === serialCode;
      return page(devices.filter(matches), first, skip);
    },
    registrateDevice: ({ device: { registrateUrl } }) => {
      const before = device("3333-4444");
      devices.unshift({
        ...before,
        registeredAt: "2026-01-02T03:04:05.000Z",
        serialCode: { serialCode: registrateUrl.split("/").at(-2) },
      });
      return before;
    },
    updateDevice: ({ device: { id, ...changes } }) => {
      if (changes.metadata) {
        changes.description = JSON.parse(changes.metadata).description ?? "";
      }
      return Object.assign(find(id), changes);
    },
    otaDevice: ({ device: { id } }) => find(id),
    installApp: ({ install: { obniz, app } }) =>
      Object.assign(find(obniz.id), { configs: toConfigs(app.config) }),
    updateDeviceSettingsForInstalledApp: ({ edit: { obniz, app } }) =>
      Object.assign(find(obniz.id), { configs: toConfigs(app.config) }),
    uninstallApp: ({ uninstall: { obniz } }) => {
      const before = { ...find(obniz.id) };
      find(obniz.id).configs = "null";
      return before;
    },
    createDevice: ({ device: input }) => ({
      id: "1234-5678",
      createdAt: "2026-01-01T00:00:00.000Z",
      devicekey: "12345678&createdkey",
      region: input.region,
      hardware: input.hardware,
      description: input.description,
    }),
    operations: () => ({
      edges: [
        operation("operation_1", "first"),
        operation("operation_2", "second"),
      ],
    }),
    operationSettings: () => ({
      totalCount: 3,
      edges: [setting("ob-0", 2), setting("ob-1", 1), setting("ob-2", 0)],
    }),
    updateStatusOperationSetting: () => ({ updated: true }),
    createOperationResult: () => ({ id: "result_1" }),
  };

  const find = (id) => devices.find((device) => device.id === id);

  const handle = async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString();
    const token = req.headers.authorization?.replace("Bearer ", "") ?? null;
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    const json = (status, value) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(value));
    };

    if (pathname === "/graphql") {
      const { query, variables = {} } = JSON.parse(body);
      const { fields, select } = read(query, variables);
      const data = {};
      for (const { field, args, selections } of fields) {
        requests.push({
          at: Date.now(),
          path: pathname,
          field,
          variables,
          token,
        });
        const answer = (answers[field] ?? defaults[field])(args, token);
        if (answer instanceof ApiError) {
          const { status, message, code } = answer;
          return json(status, {
            errors: [{ message, extensions: { code } }],
            ...(status === 200 ? { data: { [field]: null } } : {}),
          });
        }
        data[field] = select(answer, selections);
      }
      return json(200, { data });
    }

    requests.push({
      at: Date.now(),
      path: pathname,
      field: null,
      variables: Object.fromEntries(searchParams),
      token,
    });
    if (answers[pathname]) return answers[pathname](req, res, searchParams);
    if (pathname.startsWith("/firmware/")) {
      return res.end(firmware(pathname.split("/").pop()));
    }
    if (pathname === "/login/oauth/token") {
      return searchParams.get("code") === "good-code"
        ? json(200, { token: TOKEN })
        : json(400, { message: "Invalid code" });
    }
    json(404, { message: "not found" });
  };
  const server = http.createServer((req, res) =>
    handle(req, res).catch((error) => res.writeHead(500).end(error.stack)),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  return {
    url,
    requests,
    fields: () => requests.map((r) => r.field ?? r.path),
    env: { API_HOST: `${url}/graphql`, OBNIZIO_HOST: url },
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

/** What a GraphQL text asks for. */
function read(query, variables) {
  const { definitions } = parse(query);
  const fragments = Object.fromEntries(
    definitions
      .filter(({ kind }) => kind === "FragmentDefinition")
      .map(({ name, selectionSet }) => [name.value, selectionSet]),
  );
  const { selectionSet } = definitions.find(
    ({ kind }) => kind === "OperationDefinition",
  );
  /** The value with only the fields that are asked for. */
  const select = (value, selections) => {
    if (!selections || value == null) return value ?? null;
    if (Array.isArray(value)) return value.map((v) => select(v, selections));
    return Object.fromEntries(
      selections.selections.flatMap(({ name, selectionSet }) =>
        name.value in fragments
          ? Object.entries(select(value, fragments[name.value]))
          : [[name.value, select(value[name.value], selectionSet)]],
      ),
    );
  };
  return {
    select,
    fields: selectionSet.selections.map((selection) => ({
      field: selection.name.value,
      selections: selection.selectionSet,
      args: Object.fromEntries(
        (selection.arguments ?? []).map(({ name, value }) => [
          name.value,
          valueFromASTUntyped(value, variables),
        ]),
      ),
    })),
  };
}

/** Returned by an answer to make the API refuse the request. */
export class ApiError {
  constructor(code, message, status = 200) {
    this.code = code;
    this.message = message;
    this.status = status;
  }
}
