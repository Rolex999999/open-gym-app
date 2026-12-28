const { withGradleProperties } = require('expo/config-plugins');

const key = 'expo.android.cmakeObjectPathMax';

/** Lets CMake shorten long file names, so builds stay under Windows' 260-character path limit. */
module.exports = (config) =>
  withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((item) => item.type !== 'property' || item.key !== key);
    c.modResults.push({ type: 'property', key, value: '240' });
    return c;
  });
