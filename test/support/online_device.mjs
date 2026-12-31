// A stand-in for a device that is online: the servers of obniz Cloud to which obniz.js connects,
// and behind them the device itself. They answer like the real ones.

import http from "node:http";
import Obniz from "obniz";
import { WebSocketServer } from "ws";
import { createDeviceLua } from "./device_lua.mjs";

/** Splits the binary data of obniz.js into commands: { name: "IO Output", payload: [0, 1] } */
function* read(data) {
  const manager = Obniz.getWsCommandModule();
  let rest = new Uint8Array(data);
  while (rest.length) {
    const { module, func, payload, next } = manager.dequeueOne(rest);
    const [group, numbers] = Object.entries(manager.commands).find(
      ([, command]) => command.module === module,
    );
    const name = Object.keys(numbers).find(
      (key) => key.startsWith("_Command") && numbers[key] === func,
    );
    yield {
      name: `${group} ${name ?? func}`.replaceAll(/WSCommand|_Command/g, ""),
      payload: [...payload],
    };
    rest = next;
  }
}

/** What a device does with a command when nothing else is said. */
const defaults = {
  "System PingPong": (payload) => ({
    system: { pong: { key: payload.slice(8) } },
  }),
  "IO InputOnece": ([pin]) => ({ [`io${pin}`]: true }),
  "AD DoOnece": ([pin]) => ({ [`ad${pin}`]: 1.25 }),
  "I2C Read": ([unit, , address, ...length]) => ({
    [`i2c${unit}`]: {
      mode: "master",
      address,
      data: Array.from({ length: length.at(-1) }, (_, i) => i + 1),
    },
  }),
  "Ble 43": bluetooth,
  "Ble Scan": () => ({
    ble: {
      scan_result: {
        address: "010203040506",
        address_type: "random",
        ble_event_type: "connectable_advertisemnt",
        rssi: -60,
        adv_data: BEACON,
        scan_resp: [],
      },
    },
  }),
};

/** What the only Bluetooth device around sends: its name. */
const BEACON = [0x0d, 0x09, ...Buffer.from("ビーコン")];

/**
 * The Bluetooth controller of obnizOS 3 to 7: it accepts every command, and finds one beacon when it
 * scans. For obnizOS 8, "Ble Scan" is enough.
 */
function bluetooth([, low, high, , enable]) {
  const event = (...data) => ({ ble: { hci: { read: { data } } } });
  const done = event(4, 0x0e, 12, 1, low, high, 0, ...Array(8).fill(9));
  const startsScan = low === 0x0c && high === 0x20 && enable;
  if (!startsScan) return done;
  const address = [6, 5, 4, 3, 2, 1];
  const report = [0x02, 1, 0, 1, ...address, BEACON.length, ...BEACON, 196];
  return [done, event(4, 0x3e, report.length, ...report)];
}

/**
 * @typedef {object} Connection
 * @property {string} id Of the device. All of them have the same Lua and files.
 * @property {import("ws").WebSocket} client
 * @property {boolean} isOpen
 * @property {string | null} token
 * @property {boolean} [resets] Whether the device is reset when the connection ends.
 * @property {[command: string, ...payload: number[]][]} received
 */

const idIn = (url) => /\d{4}-\d{4}/.exec(url)?.[0];

/**
 * Starts the servers with one device.
 *
 * @param {object} options
 * @param {string} [options.hardware]
 * @param {string} [options.firmware] The version of obnizOS.
 * @param {Record<string, number | undefined>} [options.refuse] The HTTP status with which obniz Cloud
 * (`cloud`), or the server that has the device (`room`), refuses every connection, or with which both
 * refuse those to one obnizID.
 * @param {Record<string, (payload: number[], connection: Connection) => unknown>} [options.answers]
 * What the device sends after a command, instead of the default.
 * @param {Record<string, string | number[]>} [options.files] What is in its storage. Names in
 * capital letters.
 * @param {number} [options.space] The size of the storage. 0 is a device without one.
 */
export async function startOnlineDevice({
  hardware = "obnizb1",
  firmware = "7.1.0",
  refuse = {},
  answers = {},
  files = {},
  space = 0x8d000,
} = {}) {
  /** @type {Connection[]} */
  const connections = [];
  const counts = { atOnce: 0 };
  const servers = [];
  const lua = await createDeviceLua({ firmware, files, space });
  const all = { ...defaults, ...lua.answers, ...answers };
  const listen = async (kind, onConnection) => {
    const sockets = new WebSocketServer({ noServer: true });
    const server = http.createServer();
    server.on("upgrade", (request, socket, head) => {
      const status = refuse[kind] ?? refuse[idIn(request.url)];
      if (!status) {
        return sockets.handleUpgrade(request, socket, head, (client) =>
          onConnection(client, new URL(request.url, "http://localhost")),
        );
      }
      socket.end(
        `HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
      );
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    servers.push({ server, sockets });
    return `ws://127.0.0.1:${server.address().port}`;
  };

  const room = await listen("room", (client, { pathname, searchParams }) => {
    const send = (message) => client.send(JSON.stringify([message]));
    const id = idIn(pathname);
    if (connections.some((other) => other.isOpen && other.id === id)) {
      const code = "NO_AVAILABLE_WS";
      send({ debug: { error: { code, message: "is connected (it's max)" } } });
      return client.close(1000);
    }
    const connection = {
      id,
      client,
      isOpen: true,
      token: searchParams.get("access_token"),
      received: [],
    };
    connections.push(connection);
    const open = connections.filter(({ isOpen }) => isOpen).length;
    counts.atOnce = Math.max(counts.atOnce, open);
    // Everything but the answer to a ping goes through the Lua.
    const sendAll = (messages) => {
      for (const message of messages) {
        if (message.system?.pong || lua.mayLeave()) send(message);
      }
    };
    const timer = setInterval(() => sendAll(lua.loop()), 10);
    client.on("close", () => {
      connection.isOpen = false;
      clearInterval(timer);
    });
    client.on("message", (data, isBinary) => {
      // Text is for obniz Cloud itself.
      if (!isBinary) {
        for (const { ws } of JSON.parse(data)) {
          connection.resets = ws.reset_obniz_on_ws_disconnection;
        }
        return;
      }
      // The device is farther away. It does not get what is still on its way when the connection ends.
      setTimeout(() => connection.isOpen && receive(data), 20);
    });
    const receive = (data) => {
      for (const { name, payload } of read(data)) {
        if (name !== "System PingPong") {
          connection.received.push([name, ...payload]);
        }
        const answer = all[name]?.(payload, connection);
        if (answer) sendAll([answer].flat());
      }
    };
    send({ ws: { ready: true, obniz: { hw: hardware, firmware } } });
  });

  const url = await listen("cloud", (client, { pathname }) => {
    client.send(JSON.stringify([{ ws: { redirect: room + pathname } }]));
  });

  return {
    /** Every connection that was let in, with what the device has received. */
    connections,
    /** The most connections that were open at the same time. */
    counts,
    /** The files in its storage. */
    storage: lua.storage,
    env: { OBNIZ_SERVER: url },
    close: () => {
      for (const { server, sockets } of servers) {
        for (const client of sockets.clients) client.terminate();
        server.closeAllConnections();
        server.close();
      }
    },
  };
}
