// Checks a game's translations against English: node forge/tools/check-i18n.mjs 01-hypercasual/<game>
// Every language must have the same keys in the same order, no empty strings, and the same {placeholders}.
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = process.argv[2];
const imp = (p) => import(pathToFileURL(path.join(root, p)).href);
const { EN } = await imp("src/data/strings.ts");
const langs = { es: "ES", pt: "PT", fr: "FR", de: "DE", it: "IT", ru: "RU", tr: "TR", id: "ID", ja: "JA" };
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const enKeys = Object.keys(EN);
let total = 0;
for (const [file, name] of Object.entries(langs)) {
  const L = (await imp(`src/data/i18n/${file}.ts`))[name];
  const keys = Object.keys(L);
  const missing = enKeys.filter((k) => !(k in L));
  const extra = keys.filter((k) => !(k in EN));
  const badPh = enKeys.filter((k) => k in L && ph(L[k]) !== ph(EN[k]));
  const order = missing.length || extra.length ? "n/a" : keys.every((k, i) => k === enKeys[i]) ? "same" : "DIFFERENT";
  const empty = keys.filter((k) => !L[k].trim());
  console.log(`${file}: keys=${keys.length}/${enKeys.length} missing=${missing.length} extra=${extra.length} placeholderMismatch=${badPh.length} empty=${empty.length} order=${order}`);
  for (const k of [...missing, ...extra, ...badPh, ...empty]) console.log("   ", k);
  total += missing.length + extra.length + badPh.length + empty.length + (order === "same" ? 0 : 1);
}
const { LANGUAGES } = await imp("src/data/i18n/index.ts");
console.log("LANGUAGES:", LANGUAGES.map((l) => l[0]).join(" "));
console.log(total ? `PROBLEMS: ${total}` : "ALL CLEAN");
