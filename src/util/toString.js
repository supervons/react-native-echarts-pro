// Serialize functions explicitly so ordinary strings beginning with "function"
// stay data unless the caller opted into parsing string functions.
export function stringIfy(obj) {
  return JSON.stringify(obj, function (key, value) {
    if (typeof value === "string") {
      // Date.toJSON runs before the replacer. Check the original value rather
      // than guessing from the text, since ISO strings can be category names.
      if (this[key] instanceof Date) return "_RnDate_" + value;
      if (/^_(?:NuFrRa|PxEgEr|RnText|RnDate)_/.test(value)) return "_RnText_" + value;
      return value;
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
