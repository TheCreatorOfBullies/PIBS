#!/usr/bin/env node
import { readdirSync, existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import { createBackup, listBackups, rollbackBackup } from "./backup.js";

const emuDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(emuDir, "..");
const registryPath = join(emuDir, "registry.json");

const SOURCES = [
  { dir: join(root, "Projects"), rel: "Projects", type: "project" },
  { dir: join(root, "PIBSengine", "games"), rel: "PIBSengine/games", type: "engine-game" }
];

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".txt": "text/plain"
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function scan() {
  const found = [];
  for (const source of SOURCES) {
    if (!existsSync(source.dir)) continue;
    for (const entry of readdirSync(source.dir)) {
      if (entry.startsWith(".")) continue;
      const full = join(source.dir, entry);
      if (!statSync(full).isDirectory()) continue;
      const manifest = readJson(join(full, "project.json")) || {};
      found.push({
        name: manifest.name || entry,
        folder: entry,
        type: source.type,
        path: source.rel + "/" + entry,
        entry: manifest.entry || "index.html",
        status: manifest.status || "active",
        description: manifest.description || ""
      });
    }
  }
  return found;
}

function loadRegistry() {
  const reg = readJson(registryPath);
  if (reg && Array.isArray(reg.projects)) return reg;
  return { projects: [] };
}

function saveRegistry(reg) {
  reg.projects.sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync(registryPath, JSON.stringify(reg, null, 2) + "\n", "utf8");
}

function sync() {
  const reg = loadRegistry();
  const scanned = scan();
  const byPath = new Map(reg.projects.map((p) => [p.path, p]));
  const seen = new Set();
  for (const item of scanned) {
    seen.add(item.path);
    const existing = byPath.get(item.path);
    if (existing) {
      existing.name = item.name;
      existing.folder = item.folder;
      existing.type = item.type;
      existing.entry = item.entry;
      existing.description = item.description;
      if (!existing.status) existing.status = item.status;
    } else {
      reg.projects.push({
        name: item.name,
        folder: item.folder,
        type: item.type,
        path: item.path,
        entry: item.entry,
        status: item.status,
        description: item.description,
        created: today(),
        lastRun: null
      });
    }
  }
  reg.projects = reg.projects.filter((p) => seen.has(p.path));
  saveRegistry(reg);
  return reg;
}

function findProject(reg, name) {
  const lower = name.toLowerCase();
  return reg.projects.find((p) => p.name.toLowerCase() === lower || p.folder.toLowerCase() === lower) || null;
}

function printList(reg) {
  if (reg.projects.length === 0) {
    console.log("No projects found.");
    return;
  }
  const nameW = Math.max(4, ...reg.projects.map((p) => p.name.length));
  const typeW = Math.max(4, ...reg.projects.map((p) => p.type.length));
  console.log("NAME".padEnd(nameW) + "  " + "TYPE".padEnd(typeW) + "  STATUS      LAST RUN");
  console.log("-".repeat(nameW + typeW + 26));
  for (const p of reg.projects) {
    console.log(
      p.name.padEnd(nameW) + "  " +
      p.type.padEnd(typeW) + "  " +
      (p.status || "-").padEnd(11) + "  " +
      (p.lastRun || "-")
    );
  }
  console.log("");
  console.log(reg.projects.length + " project(s) tracked.");
}

function printStatus(reg, name) {
  const project = findProject(reg, name);
  if (!project) {
    console.log("Project not found: " + name);
    return;
  }
  console.log("Name:        " + project.name);
  console.log("Type:        " + project.type);
  console.log("Path:        " + project.path);
  console.log("Entry:       " + project.entry);
  console.log("Status:      " + (project.status || "-"));
  console.log("Description: " + (project.description || "-"));
  console.log("Created:     " + (project.created || "-"));
  console.log("Last run:    " + (project.lastRun || "-"));
}

function addProject(name, type) {
  const kind = type === "game" ? "engine-game" : "project";
  const source = SOURCES.find((s) => s.type === kind);
  const dir = join(source.dir, name);
  if (existsSync(dir)) {
    console.log("Folder already exists: " + dir);
    return;
  }
  mkdirSync(dir, { recursive: true });
  const manifest = {
    name: name,
    type: kind,
    status: "active",
    entry: "index.html",
    description: ""
  };
  writeFileSync(join(dir, "project.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  const vercel = {
    framework: null,
    buildCommand: null,
    outputDirectory: ".",
    cleanUrls: true
  };
  writeFileSync(join(dir, "vercel.json"), JSON.stringify(vercel, null, 2) + "\n", "utf8");
  sync();
  console.log("Created " + kind + ": " + name);
  console.log("Path: " + source.rel + "/" + name);
}

function serve(project, port) {
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split("?")[0]);
    if (urlPath === "/") {
      urlPath = "/" + project.path + "/" + project.entry;
    }
    const filePath = resolve(root, "." + urlPath);
    if (filePath !== root && !filePath.startsWith(root + sep)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    let target = filePath;
    if (existsSync(target) && statSync(target).isDirectory()) {
      target = join(target, "index.html");
    }
    if (!existsSync(target) || !statSync(target).isFile()) {
      res.writeHead(404);
      res.end("Not found: " + urlPath);
      return;
    }
    const type = MIME[extname(target).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(readFileSync(target));
  });
  server.listen(port, "0.0.0.0", () => {
    console.log("Serving " + project.name);
    console.log("Open: localhost:" + port + "/" + project.path + "/" + project.entry);
    console.log("Press Ctrl+C to stop.");
  });
}

function runProject(name, port) {
  const reg = sync();
  const project = findProject(reg, name);
  if (!project) {
    console.log("Project not found: " + name);
    printList(reg);
    return;
  }
  project.lastRun = today();
  saveRegistry(reg);
  serve(project, port || 8080);
}

function printHelp() {
  console.log("PIBSemu - project secretary");
  console.log("");
  console.log("node emu.js                        overview");
  console.log("node emu.js list                   list projects, sorted by name");
  console.log("node emu.js add <name> [project|game]");
  console.log("node emu.js run <name> [port]      serve a project locally");
  console.log("node emu.js status <name>          project details");
  console.log("node emu.js sort                   re-sort registry");
  console.log("node emu.js backup list            list backup tags");
  console.log("node emu.js backup create \"msg\"    commit + backup tag + snapshot");
  console.log("node emu.js backup rollback <tag>  rollback plan (add confirm to run)");
}

const args = process.argv.slice(2);
const command = (args[0] || "overview").toLowerCase();

if (command === "help" || command === "--help" || command === "-h") {
  printHelp();
} else if (command === "list") {
  printList(sync());
} else if (command === "add") {
  if (!args[1]) {
    printHelp();
    process.exit(1);
  }
  addProject(args[1], args[2]);
} else if (command === "run") {
  if (!args[1]) {
    printHelp();
    process.exit(1);
  }
  runProject(args[1], parseInt(args[2], 10) || 8080);
} else if (command === "status") {
  if (!args[1]) {
    printHelp();
    process.exit(1);
  }
  printStatus(sync(), args[1]);
} else if (command === "backup") {
  const sub = (args[1] || "list").toLowerCase();
  if (sub === "create") {
    createBackup(args.slice(2).join(" ") || null);
  } else if (sub === "rollback") {
    rollbackBackup(args[2], args[3] === "confirm");
  } else if (sub === "list") {
    listBackups();
  } else {
    console.log("Usage: node emu.js backup [create \"message\"|list|rollback <tag> confirm]");
  }
} else if (command === "sort") {
  const reg = sync();
  console.log("Registry sorted. " + reg.projects.length + " project(s) tracked.");
} else if (command === "overview") {
  console.log("PIBSemu");
  console.log("");
  printList(sync());
} else {
  console.log("Unknown command: " + command);
  printHelp();
  process.exit(1);
}
