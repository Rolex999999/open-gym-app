import { existsSync } from 'node:fs';

import { FONT } from '@/theme/theme';

import appJson from '../../app.json';

const { expo } = appJson;

test('uses the agreed name and Android ID', () => {
  expect(expo.name).toBe('Photo Gym');
  expect(expo.android.package).toBe('io.github.jaideepkalekudithi.gymapp');
});

test('supports Android 8.0 and newer', () => {
  expect(expo.plugins).toContainEqual([
    'expo-build-properties',
    { android: { minSdkVersion: 26 } },
  ]);
});

test('targets Android only', () => {
  expect(expo.platforms).toEqual(['android']);
});

test('every font the theme names is built into the app', () => {
  const plugin = expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-font');
  const { fonts } = (plugin?.[1] as { android: { fonts: string[] } }).android;
  for (const name of Object.values(FONT)) {
    const path = fonts.find((f) => f.endsWith(`/${name}.ttf`));
    expect(existsSync(path ?? name)).toBe(true);
  }
});

test('the app never asks for the microphone', () => {
  expect(expo.plugins).toContainEqual(['expo-camera', { recordAudioAndroid: false }]);
  expect(expo.plugins).toContainEqual(['expo-image-picker', { microphonePermission: false }]);
  expect(expo.android.blockedPermissions).toContain('android.permission.RECORD_AUDIO');
});

test('the key library does not bring fingerprint permissions the app never uses', () => {
  expect(expo.android.blockedPermissions).toEqual(
    expect.arrayContaining([
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ]),
  );
});

test('nothing is asked for that the app does not use', () => {
  expect(expo.android.blockedPermissions).toEqual(
    expect.arrayContaining([
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
    ]),
  );
});

test('only Android 8 and 9 let the camera use the storage', () => {
  const { limitStorage } = jest.requireActual<{ limitStorage(manifest: string): string }>(
    '../../plugins/withOldPhoneStorage',
  );
  const line = (max: number) =>
    `<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="${max}"/>`;
  expect(limitStorage(line(32))).toBe(line(28));
  expect(() => limitStorage('<manifest/>')).toThrow('was not found');
  expect(expo.plugins).toContain('./plugins/withOldPhoneStorage');
});

test('the version has a number that Android can compare', () => {
  expect(expo.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(expo.android.versionCode).toBeGreaterThanOrEqual(1);
});

test('steps are the only health data the app asks for, and it only reads them', () => {
  const health = expo.android.permissions.filter((name) => name.includes('.health.'));
  expect(health).toEqual(['android.permission.health.READ_STEPS']);
  expect(expo.plugins).toContain('react-native-health-connect');
  expect(expo.plugins).toContain('./plugins/withStepAccess');
});

describe('Android step access', () => {
  const { addStepAccess } = jest.requireActual<{
    addStepAccess(contents: string): string;
  }>('../../plugins/withStepAccess');

  const mainActivity = `package io.github.jaideepkalekudithi.gymapp

import android.os.Build
import android.os.Bundle

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    SplashScreenManager.registerOnActivity(this)
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;
  const count = (text: string, part: string) => text.split(part).length - 1;

  test('is ready before the app can ask, once, also when run twice', () => {
    const once = addStepAccess(mainActivity);
    expect(addStepAccess(once)).toBe(once);
    const ready = 'HealthConnectPermissionDelegate.setPermissionDelegate(this)';
    expect(count(once, ready)).toBe(1);
    expect(once.indexOf(ready)).toBeGreaterThan(once.indexOf('super.onCreate(null)'));
  });

  test('Android’s privacy link opens the credits page, with the app closed or open', () => {
    const result = addStepAccess(mainActivity);
    expect(result).toContain('Uri.parse("gymapp://credits")');
    expect(result).toContain('"androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"');
    expect(result).toContain('"android.intent.action.VIEW_PERMISSION_USAGE"');
    // Closed: the page is chosen before the app starts.
    const chosen = result.indexOf('setIntent(privacyPageOr(intent))');
    expect(chosen).toBeGreaterThan(0);
    expect(chosen).toBeLessThan(result.indexOf('super.onCreate(null)'));
    // Open: Android hands over a new intent.
    expect(result).toContain('super.onNewIntent(privacyPageOr(intent))');
  });

  test.each([
    ['no super.onCreate(null)', mainActivity.replace('super.onCreate(null)', 'super.onCreate(x)')],
    ['its own onNewIntent', mainActivity.replace('fun getMainComponentName', 'fun onNewIntent')],
  ])('an unknown MainActivity with %s stops the build', (_, contents) => {
    expect(() => addStepAccess(contents)).toThrow('withStepAccess: MainActivity has changed');
  });
});

test('other apps cannot send files into Photo Gym', () => {
  expect(JSON.stringify(expo.plugins)).not.toContain('expo-sharing');
});

test('the AI key and the diary are never copied into an Android backup', () => {
  expect(expo.android.allowBackup).toBe(false);
  expect(expo.plugins).toContain('expo-secure-store');
});
