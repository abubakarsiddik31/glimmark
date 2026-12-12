// Drive the running Glimmark window over the WebView2 DevTools protocol.
//
// Development aid, not shipped. Start the app with remote debugging on:
//
//   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 <path to glimmark.exe>
//
// then:  node scripts/windows-cdp.mjs eval "document.title"
//        node scripts/windows-cdp.mjs shot out.png
//        node scripts/windows-cdp.mjs key ctrl+o
import { readFileSync, writeFileSync } from "node:fs";

const port = process.env.CDP_PORT ?? "9222";
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find((t) => t.type === "page");
if (!page) throw new Error("no page found; is the app running with remote debugging?");

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let nextId = 1;
const pending = new Map();
const events = [];
ws.onmessage = (message) => {
  const data = JSON.parse(message.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(new Error(data.error.message));
    else resolve(data.result);
  } else if (data.method) events.push(data);
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

const [command, ...args] = process.argv.slice(2);

if (command === "eval") {
  const source = args.join(" ");
  const result = await send("Runtime.evaluate", {
    // `eval @file.js` runs a script from a file, which avoids shell quoting.
    expression: source.startsWith("@") ? readFileSync(source.slice(1), "utf8") : source,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  console.log(JSON.stringify(result.exceptionDetails ?? result.result.value, null, 2));
} else if (command === "shot") {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(args[0] ?? "shot.png", Buffer.from(data, "base64"));
} else if (command === "key") {
  const parts = args[0].split("+");
  const key = parts.pop();
  const modifiers =
    (parts.includes("alt") ? 1 : 0) |
    (parts.includes("ctrl") ? 2 : 0) |
    (parts.includes("shift") ? 8 : 0);
  const base = {
    key,
    modifiers,
    windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0,
  };
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
} else if (command === "console") {
  await send("Runtime.enable");
  await new Promise((r) => setTimeout(r, 1500));
  for (const e of events.filter((e) => e.method === "Runtime.consoleAPICalled")) {
    console.log(e.params.type, e.params.args.map((a) => a.value ?? a.description).join(" "));
  }
} else {
  console.error("usage: eval <js> | shot <file> | key <ctrl+o> | console");
  process.exitCode = 1;
}
ws.close();
