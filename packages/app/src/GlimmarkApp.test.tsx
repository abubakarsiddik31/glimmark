import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlimmarkApp } from "./GlimmarkApp";
import type { PickedPdf, PlatformAdapter } from "./platform";

// PDF.js needs a browser and a worker. The app only needs these few answers from it, so the
// viewer is replaced by a stand-in that "opens" text files shaped like `%PDF <fingerprint>`.
vi.mock("@glimmark/viewer", () => {
  class PdfLoadError extends Error {
    constructor(readonly kind: string) {
      super(kind);
    }
  }
  return {
    PdfLoadError,
    loadPdf: async (data: Uint8Array, options: { password?: string } = {}) => {
      const text = new TextDecoder().decode(data);
      if (!text.startsWith("%PDF")) throw new PdfLoadError("invalid");
      if (text.includes("damaged")) throw new PdfLoadError("damaged");
      if (text.includes("locked") && options.password !== "open") {
        throw new PdfLoadError(options.password ? "wrong-password" : "password");
      }
      return {
        fingerprint: text.split(" ")[1] ?? "fp",
        numPages: 4,
        title: undefined,
        doc: {},
        ocr: {},
        close: async () => undefined,
      };
    },
    renderCover: async () => undefined,
  };
});

const file = (name: string, body: string): PickedPdf => {
  const bytes = new TextEncoder().encode(body);
  return { name, size: bytes.length, read: async () => bytes };
};

function platform(...batches: PickedPdf[][]): PlatformAdapter {
  const queue = [...batches];
  return { platform: "web", pickPdfs: async () => queue.shift() ?? [] };
}

/** A document's title as shown under its cover (the cover repeats it when there is no image). */
const TITLE = { selector: ".gm-card-title" };
/** The visible message (a hidden live region repeats it for screen readers). */
const toastText = () => document.querySelector(".gm-toast")?.textContent ?? "";
const addButton = () => screen.getAllByRole("button", { name: /add pdf/i })[0]!;

async function add(...files: PickedPdf[]) {
  const adapter = platform(files);
  render(<GlimmarkApp platform={adapter} />);
  await screen.findByText(/start your library|search your library/i);
  fireEvent.click(addButton());
  return adapter;
}

// jsdom has no modal dialogs; an open attribute is enough for these tests.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.removeAttribute("open");
};

beforeEach(() => {
  Object.defineProperty(navigator, "storage", {
    configurable: true,
    value: { estimate: async () => ({ quota: 1e9, usage: 0 }), persist: async () => true },
  });
});

afterEach(cleanup);

describe("adding PDFs", () => {
  it("adds several files at once and says how many", async () => {
    await add(file("one.pdf", "%PDF alpha"), file("two.pdf", "%PDF beta"));
    await waitFor(() => expect(toastText()).toContain("Added 2 PDFs."));
    expect(await screen.findByText("one", TITLE)).toBeTruthy();
    expect(await screen.findByText("two", TITLE)).toBeTruthy();
  });

  it("names the file that is not a PDF and still adds the others", async () => {
    await add(file("good.pdf", "%PDF gamma"), file("notes.pdf", "hello"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Added 1 PDF.");
    expect(alert.textContent).toContain("“notes.pdf” isn't a PDF");
  });

  it("explains a damaged file", async () => {
    await add(file("broken.pdf", "%PDF damaged"), file("ok.pdf", "%PDF delta"));
    expect((await screen.findByRole("alert")).textContent).toContain("looks damaged");
  });

  it("adds a file once when two adds of it overlap", async () => {
    const batch = () => [file("Twice.pdf", "%PDF twice-lambda"), file("Other.pdf", "%PDF mu")];
    render(<GlimmarkApp platform={platform(batch(), batch())} />);
    await screen.findByText(/start your library|search your library/i);
    fireEvent.click(addButton());
    fireEvent.click(addButton());
    await waitFor(() => expect(screen.queryAllByText("Other", TITLE)).not.toHaveLength(0));
    await waitFor(() => expect(toastText()).not.toMatch(/Adding/));
    expect(screen.getAllByText("Twice", TITLE)).toHaveLength(1);
    expect(screen.getAllByText("Other", TITLE)).toHaveLength(1);
  });

  it("refuses a file that cannot fit and says the device is full", async () => {
    Object.defineProperty(navigator, "storage", {
      configurable: true,
      value: { estimate: async () => ({ quota: 1000, usage: 999 }), persist: async () => true },
    });
    await add(file("huge.pdf", "%PDF epsilon"), file("huge2.pdf", "%PDF zeta"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("out of storage space");
  });
});

describe("password protected files", () => {
  it("asks for the password, retries after a wrong one, then adds the file", async () => {
    await add(file("secret.pdf", "%PDF locked-eta"));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    const field = within(dialog).getByLabelText("Password");
    fireEvent.change(field, { target: { value: "nope" } });
    fireEvent.submit(field.closest("form")!);
    expect(await within(document.body).findByText(/That password didn't work/)).toBeTruthy();

    const retry = screen.getByLabelText("Password");
    fireEvent.change(retry, { target: { value: "open" } });
    fireEvent.submit(retry.closest("form")!);
    // Opening the reader needs PDF.js, so only the end of the password step is checked here.
    await waitFor(() => expect(screen.queryByLabelText("Password")).toBeNull());
  });
});

describe("the library", () => {
  let run = 0;
  /** Three documents. Storage persists between tests, so each run gets titles of its own. */
  async function seeded() {
    const tag = `r${++run}`;
    const names = { alpha: `Alpha ${tag}`, beta: `Beta ${tag}`, gamma: `Gamma ${tag}` };
    await add(
      file(`${names.alpha}.pdf`, `%PDF theta-${tag}`),
      file(`${names.beta}.pdf`, `%PDF iota-${tag}`),
      file(`${names.gamma}.pdf`, `%PDF kappa-${tag}`),
    );
    await waitFor(() => expect(toastText()).toContain("Added 3 PDFs."));
    await screen.findByText(names.gamma, TITLE);
    return names;
  }

  it("filters by title and says when nothing matches", async () => {
    const names = await seeded();
    const search = screen.getByLabelText("Search your library");
    fireEvent.change(search, { target: { value: names.beta.toLowerCase() } });
    expect(screen.getByText(names.beta, TITLE)).toBeTruthy();
    expect(screen.queryByText(names.alpha, TITLE)).toBeNull();
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(await screen.findByText(/No documents match/)).toBeTruthy();
    fireEvent.click(screen.getByText("Clear search"));
    expect(screen.getByText(names.alpha, TITLE)).toBeTruthy();
  });

  it("renames a document", async () => {
    const names = await seeded();
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${names.alpha}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const field = await screen.findByLabelText("Name");
    fireEvent.change(field, { target: { value: "  Renamed   book " } });
    fireEvent.submit(field.closest("form")!);
    expect(await screen.findByText("Renamed book", TITLE)).toBeTruthy();
    expect(screen.queryByText(names.alpha, TITLE)).toBeNull();
  });

  it("removes a document, and brings it back with Undo", async () => {
    const names = await seeded();
    fireEvent.click(screen.getByRole("button", { name: `Actions for ${names.gamma}` }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /Remove/ }));
    await waitFor(() => expect(screen.queryByText(names.gamma, TITLE)).toBeNull());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(await screen.findByText(names.gamma, TITLE)).toBeTruthy();
  });
});

describe("starting up", () => {
  it("still opens the library when the saved sync folder can't be restored", async () => {
    const adapter: PlatformAdapter = {
      platform: "web",
      pickPdfs: async () => [],
      restoreSyncFolder: async () => {
        throw new Error("handle is gone");
      },
    };
    render(<GlimmarkApp platform={adapter} />);
    expect(await screen.findByText(/start your library|search your library/i)).toBeTruthy();
    expect(screen.queryByText(/can't store anything/i)).toBeNull();
  });
});

describe("without folder support (Firefox, Safari)", () => {
  it("explains that folder sync needs Chrome or Edge, and still opens the library", async () => {
    const adapter: PlatformAdapter = { platform: "web", pickPdfs: async () => [] };
    render(<GlimmarkApp platform={adapter} />);
    expect(await screen.findByText(/start your library|search your library/i)).toBeTruthy();
    const card = screen.getByRole("region", { name: "Sync folder" });
    expect(card.textContent).toContain(
      "Folder sync needs Chrome or Edge on a computer; reading and highlighting still work, and the Android/Windows apps sync too.",
    );
    expect(screen.queryByRole("button", { name: "Choose folder" })).toBeNull();
  });

  it("shows no note when the host brings its own folder support", async () => {
    const adapter: PlatformAdapter = {
      platform: "windows",
      pickPdfs: async () => [],
      pickSyncFolder: async () => undefined,
      restoreSyncFolder: async () => undefined,
    };
    render(<GlimmarkApp platform={adapter} />);
    expect(await screen.findByRole("button", { name: "Choose folder" })).toBeTruthy();
    expect(screen.queryByText(/needs Chrome or Edge/)).toBeNull();
  });
});
