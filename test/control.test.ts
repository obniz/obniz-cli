import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  fakeCloud,
  onlineDevice,
  runCli,
  startCli,
  temporaryDir,
} from "./support/cli.js";
import { ApiError, device, live, TOKEN } from "./support/fake_cloud.mjs";

// "obniz run" and the commands for single parts, with a simulated device that is online.

type Online = Awaited<ReturnType<typeof onlineDevice>>;

const ID = "1234-5678";
const env = { OBNIZ_TOKEN: TOKEN };

const call = async (command: string, online: Online, ...rest: string[]) =>
  await runCli([...command.split(" "), ...rest], { online, env });

describe.concurrent("device reboot", () => {
  /** A device that restarts: it is away for a while. */
  const reboot = async (seconds: number, statusAfterwards?: number) => {
    const refuse: { room?: number } = {};
    const online = await onlineDevice({
      refuse,
      answers: {
        "System Reboot": (_, { client }) => {
          refuse.room = 404;
          setTimeout(() => client.terminate(), 200);
          setTimeout(() => {
            refuse.room = statusAfterwards;
          }, seconds * 1000);
        },
      },
    });
    return { ...(await call(`device reboot ${ID}`, online)), online };
  };

  test("waits until the device is back", async () => {
    const { code, stdout, stderr, online } = await reboot(1);
    expect([stdout, stderr, code]).toEqual([`${ID} has restarted.\n`, "", 0]);
    const [first, second, ...others] = online.connections;
    expect(first.received).toEqual([["System Reboot"]]);
    expect(second.received).toEqual([]);
    expect(others).toEqual([]);
  });

  test("something else goes wrong meanwhile", async () => {
    const { code, stderr } = await reboot(0.1, 401);
    expect(stderr).toContain(`You may not control ${ID}.`);
    expect(code).toBe(3);
  });

  test("a device that is offline", async () => {
    const online = await onlineDevice({ refuse: { room: 404 } });
    const { code, stderr } = await call(`device reboot ${ID}`, online);
    expect(stderr).toContain(`${ID} is offline.`);
    expect(code).toBe(5);
  });
});

describe.concurrent("the commands for single parts", () => {
  test.each<[string, string, unknown[][]]>([
    [`io read ${ID} 3`, "on\n", [["IO InputOnece", 3]]],
    [`io write ${ID} 0 on`, `io0 of ${ID} is on.\n`, [["IO Output", 0, 1]]],
    [
      `io write ${ID} 11 off`,
      `io11 of ${ID} is off.\n`,
      [["IO Output", 11, 0]],
    ],
    [`ad read ${ID} 1`, "1.25 V\n", [["AD DoOnece", 1]]],
    [
      `pwm write ${ID} 2 25 --freq 50 --unit 1`,
      `io2 of ${ID} is on for 25 % at 50 Hz.\n`,
      [
        ["PWM Init", 1, 2],
        ["PWM SetFreq", 1, 0, 0, 0, 50],
        // 5000 microseconds
        ["PWM SetDuty", 1, 0, 0, 0x13, 0x88],
      ],
    ],
    [
      `i2c read ${ID} 0x68 3 --sda 4 --scl 5`,
      "0x01 0x02 0x03\n",
      [
        ["I2C Init", 0, 0, 4, 5, 0, 0x01, 0x86, 0xa0],
        ["I2C Read", 0, 0, 0x68, 0, 0, 0, 3],
      ],
    ],
    [
      `i2c write ${ID} 104 0x6b 0 --sda 4 --scl 5 --clock 400000`,
      "Wrote 0x6b 0x00 to 0x68.\n",
      [
        ["I2C Init", 0, 0, 4, 5, 0, 0x06, 0x1a, 0x80],
        ["I2C Write", 0, 0, 0x68, 0x6b, 0],
      ],
    ],
    [
      `uart write ${ID} AT --tx 6 --rx 7`,
      "Sent 2 bytes.\n",
      [
        ["Uart Init", 0, 6, 7, 0, 0x01, 0xc2, 0, 1, 8, 0, 0, 0, 0],
        ["Uart Send", 0, 0x41, 0x54],
      ],
    ],
    [
      `display print ${ID} Hi`,
      `${ID} shows: Hi\n`,
      [["Display Clear"], ["Display Print", 0x48, 0x69]],
    ],
    [
      `display clear ${ID}`,
      `The display of ${ID} is empty.\n`,
      [["Display Clear"]],
    ],
  ])("%s", async (command, output, expected) => {
    const online = await onlineDevice();
    const { code, stdout, stderr } = await call(command, online);
    expect([code, stdout, stderr]).toEqual([0, output, ""]);
    const [{ received, resets, token }] = online.connections;
    // How a pin is driven and pulled is set as well, in the way of obniz.js.
    const commands = received.filter(([name]) => !/^IO .*Type$/.test(name));
    expect(commands).toEqual(expected);
    // The outputs stay as they are.
    expect(resets).toBe(false);
    expect(token).toBe(TOKEN);
  });

  test.each([
    [`io read ${ID} 3`, { id: ID, pin: 3, value: true }],
    [`ad read ${ID} 1`, { id: ID, pin: 1, voltage: 1.25 }],
    [
      `i2c read ${ID} 0x68 2 --sda 4 --scl 5`,
      { id: ID, address: 0x68, data: [1, 2] },
    ],
  ])("%s --json", async (command, expected) => {
    const { stdout } = await call(command, await onlineDevice(), "--json");
    expect(JSON.parse(stdout)).toEqual(expected);
  });

  test("uart read shows what arrives in the time", async () => {
    const online = await onlineDevice({
      answers: {
        "Uart Init": () => [
          { uart0: { data: [...Buffer.from("tempe")] } },
          { uart0: { data: [...Buffer.from("rature 20℃")] } },
        ],
      },
    });
    const command = `uart read ${ID} --tx 6 --rx 7 --duration 0.5`;
    const { code, stdout } = await call(command, online);
    expect([code, stdout]).toEqual([0, "temperature 20℃\n"]);

    const nothing = await call(command, await onlineDevice());
    expect(nothing).toMatchObject({
      code: 0,
      stdout: "",
      stderr: "Nothing has arrived.\n",
    });
  });

  test.each([
    ["7.1.0", ["Ble 43", 1, 0x0c, 0x20, 2, 0, 1]],
    ["8.0.0", ["Ble StopScan"]],
  ])("ble scan with obnizOS %s", async (firmware, stop) => {
    const command = `ble scan ${ID} --duration 0.5`;
    const online = await onlineDevice({ firmware });
    const { code, stdout } = await call(command, online);
    expect(stdout).toBe(
      "ADDRESS       RSSI  NAME\n010203040506  -60   ビーコン\n",
    );
    expect(code).toBe(0);
    // The scan is stopped. The controller stays on: the next program could not switch it on again.
    expect(online.connections[0].received.at(-1)).toEqual(stop);

    const json = await call(
      command,
      await onlineDevice({ firmware }),
      "--json",
    );
    expect(JSON.parse(json.stdout)).toEqual([
      expect.objectContaining({
        address: "010203040506",
        rssi: -60,
        name: "ビーコン",
        advertisement: "0d09e38393e383bce382b3e383b3",
      }),
    ]);
  });

  test.each([
    [`io read ${ID} 12`, 2, `${ID} (obnizb1) has no io12, only io0, io1,`],
    [`ad read ${ID} 12`, 2, `${ID} (obnizb1) has no ad12, only ad0, ad1,`],
    [`pwm write ${ID} 0 5 --unit 6`, 2, "has no pwm6, only pwm0, pwm1,"],
    [`i2c read ${ID} 1 1 --sda 4 --scl 12`, 2, "has no io12, only"],
  ])("%s names what there is", async (command, expected, message) => {
    const online = await onlineDevice();
    const { code, stdout, stderr } = await call(command, online);
    expect(stderr).toContain(message);
    expect([code, stdout]).toEqual([expected, ""]);
    expect(online.connections[0].received).toEqual([]);
  });

  test("a device without a display", async () => {
    const online = await onlineDevice({ hardware: "esp32w" });
    const { code, stderr } = await call(`display print ${ID} Hi`, online);
    expect(stderr).toBe(`error: ${ID} (esp32w) has no display.\n`);
    expect(code).toBe(1);
  });

  test.each([
    [`io write ${ID} 0 on`, "IO Output", "io0", "voltage is too low"],
    [`i2c read ${ID} 1 1 --sda 4 --scl 5`, "I2C Read", "i2c0", "no answer"],
  ])(
    "%s fails when the device says so",
    async (command, name, part, message) => {
      const online = await onlineDevice({
        answers: { [name]: () => ({ [part]: { error: { message } } }) },
      });
      const { code, stdout, stderr } = await call(command, online);
      expect(stderr).toBe(`error: ${part}: ${message}\n`);
      expect([code, stdout]).toEqual([1, ""]);
    },
  );

  // The command would wait for an answer for 30 seconds.
  test("an error of the device is the end, even without an answer", async () => {
    const error = { message: "it encountered an error" };
    const online = await onlineDevice({
      answers: { "IO InputOnece": () => ({ debug: { error } }) },
    });
    const { code, stdout, stderr } = await call(`io read ${ID} 0`, online);
    expect(stderr).toBe("error: it encountered an error\n");
    expect([code, stdout]).toEqual([1, ""]);
  }, 20_000);

  test("Node.js with --no-deprecation", async () => {
    const online = await onlineDevice();
    const { code, stdout, stderr } = await runCli(["io", "read", ID, "0"], {
      online,
      env: { ...env, NODE_OPTIONS: "--no-deprecation" },
    });
    expect([code, stdout, stderr]).toEqual([0, "on\n", ""]);
  });
});

describe.concurrent("a device that cannot be controlled", () => {
  const command = `io read ${ID} 0`;

  test("offline, unknown or being updated", async () => {
    const online = await onlineDevice({ refuse: { cloud: 404 } });
    const cloud = await fakeCloud({}, [
      device(ID, { deviceLiveInfo: live(false) }),
      device("0000-0001", { deviceLiveInfo: live(true, { otaProgress: 50 }) }),
    ]);
    const ask = async (id: string) =>
      await runCli(["io", "read", id, "0"], { online, cloud, env });

    const offline = await ask(ID);
    expect(offline.stderr).toContain(`${ID} is offline.`);
    expect(offline.code).toBe(5);

    const updating = await ask("0000-0001");
    expect(updating.stderr).toContain("0000-0001 is updating its obnizOS.");
    expect(updating.code).toBe(5);

    const unknown = await ask("9999-9999");
    expect(unknown.stderr).toContain("9999-9999 was not found");
    expect(unknown.code).toBe(4);
  });

  test("offline, and the token may not ask for devices", async () => {
    const online = await onlineDevice({ refuse: { cloud: 404 } });
    const devices = () => new ApiError("BAD_TOKEN_TYPE", "wrong token");
    const cloud = await fakeCloud({ devices });
    const { code, stderr } = await runCli(command.split(" "), {
      online,
      cloud,
      env,
    });
    expect(stderr).toContain(`${ID} is offline.`);
    expect(code).toBe(5);
  });

  test("no permission", async () => {
    const online = await onlineDevice({ refuse: { room: 401 } });
    const { code, stderr } = await call(command, online);
    expect(stderr).toContain("needs the permission device_control");
    expect(code).toBe(3);
  });

  test("not signed in", async () => {
    const { code, stderr } = await runCli(command.split(" "));
    expect(stderr).toContain("Not signed in");
    expect(code).toBe(3);
  });

  test("obniz Cloud cannot be reached, or does not work", async () => {
    const unreachable = await runCli(command.split(" "), { env });
    expect(unreachable.stderr).toContain("Cannot reach 127.0.0.1:9: ");
    expect(unreachable.code).toBe(1);

    const online = await onlineDevice({ refuse: { cloud: 503 } });
    const broken = await call(command, online);
    expect(broken.stderr).toMatch(/^error: Cannot reach .*: HTTP 503\n$/);
    expect(broken.code).toBe(1);
  });
});

describe.concurrent("run", () => {
  /** Runs this code, which is the content of the file. */
  const start = (
    code: string,
    { online, args = [] }: { online: Online; args?: string[] },
  ) => {
    const home = temporaryDir();
    fs.writeFileSync(path.join(home, "code.mjs"), code);
    const command = ["run", ID, "code.mjs", ...args];
    return startCli(command, { online, env, home });
  };

  const BLINK = `
export default async (obniz) => {
  obniz.io0.output(true);
  console.log("on");
  const voltage = await obniz.ad1.getWait();
  obniz.io0.output(false);
  return { voltage };
};
`;

  test("runs the code, and resets the device after it", async () => {
    const online = await onlineDevice();
    const { code, stdout, stderr } = await start(BLINK, { online }).finished;
    expect(stdout).toBe("on\n{ voltage: 1.25 }\n");
    expect(stderr).toBe(`Connected to ${ID} (obnizb1, obnizOS 7.1.0).\n`);
    expect(code).toBe(0);
    expect(online.connections).toEqual([
      expect.objectContaining({
        resets: true,
        received: [
          ["IO Output", 0, 1],
          ["AD DoOnece", 1],
          ["IO Output", 0, 0],
        ],
      }),
    ]);
  });

  test("--json leaves stdout to the result", async () => {
    const online = await onlineDevice();
    const args = ["--json"];
    const { stdout, stderr } = await start(BLINK, { online, args }).finished;
    expect(JSON.parse(stdout)).toEqual({ voltage: 1.25 });
    expect(stderr).toContain("on\n");

    const nothing = "export default () => {}";
    expect(
      (await start(nothing, { online: await onlineDevice(), args }).finished)
        .stdout,
    ).toBe("null\n");
  });

  test("accepts a CommonJS file", async () => {
    const home = temporaryDir();
    fs.writeFileSync(
      path.join(home, "code.cjs"),
      `module.exports = async (obniz) => obniz.hw;`,
    );
    const { stdout } = await runCli(["run", ID, "code.cjs"], {
      online: await onlineDevice(),
      env,
      home,
    });
    expect(stdout).toBe("obnizb1\n");
  });

  test("the code can close the connection by itself, or keep the outputs", async () => {
    const online = await onlineDevice();
    const { code, stdout } = await start(
      `export default async (obniz) => {
        obniz.resetOnDisconnect(false);
        await obniz.pingWait();
        await obniz.closeWait();
        await new Promise((resolve) => setTimeout(resolve, 200));
        return "closed";
      };`,
      { online },
    ).finished;
    expect([code, stdout]).toEqual([0, "closed\n"]);
    expect(online.connections[0].resets).toBe(false);
  });

  test("an error in the code shows its line", async () => {
    const online = await onlineDevice();
    const { code, stderr } = await start(
      `export default async (obniz) => {
  await obniz.nothing.getWait();
};`,
      { online },
    ).finished;
    expect(stderr).toMatch(
      /code\.mjs:2\r?\n {2}await obniz\.nothing\.getWait\(\);/,
    );
    expect(stderr).toContain("TypeError: Cannot read properties of undefined");
    expect(code).toBe(1);
    expect(online.connections[0].resets).toBe(true);
  });

  test("a file that cannot be loaded never touches the device", async () => {
    const online = await onlineDevice();
    const { code, stderr } = await start(
      `export default async (obniz) => {
  obniz.io0.output(true;
};`,
      { online },
    ).finished;
    expect(stderr).toMatch(/code\.mjs:2\r?\n {2}obniz\.io0\.output\(true;/);
    expect(stderr).toContain("SyntaxError");
    expect(code).toBe(1);

    const wrong = await start("export const main = 1;", { online }).finished;
    expect(wrong.stderr).toContain("code.mjs must export a function");
    expect(wrong.code).toBe(2);

    const missing = await call(`run ${ID} missing.mjs`, online);
    expect(missing.stderr).toContain("missing.mjs does not exist");
    expect(missing.code).toBe(2);
    expect(online.connections).toEqual([]);
  });

  const FOREVER = `
export default async (obniz) => {
  obniz.io0.output(true);
  await new Promise(() => {});
};
`;

  test("stops when the time is up", async () => {
    const online = await onlineDevice();
    // This includes the time to connect, which is long on a busy computer.
    const args = ["--timeout", "4"];
    const { code, stderr } = await start(FOREVER, { online, args }).finished;
    expect(stderr).toContain("within 4 seconds");
    expect(code).toBe(6);
    expect(online.connections[0]).toMatchObject({
      received: [["IO Output", 0, 1]],
      resets: true,
    });
  });

  test("stops when the connection is lost", async () => {
    const online = await onlineDevice({
      answers: { "IO Output": (_, { client }) => client.close(1000) },
    });
    const { code, stderr } = await start(FOREVER, { online }).finished;
    expect(stderr).toContain(`The connection to ${ID} was lost.`);
    expect(code).toBe(5);
  });

  test("keeps others out of the device while it runs", async () => {
    const online = await onlineDevice();
    const running = start(FOREVER, { online });
    await running.waitFor(/Connected/);
    const other = await call(`io read ${ID} 0`, online);
    expect(other.stderr).toContain(`${ID} is in use`);
    expect(other.code).toBe(7);

    running.child.kill();
    await running.finished;
    expect((await call(`io read ${ID} 0`, online)).code).toBe(0);
  });
});
