import type { CorpusScope, Inscription } from "./types";

/** Does an inscription pass the active scope? */
export function matches(
  ins: Inscription,
  scope: CorpusScope,
  collectionIds: Set<string> | null,
): boolean {
  if (scope.site !== null && ins.site !== scope.site) return false;
  if (scope.period !== null && ins.context !== scope.period) return false;
  if (scope.scribe !== null && ins.scribe !== scope.scribe) return false;
  if (scope.support !== null && ins.support !== scope.support) return false;
  if (collectionIds !== null && !collectionIds.has(ins.id)) return false;
  return true;
}
