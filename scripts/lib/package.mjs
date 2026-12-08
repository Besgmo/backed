// The files that go on chain: each realm's sources without tests, with its
// gnomod.toml and imports rewritten to the paths it is published under.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REALMS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'contracts', 'r');

/** Publication order: the perk realm imports the main one. */
export const PACKAGES = ['backed', 'tidetoken', 'backstage'];

export const paths = (deployer) => Object.fromEntries(PACKAGES.map((n) => [n, `gno.land/r/${deployer}/${n}`]));

/** Writes one package into `dir` (emptied first) and describes its files. */
export function writePackage(name, deployer, dir) {
  const pkgPaths = paths(deployer);
  const rewrite = (text) => PACKAGES.reduce((t, n) => t.replaceAll(`gno.land/r/backed/${n}`, pkgPaths[n]), text);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const files = readdirSync(join(REALMS, name)).filter((f) => f === 'gnomod.toml' || (f.endsWith('.gno') && !f.endsWith('_test.gno')));
  return files.sort().map((file) => {
    const text = rewrite(readFileSync(join(REALMS, name, file), 'utf8'));
    writeFileSync(join(dir, file), text);
    return { file, bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') };
  });
}
