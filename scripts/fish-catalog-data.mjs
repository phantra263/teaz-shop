import { readFile } from "node:fs/promises";
import ts from "typescript";

const compile = source => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString("base64");
const varieties = compile(await readFile(new URL("../src/lib/aquariumVarieties.ts", import.meta.url), "utf8"));
const index = await readFile(new URL("../src/lib/fishSpecies.ts", import.meta.url), "utf8");
const { fishSpecies } = await import(compile(index.replace('"./aquariumVarieties"', JSON.stringify(varieties))));
process.stdout.write(JSON.stringify(fishSpecies));
