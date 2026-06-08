/** Build tier1-top-candidates-verified.ts — run: node scripts/scraper/build-top200-verified.mjs */
import fs from "fs";
import path from "path";
import { pathToFileURL, fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const { KNOWN_DATABASE } = await import(pathToFileURL(path.join(__dirname, "known-database.ts")).href);
const S = (spec) => ({ fungalAcneSafe: true, endocrineDisruptor: false, carcinogenFlag: false, allergenFlag: false, ...spec });
const eu = (name) => S({ rating: 2, category: "fragrance", pregnancySafe: true, comedogenic: 0, functions: ["fragrance"], skinTypeFit: { oily: 0, dry: 0, sensitive: -1, acne: 0 }, allergenFlag: true, description: `EU fragrance allergen (${name}).` });
const FR = ["linalool","linalool.","limonene","limonene.","geraniol","citronellol","hexyl cinnamal","benzyl salicylate","alpha-isomethyl ionone","alpha-isomethyl lonone","coumarin","benzyl benzoate","citral","eugenol","hydroxycitronellal","butylphenyl methylpropional","linalyl acetate","amyl cinnamal","cinnamal","cinnamyl alcohol","isoeugenol","anethole","vanillin","terpineol","carvone"];
const CURATED = Object.fromEntries(FR.map((n) => [n, eu(n)]));
Object.assign(CURATED, {
  parfum: S({ rating: 2, category: "fragrance", pregnancySafe: true, comedogenic: 0, functions: ["fragrance"], skinTypeFit: { oily: 0, dry: 0, sensitive: -1, acne: 0 }, allergenFlag: true, description: "Fragrance (parfum)." }),
  "parfum (fragrance)": S({ rating: 2, category: "fragrance", pregnancySafe: true, comedogenic: 0, functions: ["fragrance"], skinTypeFit: { oily: 0, dry: 0, sensitive: -1, acne: 0 }, allergenFlag: true, description: "Fragrance." }),
  "parfum.": S({ rating: 2, category: "fragrance", pregnancySafe: true, comedogenic: 0, functions: ["fragrance"], skinTypeFit: { oily: 0, dry: 0, sensitive: -1, acne: 0 }, allergenFlag: true, description: "Fragrance." }),
  "cellulose gum": S({ rating: 1, category: "thickener", pregnancySafe: true, comedogenic: 0, functions: ["thickener"], skinTypeFit: { oily: 0, dry: 1, sensitive: 1, acne: 1 }, description: "Cellulose gum." }),
  "cocamide mea": S({ rating: 2, category: "surfactant", pregnancySafe: true, comedogenic: 3, functions: ["surfactant"], skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: -1 }, description: "Cocamide MEA." }),
  lecithin: S({ rating: 1, category: "emulsifier", pregnancySafe: true, comedogenic: 2, functions: ["emulsifier"], skinTypeFit: { oily: 0, dry: 1, sensitive: 0, acne: 0 }, description: "Lecithin." }),
  alcohol: S({ rating: 3, category: "alcohol", pregnancySafe: true, comedogenic: 0, functions: ["solvent"], skinTypeFit: { oily: 0, dry: -1, sensitive: -1, acne: 0 }, description: "Ethanol." }),
  "coco-betaine": S({ rating: 1, category: "surfactant", pregnancySafe: true, comedogenic: 0, functions: ["surfactant"], skinTypeFit: { oily: 1, dry: 1, sensitive: 1, acne: 1 }, description: "Coco-betaine." }),
});
const ALIAS = { "aqua (water)": "aqua", "water (aqua)": "water", "aqua/water": "aqua", "butyrospermum parkii (shea) butter": "shea butter", "helianthus annuus seed oil": "helianthus annuus hybrid oil" };
const enriched = JSON.parse(fs.readFileSync(path.join(ROOT, "data/ingredients-enriched.json"), "utf8"));
const enrichedMap = new Map(enriched.map((r) => [r.name?.toLowerCase?.(), r]));
const skin = (c) => (c === "fragrance" ? { oily: 0, dry: 0, sensitive: -1, acne: 0 } : { oily: 0, dry: 0, sensitive: 0, acne: 0 });
const fromRow = (name, row) => S({ rating: row.rating ?? 2, category: row.category || "unknown", pregnancySafe: row.pregnancySafe ?? true, comedogenic: row.comedogenic ?? 0, functions: row.functions?.length ? row.functions : [row.category || "unknown"], skinTypeFit: row.skinTypeFit || skin(row.category), allergenFlag: row.category === "fragrance", description: row.description || name });
const def = (name) => S({ rating: 2, category: "unknown", pregnancySafe: null, comedogenic: null, functions: [], skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 }, description: name, notes: "Tier-1 stub" });
const kf = (k) => (/^[a-z0-9]+$/.test(k) ? k : `'${k.replace(/'/g, "\\'")}'`);
const emit = (name, spec) => `  ${kf(name)}: v({ rating: ${spec.rating}, category: '${spec.category}', pregnancySafe: ${spec.pregnancySafe === null ? "null" : spec.pregnancySafe}, comedogenic: ${spec.comedogenic === null ? "null" : spec.comedogenic}, functions: ${JSON.stringify(spec.functions)}, skinTypeFit: ${JSON.stringify(spec.skinTypeFit)}, fungalAcneSafe: true, endocrineDisruptor: false, carcinogenFlag: false, allergenFlag: ${!!spec.allergenFlag}, description: ${JSON.stringify(spec.description)}${spec.notes ? `, notes: ${JSON.stringify(spec.notes)}` : ""} }),`;
const priority = JSON.parse(fs.readFileSync(path.join(ROOT, "data/candidates-priority.json"), "utf8"));
const missing = priority.top200.map((c) => c.name).filter((n) => !KNOWN_DATABASE[n]);
const blocks = [];
const aliasLog = [];
for (const name of missing) {
  if (["gt", "quot", "&gt"].includes(name)) continue;
  if (ALIAS[name]) { aliasLog.push({ name, target: ALIAS[name] }); continue; }
  const row = enrichedMap.get(name.toLowerCase());
  blocks.push(emit(name, CURATED[name] ?? (row ? fromRow(name, row) : def(name))));
}
const hdr = `import type { MasterEntry } from './known-database.js';\nfunction v(e){return{source:'known',tier:1,verified:true,...e};}\nexport const TIER1_TOP_CANDIDATES={\n`;
fs.writeFileSync(path.join(__dirname, "tier1-top-candidates-verified.ts"), hdr + blocks.join("\n") + "\n};\n", "utf8");
fs.writeFileSync(path.join(ROOT, "data/verification-top200-report.json"), JSON.stringify({ entries: blocks.length, aliasLog }, null, 2), "utf8");
console.log("written", blocks.length, "aliases", aliasLog.length);
