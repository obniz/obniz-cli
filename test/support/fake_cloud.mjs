// A stand-in for obniz Cloud: the GraphQL API, the firmware files and the sign-in endpoints.
// It answers in the same format as https://api.obniz.com/v1/graphql.

import { createHash } from "node:crypto";
import http from "node:http";

export const TOKEN = "token_test";
export const HARDWARE = "esp32w";
export const VERSION = "7.1.0";

const page = (nodes) => ({
  totalCount: nodes.length,
  pageInfo: { hasNextPage: false, hasPreviousPage: false },
  edges: nodes.map((node) => ({ node })),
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
    operationKey: null,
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
    appConfigs: null,
    description: "",
    status,
  },
  operationResult: null,
});

/** Firmware content that depends on the name, so that mixed-up files are noticed. */
export const firmware = (name) =>
  Buffer.concat(
    Array.from({ length: 600 }, (_, i) =>
      createHash("sha256").update(`${name}${i}`).digest(),
    ),
  );

/** Starts the server. `answers` replaces the default answer of a GraphQL field. */
export async function startFakeCloud(answers = {}) {
  /** @type {{at: number, field: string, variables: any, token: string | null, path: string}[]} */
  const requests = [];

  const defaults = {
    user: () => ({ id: "user_1", name: "Test User", email: "t@example.com" }),
    token: () => ({
      device: "full",
      device_control: "full",
      event: "full",
      facility: "full",
      type: "apikey",
      user: "read",
    }),
    hardwares: () => [{ hardware: HARDWARE }, { hardware: "m5stickc" }],
    os: () =>
      ["8.0.0-beta.1", VERSION, "7.0.0"].map((version) => ({
        version,
        app_url: `${url}/firmware/app`,
        bootloader_url: `${url}/firmware/bootloader`,
        partition_url: `${url}/firmware/partition`,
        isPublic: true,
      })),
    devices: ({ deviceId }) =>
      page([
        {
          id: deviceId,
          createdAt: "2026-01-01T00:00:00.000Z",
          description: "existing",
          devicekey: `${String(deviceId).replace("-", "")}&existingkey`,
          hardware: HARDWARE,
          status: "active",
        },
      ]),
    createDevice: ({ createDeviceDevice: input }) => ({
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

  const graphql = (query) => {
    const fields = Object.keys(defaults).filter((name) =>
      new RegExp(`^\\s*${name}\\s*[({]`, "m").test(
        query.replace(/^[^{]*\{/, "\n"),
      ),
    );
    return fields.sort((a, b) => query.indexOf(a) - query.indexOf(b))[0];
  };

  const server = http.createServer(async (req, res) => {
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
      const { query, variables } = JSON.parse(body);
      const field = graphql(query);
      requests.push({
        at: Date.now(),
        path: pathname,
        field,
        variables,
        token,
      });
      const answer = (answers[field] ?? defaults[field])(
        variables ?? {},
        token,
      );
      if (answer instanceof ApiError) {
        return json(answer.status, {
          errors: [
            { message: answer.message, extensions: { code: answer.code } },
          ],
          ...(answer.status === 200 ? { data: { [field]: null } } : {}),
        });
      }
      return json(200, { data: { [field]: answer } });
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
  });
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

/** Returned by an answer to make the API refuse the request. */
export class ApiError {
  constructor(code, message, status = 200) {
    this.code = code;
    this.message = message;
    this.status = status;
  }
}
