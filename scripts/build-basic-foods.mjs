// Makes src/foods/basicFoods.json from USDA's survey foods (FNDDS), which are in the public domain.
// 1. Download and unzip FoodData_Central_survey_food_json_2024-10-31.zip
//    from https://fdc.nal.usda.gov/download-datasets/
// 2. node scripts/build-basic-foods.mjs path/to/surveyDownload.json
import { readFileSync, writeFileSync } from 'node:fs';

// In the order of NUTRIENTS in src/foods/food.ts.
const NUTRIENT_IDS = [1008, 1003, 1005, 2000, 1004];
// Paneer: its sugar figure looks wrong.
const LEFT_OUT = new Set([2705740]);
// Portions nobody measures by, and portions that name no size.
const UNUSABLE_PORTION = /not specified|(surface|cubic) inch/;

const round = (n) => Math.round(n * 100) / 100;

const { SurveyFoods } = JSON.parse(readFileSync(process.argv[2], 'utf8'));

const foods = SurveyFoods.filter((food) => !LEFT_OUT.has(food.fdcId))
  .map((food) => {
    const amounts = new Map(food.foodNutrients.map((n) => [n.nutrient.id, n.amount]));
    const portions = [...food.foodPortions]
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
      .filter((p) => p.gramWeight > 0 && !UNUSABLE_PORTION.test(p.portionDescription))
      .flatMap((p) => [p.portionDescription, round(p.gramWeight)]);
    const nutrients = NUTRIENT_IDS.map((id) => (amounts.has(id) ? round(amounts.get(id)) : null));
    return [food.description, nutrients, portions];
  })
  .filter(([, [calories]]) => calories !== null)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

const file = new URL('../src/foods/basicFoods.json', import.meta.url);
writeFileSync(file, `[\n${foods.map((food) => JSON.stringify(food)).join(',\n')}\n]\n`);
console.log(`${foods.length} foods`);
