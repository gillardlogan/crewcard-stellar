#!/usr/bin/env bash
set -euo pipefail

# Scan all git-tracked files for Stellar secret keys (S[A-Z2-7]{55}),
# private key PEM blocks, or common API token patterns.
REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

FAIL=0

# 1. Stellar Ed25519 secret seeds (56 chars starting with S, base32 A-Z2-7)
if git grep -nE '\bS[A-Z2-7]{55}\b' -- ':!scripts/secret-scan.sh' ; then
  echo "ERROR: Potential Stellar secret seed found in tracked files!" >&2
  FAIL=1
fi

# 2. Private key PEM headers
if git grep -nE 'BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY' -- ':!scripts/secret-scan.sh' ; then
  echo "ERROR: Private key PEM block found in tracked files!" >&2
  FAIL=1
fi

# 3. Common API keys / tokens
if git grep -nE '(ghp_[A-Za-z0-9]{36}|sk-[A-Za-z0-9]{32,}|AKIA[0-9A-Z]{16})' -- ':!scripts/secret-scan.sh' ; then
  echo "ERROR: Potential API token found in tracked files!" >&2
  FAIL=1
fi

if [ "$FAIL" -ne 0 ]; then
  exit 1
fi

echo "secret-scan: OK (0 secrets found in tracked files)"
