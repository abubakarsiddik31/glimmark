/** Size of one piece when a file is read through the bridge: large enough to be quick, small enough not to stall it. */
export const CHUNK_BYTES = 512 * 1024;

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Joins pieces into one array. `total` (when known) saves a pass over them. */
export function concatBytes(pieces: Uint8Array[], total?: number): Uint8Array {
  const size = total ?? pieces.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

/** Encodes bytes for the bridge. Works in slices, since spreading a big array into `fromCharCode` overflows the stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
