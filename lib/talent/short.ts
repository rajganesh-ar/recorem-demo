import "server-only";
import { randomBytes } from "node:crypto";
import { getDb, save } from "./store";

/** Short codes people can type: for the Recorem Secure desktop app, which pairs with one person's record. */
const pick = (n: number) => Array.from(randomBytes(n), (x) => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[x % 31]).join("");
export async function shortCode(target: string): Promise<string> {
  const db = await getDb();
  const old = [...db.shorts.values()].find((x) => x.code === target);
  if (old) return old.id;
  let id = pick(5);
  while (db.shorts.has(id)) id = pick(5);
  await save("shorts", [{ id, code: target, at: Date.now() }]);
  return id;
}
export const longCode = async (short: string) => (await getDb()).shorts.get(short)?.code ?? null;
/** For a job's short link, /j/ABCDE. */
export async function jobShort(): Promise<string> {
  const used = new Set([...(await getDb()).jobs.values()].map((j) => j.short));
  let id = pick(5);
  while (used.has(id)) id = pick(5);
  return id;
}
