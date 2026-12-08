#!/usr/bin/env bash
# Runs the realm tests with Gno v1.8.0, the version the Onyx testnet runs.
#
#   scripts/test.sh [gno test args]        e.g. scripts/test.sh -v -run Drop
#
# A gno binary on PATH and GNOROOT (a checkout of gnolang/gno v1.8.0) are
# enough. BACKED_WORK may point at a folder holding gnotest/bin and
# gnotest/gnoroot; it is used by default when it exists in the home folder.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="${BACKED_WORK:-$HOME/backed-work}"

if [ -x "$work/gnotest/bin/gno.exe" ] || [ -x "$work/gnotest/bin/gno" ]; then
  export GNOROOT="$work/gnotest/gnoroot" GNOHOME="$work/gnotest/gnohome"
  PATH="$work/gnotest/bin:$PATH"
fi
: "${GNOROOT:?set GNOROOT to a gnolang/gno v1.8.0 checkout}"

run="$work/run/contracts"
rm -rf "$run" && mkdir -p "$run" && cp -r "$root/contracts/." "$run/"
# Dependencies from the Gno examples, placed inside the workspace.
for dep in p/nt/avl p/nt/cford32 p/nt/seqid p/nt/ufmt p/nt/grc20 p/nt/grc721 p/nt/fqname \
  p/nt/testutils p/nt/uassert p/nt/markdown p/onbloc/diff p/moul/md r/nt/grc20reg; do
  mkdir -p "$run/_deps/$dep"
  cp -r "$GNOROOT/examples/gno.land/$dep/." "$run/_deps/$dep/"
done
find "$run/_deps" -type d -name filetests -prune -exec rm -rf {} +

for realm in backed backstage; do
  (cd "$run/r/$realm" && gno test . "$@")
done
