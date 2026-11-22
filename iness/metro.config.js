// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Strip noisy console logs in production builds to maximize JS thread throughput
if (process.env.NODE_ENV === 'production') {
  config.transformer = {
    ...config.transformer,
    minifierConfig: {
      ...config.transformer?.minifierConfig,
      compress: {
        ...config.transformer?.minifierConfig?.compress,
        drop_console: false, // Keep errors/warns for crash diagnostics
        pure_funcs: ['console.log', 'console.info', 'console.debug'],
      },
    },
  };
}

module.exports = config;
