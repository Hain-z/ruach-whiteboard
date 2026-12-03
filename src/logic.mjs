// Pure functions shared by the editor and dependency-free tests.
export function nextVersion(version) {
  if (!Number.isSafeInteger(version) || version < 1 || version >= Number.MAX_SAFE_INTEGER) throw new Error("Invalid version");
  return version + 1;
}
export function classifySave(error, row) {
  if (error?.code === "40001" || (!error && !row)) return "conflict";
  return error ? "error" : "saved";
}
export function visibleEdges(notes, edges) {
  const ids = new Set(notes.filter(n => !n.deleted_at).map(n => n.id));
  return edges.filter(e => !e.deleted_at && ids.has(e.source_note_id) && ids.has(e.target_note_id));
}
export function clampPosition(value, max) {
  return Math.round(Math.min(Math.max(value, 0), max));
}
