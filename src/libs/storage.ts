import fs from "node:fs";
import path from "node:path";
import { getAppDataDir } from "./app_data_dir.js";

/** Small values that are kept between runs: the sign-in and the device of a failed "os flash-create". */
export class Storage {
  read(): Record<string, string | undefined> {
    try {
      return JSON.parse(fs.readFileSync(this.file(), "utf8")) ?? {};
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      const missing = code === "ENOENT" || code === "ENOTDIR";
      if (missing || error instanceof SyntaxError) return {};
      throw error;
    }
  }

  write(values: Record<string, string | undefined>) {
    const file = this.file();
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    // The file holds a token: only its owner may read it, and a run that is stopped halfway
    // must not leave a broken file.
    const temporary = `${file}.${process.pid}`;
    fs.writeFileSync(temporary, JSON.stringify(values), { mode: 0o600 });
    fs.renameSync(temporary, file);
  }

  set(key: string, value: string | null) {
    this.write({ ...this.read(), [key]: value ?? undefined });
  }

  get(key: string): string | undefined {
    return this.read()[key];
  }

  private file() {
    return path.join(getAppDataDir(), "storage.json");
  }
}

let storage: Storage | null = null;

export const getDefaultStorage = () => (storage ??= new Storage());
