# Photo Gym

*Photo Gym was called GymApp until version 1.0.*

A free, open-source Android app for steps, food, weight and workouts. Point the camera at your plate, homemade food too, and AI estimates the calories, carbs, protein, sugars and fats.

**No account. No ads. No server.** Your data stays on your phone. The AI parts use your own key.

<p>
  <img src="docs/images/today.png" width="220" alt="Today: calories, protein, carbs, fat and steps">
  <img src="docs/images/diary.png" width="220" alt="Food diary with meals">
  <img src="docs/images/workout.png" width="220" alt="A finished workout with the trained muscles lit up">
  <img src="docs/images/dark.png" width="220" alt="Progress in dark mode">
</p>

*The pictures show made-up data.*

## Download

### [⬇ Download Photo Gym (APK)](https://github.com/Rolex999999/open-gym-app/releases/latest/download/PhotoGym.apk)

1. On your Android phone, tap the link above. The app file downloads right away.
2. Open the file. If Android asks, allow your browser to install apps.
3. Open Photo Gym and answer a few questions.

It needs Android 8 or newer and is about 56 MB. There is no iPhone version. The [install guide](docs/INSTALL.md) explains every message you may see. Older versions and what changed are on the [releases page](https://github.com/Rolex999999/open-gym-app/releases/latest).

## See how it works

What the app does, and how to set up your AI key:

![Photo Gym in 82 seconds: the Today page, scanning a meal, workouts, and setting up an AI key in 5 steps](docs/video/PhotoGym-intro.gif)

No sound here. [Download the video with music](https://github.com/Rolex999999/open-gym-app/raw/main/docs/video/PhotoGym-intro.mp4), or read the [key guide](docs/AI-KEYS.md).

## Scan your food

Take a photo of your meal, and AI lists each food with its estimated weight, calories, protein, carbs, sugars and fat. Correct anything that looks wrong, then save it to your diary.

<p>
  <img src="docs/images/scan.png" width="220" alt="Scan food: a photo of dal, rice, roti and a potato and pea curry, with the Find the food button">
  <img src="docs/images/scan-result.png" width="220" alt="Check your scan: 150 g of dal with 190 kcal, protein, carbs, sugars and fat">
  <img src="docs/images/scan-total.png" width="220" alt="The whole meal: about 753 kcal, with the choice of meal and the Save meal button">
</p>

*These are real app screens, but the plate is a computer-made picture and the numbers are an example, not a real AI result. Scanning needs your own AI key.*

## What it does

| Works without a key | Needs your own AI key |
|---|---|
| Daily targets for calories, protein, carbs and fat | Food photos |
| Food diary, with everyday foods that work offline | Chat about food and fitness |
| Barcode scanner and packaged food search | |
| Steps from Health Connect | |
| Workouts with 236 exercises, routines, records and a rest timer | |
| Weight, goal weight, streaks and averages | |
| Tips that follow your diet and allergies | |
| Backup to a file, and restore on a new phone | |

It comes in 30 languages, 15 of them from India, and knows many foods by their local names.

You can use a key from OpenAI, Claude, Gemini or OpenRouter. The [key guide](docs/AI-KEYS.md) shows where to get one and how to limit what it can cost.

## Please know

- **Numbers from photos are estimates.** How accurate they are has not been measured yet. Oil, sugar and portion size are hard to see in a picture. You can correct everything before saving.
- **Calories burned are estimates too.**
- **This is not medical advice.** The app sets no calorie targets for under-18s, during pregnancy, or for people with certain health conditions. Ask a doctor or dietitian.
- **The translations were made and checked by AI.** No native speaker has checked them yet. Better words are very welcome.

## Privacy

Food photos and chat go only to the AI company you choose. Barcodes and packaged food searches go to Open Food Facts. The rest stays on your phone. Read the [privacy page](PRIVACY.md).

## Questions, problems and ideas

Open an [issue](https://github.com/Rolex999999/open-gym-app/issues). **Never post your AI key**, and check screenshots for personal details. For security problems, follow [SECURITY.md](SECURITY.md).

Want to help with a language, a food or the code? See [CONTRIBUTING.md](CONTRIBUTING.md). How the app is made is in [docs/DESIGN.md](docs/DESIGN.md).

## License

The code is under the [MIT license](LICENSE). Other parts have their own terms, which the app lists under **More → Credits and privacy → Licenses**:

- Basic food data: U.S. Department of Agriculture, Agricultural Research Service. [FoodData Central](https://fdc.nal.usda.gov) (public domain).
- Packaged food data: © [Open Food Facts](https://world.openfoodfacts.org) contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). A few sample answers are stored with the tests.
- Fonts: Fraunces, Plus Jakarta Sans and JetBrains Mono, under the SIL Open Font License.
- Barcode reading: Google ML Kit, under [Google's terms](https://developers.google.com/ml-kit/terms). This part is free, but not open source.

Photo Gym is not connected to or approved by any company named here.
