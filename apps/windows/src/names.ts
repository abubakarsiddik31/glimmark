/**
 * Which file names may be sent to the shell. The shell checks again (src-tauri/src/names.rs is the
 * authority); this copy rejects a bad name before it costs a round trip, and keeps the two sides
 * honest because both have tests for the same cases.
 */

const SYNC_SUFFIX = ".glimmark.json";
// Path separators, the drive colon, wildcards, quotes, pipes and control characters.
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f\u007f-\u009f]/;
const RESERVED = /^(con|prn|aux|nul|conin\$|conout\$|com\d|lpt\d)$/i;

/** Why `name` is not a plain file name, or undefined when it is one. */
export function badFileName(name: string): string | undefined {
  if (name === "") return "the file name is empty";
  if (name === "." || name === "..") return "the file name is a relative path";
  if (name.length > 200) return "the file name is too long";
  if (FORBIDDEN.test(name)) return "the file name contains a character that is not allowed";
  if (name.endsWith(".") || name.endsWith(" ")) return "the file name ends with a dot or a space";
  if (RESERVED.test(name.split(".")[0]!.trimEnd())) return "the file name is reserved by Windows";
  return undefined;
}

/** Why `name` may not be written, or undefined: only `<fingerprint>.<device>.glimmark.json`. */
export function badWriteName(name: string): string | undefined {
  const bad = badFileName(name);
  if (bad) return bad;
  if (!name.endsWith(SYNC_SUFFIX) || name.length === SYNC_SUFFIX.length || name.startsWith(".")) {
    return "not a Glimmark sync file";
  }
  return undefined;
}

/** Why `name` is not a PDF copy, `pdf.<fingerprint>.glimmark.pdf`, or undefined when it is one. */
export function badPdfCopyName(name: string): string | undefined {
  const bad = badFileName(name);
  if (bad) return bad;
  return /^pdf\.[A-Za-z0-9_-]{1,128}\.glimmark\.pdf$/.test(name)
    ? undefined
    : "not a Glimmark PDF copy";
}

/** Why `name` may not be read: the same plain-name rules, and it has to be a Glimmark file. */
export function badReadName(name: string): string | undefined {
  return badFileName(name) ?? (name.includes(".glimmark") ? undefined : "not a Glimmark sync file");
}
