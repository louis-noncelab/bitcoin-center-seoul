#!/bin/bash
# Hourly production host guard, installed as /usr/local/sbin/bcs-host-guard (see DEPLOY.md).
# 1. Keeps `current`, releases a systemd unit still names, and the two newest others.
# 2. Alerts when the disk reaches the limit or the public page stops answering 200.
# ponytail: alerts repeat every run while a problem lasts; add a state file if that gets noisy.
set -uo pipefail
root=$(cd "${BCS_ROOT:-/srv/bitcoin-center-seoul}" && pwd -P) || exit 1
units=${BCS_UNIT_DIR:-/etc/systemd/system}
webhook_file=${BCS_WEBHOOK_FILE:-/etc/bitcoin-center-seoul/alert-webhook.url}
limit=${BCS_DISK_LIMIT:-80}
site=${BCS_SITE_URL-https://bitcoincenterseoul.com/ko}
status=0

log() { echo "$1"; logger -t bcs-host-guard -- "$1" 2>/dev/null || true; }

alert() {
  log "ALERT: $1"
  [ -r "$webhook_file" ] || return 0
  local url key=text
  url=$(head -n 1 "$webhook_file")
  case "$url" in *discord.com/*|*discordapp.com/*) key=content ;; esac
  curl -fsS -m 15 -H "content-type: application/json" -d "{\"$key\":\"[bitcoincenterseoul.com] $1\"}" "$url" > /dev/null || log "webhook delivery failed"
}

prune() {
  local current referenced name dir kept=0
  current=$(readlink -f "$root/current" 2> /dev/null) || current=""
  if [ -z "$current" ] || [ ! -d "$current" ] || [ "$(dirname "$current")" != "$root/releases" ]; then
    alert "current 링크가 릴리스를 가리키지 않아 릴리스 정리를 건너뜀"
    return 1
  fi
  referenced=$(grep -rhoE "$root/releases/[0-9a-f]{7,40}" "$units" 2> /dev/null | sort -u)
  for name in $(ls -1t "$root/releases"); do
    [[ "$name" =~ ^[0-9a-f]{7,40}$ ]] || continue
    dir="$root/releases/$name"
    [ "$dir" = "$current" ] && continue
    grep -qxF "$dir" <<< "$referenced" && continue
    if [ "$kept" -lt 2 ]; then kept=$((kept + 1)); continue; fi
    rm -rf -- "$dir" && log "pruned release $name"
  done
}

prune || status=1

used=$(df -P "$root" | awk 'NR == 2 { sub("%", "", $5); print $5 }')
[ "$used" -lt "$limit" ] || alert "디스크 사용량 ${used}% (기준 ${limit}%)"

if [ -n "$site" ]; then
  code=$(curl -s -o /dev/null -m 20 -w "%{http_code}" "$site") || true
  [ "$code" = 200 ] || alert "사이트 응답 ${code:-없음} ($site)"
fi

exit "$status"
