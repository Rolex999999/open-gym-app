const { withFinalizedMod } = require('expo/config-plugins');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const NAME = 'android.permission.WRITE_EXTERNAL_STORAGE';

/** Only Android 8 and 9 need this, for taking a food photo. Newer phones never see it. */
function limitStorage(manifest) {
  const line = new RegExp(`(<uses-permission[^>]*"${NAME.replaceAll('.', '\\.')}"[^>]*maxSdkVersion=")\\d+(")`);
  if (!line.test(manifest)) throw new Error(`withOldPhoneStorage: ${NAME} was not found`);
  return manifest.replace(line, (_, before, after) => `${before}28${after}`);
}

module.exports = (config) =>
  withFinalizedMod(config, [
    'android',
    (c) => {
      const file = join(c.modRequest.platformProjectRoot, 'app/src/main/AndroidManifest.xml');
      writeFileSync(file, limitStorage(readFileSync(file, 'utf8')));
      return c;
    },
  ]);
module.exports.limitStorage = limitStorage;
