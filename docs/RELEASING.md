# Making a release

For the maintainer. The signing key and its password never go to GitHub, and nobody else needs them.

## Once: make the signing key

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore "$HOME\gymapp-release.jks" -alias gymapp -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Photo Gym"
```

Choose a long password when it asks. Keep a copy of the file **and** the password in two safe places, such as a password manager and a USB stick. **Without them, nobody can ever update the app.** With them, anyone can.

## Every release

1. In `app.json`, raise `version`, and raise `versionCode` by one. Add the changes to `CHANGELOG.md`. Merge to `main`.
2. Set `JAVA_HOME` (JDK 17) and `ANDROID_HOME`, then build. This also runs all checks.

   ```powershell
   .\scripts\build-release.ps1
   ```

3. Sign. Android's tool asks for the password.

   ```powershell
   .\scripts\sign-release.ps1 -Key "$HOME\gymapp-release.jks"
   ```

4. Install the signed file over the previous version on a phone, and check that the data is still there.
5. On GitHub, make a release with the tag `v` and the version, such as `v1.0.0`. Add `PhotoGym.apk` and `PhotoGym.apk.sha256` from `dist`. Keep those names, because the download button in the README needs them.
6. Download the file again, compare its checksum, and install it once.
