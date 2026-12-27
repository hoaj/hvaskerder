import { SOURCE_DEFS, SOURCES, type SourceName } from ".";
import type { SourceDef } from "./source";

/** Each source's name on the map, for the page (web/model.ts). */
export const sourceNames = (): Record<SourceName, SourceDef["name"]> => Object.fromEntries(SOURCES.map((s) => [s, SOURCE_DEFS[s].name])) as Record<SourceName, SourceDef["name"]>;
