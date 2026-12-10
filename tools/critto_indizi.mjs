#!/usr/bin/env node
/**
 * Crittogramma: porta gli indizi da data/critto_indizi.json (IN CHIARO, con le fonti, NON pubblicato:
 * e nel .gitignore) dentro config.js in forma OFFUSCATA (campo "indizi" di ogni frase), con lo
 * stesso schema delle frasi (XOR con la chiave, 4 cifre esadecimali per carattere).
 * Uso: node tools/critto_indizi.mjs        (idempotente: sostituisce gli indizi gia presenti)
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const note = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "critto_indizi.json"), "utf8"));
const ctx = { console, Date, Math };
ctx.window = ctx; ctx.globalThis = ctx; ctx.GameEngines = {};
vm.createContext(ctx);
for (const f of ["core.js", "games/crittogramma.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const cfgPath = path.join(ROOT, "config.js");
let cfg = fs.readFileSync(cfgPath, "utf8");
const key = (cfg.match(/chiave:\s*"([^"]+)"/) || [])[1];
if (!key) throw new Error("chiave non trovata in config.js");
const E = ctx.GameEngines.crittogramma;
for (const q of note.frasi) {
  if (!q.indizi || q.indizi.length < 5) throw new Error(q.id + ": servono almeno 5 indizi");
  const enc = q.indizi.map((t) => E.encodeClue(t, key));
  const re = new RegExp('(\\{ id: "' + q.id + '", cifrata: "[0-9a-f]+", dramaKey: \\d+)(?:, indizi: \\[[^\\]]*\\])? \\}');
  if (!re.test(cfg)) throw new Error("frase non trovata nel config: " + q.id);
  cfg = cfg.replace(re, (m, head) => head + ", indizi: [\n      " + enc.map((h) => '"' + h + '"').join(",\n      ") + "\n    ] }");
}
fs.writeFileSync(cfgPath, cfg);
console.log("indizi scritti:", note.frasi.map((q) => q.id + "=" + q.indizi.length).join(" "));
