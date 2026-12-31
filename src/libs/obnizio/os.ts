import fs from "node:fs";
import path from "node:path";
import semver from "semver";
import { CliError, ExitCode } from "../../errors.js";
import type { ObnizOsSelect } from "../../types.js";
import { getLogger } from "../logger/index.js";
import filepath from "./filepath.js";
import { contact } from "./request.js";
import { getClientSdk } from "./sdk.js";

/** Versions that are not public are only visible with a sign-in or API key that may use them. */
type Visibility = "public" | null;

export default class OS {
  public static async list(
    hardware: string,
    visibility: Visibility = null,
    token?: string,
  ) {
    const sdk = getClientSdk(visibility === "public" ? null : token);
    const { os } = await sdk.getOsVersions({ hardware });
    return os.filter((version) => version !== null);
  }

  public static async hardwares(visibility: Visibility = null, token?: string) {
    const sdk = getClientSdk(visibility === "public" ? null : token);
    const { hardwares } = await sdk.getHardwares();
    return hardwares.filter((hardware) => hardware !== null);
  }

  public static async latestPublic(hardware: string) {
    const versions = await this.list(hardware, "public");
    // They are not always in order. This leaves out the betas.
    const latest = semver.maxSatisfying(
      versions.map(({ version }) => version),
      "*",
    );
    if (!latest) {
      throw new CliError(
        `No obnizOS was found for the hardware ${hardware}. 'obniz os list' shows what is available.`,
        ExitCode.NotFound,
      );
    }
    return latest;
  }

  public static async os(hardware: string, version: string, token?: string) {
    const versions = await this.list(hardware, null, token);
    const found = versions.find((v) => v.version === version);
    if (!found) {
      throw new CliError(
        `obnizOS ${version} was not found for the hardware ${hardware}. 'obniz os list -h ${hardware}' shows what is available.`,
        ExitCode.NotFound,
      );
    }
    return found;
  }

  /** Downloads the files of an obnizOS, unless an earlier run has done so. */
  public static async prepareLocalFile(
    { hardware, version }: ObnizOsSelect,
    token?: string,
  ) {
    const logger = getLogger();
    const files = {
      app_path: filepath(hardware, version, "app"),
      bootloader_path: filepath(hardware, version, "bootloader"),
      partition_path: filepath(hardware, version, "partition"),
      ota_data_path: filepath(hardware, version, "ota_data"),
    };
    logger.log(`Downloading files from obnizCloud`);
    if (!Object.values(files).every((file) => fs.existsSync(file))) {
      const os = await this.os(hardware, version, token);
      await download(os.app_url, files.app_path);
      await download(os.bootloader_url, files.bootloader_path);
      await download(os.partition_url, files.partition_path);
      if (os.ota_data_initial_url) {
        await download(os.ota_data_initial_url, files.ota_data_path);
      } else {
        // obniz Cloud does not have it for older versions. It is always the same: empty.
        save(Buffer.alloc(0x2000, 0xff), files.ota_data_path);
      }
    }
    logger.log(`Download finished`);
    return files;
  }
}

async function download(url: string, file: string) {
  getLogger().debug(`Downloading ${path.basename(file)}`);
  const response = await contact(url);
  if (!response.ok) {
    throw new CliError(
      `Could not download obnizOS from ${new URL(url).host} (HTTP ${response.status}).`,
    );
  }
  save(Buffer.from(await response.arrayBuffer()), file);
}

function save(content: Buffer, file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Only complete files get the final name: later runs take them without checking.
  const temporary = `${file}.${process.pid}`;
  fs.writeFileSync(temporary, content);
  fs.renameSync(temporary, file);
}
