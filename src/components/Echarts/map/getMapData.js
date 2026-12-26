let worldMap;

const isWorld = (item) => item?.map === "world" || item?.mapType === "world";
const hasWorld = (items) => (Array.isArray(items) ? items.some(isWorld) : isWorld(items));

function usesWorldMap(option) {
  if (!option) return false;

  // Check component metadata only. Traversing series.data can be very expensive.
  return (
    hasWorld(option.geo) ||
    hasWorld(option.series) ||
    usesWorldMap(option.baseOption) ||
    option.options?.some?.(usesWorldMap) ||
    option.media?.some?.((item) => usesWorldMap(item?.option))
  );
}

export default function getMapData(option, customMapData) {
  if (customMapData) return customMapData;
  if (!usesWorldMap(option)) return null;
  if (!worldMap) worldMap = require("./worldJson").default(true);
  return worldMap;
}
