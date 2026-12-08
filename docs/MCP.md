# Gno MCP record

The brief asks for `gnomcp` (https://github.com/gnoverse/gno-mcp). It is **not connected** in the
environment this was built in, and installing it needs the owner's permission, which has not been
given. No third-party script was run.

Used instead:

- the official toolchain, `gno`, `gnoland` and `gnokey` v1.8.0, for building, testing and a local chain;
- the library sources of the same release, to check the GRC721, GRC20 and registry APIs before use;
- read-only `abci_query` calls to the public Onyx RPC, to check which packages exist there
  (`scripts/onyx.mjs status`).

When `gnomcp` is installed, worth doing with it before publishing: list its profiles, re-check the
package versions on Onyx, and run a review of the three realms.
