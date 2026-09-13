import type { NcdGroup } from "../api/types";
import { matchNcdGroups } from "../lib/icd10";

export function DiseaseBadges({
  diagnosisCodes,
  ncdGroups,
}: {
  diagnosisCodes: string[];
  ncdGroups: NcdGroup[];
}) {
  const matched = matchNcdGroups(diagnosisCodes, ncdGroups);
  if (matched.length === 0) return null;

  return (
    <>
      {matched.map((group) => (
        <span key={group.id} className="badge badge-disease">
          {group.name}
        </span>
      ))}
    </>
  );
}
