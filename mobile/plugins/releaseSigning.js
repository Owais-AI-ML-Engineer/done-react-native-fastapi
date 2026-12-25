const { withAppBuildGradle } = require('expo/config-plugins');

// The release key stays outside the project. Only an app signed with it can update the one on people's phones.
const CODE = `
def keyFolder = new File(System.getProperty("user.home"), "Done-signing-key")
def keyFile = new File(keyFolder, "key.properties")
if (keyFile.exists()) {
    def keyProperties = new Properties()
    keyFile.withInputStream { keyProperties.load(it) }
    android.signingConfigs.create("release") {
        storeFile new File(keyFolder, "done-release.p12")
        storePassword keyProperties.getProperty("password")
        keyAlias "done"
        keyPassword keyProperties.getProperty("password")
    }
    android.buildTypes.release.signingConfig android.signingConfigs.release
}
`;

module.exports = (config) =>
  withAppBuildGradle(config, (gradle) => {
    if (!gradle.modResults.contents.includes('Done-signing-key')) gradle.modResults.contents += CODE;
    return gradle;
  });
