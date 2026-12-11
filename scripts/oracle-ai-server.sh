#!/usr/bin/env bash
# Daymark AI server — run ONCE on a fresh Oracle Cloud "Always Free" Ubuntu VM (Ampere A1 / ARM).
#
# What it sets up:
#   • Ollama, listening on 127.0.0.1 only (never directly reachable from the internet)
#   • Caddy in front of it with automatic HTTPS (Let's Encrypt) on https://<your-ip>.nip.io
#   • Every request must carry "Authorization: Bearer <token>"; only the read/chat endpoints
#     Daymark uses are allowed (pull/delete/create/push are blocked even with the token)
#   • Models: llama3.2:3b (Daymark's default) and llama3.2:1b (faster on CPU)
#
# Usage (from your Mac):
#   ssh ubuntu@<VM_PUBLIC_IP> "DAYMARK_AI_TOKEN='<token>' bash -s" < scripts/oracle-ai-server.sh
#
# Before running: in the Oracle console, add ingress rules for TCP 80 and 443 (source 0.0.0.0/0)
# to the VM subnet's security list. Port 80 is only used for the HTTPS certificate challenge.
set -euo pipefail

TOKEN="${DAYMARK_AI_TOKEN:-}"
if [[ ! "$TOKEN" =~ ^[A-Za-z0-9]{32,}$ ]]; then
  echo "Set DAYMARK_AI_TOKEN to a random alphanumeric string of at least 32 characters." >&2
  exit 1
fi
MODELS="${MODELS:-llama3.2:3b llama3.2:1b}"

echo "==> Detecting public IP"
IP="$(curl -fsS https://api.ipify.org)"
HOST="${HOST:-$(echo "$IP" | tr . -).nip.io}"
echo "    $IP → https://$HOST"

echo "==> System packages"
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y curl gnupg debian-keyring debian-archive-keyring apt-transport-https netfilter-persistent iptables-persistent

echo "==> Opening ports 80/443 in the VM firewall (Oracle images block them by default)"
for port in 80 443; do
  sudo iptables -C INPUT -p tcp -m state --state NEW --dport "$port" -j ACCEPT 2>/dev/null ||
    sudo iptables -I INPUT -p tcp -m state --state NEW --dport "$port" -j ACCEPT
done
sudo netfilter-persistent save

echo "==> Installing Ollama"
if ! command -v ollama >/dev/null; then curl -fsSL https://ollama.com/install.sh | sh; fi
sudo mkdir -p /etc/systemd/system/ollama.service.d
sudo tee /etc/systemd/system/ollama.service.d/daymark.conf >/dev/null <<'EOF'
[Service]
# Loopback only; Caddy is the only way in.
Environment="OLLAMA_HOST=127.0.0.1:11434"
# Keep the model in RAM so answers don't wait for a reload.
Environment="OLLAMA_KEEP_ALIVE=24h"
Environment="OLLAMA_NUM_PARALLEL=1"
Environment="OLLAMA_MAX_LOADED_MODELS=1"
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now ollama
sudo systemctl restart ollama
for i in $(seq 1 30); do curl -fsS http://127.0.0.1:11434/api/version >/dev/null && break; sleep 2; done

echo "==> Downloading models (a few GB, takes a few minutes): $MODELS"
for m in $MODELS; do ollama pull "$m"; done

echo "==> Installing Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y caddy
fi

echo "==> Configuring Caddy (HTTPS + token)"
sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
$HOST {
	@daymark {
		header Authorization "Bearer $TOKEN"
		method GET POST
		path /api/chat /api/tags /api/ps /api/version /api/show
	}
	handle @daymark {
		reverse_proxy 127.0.0.1:11434 {
			# Ollama only accepts local Host headers.
			header_up Host 127.0.0.1:11434
			# Stream tokens as they are generated.
			flush_interval -1
			transport http {
				read_timeout 10m
			}
		}
	}
	handle {
		respond "Unauthorized" 401
	}
	log {
		output discard
	}
}
EOF
sudo chown root:caddy /etc/caddy/Caddyfile
sudo chmod 640 /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl enable caddy
sudo systemctl restart caddy

echo "==> Checking HTTPS (the certificate can take up to a minute)"
ok=""
for i in $(seq 1 30); do
  if curl -fsS -H "Authorization: Bearer $TOKEN" "https://$HOST/api/version" >/dev/null 2>&1; then ok=1; break; fi
  sleep 4
done
if [ -n "$ok" ]; then
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://$HOST/api/tags")"
  echo
  echo "✅ Daymark AI server is ready: https://$HOST"
  echo "   Without the token the server answers HTTP $code (expected 401)."
  echo "   Tell Claude this address, or set OLLAMA_BASE_URL=https://$HOST in Vercel."
else
  echo
  echo "⚠️  HTTPS isn't answering yet. Check that ports 80 and 443 are open in the Oracle security list,"
  echo "   then run: sudo journalctl -u caddy --no-pager | tail -30"
  exit 1
fi
