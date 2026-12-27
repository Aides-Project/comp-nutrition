# Nutrition for Aides

[简体中文](README.zh-Hans.md)

## Overview

Keep a private food diary in an Aides Area. Weigh a recipe once, preview your share and compare seven days of recorded meals with the previous seven. Manual entries work without a USDA connection.

## Features

- **Foods and recipes** stores label values, serving weights and optional USDA references. A recipe uses up to 16 distinct saved foods. Review it again to use revised ingredients.
- **Meals** shows a seven-day table and searchable history. Change a selected entry, repeat it on a different day or undo an incorrect entry by deleting it. Repeats and corrections use the original snapshot, even if a food changes or is removed.
- **Today’s nutrition** shows only today’s recorded totals and opens Meals. In Edit widgets, preview the small, medium and large sizes with sample totals. The preview never reads your diary or contacts USDA. Medium is the default. Once added, anyone viewing the dashboard can see your recorded totals.
- **Compare weekly nutrition** reports recorded energy, protein, fat and carbohydrate. A question mark means unknown. A week with unlogged days has no comparison delta.

## Getting started

1. In an isolated Aides workspace, enable Nutrition in the intended Area. Create a food diary dataset or explicitly select your existing one. Bind Meals and Foods and recipes to the same diary.
2. Add a food with a short unique code. Enter a known weight in grams and the nutrients for exactly that weight. Enter protein, fat and carbohydrate in grams or add the suffix mg for milligrams. Use kcal where available. Only when absent, kJ is converted by dividing by 4.184. Keep unknown inputs blank.
3. For a recipe, enter one food code and gram weight per line, weigh the finished batch and enter its number of servings. Leave nutrients and USDA fields blank. Review the ingredient sources and weights, then save.
4. In Meals, select the food or recipe, specify the meal and amount, check your share and confirm once. Enter a date as YYYY-MM-DD or leave it blank for today in the displayed time zone. Search history by name or day. Append `#2` for the second page of 24 results.

### USDA FoodData Central

Use the [USDA API guide](https://fdc.nal.usda.gov/api-guide/) to request your own data.gov key. In Area settings connect USDA with the key and allow foods.read. No OAuth callback or resource selection is needed. Only explicit native lookups send a search term and page or one FDC ID from the workspace host. The key travels separately in the [X-Api-Key header](https://api.data.gov/docs/developer-manual/). Do not include meal information. Without a key, use the diary manually. Disconnect to stop lookups and contact data.gov about replacing a compromised key. The default limit is 1,000 requests per IP per hour. Wait for the displayed interval after a rate limit.

Search for a food and compare brand, cut and preparation. Copy one FDC ID into the detail field. For a 100 g record only, manually enter its name, FDC ID, data type, date, 100 g reference weight, kcal and grams of protein, fat and carbohydrate in a custom food. Leave missing fields blank. Weigh the actual portion separately. [Volume-based branded foods](https://fdc.nal.usda.gov/GBFPD_Documentation/) need a verified weight conversion. Credit goes to USDA Agricultural Research Service, FoodData Central (CC0).

## Examples

A synthetic food with code `grain` supplies 200 kcal per 100 g. Make a two-serving recipe with `grain 150` and a finished weight of 150 g. The batch has 300 kcal. To log half the batch for lunch, choose Whole batch, enter 0.5 and set people to 1. Verify 75 g and 150 kcal. Sharing the entire batch between two gives the same result. Half of one serving gives 37.5 g and 75 kcal.

Ask “What changed in my logged meals this week?” Check the dates, days logged and nutrient coverage. A private response can include four recent entries from the comparison window. More examples need another approval and the same diary revision.

## Requirements

This development build requires Aides 0.8.6 or newer with widgetPresentation 1, presentation 4, service 1, ecosystemServices 2 and private local diary controls on the host and client. The workspace host runs the calculations. The diary has no subscription requirement. USDA is optional and subject to its API limits. Recipe assembly checks up to 500 pantry codes. Each report checks up to 500 entries across its date range. Above the limit it stops to avoid displaying incomplete totals. These are estimates from recorded values.

## Permissions

Allow read and manage access only to the selected diary. Enable display for native pages. For Chat also allow Local model in the diary data purposes, explicitly select that connector with local MLX and approve a single private read. Diary content cannot be used for cloud models, indexing, vectors, background automation or forwarding. The separate USDA page can only display explicit lookups. A manually transcribed snapshot is an independent user record.

Review the host receipt and reload the selected entry before treating a write as complete. On a conflict, reload and preview again. If a response is lost, compare the current diary before any new save. Disable grants or remove the component to stop access. The dataset is retained. Export a copy before upgrading and keep the previous installation if an upgrade fails. The initial v1 dataset requires no migration.

## Development

Use Node.js 24.12 or later. Set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in the [pinned tools checkout](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020). The pin applies to the released package. For this development build use the CLI and SDK from the same checkout supporting `connectors/` and Widget presentation 1. Verify that `inspect` lists ecosystemServices v2 and widgetPresentation v1 under hostRequirements.

~~~sh
for step in inspect validate locales test
do
  node "$AIDES_COMPONENT_CLI" "$step" component || exit 1
done
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/nutrition-1.0.0.zip dist/nutrition-1.0.0.zip.sha256
node "$(dirname "$AIDES_COMPONENT_CLI")/isolated.mts" dist/nutrition-1.0.0.zip test/fixtures/isolated.json
~~~

For native script comparison set AIDES_COMPONENT_RUNNER to an isolated AidesComponentRunner executable before the tests. The final command requires AIDES_DEBUG_SERVER pointing to a compatible debug server. Check both languages and normal, empty, denied and error states using offline previews.

## Contributing

Use [the contribution guide](CONTRIBUTING.md). Include synthetic tests, translated labels and the permission impact of each change. Keep credentials and diaries out of the repository.

## License

[MIT](LICENSE). FoodData Central data are available under [CC0](https://fdc.nal.usda.gov/api-guide/).
