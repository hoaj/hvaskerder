import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const workflow = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../.github/workflows/drift-check.yml"), "utf8")) as any;
const script: string = workflow.jobs.website.steps.find((s: any) => s.name === "Does a page say a source is old?").run;

const HOUR = 3600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

/**
 * The step, with a curl that answers each city's day from `days` (a city not there fails) and a gh that lists `open`
 * (`<number> <title>`) as the open issues labelled website and notes everything else it was asked.
 */
function run(days: Record<string, { source: string; at: string | null; ok: boolean }[]>, open: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), "website-old-"));
  try {
    for (const [city, collectedAt] of Object.entries(days)) writeFileSync(join(dir, `${city}.json`), JSON.stringify({ collectedAt }));
    writeFileSync(join(dir, "open.json"), JSON.stringify(open.map((o) => ({ number: Number(o.split(" ")[0]), title: o.slice(o.indexOf(" ") + 1) }))));
    const fakes = {
      curl: `out=; url=; while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift ;; https://*) url="$1" ;; esac; shift; done
city="\${url#https://}"; city="\${city%%.*}"; [ -f "${dir}/$city.json" ] || exit 22; cp "${dir}/$city.json" "$out"`,
      // the open issues as the step's own --jq picks them
      gh: `if [ "$1 $2" = "issue list" ]; then while [ "$1" != --jq ]; do shift; done; jq -r "$2" "${dir}/open.json"; exit 0; fi
echo "$@" >>"${dir}/gh.log"; [ "$1 $2" != "issue create" ] || cat >/dev/null`,
    };
    for (const [name, body] of Object.entries(fakes)) {
      writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`);
      chmodSync(join(dir, name), 0o755);
    }
    writeFileSync(join(dir, "gh.log"), "");
    const r = Bun.spawnSync(["bash", "-e", "-c", script], {
      env: { PATH: `${dir}:${process.env.PATH}`, CITIES: "kbh aarhus", RUNNER_TEMP: dir, GITHUB_REPOSITORY: "a/b" },
    });
    return { code: r.exitCode, err: r.stderr.toString(), gh: readFileSync(join(dir, "gh.log"), "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// #631: one hidden Facebook page kept every day of Copenhagen old for two days, and nothing filed it
test("a source the page calls old gets an issue, and the maintainer is started", () => {
  const r = run({
    kbh: [{ source: "facebook", at: ago(31), ok: false }, { source: "smk", at: ago(1), ok: true }],
    aarhus: [{ source: "dokk1", at: ago(31), ok: true }, { source: "osalling", at: null, ok: false }],
  });
  expect(r.code).toBe(0);
  expect(r.gh).toContain("issue create --title website: kbh facebook is old --label website");
  expect(r.gh).toContain("issue create --title website: aarhus osalling is old");
  // a date that only waits its turn is old first after 76 hours
  expect(r.gh).not.toContain("dokk1");
  expect(r.gh).not.toContain("smk");
  expect(r.gh).toContain("workflow run maintainer.yml");
});

test("an open issue stays while the page says it, and closes once it does not; a city that did not answer keeps its own", () => {
  const r = run({ kbh: [{ source: "facebook", at: ago(31), ok: false }, { source: "smk", at: ago(1), ok: false }] }, [
    "11 website: kbh facebook is old",
    "12 website: kbh smk is old",
    "13 website: aarhus osalling is old",
    "14 website: down or not collecting",
  ]);
  expect(r.code).toBe(0);
  expect(r.gh).not.toContain("issue create");
  expect(r.gh).toContain("issue close 12 ");
  expect(r.gh).not.toMatch(/issue close 1[134]/);
  // nothing new: the open issues have been given to the routine already
  expect(r.gh).not.toContain("workflow run");
});
