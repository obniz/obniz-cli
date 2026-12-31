import { z } from "zod";
import { defineCommand, flags, isArgument, nameOf, option } from "./define.js";

// Each of them asks this command what can come next, and offers file names if there is nothing.
const SCRIPTS = {
  bash: `_obniz() {
  local IFS=$'\\n'
  COMPREPLY=($(obniz completion bash "\${COMP_WORDS[*]:0:COMP_CWORD} $2" 2>/dev/null | cut -f 1))
}
complete -o default -F _obniz obniz obniz-cli`,

  zsh: `_obniz() {
  local -a found
  found=(\${(f)"$(obniz completion zsh "\${(j: :)words[1,CURRENT-1]} $PREFIX" 2>/dev/null)"})
  found=("\${(@)found/$'\\t'/:}")
  if (( $#found )); then _describe obniz found; else _files; fi
}
(( $+functions[compdef] )) || { autoload -Uz compinit && compinit -i }
compdef _obniz obniz obniz-cli`,

  powershell: `Register-ArgumentCompleter -Native -CommandName obniz, obniz-cli -ScriptBlock {
  param($word, $command, $cursor)
  $length = $cursor - $command.Extent.StartOffset
  $line = "$command".PadRight($length).Substring(0, $length)
  obniz completion powershell $line 2>$null | ForEach-Object {
    $name, $help = $_ -split "\`t"
    [System.Management.Automation.CompletionResult]::new($name, $name, 'ParameterValue', $help)
  }
}`,
};

const SHELLS = Object.keys(SCRIPTS) as (keyof typeof SCRIPTS)[];

export const CompletionCommand = defineCommand({
  name: "completion",
  summary: "Print a script that lets the Tab key complete commands",
  description: `Prints a script that lets the Tab key complete commands and options. Run it when your shell starts:

  zsh, at the end of ~/.zshrc:
    eval "$(obniz completion zsh)"
  bash, in ~/.bashrc:
    eval "$(obniz completion bash)"
  PowerShell, in the file $PROFILE:
    obniz completion powershell | Out-String | Invoke-Expression`,
  group: "Shell:",
  options: {
    shell: option(
      { flags: "<bash|zsh|powershell>", help: "your shell" },
      z.enum(SHELLS, { error: "must be bash, zsh or powershell" }),
    ),
    line: option(
      {
        flags: "[line]",
        help: "for the script: print what can come next on this command line",
      },
      z.string().optional(),
    ),
  },
  async run({ shell, line }) {
    if (line === undefined) return console.log(SCRIPTS[shell]);
    for (const [name, help] of await findNext(line)) {
      console.log(`${name}\t${help}`);
    }
  },
});

/** Every word that can come next, or that the last word can become, with its help text. */
async function findNext(line: string): Promise<[string, string][]> {
  const { commands } = await import("./index.js");
  const words = line.split(/\s+/).slice(1);
  const last = words.pop() ?? "";
  const before = words.map((word) => `${word} `).join("");
  const matching = (found: Iterable<[string, string]>) =>
    [...found].filter(([name]) => name.startsWith(last));

  const command = commands.find(({ name }) => before.startsWith(`${name} `));
  if (!command) {
    const names = new Map<string, string>();
    for (const { name, summary } of commands) {
      if (!name.startsWith(before)) continue;
      const [word, verb] = name.slice(before.length).split(" ");
      const verbs = [names.get(word), verb].filter(Boolean).join(", ");
      names.set(word, verb ? verbs : summary);
    }
    return matching(names);
  }

  const all = Object.values(command.options).map((schema) => ({
    schema,
    ...flags.get(schema)!,
  }));
  const args = all.filter(isArgument);
  const options = all.filter((flag) => !isArgument(flag));
  let option: (typeof all)[number] | undefined;
  for (const word of words.slice(command.name.split(" ").length)) {
    // The value of the option before it, another option, or the next argument.
    if (option) option = undefined;
    else if (/^-./.test(word)) {
      const names = (flags: string) => flags.split(/[ ,]+/);
      option = options.find(
        ({ flags }) => flags.endsWith(">") && names(flags).includes(word),
      );
    } else args.shift();
  }

  const value = option ?? (last.startsWith("-") ? undefined : args[0]);
  if (value) {
    const { enum: choices } = z.toJSONSchema(value.schema, {
      io: "input",
      unrepresentable: "any",
    });
    if (choices)
      return matching(choices.map((name) => [`${name}`, value.help]));
    if (option || /file|folder/.test(value.flags)) return [];
  }
  return matching([
    ...options
      .filter(({ hidden }) => !hidden)
      .map((flag): [string, string] => [nameOf(flag), flag.help]),
    ["--debug", "show details"],
    ["--help", "show help"],
  ]);
}
