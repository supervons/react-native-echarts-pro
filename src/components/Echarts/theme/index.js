import createShine from "./shine";
import createDark from "./dark";
import createInfographic from "./infographic";
import createMacarons from "./macarons";
import createRoma from "./roma";
import createVintage from "./vintage";

export const themes = {
  dark: createDark(),
  shine: createShine(),
  macarons: createMacarons(),
  roma: createRoma(),
  vintage: createVintage(),
  infographic: createInfographic(),
};

// Use identical theme definitions in the WebView and SVG previews.
export const Theme = Object.keys(themes)
  .map((name) => `echarts.registerTheme("${name}",${JSON.stringify(themes[name])});`)
  .join("");
