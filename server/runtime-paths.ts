import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const datasetVersion = "local-2.9.0-rc-2";
const local = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export const publicRoot = resolve(process.env.FZGTNH_PUBLIC_ROOT ?? local("../public/"));
export const datasetRoot = resolve(process.env.FZGTNH_DATASET_ROOT ??
  (process.env.FZGTNH_PUBLIC_ROOT ? resolve(publicRoot, "datasets/gtnh", datasetVersion) :
    local("../data/gtnh/" + datasetVersion + "/")));
