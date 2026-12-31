# Installing Photo Gym

Photo Gym is not in an app store. You download one file from GitHub and open it. That takes a few minutes.

You need an Android phone with **Android 8 or newer**. To check, open **Settings → About phone**.

## Install

1. On your phone, tap **[Download Photo Gym](https://github.com/Rolex999999/open-gym-app/releases/latest/download/PhotoGym.apk)**.
2. If your browser warns about this kind of file, tap **Download anyway**.
3. Open the file from the download message, or from **Files → Downloads**.
4. Android may say that your phone can't install unknown apps from this source. Tap **Settings**, turn on **Allow from this source**, and go back.
5. Tap **Install**, then **Open**.

Only download Photo Gym from this GitHub page. A file from anywhere else may have been changed.

### Messages you may see

| Message | What it means | What to do |
|---|---|---|
| "This type of file can harm your device" | Browsers say this about every app file. | Download it if you are on this GitHub page. |
| "For your security, your phone is not allowed to install unknown apps from this source" | Android asks once for each browser. | Tap **Settings**, allow it, and go back. You can turn it off again afterwards. |
| Play Protect wants to scan the app, or doesn't know it | Photo Gym is not in the Play Store, so Google may not know it. | Let it scan. If it still finds nothing wrong, you can install. |
| Auto Blocker stops the install (Samsung) | Samsung blocks apps from outside its stores. | Turn off **Settings → Security and privacy → Auto Blocker**, install, and turn it on again. |
| "App not installed as package conflicts with an existing package" | A Photo Gym from another source is already installed. | See [Moving from another copy](#moving-from-another-copy). |

Words and places differ a little between phones.

## First start

Choose your language and answer the questions. You can change every answer later under **More → Your profile**.

- **Steps** need Health Connect. Android 14 and newer already have it. On older phones, the app shows you how to get it, and you need another app that counts steps.
- **Food photos and chat** need your own AI key. See the [key guide](AI-KEYS.md). Everything else works without one.

## Update

Photo Gym never looks for updates by itself. Tap **More → Check for updates** to open this GitHub page, then download and open the new file. Android installs it over the old one, and your data stays.

It is still wise to make a backup first: **More → Backup and data**.

## Moving from another copy

Android only updates an app when both files were signed with the same key. If you built Photo Gym yourself or got it elsewhere:

1. In the old app, open **More → Backup and data** and tap **Save on this phone**. Choose the folder **Documents**, tap **Use this folder** and allow it. Or tap **Send backup** to put it somewhere else, such as Google Drive.
2. **Check that the file is really there:** open your phone's **Files** app and look for a name that starts with `photo-gym-backup`, or `gymapp-backup` in versions before 1.1. Uninstalling deletes everything in the app.
3. Uninstall the old app.
4. Install the new one. At the start, tap **Restore a backup** and pick your file.
5. Enter your AI key again. A backup never contains it.

## Uninstall

Hold the Photo Gym icon and tap **Uninstall**. This deletes your diary and everything else in the app, but not the backups you saved elsewhere. Also delete your key on the AI company's website.

## Check the file (optional)

Each version on the [releases page](https://github.com/Rolex999999/open-gym-app/releases/latest) comes with a `.sha256` file. It holds a long number that changes if even one bit of the app does. On Windows:

```powershell
Get-FileHash .\PhotoGym.apk -Algorithm SHA256
```

On a Mac, use `shasum -a 256`, and on Linux `sha256sum`. The number should match the one in the `.sha256` file.

## What may change

Google is introducing [developer verification](https://developer.android.com/developer-verification) for Android apps, country by country, and plans to extend it to the whole world. After that, installing an app from a developer who has not registered with Google may need extra steps. This page will be updated when that affects Photo Gym.
