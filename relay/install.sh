#!/usr/bin/env bash
# Installs or updates the relay on Debian. It stays private to this computer until the tunnel is opened.
set -euo pipefail
cd "$(dirname "$0")"

if [[ $EUID -ne 0 ]]; then
  echo 'Run it with sudo' >&2
  exit 1
fi

if [[ ! -x /usr/bin/node ]]; then
  apt-get update -q
  apt-get install -y -q --no-install-recommends nodejs
fi

install -d /opt/youtube-relay
install -m 644 server.mjs check.mjs resolv.conf /opt/youtube-relay/
install -m 644 youtube-relay.service /etc/systemd/system/
# The key is created here once, and only root can read it.
if [[ ! -s /etc/youtube-relay.env ]]; then
  (umask 077 && echo "RELAY_KEY=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')" >/etc/youtube-relay.env)
fi
systemctl daemon-reload
systemctl enable -q youtube-relay
systemctl restart youtube-relay || true
sleep 2

echo "== Node.js $(node --version), service $(systemctl is-active youtube-relay || true)"
journalctl -u youtube-relay _SYSTEMD_INVOCATION_ID="$(systemctl show -p InvocationID --value youtube-relay)" -o cat --no-pager
systemd-analyze security youtube-relay --no-pager | tail -1

# The key goes through a file descriptor, so it does not appear in the list of processes.
# shellcheck source=/dev/null
source /etc/youtube-relay.env
ask() {
  curl -s -o /dev/null -m 15 -w '%{http_code}' -H "X-Relay-Url: $1" -H 'Content-Type: application/json' \
    -d '{"context":{"client":{"clientName":"WEB","clientVersion":"2.20260708.00.00"}}}' -K - http://127.0.0.1:8787
}
echo "Without the key: $(ask 'https://www.youtube.com/youtubei/v1/visitor_id' <<<'') (401 expected)"
auth="header = \"Authorization: Bearer $RELAY_KEY\""
echo "Another site: $(ask 'https://example.com/' <<<"$auth") (403 expected)"
echo "YouTube: $(ask 'https://www.youtube.com/youtubei/v1/visitor_id' <<<"$auth") (200 expected)"
