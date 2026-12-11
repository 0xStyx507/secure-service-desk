#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
for command in docker openssl jq timeout; do
  command -v "$command" >/dev/null || { echo "Missing dependency: $command" >&2; exit 1; }
done

project="ssd-floci-$(openssl rand -hex 8)"
good="$project:good"
candidate="$project:candidate"
export SSD_LAB_IMAGE="$good" SSD_LAB_PORT=3000

# Generate lab-only keys in memory; do not load the application's .env or AWS config.
private_key="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)"
SSD_LAB_PRIVATE_KEY="$(printf '%s' "$private_key" | openssl base64 -A)"
SSD_LAB_PUBLIC_KEY="$(printf '%s' "$private_key" | openssl pkey -pubout | openssl base64 -A)"
SSD_LAB_MFA_KEY="$(openssl rand -base64 32)"
export SSD_LAB_PRIVATE_KEY SSD_LAB_PUBLIC_KEY SSD_LAB_MFA_KEY
unset private_key

compose() {
  docker compose --env-file /dev/null --project-name "$project" -f labs/floci-rollback/compose.yml "$@"
}
cleanup() {
  code=$?
  trap - EXIT
  compose down --volumes --timeout 10 || code=1
  for image in "$good" "$candidate"; do
    if docker image inspect "$image" >/dev/null 2>&1; then
      docker image rm "$image" >/dev/null || code=1
    fi
  done
  exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

compose config --format json | jq -e '
  .networks.default.internal == true
  and ([.services[] | ((.ports // []) | length == 0) and (.privileged != true)
    and (all((.volumes // [])[]; .type == "volume"))] | all)
' >/dev/null
compose pull mongodb redis floci
docker build --label org.secure-service-desk.lab=good --tag "$good" .
docker build --label org.secure-service-desk.lab=candidate --tag "$candidate" .
good_id="$(docker image inspect --format '{{.Id}}' "$good")"
candidate_id="$(docker image inspect --format '{{.Id}}' "$candidate")"
[[ "$good_id" != "$candidate_id" ]]

# Only the synthetic lab markers go into Floci. No runtime logs or credentials.
logs() {
  compose exec -T floci curl -fsS --noproxy '*' --max-time 10 \
    --aws-sigv4 aws:amz:us-east-1:logs --user test:test \
    -H 'Content-Type: application/x-amz-json-1.1' -H "X-Amz-Target: Logs_20140328.$1" \
    --data-binary "$2" http://127.0.0.1:4566/
}
group='/secure-service-desk/lab'
stream="$project"
record() {
  local phase="$1" image_id="$2" stamp message payload
  stamp="$(date +%s)"
  message="$(jq -cn --arg phase "$phase" --arg imageId "$image_id" '{phase:$phase,imageId:$imageId}')"
  payload="$(jq -cn --arg group "$group" --arg stream "$stream" --arg message "$message" \
    --argjson timestamp "$((stamp * 1000))" \
    '{logGroupName:$group,logStreamName:$stream,logEvents:[{timestamp:$timestamp,message:$message}]}')"
  logs PutLogEvents "$payload" | jq -e '(.rejectedLogEventsInfo // {}) == {}' >/dev/null
}
live() {
  compose exec -T api node -e '
    fetch("http://127.0.0.1:3000/api/health/live")
      .then(async response => { if (!response.ok || (await response.json()).status !== "ok") process.exitCode = 1; })
      .catch(() => { process.exitCode = 1; });'
}
verify_ready() {
  local request_id="$1" body
  body="$(compose exec -T api node -e '
    fetch("http://127.0.0.1:3000/api/health/ready", { headers: { "x-request-id": process.argv[1] } })
      .then(async response => { if (!response.ok) throw new Error(String(response.status)); console.log(await response.text()); })
      .catch(() => { process.exitCode = 1; });' "$request_id")"
  jq -e '.status == "ready" and .dependencies == {mongodb:"up",redis:"up"}' <<< "$body" >/dev/null
  compose logs --no-color --no-log-prefix api | jq -Rse --arg id "$request_id" '
    split("\n") | map(try fromjson catch empty)
    | any(.event == "http_request_completed" and .requestId == $id
        and .path == "/api/health/ready" and .statusCode == 200)' >/dev/null
}
assert_api_image() {
  [[ "$(docker inspect --format '{{.Image}}' "$(compose ps --all --quiet api)")" == "$1" ]]
}

compose up -d --wait --wait-timeout 160
infra_ids="$(compose ps --quiet mongodb redis floci)"
assert_api_image "$good_id"
live
verify_ready "$project-good"
echo "PASS baseline: live and ready (MongoDB + Redis), correlated API log, image $good_id"
logs CreateLogGroup "$(jq -cn --arg group "$group" '{logGroupName:$group}')" >/dev/null
stream_payload="$(jq -cn --arg group "$group" --arg stream "$stream" \
  '{logGroupName:$group,logStreamName:$stream}')"
logs CreateLogStream "$stream_payload" >/dev/null
record baseline-ready "$good_id"

export SSD_LAB_IMAGE="$candidate" SSD_LAB_PORT=invalid-lab-port
compose up -d --no-deps --force-recreate api
assert_api_image "$candidate_id"
container="$(compose ps --all --quiet api)"
[[ "$(timeout 45 docker wait "$container")" == 1 ]]
if live >/dev/null 2>&1; then
  echo 'Candidate unexpectedly serves live traffic' >&2
  exit 1
fi
compose logs --no-color --no-log-prefix api | grep -F 'PORT must be a positive integer' >/dev/null
echo "PASS candidate: failed startup with the expected synthetic PORT error, image $candidate_id"
record candidate-failed "$candidate_id"

docker image tag "$good_id" "$good"
export SSD_LAB_IMAGE="$good" SSD_LAB_PORT=3000
compose up -d --no-deps --force-recreate --wait --wait-timeout 90 api
assert_api_image "$good_id"
[[ "$(compose ps --quiet mongodb redis floci)" == "$infra_ids" ]]
live
verify_ready "$project-rollback"
echo "PASS rollback: exact baseline image ID restored; API ready, infrastructure containers unchanged"
record rollback-ready "$good_id"

logs GetLogEvents "$(jq '. + {startFromHead:true}' <<< "$stream_payload")" |
  jq -e --arg good "$good_id" --arg candidate "$candidate_id" '
    (.events | map(.message | fromjson) | sort_by(.phase)) == [
      {phase:"baseline-ready",imageId:$good},
      {phase:"candidate-failed",imageId:$candidate},
      {phase:"rollback-ready",imageId:$good}
    ]' >/dev/null
echo 'PASS Floci CloudWatch Logs: all three expected release markers read back'
