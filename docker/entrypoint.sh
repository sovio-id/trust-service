#!/bin/sh
# Copyright 2026 AyanWorks Technology Solutions Pvt. Ltd.
# SPDX-License-Identifier: Apache-2.0
#
# Wait for OpenBao to be available and for its Transit policy token to be
# published before starting the registry. Without OpenBao env vars the service
# falls back to the ephemeral local dev signer (see README).

set -eu

if [ -n "${OPENBAO_TOKEN_FILE:-}" ] && [ -z "${OPENBAO_TOKEN:-}" ]; then
  echo "[entrypoint] waiting for OpenBao token at $OPENBAO_TOKEN_FILE"
  i=0
  until [ -s "$OPENBAO_TOKEN_FILE" ]; do
    i=$((i + 1))
    if [ "$i" -gt 180 ]; then
      echo "[entrypoint] timed out waiting for $OPENBAO_TOKEN_FILE" >&2
      exit 1
    fi
    sleep 1
  done
  OPENBAO_TOKEN="$(cat "$OPENBAO_TOKEN_FILE")"
  export OPENBAO_TOKEN
fi

if [ -n "${OPENBAO_ADDR:-}" ]; then
  echo "[entrypoint] waiting for OpenBao at $OPENBAO_ADDR"
  i=0
  until bun -e "fetch(process.env.OPENBAO_ADDR + '/v1/sys/health').then((r) => process.exit(r.ok || r.status === 429 ? 0 : 1)).catch(() => process.exit(1))"; do
    i=$((i + 1))
    if [ "$i" -gt 180 ]; then
      echo "[entrypoint] timed out waiting for OpenBao" >&2
      exit 1
    fi
    sleep 1
  done
fi

exec "$@"
