/**
 * Aarhus's sources. The order is who leads an event that several sources list (events/merge): the venue's own programme
 * first, then the ticket sellers, then the calendars.
 *
 * Looked at in December 2026 and left out: Billetto (its site asks a second browser from the server for a captcha;
 * KultuNaut had 19 of its 24), Teaterbilletter (robots.txt disallows the path its CLI reads, and KultuNaut has the
 * shows), Luma and Salsa Vida (their terms), parkrun (refuses our own user agent). CYKOM, SwingShoes, MATO and the tango
 * calendar have nothing here.
 */
import aarhusklatreklub from "../../src/collect/sources/aarhusklatreklub";
import alberts from "../../src/collect/sources/alberts";
import aof from "../../src/collect/sources/aof";
import aros from "../../src/collect/sources/aros";
import barer from "../../src/collect/sources/barer";
import basketligaen from "../../src/collect/sources/basketligaen";
import bookspot from "../../src/collect/sources/bookspot";
import danseparaplyen from "../../src/collect/sources/danseparaplyen";
import dokk1 from "../../src/collect/sources/dokk1";
import eventbrite from "../../src/collect/sources/eventbrite";
import meetup from "../../src/collect/sources/meetup";
import facebook from "../../src/collect/sources/facebook";
import flexybox from "../../src/collect/sources/flexybox";
import folkeuni from "../../src/collect/sources/folkeuni";
import forelsketienfart from "../../src/collect/sources/forelsketienfart";
import kjaersommerfeldt from "../../src/collect/sources/kjaersommerfeldt";
import kultunaut from "../../src/collect/sources/kultunaut";
import loppemarkeder from "../../src/collect/sources/loppemarkeder";
import moesgaard from "../../src/collect/sources/moesgaard";
import paradisbio from "../../src/collect/sources/paradisbio";
import polomaps from "../../src/collect/sources/polomaps";
import quizforliv from "../../src/collect/sources/quizforliv";
import raceresult from "../../src/collect/sources/raceresult";
import robertas from "../../src/collect/sources/robertas";
import smagfoerst from "../../src/collect/sources/smagfoerst";
import tanken from "../../src/collect/sources/tanken";
import tophaandbold from "../../src/collect/sources/tophaandbold";
import vigirbyenpuls from "../../src/collect/sources/vigirbyenpuls";
import volleyligaen from "../../src/collect/sources/volleyligaen";
import yogo from "../../src/collect/sources/yogo";
import faellesskabetshus from "../../src/collect/sources/faellesskabetshus";
import osalling from "../../src/collect/sources/osalling";
import aeldresagen from "../../src/collect/sources/aeldresagen";

const ALL = {
  // venues and organisers
  aros,
  moesgaard,
  dokk1,
  raceresult,
  paradisbio,
  robertas,
  alberts,
  tanken,
  barer,
  yogo,
  bookspot,
  flexybox,
  quizforliv,
  forelsketienfart,
  tophaandbold,
  basketligaen,
  volleyligaen,
  vigirbyenpuls,
  aarhusklatreklub,
  kjaersommerfeldt,
  smagfoerst,
  folkeuni,
  faellesskabetshus,
  osalling,
  aeldresagen,
  // ticket sellers, and Facebook
  facebook,
  eventbrite,
  meetup,
  // calendars
  danseparaplyen,
  kultunaut,
  loppemarkeder,
  aof,
  polomaps,
};
export default ALL;
