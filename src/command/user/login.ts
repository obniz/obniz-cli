import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import { Login } from "../../libs/obnizio/login.js";
import User from "../../libs/obnizio/user.js";
import { type Spinner, startSpinner } from "../../libs/spinner.js";
import { getDefaultStorage } from "../../libs/storage.js";
import { defineCommand, option } from "../define.js";

export const LoginCommand = async (
  app?: { id: string; token: string },
  options?: { browser: boolean },
) => {
  let spinner: Spinner | undefined;
  try {
    const showAddress = (url: string) => {
      getLogger().log(`Approve the sign-in in your browser:\n\n  ${url}\n`);
      spinner = startSpinner(`Waiting for the approval...`);
    };
    const token = await Login(showAddress, app, options);
    const user = await User(token);
    if (!user) {
      throw new CliError("obniz Cloud returned no user.", ExitCode.Auth);
    }
    getDefaultStorage().set("token", token);
    spinner?.succeed(`Signed in as "${user.email}"`);
  } catch (e) {
    spinner?.fail(`Sign-in failed`);
    throw e;
  }
};

export const SignInCommand = defineCommand({
  name: "auth login",
  formerName: "signin",
  summary: "Sign in to obniz Cloud with the browser",
  group: "Account:",
  options: {
    browser: option(
      {
        flags: "--no-browser",
        help: "only show the address, for a browser that you open yourself",
      },
      z.boolean().default(true),
    ),
  },
  run: ({ browser }) => LoginCommand(undefined, { browser }),
});
