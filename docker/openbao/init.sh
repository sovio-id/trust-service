#!/bin/sh
# Copyright 2026 AyanWorks Technology Solutions Pvt. Ltd.
# SPDX-License-Identifier: Apache-2.0
#
# LOCAL DEVELOPMENT helper only. Initializes and unseals OpenBao, enables the
# Transit engine, creates the dedicated P-256 registry signing key, and writes
# a narrowly scoped policy token to /openbao-init. A single unseal share is
# used deliberately; never use this in production.

set -eu

BAO_ADDR="${BAO_ADDR:-http://openbao:8200}"
export BAO_ADDR

INIT_DIR="${INIT_DIR:-/openbao-init}"
UNSEAL_KEY_FILE="$INIT_DIR/unseal.key"
ROOT_TOKEN_FILE="$INIT_DIR/root-token"
SERVICE_TOKEN_FILE="$INIT_DIR/trust-registry-token"
CONFIGURED_FILE="$INIT_DIR/configured"
KEY_NAME="${OPENBAO_SIGNING_KEY:-trust-registry}"

log() { echo "[openbao-init] $*"; }

wait_for_server() {
  until bao status 2>/dev/null | grep -q '^Initialized'; do
    sleep 1
  done
}

is_initialized() {
  bao status 2>/dev/null | awk '/^Initialized/ { print $2 }' | grep -q '^true$'
}

is_sealed() {
  bao status 2>/dev/null | awk '/^Sealed/ { print $2 }' | grep -q '^true$'
}

configure() {
  token="$1"

  log "Enabling transit"
  BAO_TOKEN="$token" bao secrets enable -path=transit transit 2>/dev/null || true

  log "Creating P-256 signing key '$KEY_NAME'"
  BAO_TOKEN="$token" bao write "transit/keys/$KEY_NAME" \
    type=ecdsa-p256 exportable=false \
    description="CDPI PoC trust-registry v0.2 response signing key" >/dev/null 2>&1 || true

  log "Writing trust-registry policy"
  BAO_TOKEN="$token" bao policy write trust-registry - <<EOF
path "transit/sign/$KEY_NAME" {
  capabilities = ["create", "update"]
}
path "transit/keys/$KEY_NAME" {
  capabilities = ["read"]
}
path "sys/health" {
  capabilities = ["read"]
}
EOF

  log "Creating scoped service token"
  service_token="$(BAO_TOKEN="$token" bao token create \
    -policy=trust-registry -period=24h -display-name=trust-registry -format=json \
    | sed -n 's/.*"client_token"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
  if [ -z "$service_token" ]; then
    log "Could not parse service token" >&2
    exit 1
  fi
  printf '%s' "$service_token" >"$SERVICE_TOKEN_FILE"
  chmod 644 "$SERVICE_TOKEN_FILE"

  touch "$CONFIGURED_FILE"
  log "OpenBao ready at $BAO_ADDR"
}

mkdir -p "$INIT_DIR"
chmod 755 "$INIT_DIR" 2>/dev/null || true

wait_for_server

if [ -s "$UNSEAL_KEY_FILE" ]; then
  UNSEAL_KEY="$(cat "$UNSEAL_KEY_FILE")"
  ROOT_TOKEN="$(cat "$ROOT_TOKEN_FILE")"
else
  if is_initialized; then
    log "OpenBao is initialized but no unseal key was saved." >&2
    log "Remove the openbao-data volume to start over." >&2
    exit 1
  fi

  log "Initializing OpenBao (single unseal share, dev only)"
  INIT_OUTPUT="$(bao operator init -key-shares=1 -key-threshold=1)"
  UNSEAL_KEY="$(printf '%s\n' "$INIT_OUTPUT" | awk -F': ' '/Unseal Key 1:/ { print $2 }')"
  ROOT_TOKEN="$(printf '%s\n' "$INIT_OUTPUT" | awk -F': ' '/Initial Root Token:/ { print $2 }')"

  if [ -z "$UNSEAL_KEY" ] || [ -z "$ROOT_TOKEN" ]; then
    log "Could not parse 'bao operator init' output" >&2
    exit 1
  fi

  printf '%s' "$UNSEAL_KEY" >"$UNSEAL_KEY_FILE"
  printf '%s' "$ROOT_TOKEN" >"$ROOT_TOKEN_FILE"
  chmod 600 "$UNSEAL_KEY_FILE" "$ROOT_TOKEN_FILE"
fi

if is_sealed; then
  log "Unsealing OpenBao"
  bao operator unseal "$UNSEAL_KEY" >/dev/null
fi

if [ ! -f "$CONFIGURED_FILE" ] || [ ! -s "$SERVICE_TOKEN_FILE" ]; then
  configure "$ROOT_TOKEN"
fi

# Keep the local dev instance unsealed across restarts.
while true; do
  if is_sealed; then
    log "Re-unsealing OpenBao"
    bao operator unseal "$UNSEAL_KEY" >/dev/null 2>&1 || true
  fi
  sleep 5
done
