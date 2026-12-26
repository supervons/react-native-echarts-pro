const { buildSync } = require("esbuild");

// Compile the same JSX and embedded scripts Metro sees. Only native UI hosts
// are mocked, so the chart component, bridge and SVG renderer all run for real.
module.exports = function load(platform = "android") {
  const { outputFiles } = buildSync({
    stdin: {
      contents: `
        export { default as Chart } from "./index";
        export { default as html } from "./src/components/Utils/HtmlWeb";
        export { default as renderChart, getMapMessage } from "./src/components/Echarts/renderChart";
        export { createPreviewCache } from "./src/components/Echarts/preview";
        export { stringIfy } from "./src/util/toString";
      `,
      resolveDir: process.cwd(),
    },
    platform: "node",
    bundle: true,
    packages: "external",
    loader: { ".js": "jsx" },
    write: false,
  });
  const mocks = {
    "react-native": {
      View: "View",
      TouchableOpacity: "TouchableOpacity",
      Image: "Image",
      StyleSheet: { create: (s) => s, absoluteFill: { position: "absolute" } },
      Platform: { OS: platform },
      Dimensions: { get: () => ({ scale: 1 }) },
    },
    "react-native-webview": "WebView",
    "react-native-svg": { SvgXml: "SvgXml" },
  };
  const entry = {};
  new Function("module", "require", outputFiles[0].text)(
    entry,
    (name) => mocks[name] || require(name)
  );
  return entry.exports;
};
