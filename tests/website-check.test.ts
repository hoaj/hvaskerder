import { expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../.github/workflows/drift-check.yml"), "utf8")) as any;
const script: string = workflow.jobs.website.steps[0].run;

/** The website job's step, with a curl that answers as `curl` says and a gh that only notes what it was asked. */
function check(curl: string) {
  const dir = mkdtempSync(join(tmpdir(), "website-check-"));
  try {
    for (const [name, body] of [["curl", curl], ["gh", `echo "$@" >>"${dir}/gh.log"`]] as const) {
      writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`);
      chmodSync(join(dir, name), 0o755);
    }
    const run = Bun.spawnSync(["bash", "-e", "-c", script], {
      env: { PATH: `${dir}:${process.env.PATH}`, URLS: "https://example.invalid", RUNNER_TEMP: dir, GITHUB_REPOSITORY: "a/b" },
    });
    const gh = join(dir, "gh.log");
    return { code: run.exitCode, out: run.stdout.toString(), gh: existsSync(gh) ? readFileSync(gh, "utf8") : "" };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// like curl, the day goes to the file -o names, else to stdout
const FRESH = `out=/dev/stdout; while [ $# -gt 0 ]; do [ "$1" != -o ] || out="$2"; shift; done
echo "{\\"collectedAt\\":[{\\"at\\":\\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\\"}]}" >"$out"`;

// #548: the check ran while a deploy swapped, and curl's retry got the day
test("a try that failed before one that worked is no problem", () => {
  const run = check(`echo "curl: (22) The requested URL returned error: 502" >&2\n${FRESH}`);
  expect(run.code).toBe(0);
  expect(run.gh).not.toContain("issue create");
});

// curl truncates an -o file before it retries, but cannot take back what it wrote to stdout
test("a try cut off in the middle of the body before one that worked is no problem", () => {
  const run = check(`case " $* " in *" -o "*) ;; *) printf '{"collec' ;; esac\necho "curl: (28) Operation timed out" >&2\n${FRESH}`);
  expect(run.code).toBe(0);
  expect(run.gh).not.toContain("issue create");
});

test("a website that does not answer is filed with curl's last error", () => {
  const run = check(`echo "curl: (22) The requested URL returned error: 502" >&2\nexit 22`);
  expect(run.code).toBe(1);
  expect(run.out).toContain("it did not answer");
  expect(run.out).toContain("returned error: 502");
  expect(run.gh).toContain("issue create");
});
