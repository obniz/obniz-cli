import os from "node:os";
import path from "node:path";

let chosen: string | null = null;

/** Makes a program that uses this package keep everything in a folder of its own. */
export const setAppDataDir = (dir: string) => {
  chosen = dir;
};

/** Where the sign-in is kept. */
export const getAppDataDir = () =>
  chosen ?? userDir("XDG_CONFIG_HOME", ".config", "APPDATA", "Roaming");

/** Where downloaded obnizOS files are kept. It can be deleted at any time. */
export const getCacheDir = () =>
  chosen
    ? path.join(chosen, "temp")
    : path.join(
        userDir("XDG_CACHE_HOME", ".cache", "LOCALAPPDATA", "Local"),
        "obnizos",
      );

function userDir(
  xdgVariable: string,
  unixDir: string,
  windowsVariable: string,
  windowsDir: string,
) {
  const windows = process.platform === "win32";
  const given = process.env[windows ? windowsVariable : xdgVariable];
  const base =
    given && path.isAbsolute(given)
      ? given
      : windows
        ? path.join(os.homedir(), "AppData", windowsDir)
        : path.join(os.homedir(), unixDir);
  return path.join(base, "obniz");
}
