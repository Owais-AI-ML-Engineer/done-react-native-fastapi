const { withGradleProperties } = require('expo/config-plugins');

// Expo raises CMake's limit for the length of file names, but Windows stops at 260 characters.
// With a lower limit CMake shortens long names by itself.
module.exports = (config) =>
  withGradleProperties(config, (gradle) => {
    const key = 'expo.android.cmakeObjectPathMax';
    gradle.modResults = gradle.modResults.filter((item) => item.key !== key);
    gradle.modResults.push({ type: 'property', key, value: '240' });
    return gradle;
  });
