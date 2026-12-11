const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [...(config.watchFolders ?? []), monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];

// Force a single copy of TanStack Query. With package "exports", `import` (app)
// and `require` (@sitesync/shared dist) resolve to different files, creating two
// React contexts and the "No QueryClient set" error.
const singleCopy = {
  "@tanstack/react-query": path.resolve(monorepoRoot, "node_modules/@tanstack/react-query/build/legacy/index.js"),
  "@tanstack/query-core": path.resolve(monorepoRoot, "node_modules/@tanstack/query-core/build/legacy/index.js"),
};
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (singleCopy[moduleName]) {
    return { type: "sourceFile", filePath: singleCopy[moduleName] };
  }
  return defaultResolve
    ? defaultResolve(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
