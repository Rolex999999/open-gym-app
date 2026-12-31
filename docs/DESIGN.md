# How Photo Gym is made

An Expo and React Native app in TypeScript, for Android 8 and newer. There is no server.

## Rules behind the choices

- **Your data is yours.** It is stored on the phone, and each thing that leaves it is something you started.
- **Nothing is a dead end.** Without a key, internet or step access, the rest keeps working, and the app says what is missing.
- **Unknown is not zero.** A missing sugar value or a day without steps is shown as unknown.
- **AI estimates, people decide.** You see and can change every number before it is saved.
- **Careful with health.** There is a lowest calorie target. Under-18s and people who may need a professional get no calorie targets or goal weight.

## Where things are

| Folder in `src` | What it holds |
|---|---|
| `app` | One small file per page, for Expo Router |
| `screens`, `components`, `theme` | What people see |
| `nutrition`, `recommendations`, `weight` | Targets, tips and goals, as plain functions |
| `diary`, `foods`, `scan` | Meals, food data, barcodes and photos |
| `workouts`, `steps` | Exercises, sets, calories burned and Health Connect |
| `ai`, `chat` | One adapter per AI company behind the same small interface |
| `backup`, `storage` | The SQLite database, its migrations and backup files |
| `i18n` | Texts and languages |

## Good to know

- **Targets** use the Mifflin-St Jeor formula for energy at rest, times an activity factor, then adjusted for the goal.
- **Steps** come only from Health Connect. Daily totals are saved, because Health Connect may forget older days.
- **AI answers** must fit a fixed form, and are checked like any other outside data.
- **The key** is in Android's encrypted storage through `expo-secure-store`. The database and backups never have it.
- **Backups** are JSON files. When restoring, every row is checked, and wrong ones are left out and counted.
- **The basic food list** is made from USDA data by `scripts/build-basic-foods.mjs`.
