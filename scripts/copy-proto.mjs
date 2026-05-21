import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const destDir = join(root, "dist", "youtube");

mkdirSync(destDir, { recursive: true });
copyFileSync(join(root, "src", "youtube", "stream_list.proto"), join(destDir, "stream_list.proto"));
