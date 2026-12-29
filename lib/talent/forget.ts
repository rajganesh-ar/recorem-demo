import "server-only";
import { dropRecords } from "../store";
import { getDb, remove } from "./store";

/** Deletes a person everywhere: CV, applications, interview records, verdicts and reviews. */
export async function forget(id: string) {
  const db = await getDb();
  const apps = [...db.applications.values()].filter((x) => x.candidateId === id);
  const codes = apps.flatMap((x) => x.code ?? []);
  await dropRecords(codes);
  await remove("shorts", [...db.shorts.values()].filter((x) => codes.includes(x.code)).map((x) => x.id));
  await remove("applications", apps.map((x) => x.id));
  await remove("labels", [...db.labels.values()].filter((x) => x.candidateId === id).map((x) => x.id));
  await remove("reviews", [...db.reviews.values()].filter((x) => x.candidateId === id).map((x) => x.id));
  await remove("people", [id]);
}
