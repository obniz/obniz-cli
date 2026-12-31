import { chalkStderr as chalk } from "chalk";
import semver from "semver";
import type { SerialPort } from "serialport";
import { loadSerialPort } from "../../usb.js";
import { wait } from "../../wait.js";
import type {
  NetworkConfig,
  NetworkSettingsBefore3_5_0,
} from "../configure/index.js";

const baudRate = 115200;

interface InteractiveSerialOptions {
  portname: string;
  /** Everything that the device sends. */
  stdout: (text: string) => void;
  progress: (text: string, options?: { keep?: boolean }) => void;
}

export class ObnizOsInteractiveSerial {
  public portname: string;
  public stdout: InteractiveSerialOptions["stdout"];
  public progress: InteractiveSerialOptions["progress"];
  public serialport: SerialPort | undefined;

  public totalReceived = "";

  private _recvCallback: (() => void) | null = null;

  constructor(obj: InteractiveSerialOptions) {
    this.portname = obj.portname;
    this.stdout = obj.stdout;
    this.progress = obj.progress;
  }

  public async open() {
    const SerialPort = await loadSerialPort();
    return new Promise<void>((resolve, reject) => {
      this.serialport = new SerialPort({ path: this.portname, baudRate });

      this.serialport.on("open", () => {
        // open logic
        this.serialport?.set({ rts: false, dtr: false });
        this.serialport?.on("readable", () => {
          const received = this.serialport?.read()?.toString("utf-8") || "";
          this.totalReceived += received;
          this.stdout(received);
          if (this._recvCallback) {
            this._recvCallback();
          }
        });
        resolve();
      });

      this.serialport.on("error", (err) => {
        this.stdout(`${err}`);
        reject(err);
      });
    });
  }

  public async close() {
    const serialport = this.serialport;
    if (!serialport?.isOpen) return;
    await new Promise<void>((resolve) => serialport.close(() => resolve()));
  }

  public clearReceived() {
    this.totalReceived = "";
  }
  /** Restarts the device. */
  public async reset() {
    await this.setSignals({ dtr: false, rts: false });
    await this.setSignals({ dtr: false, rts: true });
    await wait(100);
    await this.setSignals({ dtr: false, rts: false });
  }

  private async setSignals(signals: { dtr: boolean; rts: boolean }) {
    await new Promise<void>((resolve, reject) => {
      this.serialport?.set(signals, (error) =>
        error ? reject(error) : resolve(),
      );
    });
  }

  /** Waits until the device has sent the text. Only one wait can run at a time. */
  public async waitFor(key: string | RegExp, timeout = 20 * 1000) {
    const received = () =>
      typeof key === "string"
        ? this.totalReceived.includes(key)
        : key.test(this.totalReceived);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this._recvCallback = null;
        reject(new Error(`Timeout. waiting for ${key}`));
      }, timeout);
      this._recvCallback = () => {
        if (!received()) return;
        clearTimeout(timer);
        this._recvCallback = null;
        resolve();
      };
      this._recvCallback();
    });
  }

  public async detectedObnizOSVersion() {
    let tryCount = 0;
    while (true) {
      try {
        await this.waitFor(`obniz ver:`, 3 * 1000);
        await this.waitFor(`obniz id:`, 3 * 1000);
        await wait(100); // the rest of the line may still be on its way

        const verLine = this._searchLine("obniz ver:");
        if (!verLine) {
          throw new Error(
            `Failed to check obnizOS version. Subsequent flows can be failed.`,
          );
        }
        const version = semver.clean(verLine.split("obniz ver: ")[1]) || "";

        const obnizIDLine = this._searchLine("obniz id:");
        if (!obnizIDLine) {
          throw new Error();
        }
        const obnizId = obnizIDLine.split("obniz id: ")[1].trim();
        return {
          version,
          obnizId,
        };
      } catch {
        ++tryCount;
        if (tryCount <= 2) {
          await this.reset(); // force print DeviceKey
          await wait(2 * 1000);
          this.progress(
            chalk.yellow(
              `Could you reset your device? Can you press reset button?`,
            ),
          );
        } else if (tryCount === 3) {
          this.progress(
            chalk.yellow(`Seems bad. Trying ReOpening Serial Port`),
          );
          await this._tryCloseOpenSerial();
        } else {
          // TimedOut
          throw new Error(`Timed out. Target device seems not in normal mode.`);
        }
      }
    }
  }

  /**
   * <3.5.0
   */
  public async waitForSettingMode() {
    let tryCount = 0;
    while (true) {
      try {
        await this.waitFor(`Press 's' to setting mode`, 3 * 1000);
        break;
      } catch {
        ++tryCount;
        if (tryCount <= 2) {
          await this.reset(); // force print DeviceKey
          await wait(2 * 1000);
          this.progress(
            chalk.yellow(
              `Could you reset your device? Can you press reset button?`,
            ),
          );
        } else if (tryCount === 3) {
          this.progress(
            chalk.yellow(`Seems bad. Trying ReOpening Serial Port`),
          );
          await this._tryCloseOpenSerial();
        } else {
          // TimedOut
          throw new Error(`Timed out. Target device seems not in normal mode.`);
        }
      }
    }
  }

  /**
   * >= 3.5.0
   */
  public async enterMenuMode() {
    this.clearReceived();
    let i = 0;
    while (true) {
      try {
        this.send(`menu`);
        await this.waitFor("Input number >>", 3 * 1000);
        return;
      } catch {
        // do nothing
      }

      i++;
      if (i > 6) {
        throw new Error(`Failed to entering menu`);
      }
      this.progress(chalk.yellow(`Entering menu ... (try ${i} times)`), {
        keep: true,
      });
      await this.reset();
      await wait(3 * 1000);
    }
  }

  /**
   * Sending a text
   * @param text
   */
  public send(text: string) {
    try {
      this.serialport?.write(`${text}`);
    } catch (e) {
      this.stdout("" + e);
    }
  }

  /**
   * Setting a Devicekey.
   * @param devicekey
   */
  public async setDeviceKey(devicekey: string) {
    const obnizid = devicekey.split("&")[0];
    this.progress(`Setting Devicekey obnizID=${chalk.green(obnizid)}`);
    let tryCount = 0;
    while (true) {
      if (this.totalReceived.indexOf(`obniz id: `) >= 0) {
        if (
          this.totalReceived.indexOf(`obniz id: ${obnizid}`) >= 0 ||
          this.totalReceived.indexOf(`obniz id:  ${obnizid}`) >= 0
        ) {
          this.progress(
            chalk.yellow(
              `This device is already configured as obnizID ${obnizid}`,
            ),
          );
          return;
        } else {
          throw new Error(
            `This device already configured with different device key. use 'os:erase' to flash your new devicekey`,
          );
        }
      }
      this.send(`\n`);
      try {
        await this.waitFor("DeviceKey", 3 * 1000);
        await wait(1000);
        break;
      } catch {
        ++tryCount;
        if (tryCount <= 5) {
          await this.reset(); // force print DeviceKey
          await wait(2 * 1000);
          this.progress(
            chalk.yellow(
              `Failed Setting devicekey ${tryCount} times. Device seems not launched. Reset the connected device to wake up as Normal Mode`,
            ),
            { keep: true },
          );
        } else if (tryCount === 6) {
          this.progress(
            chalk.yellow(
              `Failed Setting devicekey ${tryCount} times. Device seems not launched. Trying ReOpening Serial Port`,
            ),
            { keep: true },
          );
          await this._tryCloseOpenSerial();
        } else {
          // TimedOut
          throw new Error(
            `Device seems not launched. Reset the connected device to wake up as Normal Mode`,
          );
        }
      }
    }
    this.send(`${devicekey}\n`);
    try {
      // One or two spaces, depending on the version of obnizOS.
      await this.waitFor(new RegExp(`obniz id: {1,2}${obnizid}`), 10 * 1000);
    } catch {
      throw new Error(
        `Written obniz id not confirmed. maybe success otherwise failed.`,
      );
    }
    await wait(1000); // time to save the key before the restart
    await this.reset();
  }

  /**
   * Setting Network Type.
   * @param json
   */
  public async setAllFromMenu(json: NetworkConfig) {
    this.progress(`Entering menu`);
    await this.enterMenuMode();

    // select json menu
    this.progress(`Selecting menu`);
    this.clearReceived();
    this.send(`2`); // Configure all from data
    this.send(`\n`);
    await this.waitFor("Network Setting JSON", 10 * 1000);
    await this.waitFor("Input text >>", 10 * 1000);

    // send json
    this.progress(`Sending JSON`);
    this.clearReceived();
    this.send(JSON.stringify(json));
    this.send("\n");

    // check accepted
    await this.waitFor("Rebooting", 10 * 1000);
  }

  /**
   * Setting Network Type.
   * @param type
   */
  public async setNetworkType(type: "wifi" | "ethernet" | "cellular") {
    this.progress(`Setting Network Type`);
    await this.waitForSettingMode();
    await this.waitFor("Input char >>", 10 * 1000);
    this.clearReceived();
    this.send(`s`);
    await this.waitFor("-----Select Setting-----", 10 * 1000);
    await this.waitFor("Input number >>", 10 * 1000);
    this.clearReceived();
    this.send(`1`); // Interface
    const interfaces = ["wifi", "ethernet", "cellular"];
    const index = interfaces.indexOf(type);
    if (index < 0) {
      throw new Error(`unknown interface type ${type}`);
    }
    this.send(`${index}`);
  }

  /**
   * Setting WiFi
   * @param obj
   */
  public async setWiFi(setting: NetworkSettingsBefore3_5_0) {
    this.progress(`Setting Wi-Fi`);
    let version = "";
    try {
      const info = await this.detectedObnizOSVersion();
      version = info.version;
    } catch {
      this.progress(
        chalk.yellow(
          "Failed to check obnizOS version. Subsequent flows can be failed.",
        ),
      );
    }

    if (semver.satisfies(version, ">=3.4.2")) {
      // Interface
      await this.waitFor("-----Select Interface-----", 30 * 1000);
      await this.waitFor("Input number >>", 10 * 1000);
      this.send(`0`);
      this.clearReceived();
    }

    // SSID
    await this.waitFor("--- Select SSID Number ---", 30 * 1000);
    await this.waitFor("Input number >>", 10 * 1000);
    const line = this._searchLine("-- Other Network --");
    if (!line) {
      throw new Error(`Not Supported OS`);
    }
    let leftside = line.split(":")[0];
    leftside = leftside.replace("-", "");
    const indexNumber = parseInt(leftside);
    if (isNaN(indexNumber)) {
      throw new Error(`Failed to parse serial console. LINE="${line}"`);
    }
    this.send(`${indexNumber}\n`);
    this.clearReceived();
    if (semver.satisfies(version, "<3.4.2")) {
      // Hidden
      await this.waitFor("--- Hidden SSID ---", 10 * 1000);
      await this.waitFor("Input number >>", 10 * 1000);
      if (setting.hidden) {
        this.send(`1`);
      } else {
        this.send(`0`);
      }
      this.clearReceived();
    }
    await this.waitFor("--- SSID ---", 10 * 1000);
    await this.waitFor("Input text >>", 10 * 1000);
    this.send(`${setting.ssid}\n`);
    this.clearReceived();

    // Password
    await this.waitFor("--- Password ---", 10 * 1000);
    await this.waitFor("Input text >>", 10 * 1000);
    this.send(`${setting.password}\n`);
    this.clearReceived();

    // DHCP
    await this.waitFor("--- select Network ---", 10 * 1000);
    await this.waitFor("Input number >>", 10 * 1000);
    if (setting.dhcp === false) {
      this.send(`1`);
      this.clearReceived();

      await this.waitFor("--- IP Address ---", 10 * 1000);
      await this.waitFor("Input address >>", 10 * 1000);
      this.send(`${setting.static_ip}\n`);
      this.clearReceived();

      await this.waitFor("--- Default Gateway ---", 10 * 1000);
      await this.waitFor("Input address >>", 10 * 1000);
      this.send(`${setting.default_gateway}\n`);
      this.clearReceived();

      await this.waitFor("--- Subnet Mask ---", 10 * 1000);
      await this.waitFor("Input address >>", 10 * 1000);
      this.send(`${setting.subnetmask}\n`);
      this.clearReceived();

      await this.waitFor("--- DNS Address ---", 10 * 1000);
      await this.waitFor("Input address >>", 10 * 1000);
      this.send(`${setting.dns}\n`);
      this.clearReceived();
    } else {
      this.send(`0`);
      this.clearReceived();
    }

    // PROXY
    await this.waitFor("--- Proxy Setting ---", 10 * 1000);
    await this.waitFor("Input number >>", 10 * 1000);
    if (setting.proxy) {
      this.send(`1`);
      this.clearReceived();

      await this.waitFor("--- Proxy Config ---", 10 * 1000);
      await this.waitFor("Input text >>", 10 * 1000);
      this.send(`${setting.proxy_address}\n`);
      this.clearReceived();

      await this.waitFor("--- Proxy Port ---", 10 * 1000);
      await this.waitFor("Input number >>", 10 * 1000);
      this.send(`${setting.proxy_port}\n`);
      this.clearReceived();
    } else {
      this.send(`0`);
      this.clearReceived();
    }

    await this.waitFor("Wi-Fi Connecting SSID", 10 * 1000);
    this.progress(chalk.green("Suceeded"));
  }

  private async _tryCloseOpenSerial() {
    await this.close();
    await this.open();
  }

  private _searchLine(text: string): string | null {
    for (const line of this.totalReceived.split("\n")) {
      if (line.indexOf(text) >= 0) {
        return line;
      }
    }
    return null;
  }
}
