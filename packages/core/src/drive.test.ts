import { describe, expect, it } from "vitest";
import { DriveRemoteStore } from "./drive";
import { emptyDoc } from "./merge";

interface Call {
  url: string;
  method: string;
  body?: unknown;
}

function fakeDrive() {
  const files = new Map<string, { name: string; content: string }>();
  const calls: Call[] = [];
  let next = 0;

  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: init?.body });
    const json = (data: unknown, status = 200) =>
      new Response(typeof data === "string" ? data : JSON.stringify(data), { status });

    if (url.includes("/files?spaces=appDataFolder")) {
      const q = decodeURIComponent(url.split("q=")[1]!.split("&")[0]!);
      const name = /name = '([^']+)'/.exec(q)![1];
      const hit = [...files.entries()].find(([, f]) => f.name === name);
      return json({ files: hit ? [{ id: hit[0] }] : [] });
    }
    if (url.includes("alt=media")) {
      const id = url.split("/files/")[1]!.split("?")[0]!;
      const f = files.get(id);
      return f ? json(f.content) : json("nope", 404);
    }
    if (url.includes("uploadType=multipart")) {
      const id = `id${next++}`;
      const body = String(init?.body);
      const name = /"name":"([^"]+)"/.exec(body)![1]!;
      const content = body.split("\r\n\r\n")[2]!.split("\r\n--")[0]!;
      files.set(id, { name, content });
      return json({ id });
    }
    if (url.includes("uploadType=media")) {
      const id = url.split("/files/")[1]!.split("?")[0]!;
      files.get(id)!.content = String(init?.body);
      return json({ id });
    }
    return json("unexpected", 500);
  }) as typeof fetch;

  return { fetchFn, files, calls };
}

describe("DriveRemoteStore", () => {
  it("returns undefined when nothing is stored", async () => {
    const { fetchFn } = fakeDrive();
    const store = new DriveRemoteStore(async () => "tok", fetchFn);
    expect(await store.get("fp")).toBeUndefined();
  });

  it("creates then updates a document in appDataFolder", async () => {
    const { fetchFn, files, calls } = fakeDrive();
    const store = new DriveRemoteStore(async () => "tok", fetchFn);
    const doc = emptyDoc("fp", "Book");

    await store.put(doc);
    expect([...files.values()][0]?.name).toBe("fp.glimmark.json");
    expect(calls.some((c) => c.method === "POST")).toBe(true);

    await store.put({ ...doc, title: "Book 2" });
    expect(calls.some((c) => c.method === "PATCH")).toBe(true);
    expect(files.size).toBe(1);

    expect((await store.get("fp"))?.title).toBe("Book 2");
  });

  it("sends the bearer token", async () => {
    let auth = "";
    const fetchFn = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      auth = (init?.headers as Record<string, string>).Authorization!;
      return new Response(JSON.stringify({ files: [] }));
    }) as typeof fetch;
    await new DriveRemoteStore(async () => "secret", fetchFn).get("fp");
    expect(auth).toBe("Bearer secret");
  });
});
