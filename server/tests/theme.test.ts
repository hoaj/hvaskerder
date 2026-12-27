import { describe, expect, test } from "bun:test";
import { THEME_SCRIPT } from "../src/theme";

/** Runs the head's script as a page would: at `search`, on a system that is dark or not, with what its storage holds. */
function run(search: string, systemDark: boolean, held: Record<string, string> = {}) {
  const store = { ...held };
  const root = { dataset: {} as Record<string, string> };
  const meta = { content: "#ffffff" };
  const body = THEME_SCRIPT.slice("<script>".length, -"</script>".length);
  new Function("location", "matchMedia", "localStorage", "document", body)(
    { search },
    () => ({ matches: systemDark }),
    { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) },
    { documentElement: root, querySelector: () => meta },
  );
  return { dark: root.dataset.theme === "dark", stored: store.theme as string | undefined };
}

describe("the theme", () => {
  test("is the system's until one is chosen", () => {
    expect(run("", true)).toEqual({ dark: true, stored: undefined });
    expect(run("", false, { theme: "dark" })).toEqual({ dark: true, stored: "dark" });
  });
  test("comes along from another city's page, and is kept as this one's choice", () => {
    expect(run("?d=all&theme=dark", false)).toEqual({ dark: true, stored: "dark" });
    expect(run("?theme=light", true, { theme: "dark" })).toEqual({ dark: false, stored: "light" });
    // the same as the system's: no choice of its own, and the page follows the system again
    expect(run("?theme=dark", true, { theme: "light" })).toEqual({ dark: true, stored: "" });
  });
  test("of a link is not taken when it is neither", () => {
    expect(run("?theme=blue", false, { theme: "dark" })).toEqual({ dark: true, stored: "dark" });
  });
});
