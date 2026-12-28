# Helping with GymApp

Thank you! You do not need to be a programmer.

## Better translations

Each language is one file in [`src/i18n/translations`](src/i18n/translations), with the English text on the left and the translation on the right. The translations were made by AI, so native speakers can help a lot.

- Change only the text on the right. Keep names in curly brackets, such as `{weight}`.
- Use everyday words, and keep buttons short.
- Not used to GitHub? Open an issue with the wrong text and a better one.

## Problems and ideas

Open an [issue](https://github.com/JaideepKalekudithi/open-gym-app/issues). Never post your AI key, and check screenshots for personal details. Please ask before starting on something big.

## Code

You need Node 24, JDK 17 and Android Studio. On Windows, use a short folder without spaces, such as `C:\dev\gymapp`, because long paths can break Android builds.

```sh
npm install
npm run lint
npm run typecheck
npm test
npm run android
```

`npm run android` needs a phone with USB debugging on, or an emulator. The app does not run in Expo Go.

- Write a test for every change in behavior. Tests never use the internet or a real key.
- Put every text people see in `t('...')`, and add it to every language file. The tests tell you what is missing.
- New permissions, network requests and libraries need a good reason. Discuss them in an issue first.
- After adding or updating a library, build a release and run `node scripts/build-licenses.mjs`.
- Do not add names, pictures or texts from other apps.

Your contribution is shared under the [MIT license](LICENSE).
