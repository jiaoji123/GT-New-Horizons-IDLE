const fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const root = process.argv[2];
if (!root) throw new Error("Pass the shared dataset directory");
const read = (file) => JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
const lookup = read(path.join(root, "recipe-lookup-index.json.gz"));
const names = require("../src/localization/generated/resources.json");
const output = [];
for (let i = 0; i < lookup.recipeIds.length; i++) {
  if (!lookup.recipeIds[i].includes(":gt-recipe-dieselgeneratorfuel:")) continue;
  const shard = lookup.shards.find((s) => s.start <= i && s.end > i);
  const filename = path.join(root, "recipes-shards", path.basename(shard.path));
  const recipe = read(filename).recipes[i - shard.start];
  const input = recipe.inputs[0],
    returned = recipe.outputs[0],
    value = recipe.specialValue ?? recipe.metadata?.specialValue;
  if (
    recipe.inputs.length !== 1 ||
    recipe.outputs.length !== 1 ||
    input.kind !== "item" ||
    input.amount !== 1 ||
    returned.kind !== "item" ||
    returned.amount !== 1 ||
    !(value > 0)
  )
    throw new Error("Unsupported fuel export");
  // MTEBasicGenerator's filled-item path: specialValue * 10 * efficiency. LV combustion efficiency is 95.
  output.push({
    inputId: input.id,
    inputName: input.displayName,
    inputLabel: names["item:" + input.id] || input.displayName,
    outputId: returned.id,
    outputName: returned.displayName,
    eu: value * 10 * 95,
    recipeId: recipe.id,
    specialValue: value,
  });
}
if (!output.length) throw new Error("No combustion fuels exported");
fs.writeFileSync(
  path.join(__dirname, "../src/factory/energy/generator-fuels.json"),
  JSON.stringify(output, null, 2) + "\n",
);
console.log(`Generated ${output.length} filled-item fuels`);
