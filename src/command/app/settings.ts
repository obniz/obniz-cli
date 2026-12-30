import { CliError } from "../../errors.js";
import type { DeviceInfo } from "../../libs/obnizio/device.js";

/** obniz Cloud says nothing when it leaves a setting out, so compare what is there afterwards. */
export function checkSettings(
  sent: Record<string, string>,
  { id, configs }: DeviceInfo,
) {
  const missing = Object.keys(sent).filter(
    (key) => (configs[key] ?? "") !== sent[key].trim(),
  );
  if (missing.length > 0) {
    throw new CliError(
      `The app is on ${id}, but obniz Cloud left out these settings: ${missing.join(", ")}. The app does not have them, or does not accept their values. A switch takes only on, and is off without it.`,
    );
  }
}
