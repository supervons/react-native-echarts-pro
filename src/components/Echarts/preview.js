import getMapData from "./map/getMapData";
import { themes } from "./theme";

// Keys follow React's immutable prop semantics. Keep only small identifiers in
// the LRU so a snapshot cannot keep its source data or callbacks alive.
const ids = new WeakMap();
let nextId = 0;

function identity(value) {
  if (!value || (typeof value !== "object" && typeof value !== "function")) {
    return value;
  }
  if (!ids.has(value)) ids.set(value, ++nextId);
  return [ids.get(value)];
}

export function previewKey(props) {
  const image = props.renderMode === "image";
  return JSON.stringify(
    [
      props.option,
      props.width || 400,
      props.height || 400,
      props.themeName,
      props.backgroundColor,
      props.customMapData,
      image && props.formatterVariable,
      image && props.enableParseStringFunction,
      image && props.fontFamilies,
      image && props.extension,
      image && props.webViewSettings,
    ].map(identity)
  );
}

// Each of the SVG and PNG caches has its own budget in UTF-16 code units.
const MAX_ENTRIES = 32;
const MAX_CHARS = 2 * 1024 * 1024;
const MAX_ENTRY_CHARS = 512 * 1024;

export function createPreviewCache() {
  const entries = new Map();
  let chars = 0;

  function remove(key) {
    if (!entries.has(key)) return;
    chars -= key.length + entries.get(key).length;
    entries.delete(key);
  }

  return {
    get(props) {
      const key = previewKey(props);
      const value = entries.get(key);
      if (value !== undefined) {
        entries.delete(key);
        entries.set(key, value);
      }
      return value;
    },
    set(props, value) {
      const key = previewKey(props);
      remove(key);
      if (typeof value !== "string" || key.length + value.length > MAX_ENTRY_CHARS) {
        return;
      }
      entries.set(key, value);
      chars += key.length + value.length;
      while (entries.size > MAX_ENTRIES || chars > MAX_CHARS) {
        remove(entries.keys().next().value);
      }
    },
  };
}

function renderSvg({ option, customMapData, themeName, width, height, backgroundColor }) {
  // Only initialize the native-side ECharts module for a cold SVG preview.
  const echarts = require("echarts");
  const map = getMapData(option, customMapData);
  // Keep ECharts' parsed regions when successive previews use the same map.
  if (map && echarts.getMap?.("world")?.geoJSON !== map) {
    echarts.registerMap("world", map);
  }
  const theme = Object.prototype.hasOwnProperty.call(themes, themeName)
    ? themes[themeName]
    : themeName;
  const chart = echarts.init(null, theme, {
    ssr: true,
    renderer: "svg",
    width: width || 400,
    height: height || 400,
  });
  try {
    const config = { ...option, animation: false };
    if (backgroundColor && config.backgroundColor == null) {
      config.backgroundColor = backgroundColor;
    }
    chart.setOption(config);
    return chart.renderToSVGString({ useViewBox: true });
  } finally {
    chart.dispose();
  }
}

const svgCache = createPreviewCache();
const pending = new Set();
let scheduled = false;

// SSR is synchronous. Yield between charts and skip any that scrolled away.
function scheduleFrame() {
  if (scheduled || !pending.size) return;
  scheduled = true;
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(runNext);
  } else {
    setTimeout(runNext, 16);
  }
}

function runNext() {
  scheduled = false;
  const task = pending.values().next().value;
  if (!task) return;
  pending.delete(task);
  try {
    task();
  } finally {
    scheduleFrame();
  }
}

export function schedulePreview(props, callback) {
  const cached = svgCache.get(props);
  if (cached !== undefined) {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) callback(null, cached);
    });
    return () => {
      cancelled = true;
    };
  }

  const task = () => {
    let svg = svgCache.get(props);
    if (svg === undefined) {
      try {
        svg = renderSvg(props);
        svgCache.set(props, svg);
      } catch (error) {
        callback(error);
        return;
      }
    }
    callback(null, svg);
  };
  pending.add(task);
  scheduleFrame();
  return () => {
    pending.delete(task);
  };
}
