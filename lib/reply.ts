/** Largest attachment the triage demo accepts. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export type ErrorReply = { status: "error"; message: string };

/**
 * Reads an API reply. The API always answers in JSON, but the host can answer first
 * (a body over its size limit, or a function that ran out of time) with plain text.
 */
export async function readReply<T>(res: Response): Promise<T | ErrorReply> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    if (res.status === 413) return { status: "error", message: "That file is too large. Attachments must be 2 MB or smaller." };
    return { status: "error", message: "The server had a problem with that run. Try again in a minute." };
  }
}
