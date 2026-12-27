import { z } from "zod";

/** An object by its keys, which BookSpot sends as an empty list when it has none. */
export const mapOf = <T extends z.ZodType>(value: T) => z.preprocess((v) => (Array.isArray(v) && v.length === 0 ? {} : v), z.record(z.string(), value));
