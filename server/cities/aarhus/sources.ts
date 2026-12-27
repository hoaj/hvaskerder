/**
 * Aarhus's sources. The order is who leads an event that several sources list (events/merge): the venue's own programme
 * first, then the ticket sellers, then the calendars.
 *
 * Looked at in December 2026 and left out: Billetto (its site asks a second browser from the server for a captcha;
 * KultuNaut had 19 of its 24), Teaterbilletter (robots.txt disallows the path its CLI reads, and KultuNaut has the
 * shows), Luma and Salsa Vida (their terms), parkrun (refuses our own user agent). CYKOM, SwingShoes, MATO and the tango
 * calendar have nothing here.
 */
import aof from "../../src/collect/sources/aof";
import basketligaen from "../../src/collect/sources/basketligaen";
import facebook from "../../src/collect/sources/facebook";
import flexybox from "../../src/collect/sources/flexybox";
import forelsketienfart from "../../src/collect/sources/forelsketienfart";
import kultunaut from "../../src/collect/sources/kultunaut";
import loppemarkeder from "../../src/collect/sources/loppemarkeder";
import polomaps from "../../src/collect/sources/polomaps";
import quizforliv from "../../src/collect/sources/quizforliv";
import tophaandbold from "../../src/collect/sources/tophaandbold";
import yogo from "../../src/collect/sources/yogo";

const ALL = {
  // venues and organisers
  yogo,
  flexybox,
  quizforliv,
  forelsketienfart,
  tophaandbold,
  basketligaen,
  facebook,
  // calendars
  kultunaut,
  loppemarkeder,
  aof,
  polomaps,
};
export default ALL;
