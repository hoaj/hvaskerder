/** Cloudflare challenges a request for /api/days that does not show it comes from a browser (README.md, "Scraping"). When one is challenged, Turnstile shows Cloudflare the page is a browser, once for all the requests that waited, and they are made again. It is seen only when Cloudflare wants a click. */
const SITEKEY = "0x4AAAAAAHH5XN7GsOAGZtQb";

type Turnstile = { render: (box: HTMLElement, options: Record<string, unknown>) => void };
const plain = window.fetch.bind(window);
let proving: Promise<void> | null = null;

function prove(): Promise<void> {
  proving ??= new Promise<void>((resolve) => {
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647";
    const done = () => {
      box.remove();
      proving = null;
      resolve();
    };
    document.body.append(box);
    const render = () => (window as unknown as { turnstile: Turnstile }).turnstile.render(box, { sitekey: SITEKEY, appearance: "interaction-only", callback: done, "error-callback": done, "timeout-callback": done });
    if ("turnstile" in window) return render();
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = render;
    script.onerror = done;
    document.head.append(script);
  });
  return proving;
}

window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const res = await plain(input, init);
  if (res.status !== 403 || res.headers.get("cf-mitigated") !== "challenge") return res;
  await prove();
  // a timeout that ran out while Turnstile worked would end the second asking at once
  return plain(input, init?.signal?.aborted ? { ...init, signal: undefined } : init);
}) as typeof fetch;
