import type { AudioTags } from './id3.ts'

/** What the artist of a track is when nothing says who it is. Shown as "Chưa rõ nghệ sĩ". */
export const UNKNOWN_ARTIST = ''

export const TOSHIKI_SPOTIFY_URL = 'https://open.spotify.com/artist/6IqHDslsV3usaxCdciL3XO'

export type PlaybackOrder = 'grouped' | 'interleaved'

export interface TrackMeta {
  artist: string
  title: string
}

export interface ArtistGroup<T> {
  key: string
  artist: string
  tracks: T[]
}

export const tidy = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim()

/** One artist however it is typed: capitals, spacing and full-width letters make no difference. */
export const artistKey = (artist: string) => artist.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase()

const TOSHIKI = new Set(['toshiki soejima', 'soejima toshiki', '副島俊樹', '副島 俊樹'])
export const isToshikiSoejima = (artist: string) => TOSHIKI.has(artistKey(artist))

const AUDIO_EXT_RE = /\.(?:mp3|m4a|wav|flac|ogg|aac|webm)$/i

const DOWNLOADER_PREFIX_RE =
  /^(?:\[(?:ytmp3(?:\.cc)?|y2mate(?:\.com)?|yt1s(?:\.com)?|mp3juices|spotifydown|spotidown|cobalt\.tools)\]\s*|(?:y2mate\.com|yt1s\.com|ytmp3\.cc|ssyoutube\.com|savefrom\.net|snapsave\.app|mp3juices|cobalt\.tools|spotidown|spotifydown)\s*[-–—|:]\s*)/i

/** The dash between artist and title: with a space on both sides, so "Jay-Z" stays whole. */
const DASH_RE = /\s+[-–—]\s+/
/** What stands before the dash in "Track 01 - Intro" is no name. */
const NOT_AN_ARTIST_RE = /^(?:(?:track|audio|bài|bai|side|disc|cd)\s*)?\d{1,2}$|^(?:track|audio|side\s+[ab])$/i
const NO_ARTIST_RE = /^(?:<?unknown(?:\s+artist)?>?|various(?:\s+artists)?|n\/a|-+|\?+)$/i

/** Single junk phrase (matched against a full bracket token or trailing chunk). */
const JUNK_TOKEN_PATTERNS: readonly RegExp[] = [
  /^official(?:\s+(?:music|lyric|lyrics|audio|hd|4k|full|hd\s+music))?\s+(?:video|audio|mv|m\/v|visualizer|visualiser|track|stream|clip|version)$/i,
  /^official$/i,
  /^(?:music|lyric|lyrics|color\s+coded\s+lyrics?)\s+video$/i,
  /^lyrics?(?:\s+video)?$/i,
  /^vietsub(?:\s*[+&/]\s*lyrics?)?$/i,
  /^engsub$/i,
  /^sub(?:bed)?$/i,
  /^(?:full\s+)?(?:audio|video|song|mv|m\/v|pv|clip)(?:\s+only)?$/i,
  /^visuali[sz]er$/i,
  /^(?:u?hd|hq|4k|8k|1080p|720p|480p|60fps|hi-?res|high\s+quality|lossless)$/i,
  /^\d{2,4}\s*k(?:bps)?$/i,
  /^mp3(?:[\s_-]*\d{2,4}\s*k(?:bps)?)?$/i,
  /^(?:flac|wav|m4a|aac)$/i,
  /^(?:free\s+)?download$/i,
  /^(?:ytmp3(?:\.cc)?|y2mate(?:\.com)?|yt1s(?:\.com)?|youtube|topic|vevo)$/i,
  /^auto-?generated(?:\s+by\s+youtube)?$/i,
]

/** Trailing unbracketed junk phrases stripped from the end of a title or stem. */
const TRAILING_JUNK_RE =
  /(?:^|[\s\-–—|｜/]+)(?:official(?:\s+(?:music|lyric|lyrics|audio|hd|4k|full))?\s+(?:video|audio|mv|m\/v|visualizer|visualiser|track|stream|clip|version)|(?:music|lyric|lyrics)\s+video|visuali[sz]er|\d{2,4}\s*k(?:bps)?|mp3[\s_-]*\d{2,4}\s*k(?:bps)?|1080p|720p|60fps|4k\s*uhd|4k|hq|hd|full\s+(?:audio|video|hd)|vietsub)\s*$/i

const TRAILING_TOPIC_RE = /\s*[-–—|｜]\s*topic\s*$/i

/**
 * Whether `token` is the ID a downloader left in the name. Only what no title looks like counts, except in square
 * brackets, where yt-dlp puts it: "Summer-2024" and "Re-Recorded" are as long as an ID.
 */
function isVideoId(token: string, bracketed = false): boolean {
  if (/^BV[0-9A-Za-z]{10}$/.test(token)) return true
  if (!/^[A-Za-z0-9_-]{11}$/.test(token)) return false
  const digit = /\d/.test(token)
  if (digit && /[a-z]/.test(token) && /[A-Z]/.test(token)) return true
  return bracketed && ((digit && /[A-Za-z]/.test(token)) || (token.match(/[a-z][A-Z]/g)?.length ?? 0) >= 2)
}

function isJunkText(raw: string): boolean {
  const cleaned = raw.replace(/\s+/g, ' ').trim()
  if (!cleaned) return true
  if (isVideoId(cleaned)) return true
  const parts = cleaned.split(/\s*(?:\||｜|\/|·|\+|,|[-–—])\s*/).filter(Boolean)
  if (parts.length === 0) return true
  return parts.every(part => {
    const p = part.trim()
    if (!p) return true
    if (isVideoId(p)) return true
    return JUNK_TOKEN_PATTERNS.some(re => re.test(p))
  })
}

function stripBracketedJunkAndIds(input: string): string {
  // Replace non-nested bracket groups when their entire interior is a video ID or junk tags.
  let out = input
  let prev = ''
  while (out !== prev) {
    prev = out
    out = out.replace(/(\[[^[\]]*\]|\([^()]*\)|【[^【】]*】|「[^「」]*」)/g, match => {
      const raw = match.slice(1, -1).trim()
      if (!raw || isVideoId(raw, match[0] === '[') || isJunkText(raw.replace(/_/g, ' '))) return ' '
      return match
    })
  }
  return out
}

/** Drops an ID at the end, but not when it is all that follows the artist. */
function stripTrailingVideoId(input: string): string {
  const m = input.trim().match(/^(.*?)([\s\-–—_]+)([A-Za-z0-9_-]{11}|BV[0-9A-Za-z]{10})$/)
  if (!m || !m[1].trim() || !isVideoId(m[3])) return input.trim()
  if (/\s[-–—]\s/.test(m[2]) && !DASH_RE.test(m[1])) return input.trim()
  return m[1].trim()
}

function stripTrailingJunk(input: string): string {
  let out = input.trim()
  let prev = ''
  while (out !== prev) {
    prev = out
    out = out.replace(TRAILING_TOPIC_RE, '').trim()
    const next = out.replace(TRAILING_JUNK_RE, '').trim()
    if (next.length > 0) out = next
  }
  return out
}

function cleanTitle(raw: string): string {
  return tidy(stripTrailingJunk(stripBracketedJunkAndIds(raw))).replace(/^[\s\-–—|｜/:·•,]+|[\s\-–—|｜/:·•,]+$/g, '')
}

/** Reads the file's name with what downloaders add to it taken off. */
function cleanStem(fileName: string): string {
  const base = fileName.normalize('NFC').trim().replace(AUDIO_EXT_RE, '').trim()
  let stem = stripTrailingVideoId(stripBracketedJunkAndIds(base.replace(DOWNLOADER_PREFIX_RE, '')))
  stem = tidy(stem.replace(/_/g, ' '))
  // A track number: "01. ", "02 - ", "3) ".
  stem = stem.replace(/^\d{1,2}\s*(?:[.)]|[-–—](?=\s))\s+(?=\S)/, '')
  return cleanTitle(stem) || base || fileName.trim()
}

/**
 * Reads "Artist - Title" from a file's name. Any other shape leaves the artist unknown and the name whole: with no
 * dash, or with several, nothing says which part is who. `known` holds the keys of artists already certain: with one
 * of them behind the dash and not before it, the name is the other way round.
 */
export function parseFileName(fileName: string, known: ReadonlySet<string> = new Set()): TrackMeta {
  const stem = cleanStem(fileName)
  let parts = stem.split(DASH_RE).map(cleanTitle).filter(Boolean)
  if (parts.length > 2) parts = parts.filter(part => !isJunkText(part))
  if (parts.length !== 2 || NOT_AN_ARTIST_RE.test(parts[0])) return { artist: UNKNOWN_ARTIST, title: stem }
  const [before, after] = parts
  return known.has(artistKey(after)) && !known.has(artistKey(before))
    ? { artist: after, title: before }
    : { artist: before, title: after }
}

/** The artist a tag names, or null where a program filled the field in for want of one. */
export function tagArtist(tags: AudioTags): string | null {
  const artist = tidy(tags.artist ?? '').replace(TRAILING_TOPIC_RE, '')
  return artist && !NO_ARTIST_RE.test(artist) ? artist : null
}

/** What a track is called: its tag first, and its file's name for what the tag leaves out. */
export function trackMeta(fileName: string, tags: AudioTags, known: ReadonlySet<string> = new Set()): TrackMeta {
  const fromName = parseFileName(fileName, known)
  const artist = tagArtist(tags) ?? fromName.artist
  let title = tidy(tags.title ?? '')
  title = cleanTitle(title) || title || fromName.title
  // Converters write "Artist - Title" as the title.
  const [first, ...others] = title.split(DASH_RE)
  if (artist && others.length && artistKey(first) === artistKey(artist)) title = title.slice(title.indexOf(others[0], first.length)).trim() || title
  return { artist, title }
}

/** The tracks under each artist there is, by name, and those of no known artist last. */
export function groupTracksByArtist<T extends { artist: string }>(tracks: readonly T[]): ArtistGroup<T>[] {
  const groups = new Map<string, ArtistGroup<T>>()
  for (const track of tracks) {
    const key = artistKey(track.artist)
    const group = groups.get(key)
    if (group) group.tracks.push(track)
    else groups.set(key, { key, artist: track.artist, tracks: [track] })
  }
  return [...groups.values()].sort((a, b) =>
    Number(!a.key) - Number(!b.key) || a.key.localeCompare(b.key, 'vi', { numeric: true }))
}

/** One track of each artist in turn, for as long as each has any left. */
export function interleaveTracks<T extends { artist: string }>(tracks: readonly T[]): T[] {
  const groups = groupTracksByArtist(tracks)
  const longest = Math.max(0, ...groups.map(group => group.tracks.length))
  return Array.from({ length: longest }, (_, i) => groups.flatMap(group => group.tracks.slice(i, i + 1))).flat()
}

export function buildPlaybackQueue<T extends { artist: string }>(tracks: readonly T[], order: PlaybackOrder): T[] {
  return order === 'interleaved' ? interleaveTracks(tracks) : groupTracksByArtist(tracks).flatMap(group => group.tracks)
}
