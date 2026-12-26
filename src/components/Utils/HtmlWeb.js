// Static SVG previews never need to import the embedded WebView engine.
let scripts;
let defaultHtml;

export default function HtmlWeb(fontFamiliesObject = {}, extensionScript = "") {
  const { fontFamilyString = "", fontTypeString = "" } = fontFamiliesObject;
  const isDefault = !fontFamilyString && !fontTypeString && !extensionScript;
  if (isDefault && defaultHtml) return defaultHtml;

  if (!scripts) {
    const echarts = require("../Echarts/echarts.min").default;
    const { Theme } = require("../Echarts/theme/index");
    scripts = `<script>${echarts}</script><script>${Theme}</script>`;
  }

  const html = `<!DOCTYPE html>
  <html>
    <head>
    <link rel="shortcut icon" href="data:image/x-icon;," type="image/x-icon">
    <title>echarts</title>
    <meta http-equiv="content-type" content="text/html; charset=utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
    <style type="text/css">
      html,body {
        height: 100%;
        width: 100%;
        margin: 0;
        padding: 0;
      }
      #main {
        height: 100%;
      }
      ${fontFamilyString}
    </style>
    ${scripts}
    </head>
    <body>
      ${fontTypeString}
      <div id="main"></div>
      ${extensionScript}
    </body>
  </html>`;
  if (isDefault) defaultHtml = html;
  return html;
}
