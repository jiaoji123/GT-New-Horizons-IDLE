import { open, readFile, type FileHandle } from "node:fs/promises";
import { datasetRoot } from "../runtime-paths";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";

const unzip = promisify(gunzip);

/**
 * The pack built by tools/pack-icons.cjs: one index plus a few volume files. An entry is
 * [volume, byte offset, byte length] and each icon's bytes are stored unchanged.
 */
interface IconIndex {
  version: number;
  dataset: string;
  volumes: string[];
  entries: Record<string, [number, number, number]>;
}

const INDEX_VERSION = 1;
const MAX_ICON_BYTES = 8 * 1024 * 1024;

/** Set to "off" to serve the individual files again without moving the pack. */
const DISABLED = process.env.FZGTNH_ICON_PACK === "off";

export const ICON_PACK_DIR = process.env.FZGTNH_ICON_PACK_DIR
  ? resolve(process.env.FZGTNH_ICON_PACK_DIR)
  : join(datasetRoot, "icons");

export interface IconPack {
  /** Reads one icon by its file name; undefined means "not packed", so the caller falls back to the file. */
  read(name: string): Promise<Buffer | undefined>;
}

/**
 * Reads icons straight out of the pack, so a distribution ships a handful of files instead of one per icon and no
 * unpack step is needed. A missing index, an unknown name or a damaged volume all fall back to the original files.
 */
export function createIconPack(packDir: string, dataset: string): IconPack {
  let indexPromise: Promise<IconIndex | undefined> | undefined;
  const volumeHandles: Array<Promise<FileHandle> | undefined> = [];

  const loadIndex = async (): Promise<IconIndex | undefined> => {
    if (DISABLED) return undefined;
    try {
      const raw = await unzip(await readFile(join(packDir, "icon-index.json.gz")));
      const index = JSON.parse(raw.toString("utf8")) as IconIndex;
      if (index.version !== INDEX_VERSION) {
        console.warn(`[icons] ignoring pack: unsupported index version ${index.version}`);
        return undefined;
      }
      if (index.dataset !== dataset) {
        console.warn(`[icons] ignoring pack built for ${index.dataset}, expected ${dataset}`);
        return undefined;
      }
      console.log(
        `[icons] pack loaded: ${Object.keys(index.entries).length} icons in ${index.volumes.length} volume(s)`,
      );
      return index;
    } catch {
      // No pack at all is the normal case for a fresh clone; the individual files stay the source of truth.
      return undefined;
    }
  };

  const getIndex = () => {
    indexPromise ??= loadIndex();
    return indexPromise;
  };

  const getVolume = (index: IconIndex, volume: number) => {
    volumeHandles[volume] ??= open(join(packDir, index.volumes[volume]), "r");
    return volumeHandles[volume] as Promise<FileHandle>;
  };

  return {
    async read(name) {
      if (!name) return undefined;
      const index = await getIndex();
      if (!index) return undefined;
      const entry = index.entries[name];
      if (!entry) return undefined;
      const [volume, offset, length] = entry;
      if (!Number.isInteger(volume) || volume < 0 || volume >= index.volumes.length) return undefined;
      if (!Number.isInteger(offset) || offset < 0) return undefined;
      if (!Number.isInteger(length) || length <= 0 || length > MAX_ICON_BYTES) return undefined;
      try {
        const handle = await getVolume(index, volume);
        const buffer = Buffer.allocUnsafe(length);
        const { bytesRead } = await handle.read(buffer, 0, length, offset);
        return bytesRead === length ? buffer : undefined;
      } catch {
        return undefined;
      }
    },
  };
}
