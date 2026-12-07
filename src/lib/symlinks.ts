import { existsSync, lstatSync, mkdirSync, readlinkSync, rmSync, symlinkSync, renameSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

export function ensureDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

export function isSymlink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    // expected: path may simply not exist; callers treat that as "not a symlink"
    return false;
  }
}

export function getSymlinkTarget(path: string): string | null {
  try {
    return readlinkSync(path);
  } catch {
    // expected: non-symlink or missing path; callers handle null
    return null;
  }
}

/**
 * Resolves the raw readlink value against the symlink's directory, so a
 * relative link like `../../pkg/foo.md` lands at the right absolute path
 * regardless of process CWD. Returns null if `path` is not a symlink.
 */
export function resolveSymlinkTarget(path: string): string | null {
  const target = getSymlinkTarget(path);
  if (target === null) return null;
  return isAbsolute(target) ? target : resolve(dirname(path), target);
}

/**
 * True when `path` is a symlink whose target does not exist. A regular
 * file or missing path returns false — this is strictly about dangling
 * symlinks, not "anything broken". Fixes a regression from 1.2.0 where
 * callers used `existsSync(readlinkSync(path))`, which resolves relative
 * link values against CWD instead of the symlink directory.
 */
export function isSymlinkBroken(path: string): boolean {
  if (!isSymlink(path)) return false;
  const resolved = resolveSymlinkTarget(path);
  if (!resolved) return true;
  return !existsSync(resolved);
}

/**
 * Builds the link path stored in the symlink. On POSIX we use a path
 * relative to the symlink location so installs survive node_modules
 * relocations (BUG-002). On Windows, absolute paths are required for
 * junctions and more reliable for file symlinks.
 */
function buildLinkPath(source: string, target: string): string {
  if (process.platform === 'win32') {
    return resolve(source);
  }
  return relative(dirname(target), resolve(source));
}

export interface LinkResult {
  status: 'created' | 'updated' | 'skipped' | 'backup';
}

/**
 * Backups from earlier installs (or a user file that happens to be named
 * `X.bak`) must never be overwritten — that would destroy the only copy
 * of the user's original file. Falls back to `.bak.1`, `.bak.2`, …
 */
export function nextFreeBackupPath(target: string): string {
  const base = target + '.bak';
  if (!existsSync(base)) return base;
  let n = 1;
  while (existsSync(`${base}.${n}`)) n++;
  return `${base}.${n}`;
}

export function createSymlink(source: string, target: string): LinkResult {
  ensureDir(dirname(target));
  const linkPath = buildLinkPath(source, target);

  if (isSymlink(target)) {
    const currentTarget = getSymlinkTarget(target);
    // Resolve both to absolute paths to handle relative symlinks
    const resolvedCurrent = currentTarget
      ? isAbsolute(currentTarget)
        ? currentTarget
        : resolve(dirname(target), currentTarget)
      : null;
    const resolvedSource = resolve(source);
    if (resolvedCurrent === resolvedSource) {
      // Already points to the right place, but may still be absolute
      // (legacy from v1.1 and earlier). Rewrite as relative for portability.
      if (process.platform !== 'win32' && currentTarget && isAbsolute(currentTarget)) {
        rmSync(target);
        symlinkSync(linkPath, target);
        return { status: 'updated' };
      }
      return { status: 'skipped' };
    }
    rmSync(target);
    symlinkSync(linkPath, target);
    return { status: 'updated' };
  }

  if (existsSync(target)) {
    renameSync(target, nextFreeBackupPath(target));
    symlinkSync(linkPath, target);
    return { status: 'backup' };
  }

  symlinkSync(linkPath, target);
  return { status: 'created' };
}

/**
 * Returns the source type of an installed symlink. Distinguishes items
 * that ship with the claudiao package from items linked out of an
 * external user-managed repo, and from files the user created manually
 * (no symlink at all).
 */
export type InstallSource = 'core' | 'external' | 'local';

export function getInstallSource(linkPath: string, packageRoot: string): InstallSource {
  if (!isSymlink(linkPath)) return 'local';
  const target = getSymlinkTarget(linkPath);
  if (!target) return 'local';
  const absoluteTarget = isAbsolute(target) ? target : resolve(dirname(linkPath), target);
  const resolvedRoot = resolve(packageRoot);
  return absoluteTarget.startsWith(resolvedRoot) ? 'core' : 'external';
}

export function removeSymlink(path: string): boolean {
  if (isSymlink(path)) {
    rmSync(path);
    // Restore backup if exists
    if (existsSync(path + '.bak')) {
      renameSync(path + '.bak', path);
    }
    return true;
  }
  return false;
}
