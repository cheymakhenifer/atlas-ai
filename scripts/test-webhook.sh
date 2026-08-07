#!/bin/bash
#
# Tests de sécurité de la route /api/webhooks/n8n.
#
# Couvre : jeton porteur, signature HMAC, validation du corps.
# Ne couvre PAS les écritures en base (il faudrait une vraie clé service_role
# et une organisation de test) : voir scripts/test-engine-e2e.sh.
#
# Usage :
#   ATLAS_URL=http://127.0.0.1:3000 N8N_WEBHOOK_SECRET=... ./scripts/test-webhook.sh
#
set -u
URL="${ATLAS_URL:-http://127.0.0.1:3000}/api/webhooks/n8n"
SECRET="${N8N_WEBHOOK_SECRET:?N8N_WEBHOOK_SECRET est requis}"
PASS=0; FAIL=0

check() { # nom, attendu, obtenu, corps
  if [ "$2" = "$3" ]; then
    printf "  \033[32mOK\033[0m   %-52s %s\n" "$1" "$3"; PASS=$((PASS+1))
  else
    printf "  \033[31mECHEC\033[0m %-52s attendu %s, obtenu %s\n     %s\n" "$1" "$2" "$3" "$4"; FAIL=$((FAIL+1))
  fi
}

post() { # body, headers...
  local body="$1"; shift
  curl -s -o /tmp/wh.json -w "%{http_code}" -X POST "$URL" -H "Content-Type: application/json" "$@" -d "$body"
}

sig() { printf '%s' "$1" | openssl dgst -sha256 -hmac "$SECRET" -hex | awk '{print "sha256=" $NF}'; }

echo "AUTHENTIFICATION"
code=$(post '{"event":"agent.reply"}')
check "sans jeton -> 401" 401 "$code" "$(cat /tmp/wh.json)"

code=$(post '{"event":"agent.reply"}' -H "Authorization: Bearer mauvais-secret")
check "jeton invalide -> 401" 401 "$code" "$(cat /tmp/wh.json)"

code=$(post '{"event":"agent.reply"}' -H "Authorization: Bearer $SECRET")
check "jeton valide -> pas 401" "400" "$code" "$(cat /tmp/wh.json)"

echo
echo "SIGNATURE HMAC"
BODY='{"event":"agent.failed","run_id":"11111111-1111-1111-1111-111111111111","error":"test"}'
code=$(post "$BODY" -H "Authorization: Bearer $SECRET" -H "X-Atlas-Signature: sha256=deadbeef")
check "signature fausse -> 401" 401 "$code" "$(cat /tmp/wh.json)"

BODY2='{"event":"agent.inconnu"}'
code=$(post "$BODY2" -H "Authorization: Bearer $SECRET" -H "X-Atlas-Signature: $(sig "$BODY2")")
check "signature correcte -> traitee (400 event inconnu)" "400" "$code" "$(cat /tmp/wh.json)"

echo
echo "VALIDATION DU CORPS"
code=$(post 'pas du json' -H "Authorization: Bearer $SECRET")
check "JSON invalide -> 400" 400 "$code" "$(cat /tmp/wh.json)"

code=$(post '{}' -H "Authorization: Bearer $SECRET")
check "event manquant -> 400" 400 "$code" "$(cat /tmp/wh.json)"

code=$(post '{"event":"agent.inconnu"}' -H "Authorization: Bearer $SECRET")
check "event inconnu -> 400" 400 "$code" "$(cat /tmp/wh.json)"

code=$(post '{"event":"agent.reply"}' -H "Authorization: Bearer $SECRET")
check "reply sans run_id -> 400" 400 "$code" "$(cat /tmp/wh.json)"

code=$(post '{"event":"agent.status","status":"pas-un-statut","organisation_id":"x","agent_slug":"ceo"}' -H "Authorization: Bearer $SECRET")
check "status invalide -> 400" 400 "$code" "$(cat /tmp/wh.json)"

code=$(post '{"event":"activity.log","organisation_id":"44444444-4444-4444-4444-444444444444"}' -H "Authorization: Bearer $SECRET")
check "activity sans message -> 400" 400 "$code" "$(cat /tmp/wh.json)"

echo
echo "-------------------------------------------"
echo "  Reussis: $PASS   Echoues: $FAIL"
[ "$FAIL" -eq 0 ]
