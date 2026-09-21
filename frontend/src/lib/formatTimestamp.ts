import type { FirestoreTimestamp } from "../api/types";

export function formatTimestamp(ts: FirestoreTimestamp | null): string {
  if (!ts) return "-";
  return new Date(ts._seconds * 1000).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}
