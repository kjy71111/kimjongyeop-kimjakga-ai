// 저장 충돌 판정(writeWins) 시험. Blob 없이 순수 함수만 본다.
//   node tools/test-write-wins.mjs
import assert from 'node:assert/strict'
import { writeWins } from '../lib/core.js'

const b = (pathname, ms) => ({ pathname, url: 'https://x/' + pathname, uploadedAt: new Date(ms).toISOString() })
const P = 'kimjakga-x/db-'
const t = (n) => 1796000000000 + n

let pass = 0
const chk = (name, got, want) => {
  assert.equal(got, want, `${name}: 기대 ${want}, 실제 ${got}`)
  console.log('PASS ', name)
  pass++
}

// 1) 처음 저장(빈 저장소)
chk('빈 저장소에서 첫 저장은 이김', writeWins([b(P + 'a', t(1))], P + 'a', ''), true)

// 2) 내가 읽은 판 위에 그대로 저장
chk('읽은 판 바로 위에 저장하면 이김', writeWins([b(P + 'b', t(2)), b(P + 'a', t(1))], P + 'b', P + 'a'), true)

// 3) 내가 저장한 사이 누가 먼저 썼다 → 내 변경은 진다(A의 승인이 사라지는 경우)
chk('내가 읽은 뒤 누가 먼저 썼으면 짐', writeWins([b(P + 'b', t(3)), b(P + 'x', t(2)), b(P + 'a', t(1))], P + 'b', P + 'a'), false)

// 4) 둘 다 같은 판을 읽고 A가 먼저 저장 → B는 진다
const afterA = [b(P + 'A', t(2)), b(P + 'rev0', t(1))]
chk('A가 먼저 저장한 뒤 A는 이김', writeWins(afterA, P + 'A', P + 'rev0'), true)
const afterB = [b(P + 'B', t(3)), b(P + 'A', t(2)), b(P + 'rev0', t(1))]
chk('뒤늦게 쓴 B는 짐(덮어쓰기 방지)', writeWins(afterB, P + 'B', P + 'rev0'), false)

// 5) 업로드 시각이 같아도 이름으로 갈린다(내 파일이 뒤면 짐)
chk('같은 시각이면 이름 순으로 판정', writeWins([b(P + 'z', t(9)), b(P + 'a', t(9))], P + 'a', ''), false)

// 6) 내 파일이 목록에 없으면 짐
chk('내 파일이 목록에 없으면 짐', writeWins([b(P + 'a', t(1))], P + 'nope', ''), false)

console.log(`\n통과 ${pass}`)
