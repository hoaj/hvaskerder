/** kulturKBH's events with no hour. Values are planted. */
import { expect, test } from "bun:test";
import { itemsOf } from "../../src/collect/sources";

const D = "2031-01-08";

test("an event with no hour is kept only when its title or text names one for the analysis to read", () => {
  const rows = [
    { title: "Open all day", time: null, description: "Free in the museum's opening hours." },
    { title: "Told", time: null, description: "Kl. 14 in the hall." },
    { title: "Spelled", time: null, description: "Vi mødes klokken 19." },
    { title: "Timed", time: "10:00", description: null },
  ];
  expect(itemsOf("kulturkbh", { events: rows }, D).map((i) => i.title)).toEqual(["Told", "Spelled", "Timed"]);
});
