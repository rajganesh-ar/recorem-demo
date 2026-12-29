/** File to text for CV uploads: PDF, Word (new and old) and plain text. */
export const MAX_FILE = 8 * 1024 * 1024;
export async function extractText(buf: Buffer, name: string): Promise<string> {
  let t = "";
  if (buf.subarray(0, 4).toString("latin1") === "%PDF") {
    const { extractText: pdf, getDocumentProxy } = await import("unpdf");
    const r = await pdf(await getDocumentProxy(new Uint8Array(buf)), { mergePages: false });
    t = r.text.slice(0, 15).join("\n");
  } else if (buf[0] === 0x50 && buf[1] === 0x4b && /\.docx$/i.test(name)) {
    t = (await (await import("mammoth")).default.extractRawText({ buffer: buf })).value;
  } else if (buf.readUInt32BE(0) === 0xd0cf11e0) {
    const W = (await import("word-extractor")).default;
    t = (await new W().extract(buf)).getBody();
  } else if (/\.txt$/i.test(name) && !buf.subarray(0, 2000).includes(0)) t = buf.toString("utf8");
  else throw new Error("Please upload a PDF, Word or text file");
  return tidy(t);
}
export const tidy = (t: string) => t.replace(/\r/g, "").replace(/\u0000/g, "").replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60000);
