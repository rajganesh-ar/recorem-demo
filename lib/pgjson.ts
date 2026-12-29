/** Postgres refuses NUL characters and half emoji, and CVs (or text cut to length) can contain both. */
const BROKEN = /\0|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
export const pgJson = (x: unknown) => JSON.stringify(x, (_, v) => (typeof v === "string" ? v.replace(BROKEN, "") : v));
