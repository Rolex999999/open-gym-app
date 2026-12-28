// Expo Router installs these, but the app does not use them. Leaving them out keeps the
// app smaller and avoids file paths over Windows' 260-character limit.
// Before importing one of them, remove it from this list, or the app will crash.
const unused = [
  'react-native-gesture-handler',
  'react-native-reanimated',
  'react-native-worklets',
];

module.exports = {
  dependencies: Object.fromEntries(unused.map((name) => [name, { platforms: { android: null } }])),
};
