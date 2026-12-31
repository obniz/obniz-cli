import { text } from "node:stream/consumers";
import { chalkStderr } from "chalk";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";

/** So many devices at the same time. */
const AT_ONCE = 5;

/** Whether it is more than one obnizID: "1234-5678,8765-4321", or "-" for those on stdin. */
export const isList = (ids: string) => ids === "-" || /[\s,]/.test(ids);

/** The obnizIDs in such a list, each of them once. */
export async function readIds(
  given: string,
  obnizId: z.core.$ZodType,
): Promise<string[]> {
  const list = given === "-" ? await text(process.stdin) : given;
  const ids = list.split(/[\s,]+/).filter(Boolean);
  if (ids.length === 0) {
    const place = given === "-" ? " on stdin" : "";
    throw new CliError(`There is no obnizID${place}.`, ExitCode.Usage);
  }
  const all = ids.map((id) => {
    const { data, error } = z.safeParse(obnizId, id);
    if (!error) return data as string;
    throw new CliError(`${id} ${error.issues[0].message}`, ExitCode.Usage);
  });
  return [...new Set(all)];
}

type Outcome<Result> =
  | { id: string; result: Result }
  | { id: string; error: string; exitCode: ExitCode };

/** Goes on with the others when something fails with one of them. */
export async function forEachDevice<Result>(
  ids: string[],
  {
    run,
    show,
  }: { run(id: string): Promise<Result>; show(result: Result): void },
): Promise<{ all: Outcome<Result>[]; failure?: CliError }> {
  const all: Outcome<Result>[] = [];
  const failed: { id: string; exitCode: ExitCode }[] = [];
  const queue = ids.entries();
  const work = async () => {
    for (const [index, id] of queue) {
      try {
        const result = await run(id);
        withId(id, () => show(result));
        all[index] = { id, result };
      } catch (error) {
        getLogger().debug(error);
        const { message } = error as Error;
        const exitCode =
          error instanceof CliError ? error.exitCode : ExitCode.Failure;
        withId(id, () => console.error(chalkStderr.red(`error: ${message}`)));
        all[index] = { id, error: message, exitCode };
        failed.push({ id, exitCode });
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  if (failed.length === 0) return { all };
  const [{ exitCode }] = failed;
  const isSame = failed.every((other) => other.exitCode === exitCode);
  const failure = new CliError(
    `${failed.length} of ${ids.length} devices failed: ${failed.map(({ id }) => id).join(",")}`,
    isSame ? exitCode : ExitCode.Failure,
  );
  return { all, failure };
}

/** Puts the obnizID in front of every line that does not have it. */
function withId(id: string, show: () => void) {
  const { log, error } = console;
  const label =
    (print: typeof log) =>
    (text = "") =>
      print(
        `${text}`.replaceAll(/^.*$/gm, (line) =>
          line.includes(id) ? line : `${id}  ${line}`,
        ),
      );
  console.log = label(log);
  console.error = label(error);
  try {
    show();
  } finally {
    Object.assign(console, { log, error });
  }
}
