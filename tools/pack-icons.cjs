#!/usr/bin/env node
/**
 * Packs the exported item icons into a few volume files plus one index, so a distribution carries thousands of images
 * in a handful of files instead of one file per icon. Each icon keeps its bytes unchanged; the index records which
 * volume holds it and at what offset, and the server reads that range.
 *
 * Usage:
 *   node tools/pack-icons.cjs                 # rebuild into ./dataset-pack
 *   node tools/pack-icons.cjs --verify        # rebuild, then verify every entry
 *   node tools/pack-icons.cjs --verify-only   # verify the existing pack against the source files
 *
 * The source directory stays untouched and read-only. Removing ./dataset-pack makes the server fall back to the
 * individual files, which is the rollback.
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const PROJECT = path.resolve(__dirname, "..");
const DEFAULT_SRC = path.resolve(
  PROJECT,
  "public/datasets/gtnh/local-2.9.0-rc-2/textures/rendered",
);
const DEFAULT_OUT = path.resolve(PROJECT, "data/gtnh/local-2.9.0-rc-2/icons");
const DATASET = "local-2.9.0-rc-2";
const INDEX_NAME = "icon-index.json.gz";
const INDEX_VERSION = 1;

function parseArgs(argv) {
  const options = {
    src: DEFAULT_SRC,
    out: DEFAULT_OUT,
    dataset: DATASET,
    volumeMb: 64,
    verify: false,
    verifyOnly: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--src") options.src = path.resolve(argv[++i]);
    else if (arg === "--out") options.out = path.resolve(argv[++i]);
    else if (arg === "--dataset") options.dataset = argv[++i];
    else if (arg === "--volume-mb") options.volumeMb = Number(argv[++i]);
    else if (arg === "--verify") options.verify = true;
    else if (arg === "--verify-only") options.verifyOnly = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!Number.isFinite(options.volumeMb) || options.volumeMb <= 0) {
    throw new Error("--volume-mb must be a positive number");
  }
  return options;
}

function listIcons(root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.(png|webp|jpg|jpeg|gif)$/i.test(entry.name)) {
        const name = path.relative(root, full).split(path.sep).join("/");
        files.push({ name, full, size: fs.statSync(full).size });
      }
    }
  };
  walk(root);
  files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return files;
}

function indexFile(out) {
  return path.join(out, INDEX_NAME);
}

function writeIndex(out, index) {
  const raw = Buffer.from(JSON.stringify(index));
  fs.writeFileSync(indexFile(out), zlib.gzipSync(raw, { level: 9 }));
  return raw.length;
}

function build(options) {
  const started = Date.now();
  if (!fs.existsSync(options.src)) {
    throw new Error(`Icon source not found: ${options.src}`);
  }
  const files = listIcons(options.src);
  if (!files.length) throw new Error(`No image files under ${options.src}`);

  fs.mkdirSync(options.out, { recursive: true });
  for (const stale of fs.readdirSync(options.out)) {
    if (/\.pak$/.test(stale) || stale === INDEX_NAME) fs.rmSync(path.join(options.out, stale));
  }

  const limit = options.volumeMb * 1024 * 1024;
  const volumes = [];
  const entries = {};
  let fd;
  let volumeName;
  let written = 0;
  let total = 0;

  const startVolume = () => {
    volumeName = `icons-${String(volumes.length).padStart(3, "0")}.pak`;
    fd = fs.openSync(path.join(options.out, volumeName), "w");
    volumes.push(volumeName);
    written = 0;
  };
  const closeVolume = () => {
    if (fd !== undefined) {
      fs.closeSync(fd);
      fd = undefined;
    }
  };

  startVolume();
  for (const file of files) {
    // A single icon larger than the volume limit still gets its own volume rather than a split entry.
    if (written > 0 && written + file.size > limit) {
      closeVolume();
      startVolume();
    }
    const data = fs.readFileSync(file.full);
    fs.writeSync(fd, data, 0, data.length, written);
    entries[file.name] = [volumes.length - 1, written, data.length];
    written += data.length;
    total += data.length;
  }
  closeVolume();

  const index = {
    version: INDEX_VERSION,
    dataset: options.dataset,
    source: "textures/rendered",
    volumeBytes: limit,
    files: files.length,
    bytes: total,
    volumes,
    entries,
  };
  const rawIndexBytes = writeIndex(options.out, index);
  const indexBytes = fs.statSync(indexFile(options.out)).size;

  return {
    files: files.length,
    volumes: volumes.length,
    bytes: total,
    rawIndexBytes,
    indexBytes,
    ms: Date.now() - started,
  };
}

function verify(options) {
  const started = Date.now();
  const file = indexFile(options.out);
  if (!fs.existsSync(file)) throw new Error(`No index at ${file}; build the pack first`);
  const index = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8"));
  if (index.version !== INDEX_VERSION) throw new Error(`Unknown index version ${index.version}`);
  if (index.dataset !== options.dataset) {
    throw new Error(`Index is for ${index.dataset}, expected ${options.dataset}`);
  }

  const handles = index.volumes.map((name, i) => {
    const full = path.join(options.out, name);
    if (!fs.existsSync(full)) throw new Error(`Missing volume ${full}`);
    return fs.openSync(full, "r");
  });
  const names = Object.keys(index.entries);
  let checked = 0;
  const problems = [];
  for (const name of names) {
    const [volume, offset, length] = index.entries[name];
    const buffer = Buffer.allocUnsafe(length);
    const read = fs.readSync(handles[volume], buffer, 0, length, offset);
    if (read !== length) {
      problems.push(`${name}: short read ${read}/${length}`);
      continue;
    }
    const source = path.join(options.src, ...name.split("/"));
    if (!fs.existsSync(source)) {
      problems.push(`${name}: source file missing`);
      continue;
    }
    if (!buffer.equals(fs.readFileSync(source))) {
      problems.push(`${name}: bytes differ from source`);
      continue;
    }
    checked += 1;
  }
  for (const handle of handles) fs.closeSync(handle);

  const sourceCount = listIcons(options.src).length;
  if (sourceCount !== names.length) {
    problems.push(`index has ${names.length} entries, source has ${sourceCount} images`);
  }
  return { checked, problems, ms: Date.now() - started };
}

function mb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.verifyOnly) {
    const result = verify(options);
    console.log(`verified ${result.checked} icons in ${(result.ms / 1000).toFixed(1)}s`);
    if (result.problems.length) {
      for (const problem of result.problems.slice(0, 20)) console.error(problem);
      console.error(`${result.problems.length} problem(s)`);
      process.exit(1);
    }
    console.log("all entries match the source files");
    return;
  }

  const built = build(options);
  console.log(
    `packed ${built.files} icons into ${built.volumes} volume(s), ${mb(built.bytes)} in ${(
      built.ms / 1000
    ).toFixed(1)}s`,
  );
  console.log(
    `index ${mb(built.indexBytes)} gzipped (${mb(built.rawIndexBytes)} raw) at ${indexFile(
      options.out,
    )}`,
  );
  if (options.verify) {
    const result = verify(options);
    console.log(`verified ${result.checked} icons in ${(result.ms / 1000).toFixed(1)}s`);
    if (result.problems.length) {
      for (const problem of result.problems.slice(0, 20)) console.error(problem);
      console.error(`${result.problems.length} problem(s)`);
      process.exit(1);
    }
    console.log("all entries match the source files");
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
