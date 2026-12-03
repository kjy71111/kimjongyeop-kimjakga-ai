/*
 * 아주 작은 OLE2(복합 문서) 읽기 — 한글(.hwp) 파일 안의 스트림을 꺼내는 데만 쓴다.
 * 외부 라이브러리 없이 브라우저에서 바로 돈다. (CFB 사양: MS-CFB)
 */

const END = 0xfffffffa

function sigOk(b: Uint8Array): boolean {
  if (b.length < 512) return false
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
  return sig.every((v, i) => b[i] === v)
}

export function isCfb(b: Uint8Array): boolean {
  return sigOk(b)
}

interface DirEntry {
  name: string
  type: number
  start: number
  size: number
  left: number
  right: number
  child: number
}

/** 파일 안의 스트림을 이름(대소문자 무시)으로 꺼낸다. */
export function readCfbStreams(bytes: Uint8Array): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>()
  if (!sigOk(bytes)) throw new Error('복합 문서 형식이 아니에요.')
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (o: number) => dv.getUint16(o, true)
  const u32 = (o: number) => dv.getUint32(o, true)

  const sectorSize = 1 << u16(0x1e)
  const miniSize = 1 << u16(0x20)
  const firstDir = u32(0x30)
  const miniCutoff = u32(0x38)
  const firstMiniFat = u32(0x3c)
  const numMiniFat = u32(0x40)
  const firstDifat = u32(0x44)
  const numDifat = u32(0x48)
  const sectorOff = (id: number) => (id + 1) * sectorSize

  // FAT 섹터 목록(DIFAT): 헤더 109개 + 이어지는 DIFAT 섹터
  const fatSectors: number[] = []
  for (let i = 0; i < 109; i++) {
    const s = u32(0x4c + i * 4)
    if (s < END) fatSectors.push(s)
  }
  let d = firstDifat
  for (let g = 0; d < END && g < numDifat + 8; g++) {
    const off = sectorOff(d)
    const per = sectorSize / 4 - 1
    for (let i = 0; i < per; i++) {
      const s = u32(off + i * 4)
      if (s < END) fatSectors.push(s)
    }
    d = u32(off + sectorSize - 4)
  }

  const fat: number[] = []
  for (const s of fatSectors) {
    const off = sectorOff(s)
    for (let i = 0; i < sectorSize / 4; i++) fat.push(u32(off + i * 4))
  }

  function chain(start: number, table: number[], limit = 1 << 20): number[] {
    const ids: number[] = []
    let s = start
    while (s < END && ids.length < limit) {
      ids.push(s)
      s = table[s] ?? END
    }
    return ids
  }

  function readBig(start: number, size: number): Uint8Array {
    const ids = chain(start, fat)
    const buf = new Uint8Array(ids.length * sectorSize)
    ids.forEach((id, i) => {
      const off = sectorOff(id)
      buf.set(bytes.subarray(off, off + sectorSize), i * sectorSize)
    })
    return buf.subarray(0, Math.min(size, buf.length))
  }

  // 디렉터리
  const dirBytes = readBig(firstDir, Number.MAX_SAFE_INTEGER)
  const ddv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength)
  const du16 = (o: number) => (o + 2 <= dirBytes.length ? ddv.getUint16(o, true) : 0)
  const du32 = (o: number) => (o + 4 <= dirBytes.length ? ddv.getUint32(o, true) : 0xffffffff)
  const entries: DirEntry[] = []
  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const nameLen = du16(off + 64)
    let name = ''
    if (nameLen >= 2 && nameLen <= 64) {
      for (let i = 0; i < nameLen - 2; i += 2) name += String.fromCharCode(du16(off + i))
    }
    const type = dirBytes[off + 66]
    const left = du32(off + 68)
    const right = du32(off + 72)
    const child = du32(off + 76)
    const start = du32(off + 116)
    // 크기는 64비트지만 4GB가 넘는 한글 파일은 없다
    const size = du32(off + 120)
    if (type !== 0) entries.push({ name, type, start, size, left, right, child })
  }
  const root = entries.find((e) => e.type === 5)
  if (!root) return out

  const miniStream = readBig(root.start, root.size)

  // mini FAT
  const miniFat: number[] = []
  if (numMiniFat > 0 && firstMiniFat < END) {
    const raw = readBig(firstMiniFat, numMiniFat * sectorSize)
    const mdv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
    for (let i = 0; i + 4 <= raw.length; i += 4) miniFat.push(mdv.getUint32(i, true))
  }

  function readSmall(start: number, size: number): Uint8Array {
    const ids = chain(start, miniFat)
    const buf = new Uint8Array(ids.length * miniSize)
    ids.forEach((id, i) => {
      const off = id * miniSize
      buf.set(miniStream.subarray(off, off + miniSize), i * miniSize)
    })
    return buf.subarray(0, Math.min(size, buf.length))
  }

  for (const e of entries) {
    if (e.type !== 2 || !e.name) continue
    try {
      const data = e.size < miniCutoff ? readSmall(e.start, e.size) : readBig(e.start, e.size)
      out.set(e.name.toLowerCase(), data)
    } catch {
      /* 읽지 못한 스트림은 건너뛴다 */
    }
  }

  // 저장소 이름까지 붙인 경로(bodytext/section0)도 넣는다 — 같은 이름의 스트림을 구분한다
  const rootIdx = entries.findIndex((e) => e.type === 5)
  if (rootIdx >= 0) {
    const seen = new Set<number>()
    const walk = (id: number, prefix: string, depth: number) => {
      if (id >= entries.length || seen.has(id) || depth > 16) return
      seen.add(id)
      const e = entries[id]
      if (e.left < END) walk(e.left, prefix, depth)
      if (e.type === 2 && e.name) {
        const flat = out.get(e.name.toLowerCase())
        if (flat) out.set((prefix + e.name).toLowerCase(), flat)
      } else if ((e.type === 1 || e.type === 5) && e.child < END) {
        walk(e.child, prefix + e.name + '/', depth + 1)
      }
      if (e.right < END) walk(e.right, prefix, depth)
    }
    if (entries[rootIdx].child < END) walk(entries[rootIdx].child, '', 0)
  }
  return out
}

/** UTF-16LE 스트림을 글자로. 앞의 BOM과 널 문자는 지운다. */
export function utf16le(data: Uint8Array): string {
  let s = ''
  for (let i = 0; i + 1 < data.length; i += 2) {
    const c = data[i] | (data[i + 1] << 8)
    if (c === 0) continue
    s += String.fromCharCode(c)
  }
  return s.replace(/^\uFEFF/, '')
}
