/** The page is light or dark as the visitor's system is, until they choose the other with the button; that choice is kept in their browser. */
/** In the head, before anything is drawn, so that a dark page is never white first. The colour is --bg of the dark theme in web/style.css. */
/** Each city is an address of its own, with storage of its own: the link to another city says ?theme=, which that page keeps as its own choice, the same as the system's being none. */
const SCRIPT = `let t=new URLSearchParams(location.search).get("theme");const s=matchMedia("(prefers-color-scheme: dark)").matches;if(t==="dark"||t==="light"){try{localStorage.setItem("theme",(t==="dark")===s?"":t)}catch{}}else{t=null;try{t=localStorage.getItem("theme")}catch{}}if(t?t==="dark":s){document.documentElement.dataset.theme="dark";document.querySelector('meta[name="theme-color"]').content="#14131f"}`;
export const THEME_SCRIPT = `<script>${SCRIPT}</script>`;
/** What lets this one script in the page run, for its Content-Security-Policy. */
export const THEME_CSP = `'sha256-${new Bun.CryptoHasher("sha256").update(SCRIPT).digest("base64")}'`;
