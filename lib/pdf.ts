import { extractText, getDocumentProxy } from "unpdf";

/**
 * Opens a PDF and reads its text, but only when it has at most `maxPages` pages:
 * an over-long PDF comes back with its page count and no text, so the server never
 * spends time extracting it. Reading stops after `timeoutMs`.
 */
export async function readPdf(
  buf: Uint8Array,
  opts: { maxPages: number; timeoutMs?: number },
): Promise<{ text: string; pages: number }> {
  const work = (async () => {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    if (pdf.numPages > opts.maxPages) return { text: "", pages: pdf.numPages };
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    return { text: text.trim(), pages: totalPages };
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Reading the PDF took too long.")), opts.timeoutMs ?? 5000);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
    work.catch(() => {}); // a late failure after the timeout must not go unhandled
  }
}

/** True when the bytes start with the PDF magic number. */
export function isPdf(buf: Uint8Array): boolean {
  return buf.length > 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
}
