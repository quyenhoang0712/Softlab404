// Quotes at the start of an argument group text. Everything else is literal.
export function parseCommand(input: string) {
  const tokens: string[] = []
  const flags: string[] = []
  let token = ''
  let quote = ''
  let started = false
  let allowFlags = true
  let quoted = false

  function finish() {
    if (!started) return
    if (!quoted && allowFlags && token === '--') allowFlags = false
    else if (!quoted && allowFlags && /^--[\w-]+$/.test(token)) flags.push(token.toLowerCase())
    else tokens.push(token)
    token = ''
    started = quoted = false
  }
  for (const ch of input.trim()) {
    if (quote) {
      if (ch === quote) quote = ''
      else token += ch
    } else if (!started && (ch === '"' || ch === "'")) {
      quote = ch
      started = quoted = true
    } else if (/\s/.test(ch)) finish()
    else {
      token += ch
      started = true
    }
  }
  finish()
  return { tokens, flags, unclosedQuote: Boolean(quote) }
}
