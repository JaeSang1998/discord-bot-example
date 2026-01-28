import { spawn } from "node:child_process";

function run(cmd: string, args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });

    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));

    p.on("close", (code) => {
      if (code === 0) return resolve(out.trim());
      reject(new Error(`${cmd} ${args.join(" ")} failed (${code})\n${err}`));
    });

    if (stdin) p.stdin.write(stdin);
    p.stdin.end();
  });
}

export async function createIssue(title: string, body: string, repo?: string) {
  const args = ["issue", "create", "--title", title, "--body-file", "-"];
  if (repo) args.push("--repo", repo);
  return run("gh", args, body);
}
