const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// expo-sqlite ships its web worker as WebAssembly. Metro does not include
// .wasm in the default asset list, so web exports need this explicit entry.
config.resolver.assetExts.push('wasm');

module.exports = config;
