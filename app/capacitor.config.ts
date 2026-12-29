/** The app is the website in a native shell (README.md): its page is loaded from hvaskerder.dk, and www/ holds only what it shows without the network. */
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dk.hvaskerder.app",
  appName: "hvaskerder",
  webDir: "www",
  server: {
    // the bare domain sends on to the city the visitor last chose
    url: "https://hvaskerder.dk/",
    // every city's address stays in the app; other sites open outside it
    allowNavigation: ["*.hvaskerder.dk"],
    errorPath: "index.html",
  },
};

export default config;
