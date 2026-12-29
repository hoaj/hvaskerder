import type { CityId } from "../../../../cities";

// The bars' pages, and what each must still say for a weekly night to be given. The table holds what a night is and its
// weekday; the hour, the price, "free", the age limit and the text are read from the page on every run, and a night whose
// words are no longer there gives no row. A night is here only when the bar's own page states its weekday; one whose hour
// the page does not state has no `time` group, so its row has no hour.

const WEEKDAY = "(?:mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)";
/** A line that is only weekdays: the heading of one day's, or some days', part of a week's programme. */
const DAYS = String.raw`${WEEKDAY}(?:\s*[-–·]\s*${WEEKDAY})*`;
const CLOCK = String.raw`\d{1,2}(?:[.:]\d{2})?(?![\d.:]*\d)`;
const AT = String.raw`(?:kl\.?\s*)?(?<time>${CLOCK})`;

/** `line`, somewhere in the part of the page that begins with the line `start` and ends before the next line `stop`. */
const part = (start: string, stop: string, line: string) => new RegExp(String.raw`^${start}$\n(?:(?!(?:${stop})$).*\n)*?(?!(?:${stop})$).*?${line}`, "imu");
/** `line` under a weekday's heading in the week's programme. */
const on = (days: string, line: string) => part(days, DAYS, line);

export type Night = {
  title: string;
  category: "Quiz" | "Bingo" | "Karaoke" | "Comedy" | "Løb" | "Pool" | "Beer pong" | "Spil" | "Koncert" | "Fest";
  /** 1 is Monday, 7 Sunday. */
  days: readonly number[];
  /** The words that make it a night, its weekday among them. Groups: `time`, and `end` when the page may state one. */
  says: RegExp;
  /** Where the night itself is told of, when the bar has a page or a place on its page for it: the event links there, else to the page. */
  url?: string;
  /** The words that make it free, for this night and not for another. */
  free?: RegExp;
  /** Group `price`, in kroner. */
  price?: RegExp;
  /** Group `age`. */
  age?: RegExp;
  /** Group `about`: a line that tells what the night is. */
  about?: RegExp;
};
export type Page = { city: CityId; venue: string; address: string; url: string; nights: Record<string, Night> };

export const PAGES = {
  dengyldnekro: {
    city: "aarhus",
    venue: "Den Gyldne Kro",
    address: "Åboulevarden 17, 8000 Aarhus C",
    url: "https://dengyldnekro.dk/underholdning/",
    nights: {
      quiz: { title: "Pub-quiz på Den Gyldne Kro", category: "Quiz", days: [1, 2, 3], says: on("mandag - onsdag", `Pub-quiz fra ${AT}`), free: on("mandag - onsdag", "gratis at deltage") },
      weekendquiz: { title: "Pub-quiz på Den Gyldne Kro", category: "Quiz", days: [4, 5, 6], says: on("torsdag - lørdag", `Pub-quiz fra ${AT}`), free: on("torsdag - lørdag", "gratis at deltage") },
      musikbingo: { title: "Musikbingo på Den Gyldne Kro", category: "Bingo", days: [4, 5, 6], says: on("torsdag - lørdag", `Musikbingo fra ${AT}`), free: on("torsdag - lørdag", "gratis at deltage") },
    },
  },
  boulevarden: {
    city: "aarhus",
    venue: "Boulevarden",
    address: "Åboulevarden 30, 8000 Aarhus C",
    url: "https://boulevarden-aarhus.dk/underholdning/",
    nights: {
      musikbingo: boulevarden("Musikbingo på Boulevarden", "Bingo", 2, "Tirsdag", "Musikbingo", "Musikbingo & quiz", "Tir - Tor"),
      onsdagsbingo: boulevarden("Musikbingo på Boulevarden", "Bingo", 3, "Onsdag", "Musikbingo", "Musikbingo & quiz", "Tir - Tor"),
      quiz: boulevarden("Quiz & karaoke på Boulevarden", "Quiz", 4, "Torsdag", "Quiz & karaoke", "Musikbingo & quiz", "Tir - Tor"),
      karaoke: boulevarden("Karaoke på Boulevarden", "Karaoke", 5, "Fredag", "Karaoke", "Karaoke", "Fre - Lør"),
      loerdagskaraoke: boulevarden("Karaoke på Boulevarden", "Karaoke", 6, "Lørdag", "Karaoke", "Karaoke", "Fre - Lør"),
    },
  },
  guldhornene: {
    city: "aarhus",
    venue: "Café Guldhornene",
    address: "Klostergade 28, 8000 Aarhus C",
    url: "https://cafeguldhornene.dk/aarhus",
    nights: {
      bingo: { ...guldhornene("Bodega Bingo", "tirsdag"), url: "https://cafeguldhornene.dk/aarhus#bodega-bingo", title: "Bodega Bingo på Café Guldhornene", category: "Bingo", days: [2], about: part("Bodega Bingo", "BOOK EN BÅS", "(?<about>Det er ikke helt bingo.*)") },
      quiz: { ...guldhornene("Bodega Quiz", "onsdag"), url: "https://cafeguldhornene.dk/aarhus#bodega-quiz", title: "Bodega Quiz på Café Guldhornene", category: "Quiz", days: [3], free: part("Bodega Quiz", "BOOK EN BÅS", "gratis deltagelse"), about: part("Bodega Quiz", "BOOK EN BÅS", "(?<about>Hold af min.*)") },
      musikquiz: { ...guldhornene("Torsdags Toner", "torsdag"), url: "https://cafeguldhornene.dk/aarhus#musik-quiz", title: "Torsdags Toner: musikquiz på Café Guldhornene", category: "Quiz", days: [4], free: part("Torsdags Toner", "BOOK EN BÅS", "gratis deltagelse"), about: part("Torsdags Toner", "BOOK EN BÅS", "(?<about>Torsdags Toner er.*)") },
    },
  },
  willis: {
    city: "aarhus",
    venue: "Willi's",
    address: "Åboulevarden 39, 8000 Aarhus C",
    url: "https://willis.nu/",
    nights: {
      // "Hver dag fra kl. 20", under the three, is about the prices: no hour is stated for the nights themselves
      quiz: willis("Tirsdags Quiz", "Quiz", 2),
      musikbanko: willis("Onsdags MusikBanko", "Bingo", 3),
      karaoke: willis("Torsdags Karaoke", "Karaoke", 4),
    },
  },
  tokolde: {
    city: "aarhus",
    venue: "To Kolde",
    address: "Åboulevarden 18, 8000 Aarhus C",
    url: "https://to-kolde.dk/underholdning/",
    nights: {
      musikbingo: { title: "Musikbingo på To Kolde", category: "Bingo", days: [4], says: on("torsdag", `Musikbingo ${AT}`), age: aged("Søn - Tor") },
      // its football quiz, on the month's second Thursday, is Quiz For Liv's: that source has its dates, hour and tickets
      karaoke: { title: "Karaoke på To Kolde", category: "Karaoke", days: [5], says: on("fredag", `Karaoke.* ${AT}`), age: aged("Fre - Lør"), about: on("fredag", "(?<about>Karaoke i .*)") },
      loerdagskaraoke: { title: "Karaoke på To Kolde", category: "Karaoke", days: [6], says: on("lørdag", `Karaoke.* ${AT}`), age: aged("Fre - Lør"), about: on("lørdag", "(?<about>Karaoke i .*)") },
    },
  },
  smagloesquiz: {
    city: "aarhus",
    venue: "Café Smagløs",
    address: "Klostertorvet 7, 8000 Aarhus C",
    url: "https://www.cafesmaglos.com/quiz",
    nights: {
      quiz: { title: "Mandagsquiz på Café Smagløs", category: "Quiz", days: [1], says: new RegExp(`quiz hver mandag ${AT}`, "iu"), about: /^(?<about>Hver mandag .*spørgsmål.*)$/imu },
    },
  },
  smagloesloeb: {
    city: "aarhus",
    venue: "Café Smagløs",
    address: "Klostertorvet 7, 8000 Aarhus C",
    url: "https://www.cafesmaglos.com/lbeklubben",
    nights: {
      loeb: { title: "Smagløs Løbeklub: 5 km", category: "Løb", days: [1], says: new RegExp(`Hver mandag ${AT} .*løb.* 5`, "iu"), about: /^(?<about>Hver mandag .*løb.*)$/imu },
    },
  },
  pv: {
    city: "aarhus",
    venue: "PV Kaffe & Cocktails",
    address: "Rosensgade 21, 8000 Aarhus C",
    url: "https://pustervig.dk/pustervig-aarhus-c/gratis-open-mic/",
    nights: {
      standup: { title: "Stand-up hos PV", category: "Comedy", days: [3], says: part("Stand-up hver onsdag", "Gør aftenen længere", `Hver onsdag ${AT}`), free: /hver onsdag .*gratis entré/iu, about: /^(?<about>.*open mic.*komikere.*)$/imu },
    },
  },
  kaelderbar: {
    city: "aarhus",
    venue: "Kælder Bar",
    address: "Fiskergade 4, 8000 Aarhus C",
    url: "https://xn--klderbar-j0a.dk/",
    nights: {
      pool: {
        url: "https://xn--klderbar-j0a.dk/#tirsdagturnering",
        title: "Tirsdagsturnering i pool på Kælder Bar",
        category: "Pool",
        days: [2],
        says: part("Tirsdags turnering i pool", "Spilpakken.*", String.raw`Start: ${AT}(?:\n.*?Slutter senest: (?<end>${CLOCK}))?`),
        price: part("Tirsdags turnering i pool", "Spilpakken.*", String.raw`Turneringen koster (?<price>\d+) kr`),
        about: part("Tirsdags turnering i pool", "Spilpakken.*", "(?<about>.*Last Man Standing.*)"),
      },
    },
  },
  studenterbaren: {
    city: "aarhus",
    venue: "Studenterbaren",
    address: "Nordre Ringgade 3, 8000 Aarhus C",
    url: "https://www.studenterhusaarhus.dk/studenterbaren/",
    nights: {
      quiz: { title: "Pub Quiz i Studenterbaren", category: "Quiz", days: [1], says: part("Pub Quiz", "Tilmeld", `Hver mandag ${AT} i Studenterbaren`), free: part("Pub Quiz", "Tilmeld", "Gratis"), about: /(?<about>Quizzen skifter mellem .*)/iu },
    },
  },
  proudmary: {
    city: "kbh",
    venue: "Proud Mary Pub",
    address: "Vesterbrogade 2A, 1620 København V",
    url: "https://proudmarypub.dk/copenhagen",
    nights: {
      beerpong: proudmary("Beer Pong Tournament", "tirsdag", { title: "Beer pong-turnering på Proud Mary", url: "https://proudmarypub.dk/copenhagen/beerpong", category: "Beer pong", days: [2] }),
      musikbingo: proudmary("Music Bingo", "onsdag", { title: "Musikbingo på Proud Mary", url: "https://proudmarypub.dk/copenhagen/musikbingo", category: "Bingo", days: [3] }),
      quiz: proudmary("Pub Quiz", "torsdag", { title: "Pub quiz på Proud Mary", url: "https://proudmarypub.dk/copenhagen/pubquiz", category: "Quiz", days: [4] }),
      maryoke: proudmary("Maryoke", "torsdag", { title: "Maryoke: karaoke med liveband på Proud Mary", url: "https://proudmarypub.dk/copenhagen/maryoke", category: "Karaoke", days: [4] }),
      livemusik: proudmary("Live musik", "fredag og lørdag", { title: "Livemusik på Proud Mary", url: "https://proudmarypub.dk/copenhagen/livemusik", category: "Koncert", days: [5, 6] }),
    },
  },
  downtownhostel: {
    city: "kbh",
    venue: "Copenhagen Downtown Hostel",
    address: "Vandkunsten 5, 1467 København K",
    url: "https://www.copenhagendowntown.com/events",
    // its quiz and its drag bingo are "every other Wednesday": the page does not say which
    nights: {
      beerpong: hostel("BEER PONG TOURNAMENT", "Every Monday", { title: "Beer pong-turnering på Copenhagen Downtown Hostel", category: "Beer pong", days: [1] }),
      livemusik: hostel("Live music with Morten", "Every Tuesday, Thursday", { title: "Livemusik på Copenhagen Downtown Hostel", category: "Koncert", days: [2, 4] }),
      fest: hostel("Fireball Friday", "Every Friday", { title: "Fireball Friday på Copenhagen Downtown Hostel", category: "Fest", days: [5] }),
      spil: hostel("GAME NIGHT", "Every Sunday", { title: "Spilleaften på Copenhagen Downtown Hostel", category: "Spil", days: [7] }),
    },
  },
} satisfies Record<string, Page>;
export type PageKey = keyof typeof PAGES;
export const PAGE_KEYS = Object.keys(PAGES) as PageKey[];

/** The age limit on some weekdays: "Aldersgrænse", then "Tir - Tor: 18+" and "Fre - Lør: 20+". */
function aged(days: string): RegExp {
  return new RegExp(String.raw`^Aldersgrænse$\n(?:.*\n)??${days}: (?<age>\d{2})\+`, "imu");
}
/** Boulevarden's programme has the hour under the weekday, and a card below for each kind of night, with its days and that it is free. */
function boulevarden(title: string, category: Night["category"], day: number, weekday: string, what: string, card: string, ages: string): Night {
  return {
    title,
    category,
    days: [day],
    says: on(weekday, String.raw`${what}\nFra\s+${AT}`),
    free: part(String.raw`${card}\n.*${weekday}.*`, "Book bord", "gratis at deltage"),
    age: aged(ages),
    about: part(String.raw`${card}\n.*${weekday}.*`, "Book bord", "(?<about>.*)"),
  };
}
function guldhornene(name: string, weekday: string): Pick<Night, "says" | "age"> {
  return { says: part(name, "BOOK EN BÅS", `hver (?:eneste )?${weekday} ${AT}`), age: /^Aldersgrænse$\n(?<age>\d{2})\+/imu };
}
function willis(name: string, category: Night["category"], day: number): Night {
  return { title: `${name} på Willi's`, category, days: [day], url: "https://willis.nu/#ugens-program", says: part("Hverdags koncepter", "Hver dag .*", `^${name}$`), about: part(name, String.raw`\d+`, "(?<about>.*)") };
}
/** Proud Mary's plan for the week: the night, its weekday and hour, a line on it. The plan is free to join, and Friday and Saturday have an age limit of their own. */
function proudmary(name: string, days: string, night: Pick<Night, "title" | "category" | "days" | "url">): Night {
  return {
    ...night,
    says: new RegExp(`^${name}$\\nHver ${days} ${AT}$`, "imu"),
    free: /hele ugen\. Det er\s+gratis\s+at være med/iu,
    age: night.days[0]! >= 5 ? /^Aldersgrænse$\n.*\((?<age>\d{2})\+ Fre/imu : /^Aldersgrænse$\n(?<age>\d{2})\+/imu,
    about: new RegExp(`^${name}$\\nHver ${days} kl\\..*\\n(?<about>.*)`, "imu"),
  };
}
function hostel(name: string, days: string, night: Pick<Night, "title" | "category" | "days">): Night {
  return { ...night, says: new RegExp(`^${days}$\\n${name}\\n.*\\nStarts at ${AT}$`, "imu"), about: new RegExp(`^${days}$\\n${name}\\n(?<about>.*)`, "imu") };
}
