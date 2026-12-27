// The database's API key: a person's or a service's own, given by the municipality on request.
import { inputFailure } from "../runtime/command";

export const KEY = "DETSKERIAARHUS_API_KEY";
const ASK = "Aarhus Kommune gives a key on request: kommunikation@mkb.aarhus.dk (https://api.detskeriaarhus.dk).";

/** The key from the environment. It is never taken from the municipality's own pages, whose key is theirs. */
export const apiKey = (): string => process.env[KEY]?.trim() || inputFailure(`${KEY} is not set, and the database answers no one without a key. ${ASK}`);

export const refused = (): never => inputFailure(`The database refused the key in ${KEY}. ${ASK}`);
