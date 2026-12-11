import type { RemoteStore } from "./sync";
import type { GlimmarkDoc } from "./types";

export type TokenProvider = () => Promise<string>;

export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "DriveError";
  }
}

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

/** Stores one `<fingerprint>.glimmark.json` per PDF inside the Drive `appDataFolder`. */
export class DriveRemoteStore implements RemoteStore {
  private readonly fileIds = new Map<string, string>();

  constructor(
    private readonly getToken: TokenProvider,
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
  ) {}

  private fileName(fingerprint: string): string {
    return `${fingerprint}.glimmark.json`;
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.getToken();
    const res = await this.fetchFn(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new DriveError(`Drive request failed: ${res.status} ${await res.text()}`, res.status);
    return res;
  }

  private async findFileId(fingerprint: string): Promise<string | undefined> {
    const cached = this.fileIds.get(fingerprint);
    if (cached) return cached;
    const q = encodeURIComponent(`name = '${this.fileName(fingerprint)}' and trashed = false`);
    const res = await this.request(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`);
    const body = (await res.json()) as { files: { id: string }[] };
    const id = body.files[0]?.id;
    if (id) this.fileIds.set(fingerprint, id);
    return id;
  }

  async get(fingerprint: string): Promise<GlimmarkDoc | undefined> {
    const id = await this.findFileId(fingerprint);
    if (!id) return undefined;
    try {
      const res = await this.request(`${API}/files/${id}?alt=media`);
      return (await res.json()) as GlimmarkDoc;
    } catch (e) {
      if (e instanceof DriveError && e.status === 404) {
        this.fileIds.delete(fingerprint);
        return undefined;
      }
      throw e;
    }
  }

  async put(doc: GlimmarkDoc): Promise<void> {
    const existing = await this.findFileId(doc.fingerprint);
    const content = JSON.stringify(doc);

    if (existing) {
      await this.request(`${UPLOAD}/files/${existing}?uploadType=media`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: content,
      });
      return;
    }

    const boundary = `glimmark-${Math.random().toString(36).slice(2)}`;
    const metadata = { name: this.fileName(doc.fingerprint), parents: ["appDataFolder"] };
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
    const res = await this.request(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    const created = (await res.json()) as { id: string };
    this.fileIds.set(doc.fingerprint, created.id);
  }
}
