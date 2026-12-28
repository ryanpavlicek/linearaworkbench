import snapshot from "./reportOne.json";
import { wordParallels, wordStatistics } from "./wordParallels";

// The supplement's Study 06 inputs/words.json and unique object IDs from
// inputs/secondary.csv. Keep the experiment independent of imports and scope.
export const studyGroup = new Set(snapshot.group);
const objects = Object.entries(snapshot.words).map(([id, words]) => ({
  id, parent: id, members: [id], site: "", terms: [...new Set<string>(words)],
}));
const index = { objects, ...wordStatistics(objects.map(o => o.terms)) };
const queries = objects.filter(o => studyGroup.has(o.id));
type Matches = ReturnType<typeof wordParallels>["matches"];

// Probability of any other group member in the first five when a tie
// straddles fifth place. Individual credit cannot be summed for this event.
function hit(matches: Matches) {
  const block = matches.find(m => m.first <= 5 && studyGroup.has(m.target.id));
  if (!block) return 0;
  if (block.last <= 5) return 1;
  const n = block.last - block.first + 1;
  const relevant = matches.slice(block.first - 1, block.last).filter(m => studyGroup.has(m.target.id)).length;
  let miss = 1;
  for (let i = 0; i < 6 - block.first; i++) miss *= Math.max(0, n - relevant - i) / (n - i);
  return 1 - miss;
}

export function experiment(excluded: Set<string>) {
  const results = new Map(queries.map(q => [q.id, wordParallels(index, q, "cosine", excluded).matches]));
  const hits = [...results.values()].reduce((sum, matches) => sum + hit(matches), 0);
  const direction = (from: string, to: string) => {
    const matches = results.get(from)!;
    return { from, to, matches, partner: matches.find(m => m.target.id === to) };
  };
  return {
    hits: Number(hits.toFixed(2)),
    directions: [direction("HT9", "HT122"), direction("HT122", "HT9")],
  };
}
