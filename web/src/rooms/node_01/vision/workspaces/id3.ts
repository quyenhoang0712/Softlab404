/** The artist and title an MP3 carries in its own tag. A field the tag lacks, or leaves blank, is null. */
export interface AudioTags {
  artist: string | null
  title: string | null
}

const NO_TAGS: AudioTags = { artist: null, title: null }
/** A tag holds the cover too. Past this it is not read whole: the text comes first in nearly every file. */
const MAX_TAG_BYTES = 16 * 1024 * 1024

const syncsafe = (b: Uint8Array, at: number) => (b[at] << 21) | (b[at + 1] << 14) | (b[at + 2] << 7) | b[at + 3]
const uint32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0
const ascii = (b: Uint8Array, at: number, length: number) => String.fromCharCode(...b.subarray(at, at + length))

/** Undoes ID3's unsynchronisation, which writes FF 00 for every FF. */
function resync(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length)
  let length = 0
  for (let i = 0; i < bytes.length; i++) {
    out[length++] = bytes[i]
    if (bytes[i] === 0xff && bytes[i + 1] === 0) i += 1
  }
  return out.subarray(0, length)
}

/** Tags say Latin-1 for what is often UTF-8. Text with accents that reads as valid UTF-8 is UTF-8. */
function decodeLatin(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function decodeText(frame: Uint8Array): string | null {
  const body = frame.subarray(1)
  let text: string
  switch (frame[0]) {
    case 0:
      text = decodeLatin(body)
      break
    case 1:
      text = new TextDecoder(body[0] === 0xfe && body[1] === 0xff ? 'utf-16be' : 'utf-16le').decode(body)
      break
    case 2:
      text = new TextDecoder('utf-16be').decode(body)
      break
    case 3:
      text = new TextDecoder('utf-8').decode(body)
      break
    default:
      return null
  }
  // Several artists come separated by a null, each with its own byte order mark in UTF-16.
  return text.split('\0').map(part => part.replace(/\uFEFF/g, '').trim()).filter(Boolean).join(', ') || null
}

/** Reads an ID3v2.2, 2.3 or 2.4 tag from the bytes a file starts with. */
export function parseId3v2(file: Uint8Array): AudioTags {
  if (file.length < 10 || ascii(file, 0, 3) !== 'ID3') return NO_TAGS
  const version = file[3]
  if (version < 2 || version > 4) return NO_TAGS
  const flags = file[5]
  let tag = file.subarray(10, 10 + syncsafe(file, 6))
  // Up to 2.3 the whole tag is unsynchronised at once; in 2.4 each frame is on its own.
  if (flags & 0x80 && version < 4) tag = resync(tag)

  const idLength = version === 2 ? 3 : 4
  const headLength = version === 2 ? 6 : 10
  const isFrameId = (at: number) => /^[A-Z][A-Z0-9]+$/.test(ascii(tag, at, idLength))
  const endsWell = (at: number) => at === tag.length || (at < tag.length && (tag[at] === 0 || isFrameId(at)))

  let at = 0
  if (flags & 0x40 && version > 2 && tag.length >= 4) at = version === 4 ? syncsafe(tag, 0) : uint32(tag, 0) + 4

  const found: AudioTags = { ...NO_TAGS }
  while (at + headLength <= tag.length && isFrameId(at) && !(found.artist && found.title)) {
    const id = ascii(tag, at, idLength)
    let size: number
    if (version === 2) size = (tag[at + 3] << 16) | (tag[at + 4] << 8) | tag[at + 5]
    else if (version === 3) size = uint32(tag, at + 4)
    else {
      size = syncsafe(tag, at + 4)
      // Some programs write 2.4 sizes the 2.3 way: whichever lands on the next frame is right.
      const plain = uint32(tag, at + 4)
      if (plain !== size && !endsWell(at + headLength + size) && endsWell(at + headLength + plain)) size = plain
    }
    const start = at + headLength
    const field = id === 'TPE1' || id === 'TP1' ? 'artist' : id === 'TIT2' || id === 'TT2' ? 'title' : null
    if (field && !found[field] && size > 1 && start + size <= tag.length) {
      const format = version === 2 ? 0 : tag[at + 9]
      const packed = version === 3 ? format & 0xc0 : version === 4 ? format & 0x0c : 0
      if (!packed) {
        let frame = tag.subarray(start, start + size)
        if (version === 3 && format & 0x20) frame = frame.subarray(1)
        if (version === 4) {
          if (format & 0x40) frame = frame.subarray(1)
          if (format & 0x01) frame = frame.subarray(4)
          if (format & 0x02 || flags & 0x80) frame = resync(frame)
        }
        found[field] = decodeText(frame)
      }
    }
    at = start + size
  }
  return found
}

/** Reads the 128 bytes an ID3v1 tag takes at the end of a file. */
export function parseId3v1(end: Uint8Array): AudioTags {
  if (end.length !== 128 || ascii(end, 0, 3) !== 'TAG') return NO_TAGS
  const field = (at: number) => {
    const bytes = end.subarray(at, at + 30)
    const stop = bytes.indexOf(0)
    const text = decodeLatin(stop < 0 ? bytes : bytes.subarray(0, stop)).trim()
    // The field holds 30 bytes: one filled to the end has most likely been cut short.
    return stop < 0 && bytes[29] !== 0x20 ? null : text || null
  }
  return { title: field(3), artist: field(33) }
}

/** The artist and title in an MP3's tag. Reads the tag only, never the sound. */
export async function readAudioTags(file: Blob): Promise<AudioTags> {
  try {
    const bytes = async (from: number, to: number) => new Uint8Array(await file.slice(from, to).arrayBuffer())
    const head = await bytes(0, 10)
    let tags = NO_TAGS
    if (head.length === 10 && ascii(head, 0, 3) === 'ID3') {
      tags = parseId3v2(await bytes(0, 10 + Math.min(syncsafe(head, 6), MAX_TAG_BYTES)))
    }
    if ((tags.artist && tags.title) || file.size < 128) return tags
    const old = parseId3v1(await bytes(file.size - 128, file.size))
    return { artist: tags.artist ?? old.artist, title: tags.title ?? old.title }
  } catch {
    return NO_TAGS
  }
}
