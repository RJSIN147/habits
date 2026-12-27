const { withAppBuildGradle } = require('expo/config-plugins');

const CONFIG = `
    // Added by plugins/with-release-signing.js
    def signingFile = System.getenv('HABITS_SIGNING')
    if (signingFile) {
        def signing = new Properties()
        file(signingFile).withInputStream { signing.load(it) }
        signingConfigs {
            release {
                storeFile file(signing['storeFile'])
                storePassword signing['storePassword']
                keyAlias signing['keyAlias']
                keyPassword signing['keyPassword']
            }
        }
        buildTypes.release.signingConfig = signingConfigs.release
    }
`;

/** Signs release builds with the key described by the file in HABITS_SIGNING. Without it, they use the debug key. */
module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    const source = mod.modResults.contents;
    if (source.includes('HABITS_SIGNING')) return mod;
    const anchor = /\n {4}packagingOptions \{/;
    if (!anchor.test(source)) throw new Error('with-release-signing: app/build.gradle has changed, so signing was not added.');
    mod.modResults.contents = source.replace(anchor, (match) => CONFIG + match.slice(1));
    return mod;
  });
