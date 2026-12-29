/** Places whose own programme is a source: a line about them read from Instagram would only add a second row, often without a start. One list for the Instagram, Polomaps and MATO sources. */
export const OWN_ACCOUNTS = new Set([
  "absaloncph", "bruscph", "cafebopa", "cinemateket", "citizencomedyclub", "citizencph", "cultureboxdk", "danisharchitecturecenter", "gloriabiograf", "grandteatret", "hangaren_copenhagen", "kayakbar", "kellervenner",
  "kglteater", "knockknock_comedyclub", "loppemarkedibella", "nordhus_cph", "parkbio2100", "smkmuseum", "taphousecph", "tivolicph", "vegacph", "vester_vov_vov",
]);

/** The same places by their whole name, where a promoter or an act posts about an evening there. Only those seen to be posted about so. */
export const OWN_VENUE = /^(?:(?:.*, )?absalon cph|(?:folkehuset )?absalon|(?:store |lille )?vega|plugin heat club.*|(?:bar )?kellervenner|culture box|gloria biograf(?:en)?|grand teatret(?: and gloria biograf)?)$/i;
