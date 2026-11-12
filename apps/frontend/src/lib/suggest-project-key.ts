export function suggestProjectKey(name: string): string {
  const words = name
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)

  if (words.length >= 2) {
    const initials = words
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('')
      .replace(/^[^A-Z]+/, '')
    if (initials.length >= 2) {
      return initials.slice(0, 6)
    }
  }

  const alnum = words
    .join('')
    .toUpperCase()
    .replace(/^[^A-Z]+/, '')
  if (alnum.length < 2) return ''
  return alnum.slice(0, 3)
}
