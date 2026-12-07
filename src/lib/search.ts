// Small, dependency-free text matching helpers for Latin-script exercise
// search. Chinese matching stays in muscles.js (pinyin + substring); these
// helpers are used only for English/Spanish typo tolerance.

export const normalizeForSearch = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

export const levenshtein = (a: string, b: string): number => {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  let previous: number[] = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const current: number[] = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + cost,
      )
    }
    previous = current
  }
  return previous[b.length]
}

// True when every query letter appears in order in the token, with gaps
// allowed (e.g. "sqt" -> "squat"). Scored below exact/prefix/typo matches so
// those still rank first.
const isSubsequence = (queryToken: string, textToken: string): boolean => {
  if (queryToken.length < 3) return false
  let i = 0
  for (const char of textToken) {
    if (char === queryToken[i]) i += 1
    if (i === queryToken.length) return true
  }
  return false
}

const tokenScore = (queryToken: string, textToken: string): number => {
  if (textToken === queryToken) return 1
  if (textToken.startsWith(queryToken)) return 0.9

  const maxDistance =
    queryToken.length <= 2
      ? 0
      : queryToken.length <= 5
        ? 1
        : queryToken.length <= 8
          ? 2
          : 3
  const distance = levenshtein(queryToken, textToken)
  if (distance <= maxDistance) return Math.max(0.4, 1 - distance / (queryToken.length + 1))

  if (isSubsequence(queryToken, textToken)) return 0.55
  return 0
}

/**
 * Relevance score for a Latin-script query against one text. Returns null
 * when no token can match, so callers can skip the exercise entirely.
 */
export const approximateScore = (query: unknown, text: unknown): number | null => {
  const normalizedQuery = normalizeForSearch(query)
  const normalizedText = normalizeForSearch(text)
  if (!normalizedQuery || !normalizedText) return null
  if (normalizedText.includes(normalizedQuery)) return 1

  const queryTokens = normalizedQuery.split(" ").filter(Boolean)
  const textTokens = normalizedText.split(" ").filter(Boolean)
  if (!textTokens.length) return null

  const scores = queryTokens.map((queryToken) => {
    let best = 0
    for (const textToken of textTokens) {
      const score = tokenScore(queryToken, textToken)
      if (score > best) best = score
    }
    return best
  })

  if (scores.some((score) => score <= 0)) return null
  return scores.reduce((sum, score) => sum + score, 0) / scores.length
}
