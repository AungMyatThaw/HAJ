import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

// Optional: node check-orphans.mjs <deletedCompanyId>
const deletedId = process.argv[2] ? Number(process.argv[2]) : null;

// Only needed if auto-detection fails. Example: "server/src/models/data"
const MANUAL_DATA_DIR = "";

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

// ---------- Find the data folder (the one that contains companies.json) ----------
const SKIP = new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"]);

async function findCompaniesJson(dir, depth, found) {
  if (depth > 8) return;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  if (entries.some((e) => e.isFile() && e.name === "companies.json")) found.push(dir);
  for (const e of entries) {
    if (e.isDirectory() && !SKIP.has(e.name)) {
      await findCompaniesJson(path.join(dir, e.name), depth + 1, found);
    }
  }
}

let DATA_DIR = null;
if (MANUAL_DATA_DIR) {
  if (await exists(path.join(MANUAL_DATA_DIR, "companies.json"))) {
    DATA_DIR = path.resolve(MANUAL_DATA_DIR);
  } else {
    console.log(`STOP: MANUAL_DATA_DIR "${MANUAL_DATA_DIR}" has no companies.json in it.`);
    process.exit(1);
  }
} else {
  const found = [];
  await findCompaniesJson(".", 0, found);
  if (found.length === 0) {
    console.log("STOP: no companies.json found in this folder or any folder below it.");
    console.log(`Current folder: ${process.cwd()}`);
    console.log("Run this from your project folder (the one that contains your server code),");
    console.log("or set MANUAL_DATA_DIR at the top of this file.");
    process.exit(1);
  }
  if (found.length > 1) {
    console.log("STOP: found companies.json in more than one place:");
    found.forEach((f) => console.log("  ", path.resolve(f)));
    console.log("Set MANUAL_DATA_DIR at the top of this file to the right one.");
    process.exit(1);
  }
  DATA_DIR = path.resolve(found[0]);
}

const dataFiles = (await readdir(DATA_DIR)).filter((f) => f.endsWith(".json"));
console.log(`Data folder: ${DATA_DIR} (${dataFiles.length} table files)`);

// ---------- Find the folders that hold uploaded files ----------
// Stored paths look like "/uploads/..." and "/images/..."
// DATA_DIR is <serverRoot>/models/data, so serverRoot holds models/, services/, utils/
const serverRoot = path.dirname(path.dirname(DATA_DIR));
const bases = [...new Set([path.resolve("."), serverRoot, path.dirname(serverRoot)])];

const FILE_DIRS = [];
const seen = new Set();
async function addDir(dir, prefix) {
  const abs = path.resolve(dir);
  if (seen.has(abs + prefix)) return;
  if (await exists(abs)) {
    seen.add(abs + prefix);
    FILE_DIRS.push({ dir: abs, prefix });
  }
}
for (const base of bases) {
  await addDir(path.join(base, "uploads"), "/uploads");
  await addDir(path.join(base, "public", "uploads"), "/uploads");
  await addDir(path.join(base, "images"), "/images");
  await addDir(path.join(base, "public", "images"), "/images");
}
console.log("File folders checked:", FILE_DIRS.length ? "" : "none found");
FILE_DIRS.forEach((f) => console.log("  ", f.prefix, "->", f.dir));
console.log("");

// ---------- Helpers ----------
let problems = 0;
const missingTables = [];

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf-8"));
  } catch {
    return null;
  }
}

async function table(name) {
  const data = await readJson(path.join(DATA_DIR, `${name}.json`));
  if (!Array.isArray(data)) {
    missingTables.push(name);
    return [];
  }
  return data;
}

async function walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  let out = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    out = out.concat(e.isDirectory() ? await walk(full) : [full]);
  }
  return out;
}

function report(title, items, checked) {
  const note = checked === undefined ? "" : ` (${checked} rows checked)`;
  if (items.length === 0) {
    console.log(`OK    ${title}${note}`);
    return;
  }
  problems += items.length;
  console.log(`LEFT  ${title}: ${items.length}${note}`);
  items.slice(0, 10).forEach((i) => console.log("        ", i));
  if (items.length > 10) console.log(`         ...and ${items.length - 10} more`);
}

const idSet = (rows, field = "id") => new Set(rows.map((r) => Number(r[field])));
const short = (r) => JSON.stringify(r).slice(0, 120);

// ---------- 1. Rows that point to something that no longer exists ----------
const companies = idSet(await table("companies"));
const jobPosts = idSet(await table("jobposts"));
const categories = idSet(await table("skillcategories"));

for (const name of ["admins", "planList", "locations", "skillcategories", "jobposts"]) {
  const rows = await table(name);
  const bad = rows.filter((r) => r.companyId != null && !companies.has(Number(r.companyId)));
  report(`${name}: rows of a missing company`, bad.map(short), rows.length);
}

const jobLinked = [
  ["skillsets", "jobPostId"],
  ["joblocations", "jobPostId"],
  ["jobsalaries", "jobPostId"],
  ["jobproperties", "jobPostId"],
  ["jobemploymenttypes", "jobPostId"],
  ["jobStatus", "jobPostId"],
  ["applications", "jobId"],
];
for (const [name, field] of jobLinked) {
  const rows = await table(name);
  const bad = rows.filter((r) => !jobPosts.has(Number(r[field])));
  report(`${name}: rows of a missing job post`, bad.map(short), rows.length);
}

const keys = await table("skillkeys");
report(
  "skillkeys: rows of a missing category",
  keys.filter((r) => !categories.has(Number(r.skillCategoryId))).map(short),
  keys.length
);

// ---------- 2. Optional: any table still holding the deleted company id ----------
if (deletedId !== null) {
  const hits = [];
  for (const f of dataFiles) {
    const data = await readJson(path.join(DATA_DIR, f));
    if (!Array.isArray(data)) continue;
    const n = data.filter((r) => r && Number(r.companyId) === deletedId).length;
    if (n > 0) hits.push(`${f}: ${n} row(s) with companyId ${deletedId}`);
  }
  report(`any table still holding companyId ${deletedId}`, hits);
}

// ---------- 3. Files on disk that no table refers to ----------
const referenced = new Set();
function collect(value) {
  if (typeof value === "string") {
    if (value.startsWith("/")) referenced.add(value);
  } else if (Array.isArray(value)) value.forEach(collect);
  else if (value && typeof value === "object") Object.values(value).forEach(collect);
}
for (const f of dataFiles) collect(await readJson(path.join(DATA_DIR, f)));

const unreferenced = [];
let fileCount = 0;
for (const { dir, prefix } of FILE_DIRS) {
  for (const file of await walk(dir)) {
    fileCount++;
    const url = prefix + "/" + path.relative(dir, file).split(path.sep).join("/");
    if (!referenced.has(url)) unreferenced.push(file);
  }
}
report("files on disk that no table refers to", unreferenced, fileCount);

// ---------- 4. Company upload folders of missing companies ----------
const leftoverFolders = [];
for (const up of FILE_DIRS.filter((f) => f.prefix === "/uploads")) {
  try {
    const dirs = await readdir(path.join(up.dir, "companies"), { withFileTypes: true });
    for (const d of dirs) {
      if (d.isDirectory() && !companies.has(Number(d.name))) {
        const count = (await walk(path.join(up.dir, "companies", d.name))).length;
        leftoverFolders.push(
          `${path.join(up.dir, "companies", d.name)} (${count === 0 ? "empty, safe to remove" : count + " file(s)"})`
        );
      }
    }
  } catch {
    // no companies folder here
  }
}
report("upload folders of missing companies", leftoverFolders);

// ---------- Summary ----------
console.log("");
if (missingTables.length > 0) {
  console.log(`WARNING: these table files were not found, so they were NOT checked: ${missingTables.join(", ")}`);
}
if (problems === 0 && missingTables.length === 0) console.log("All clean.");
else if (problems > 0) console.log(`${problems} item(s) to review.`);