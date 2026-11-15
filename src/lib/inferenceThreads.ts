// Several demos can be resident at once. Leave CPU time for the compositor and
// the UI instead of giving each independent runtime half of all logical cores.
export function getInferenceThreads(cores = 2, isolated = false) {
  if (!isolated) return 1
  return Math.max(1, Math.min(2, Math.floor(cores / 2)))
}
