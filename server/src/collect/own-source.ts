/** Places whose own programme is a source: a line about them read from Instagram would only add a second row, often without a start. One list for the Instagram, Polomaps and MATO sources. */
export const OWN_ACCOUNTS = new Set([
  "absaloncph", "bruscph", "cafebopa", "citizencomedyclub", "citizencph", "cultureboxdk", "danisharchitecturecenter", "hangaren_copenhagen", "kayakbar", "kellervenner",
  "kglteater", "knockknock_comedyclub", "loppemarkedibella", "nordhus_cph", "smkmuseum", "taphousecph", "tivolicph", "vegacph", "zokucopenhagen",
]);

/** The same places by name, where a promoter or an act posts about an evening there. Only those seen to be posted about so. */
export const OWN_VENUE = /(?<!\p{L})(?:absalon|vega|plugin heat club|kellervenner|culture box)(?!\p{L})/iu;
