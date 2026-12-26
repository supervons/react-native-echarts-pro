// Serialize functions explicitly so ordinary strings beginning with "function"
// stay data unless the caller opted into parsing string functions.
export function stringIfy(obj) {
  return JSON.stringify(obj, (key, value) => {
    if (typeof value === "string" && /^_(?:NuFrRa|PxEgEr|RnText)_/.test(value)) {
      return "_RnText_" + value;
    }
    if (typeof value === "function") {
      // Expand object method shorthand without changing async arrows.
      const source = value.toString().replace(
        /^(async\s+)?(?!function\b|async\b)([\w$]+\s*\()/,
        "$1function $2"
      );
      return "_NuFrRa_" + source;
    }
    if (value instanceof RegExp) return "_PxEgEr_" + value;
    return value;
  });
}
