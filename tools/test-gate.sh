#!/usr/bin/env bash
# 전용 코드 잠금을 내 PC에서 끝까지 시험한다(Vercel 없이).
#   bash tools/test-gate.sh      (먼저 npm run build)
set -u
cd "$(dirname "$0")/.."
export PATH=/workspace/.tooling/node/bin:$PATH
DB=/tmp/kg-test-db.json
rm -f "$DB" /tmp/kg-admin.txt /tmp/kg-sess.txt
PORT=${KG_TEST_PORT:-8099}
# 변호사님 전용 바로입장 시험용 키(시험할 때마다 새로 만든다. 실제 키가 아니다).
OKEY=$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))')
OHASH=$(printf %s "$OKEY" | sha256sum | cut -d' ' -f1)
LOCAL_DB=1 LOCAL_DB_PATH="$DB" GATE=on GATE_CACHE_MS=0 PORT=$PORT OWNER_KEY_HASH="$OHASH" \
  SESSION_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef \
  ADMIN_PASSWORD=TestAdminPassword1234 \
  node tools/dev-gate-server.mjs > /tmp/kg-test.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1.5
B="http://localhost:$PORT"
pass=0; fail=0
chk() { # 이름 기대 실제
  if [ "$2" = "$3" ]; then echo "PASS  $1  ($3)"; pass=$((pass+1)); else echo "FAIL  $1  기대=$2 실제=$3"; fail=$((fail+1)); fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

chk "코드 없이 / → 첫 화면" 302 "$(code "$B/")"
chk "첫 화면 열림" 200 "$(code "$B/welcome.html")"
chk "코드 입력 화면 열림" 200 "$(code "$B/gate.html")"
chk "관리자 화면 열림" 200 "$(code "$B/admin.html")"
ASSET=$(ls dist/assets | grep -m1 "\.js$")
chk "코드 없이 앱 자산 차단" 302 "$(code "$B/assets/$ASSET")"
chk "코드 없이 /api/session" 401 "$(code "$B/api/session")"

APPLY=$(curl -s -X POST -H 'Content-Type: application/json' \
  -d '{"name":"시험 신청","email":"test@example.com","phone":"010-0000-0000","job":"강사","purpose":"시험용"}' "$B/api/apply")
echo "$APPLY" | grep -q '"ok":true' && chk "사용 신청 접수" ok ok || chk "사용 신청 접수" ok "$APPLY"

chk "관리자 틀린 비밀번호" 401 "$(code -X POST -H 'Content-Type: application/json' -d '{"action":"login","password":"wrongwrongwrong"}' "$B/api/admin")"
chk "관리자 로그인" 200 "$(code -c /tmp/kg-admin.txt -X POST -H 'Content-Type: application/json' -d '{"action":"login","password":"TestAdminPassword1234"}' "$B/api/admin")"

ID=$(curl -s -b /tmp/kg-admin.txt -X POST -H 'Content-Type: application/json' -d '{"action":"apps"}' "$B/api/admin" | python3 -c 'import json,sys;print(json.load(sys.stdin)["rows"][0]["id"])')
APPR=$(curl -s -b /tmp/kg-admin.txt -X POST -H 'Content-Type: application/json' -d "{\"action\":\"approve\",\"id\":\"$ID\",\"days\":60}" "$B/api/admin")
CODE=$(echo "$APPR" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("code",""))')
[ -n "$CODE" ] && chk "승인 + 코드 발급 ($CODE)" ok ok || chk "승인 + 코드 발급" ok "$APPR"

chk "틀린 코드 거부" 403 "$(code -X POST -H 'Content-Type: application/json' -d '{"action":"redeem","code":"ZZZZZZ"}' "$B/api/session")"
chk "코드 인증" 200 "$(code -c /tmp/kg-sess.txt -X POST -H 'Content-Type: application/json' -d "{\"action\":\"redeem\",\"code\":\"$CODE\"}" "$B/api/session")"
chk "코드 있으면 앱 열림" 200 "$(code -b /tmp/kg-sess.txt "$B/")"
SESS=$(curl -s -b /tmp/kg-sess.txt "$B/api/session")
echo "$SESS" | grep -q '"ok":true' && chk "세션 확인" ok ok || chk "세션 확인" ok "$SESS"
chk "코드 있으면 앱 자산 열림" 200 "$(code -b /tmp/kg-sess.txt "$B/assets/$ASSET")"

# ---------- 변호사님 전용 바로입장(?key=) ----------
chk "틀린 key는 그대로 첫 화면으로" 302 "$(code "$B/?key=wrong-key-value")"
WRONGHDR=$(curl -s -D - -o /dev/null "$B/?key=wrong-key-value" | grep -ci 'set-cookie: kg_s=')
chk "틀린 key는 쿠키를 주지 않음" 0 "$WRONGHDR"
curl -s -D /tmp/kg-owner-hdr.txt -o /dev/null -c /tmp/kg-owner.txt "$B/?key=$OKEY"
chk "맞는 key는 302" 302 "$(head -1 /tmp/kg-owner-hdr.txt | awk '{print $2}')"
chk "맞는 key는 kg_s 쿠키 발급" 1 "$(grep -ci 'set-cookie: kg_s=' /tmp/kg-owner-hdr.txt)"
LOC=$(grep -i '^location:' /tmp/kg-owner-hdr.txt | tr -d '\r' | awk '{print $2}')
chk "key를 뗀 주소로 이동" "$B/" "$LOC"
chk "전용 세션으로 앱 열림" 200 "$(code -b /tmp/kg-owner.txt "$B/")"
chk "전용 세션으로 앱 자산 열림" 200 "$(code -b /tmp/kg-owner.txt "$B/assets/$ASSET")"
OSESS=$(curl -s -b /tmp/kg-owner.txt "$B/api/session")
echo "$OSESS" | grep -q '"ok":true' && echo "$OSESS" | grep -q '"code":"__OWNER__"' && chk "전용 세션 확인" ok ok || chk "전용 세션 확인" ok "$OSESS"
echo "$OSESS" | grep -q '김종엽 변호사' && chk "전용 세션 이름" ok ok || chk "전용 세션 이름" ok "$OSESS"

code -b /tmp/kg-admin.txt -X POST -H 'Content-Type: application/json' -d "{\"action\":\"update\",\"code\":\"$CODE\",\"active\":\"0\"}" "$B/api/admin" > /dev/null
sleep 0.3
chk "코드 중지 중에도 전용 세션은 앱 열림" 200 "$(code -b /tmp/kg-owner.txt "$B/")"
chk "코드 중지 중에도 전용 세션 확인" 200 "$(code -b /tmp/kg-owner.txt "$B/api/session")"

code -b /tmp/kg-admin.txt -X POST -H 'Content-Type: application/json' -d "{\"action\":\"update\",\"code\":\"$CODE\",\"active\":\"0\"}" "$B/api/admin" > /dev/null
sleep 0.3
chk "중지하면 앱 다시 차단" 302 "$(code -b /tmp/kg-sess.txt "$B/")"
chk "중지하면 세션 확인 거부" 403 "$(code -b /tmp/kg-sess.txt "$B/api/session")"

code -b /tmp/kg-admin.txt -X POST -H 'Content-Type: application/json' -d "{\"action\":\"update\",\"code\":\"$CODE\",\"active\":\"1\"}" "$B/api/admin" > /dev/null
sleep 0.3
chk "다시 사용하면 앱 열림" 200 "$(code -b /tmp/kg-sess.txt "$B/")"

# ---------- 캐시 기본값(5분)에서도 방금 발급한 코드가 바로 열리는지 ----------
kill $SRV 2>/dev/null
sleep 0.4
PORT2=8096
B2="http://localhost:$PORT2"
LOCAL_DB=1 LOCAL_DB_PATH=$DB GATE=on PORT=$PORT2 \
  SESSION_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef \
  ADMIN_PASSWORD=TestAdminPassword1234 \
  node tools/dev-gate-server.mjs > /tmp/kg-test2.log 2>&1 &
SRV2=$!
trap 'kill $SRV 2>/dev/null; kill $SRV2 2>/dev/null' EXIT
sleep 1.5
# 캐시를 먼저 데운다(코드가 아직 없을 때 한 번 읽게 함)
code "$B2/welcome.html" > /dev/null
curl -s -c /tmp/kg-admin2.txt -X POST -H 'Content-Type: application/json' -d '{"action":"login","password":"TestAdminPassword1234"}' "$B2/api/admin" > /dev/null
NEWC=$(curl -s -b /tmp/kg-admin2.txt -X POST -H 'Content-Type: application/json' -d '{"action":"create","count":1,"name":"새 코드","days":30}' "$B2/api/admin" | python3 -c 'import json,sys;print(json.load(sys.stdin)["made"][0])')
curl -s -c /tmp/kg-sess2.txt -X POST -H 'Content-Type: application/json' -d "{\"action\":\"redeem\",\"code\":\"$NEWC\"}" "$B2/api/session" > /dev/null
chk "캐시가 남아 있어도 새 코드는 바로 열림 ($NEWC)" 200 "$(code -b /tmp/kg-sess2.txt "$B2/")"

echo
echo "통과 $pass · 실패 $fail"
[ "$fail" = "0" ]
