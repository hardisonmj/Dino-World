// Best scores and medals for mini games, kept on this device only.
// Separate from the Explore save (dinoworld_v2) so a mini game can never touch it.
const KEY = 'dinoworld_minigames_v1';
const RANK = { gold: 3, silver: 2, bronze: 1 };

function loadAll() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}

export function getScore(id) {
  return loadAll()[id] || null;
}

export function medalCount() {
  const all = loadAll();
  const out = { gold: 0, silver: 0, bronze: 0 };
  for (const k in all) if (out[all[k].medal] !== undefined) out[all[k].medal]++;
  return out;
}

// res: { score, medal, counts }. counts=false means the round didn't finish (time up, quit).
export function recordScore(game, res) {
  const all = loadAll();
  const prev = all[game.id] || { plays: 0, best: null, medal: null };
  const counts = res.counts !== false;
  const better = counts && (prev.best == null || (game.lowerIsBetter ? res.score < prev.best : res.score > prev.best));
  const next = {
    plays: prev.plays + 1,
    best: better ? res.score : prev.best,
    medal: counts && (RANK[res.medal] || 0) > (RANK[prev.medal] || 0) ? res.medal : prev.medal,
  };
  all[game.id] = next;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage full or blocked */ }
  return { ...next, newBest: better && prev.best != null, firstClear: better && prev.best == null };
}
