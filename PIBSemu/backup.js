import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const backupFileDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(backupFileDir, "..");
const backupsRoot = join(root, "backups");

function git(args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function stamp(date) {
  return (
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    "-" +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds())
  );
}

function tagExists(tag) {
  try {
    git(["rev-parse", "--verify", "--quiet", "refs/tags/" + tag]);
    return true;
  } catch {
    return false;
  }
}

function uniqueTag(base) {
  let tag = base;
  let n = 2;
  while (tagExists(tag)) {
    tag = base + "-" + n;
    n += 1;
  }
  return tag;
}

function hasStagedChanges() {
  try {
    git(["diff", "--cached", "--quiet"]);
    return false;
  } catch {
    return true;
  }
}

export function createBackup(message) {
  const status = git(["status", "--porcelain"]);
  const text = message && message.trim() ? message.trim() : "PIBS update " + stamp(new Date());
  let committed = false;
  if (status) {
    git(["add", "-A"]);
    if (hasStagedChanges()) {
      git(["commit", "-m", text]);
      committed = true;
    }
  }
  const commit = git(["rev-parse", "--short", "HEAD"]);
  const tag = uniqueTag("backup-" + stamp(new Date()));
  git(["tag", "-a", tag, "-m", text]);
  mkdirSync(backupsRoot, { recursive: true });
  const archivePath = join(backupsRoot, tag + ".tar.gz");
  git(["archive", "--format=tar.gz", "-o", archivePath, tag]);
  console.log("Backup created: " + tag);
  console.log("Commit:         " + commit + (committed ? " (new commit)" : " (existing HEAD, nothing to commit)"));
  console.log("Snapshot:       backups/" + tag + ".tar.gz (local only, ignored by git)");
  console.log("Rollback plan:  node PIBSemu/emu.js backup rollback " + tag);
  return tag;
}

export function listBackups() {
  const raw = git(["tag", "--list", "backup-*", "--sort=-creatordate"]);
  if (!raw) {
    console.log("No backups yet.");
    return [];
  }
  const tags = raw.split("\n").filter(Boolean);
  for (const tag of tags) {
    const commit = git(["rev-parse", "--short", tag + "^{commit}"]);
    const date = git(["log", "-1", "--format=%cs", tag]);
    const subject = git(["log", "-1", "--format=%s", tag]);
    console.log(tag.padEnd(26) + "  " + commit + "  " + date + "  " + subject);
  }
  console.log("");
  console.log(tags.length + " backup(s). Rollback: node PIBSemu/emu.js backup rollback <tag> confirm");
  return tags;
}

export function rollbackBackup(tag, confirmed) {
  if (!tag) {
    console.log("Usage: node PIBSemu/emu.js backup rollback <tag> [confirm]");
    return false;
  }
  if (!tagExists(tag)) {
    console.log("Backup tag not found: " + tag);
    listBackups();
    return false;
  }
  const current = git(["rev-parse", "--short", "HEAD"]);
  const target = git(["rev-parse", "--short", tag + "^{commit}"]);
  if (current === target) {
    console.log("Already at " + tag + " (" + target + ").");
    return true;
  }
  if (!confirmed) {
    console.log("Rollback plan:");
    console.log("  Current commit: " + current);
    console.log("  Target:         " + tag + " (" + target + ")");
    console.log("  A safety tag pre-rollback-<stamp> will be created for the current state.");
    console.log("  Then the branch will be reset to the target.");
    console.log("");
    console.log("Run this to confirm:");
    console.log("  node PIBSemu/emu.js backup rollback " + tag + " confirm");
    return false;
  }
  const safety = uniqueTag("pre-rollback-" + stamp(new Date()));
  git(["tag", "-a", safety, "-m", "Before rollback to " + tag]);
  git(["reset", "--hard", tag]);
  console.log("Rolled back to " + tag + " (" + target + ").");
  console.log("Safety tag for the previous state: " + safety);
  console.log("Push the rollback with:");
  console.log("  git push origin <branch> " + safety + " --force-with-lease");
  return true;
}

export function printBackupHelp() {
  console.log("Backup commands:");
  console.log("  node PIBSemu/backup.js create \"message\"");
  console.log("  node PIBSemu/backup.js list");
  console.log("  node PIBSemu/backup.js rollback <tag> confirm");
  console.log("  node PIBSemu/emu.js backup create \"message\"");
  console.log("  node PIBSemu/emu.js backup list");
  console.log("  node PIBSemu/emu.js backup rollback <tag> confirm");
}

const entryPath = process.argv[1] || "";
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  const args = process.argv.slice(2);
  const command = (args[0] || "list").toLowerCase();
  if (command === "create") {
    createBackup(args.slice(1).join(" ") || null);
  } else if (command === "rollback") {
    rollbackBackup(args[1], args[2] === "confirm");
  } else if (command === "list") {
    listBackups();
  } else if (command === "help" || command === "--help" || command === "-h") {
    printBackupHelp();
  } else {
    console.log("Unknown backup command: " + command);
    printBackupHelp();
    process.exit(1);
  }
}
