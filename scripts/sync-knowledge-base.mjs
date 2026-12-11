import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";

const data = JSON.parse(await readFile("data/gold/patient_01.json", "utf8"));
const root = path.resolve("data/synthetic/patient_01");
const texts = {},
  hashes = {};
for (const document of data.registry) {
  const file = path.resolve(root, document.file);
  if (path.dirname(file) !== root)
    throw new Error(
      "Source files must be inside the synthetic patient folder.",
    );
  texts[document.doc_id] = execFileSync("pdftotext", ["-layout", file, "-"], {
    encoding: "utf8",
  }).trim();
  hashes[document.doc_id] = createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
}
await mkdir("src/data", { recursive: true });
await writeFile(
  "src/data/document-texts.json",
  JSON.stringify(texts, null, 2) + "\n",
);
await writeFile(
  "src/data/document-hashes.json",
  JSON.stringify(hashes, null, 2) + "\n",
);
console.log(
  `Synced ${data.registry.length} synthetic PDFs. No model was called.`,
);
