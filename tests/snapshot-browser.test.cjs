const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");

// Optional: install Playwright and Chromium, then run CHART_BROWSER_TEST=1 npm test.
// Set CHROME_PATH to use an existing Chromium executable.
test("PNG snapshots in Chromium", {
  skip: process.env.CHART_BROWSER_TEST !== "1",
  timeout: 60000,
}, async (t) => {
  const { chromium } = require("playwright");
  const { html, renderChart, stringIfy } = require("./load.cjs")("android");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const origin = "https://chart.test/";

  // Serve the embedded engine and icons locally on the same origin.
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url === origin) return route.fulfill({ contentType: "text/html", body: html() });
    if (url === origin + "missing.svg") return route.fulfill({ status: 404 });
    const red = url === origin + "red.svg";
    if (!red && url !== origin + "blue.svg") return route.abort();
    // The second image arrives after the fallback for endless animations.
    await delay(red ? 100 : 1200);
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">
        <rect fill="${red ? "red" : "blue"}" width="40" height="40"/></svg>`,
    });
  });

  const icon = (file, x) => ({
    type: "image",
    style: { image: origin + file, x, y: 0, width: 40, height: 40 },
  });

  async function capture(graphic) {
    await page.goto(origin);
    await page.evaluate(() => {
      window.messages = [];
      window.ReactNativeWebView = { postMessage: (raw) => messages.push(JSON.parse(raw)) };
    });
    await page.evaluate(renderChart({ width: 100, height: 50, renderMode: "image" }));
    const send = (message) => page.evaluate((data) => {
      document.dispatchEvent(new MessageEvent("message", { data }));
    }, stringIfy(message));
    const receive = (type) => page.waitForFunction(
      (type) => messages.find((m) => m.type === type || m.type === "error"), type
    ).then((handle) => handle.jsonValue());

    assert.equal((await receive("ready")).type, "ready");
    await send({ type: "setOption", option: { animation: false, graphic } });
    const result = await receive("rendered");
    if (result.type === "error") return result;
    await send({
      type: "getInstance", functionName: "getDataURL", requestId: 1,
      params: { type: "png", pixelRatio: 1 },
    });
    const reply = await receive("getInstance");
    assert.equal(reply.type, "getInstance", reply.error);
    assert.match(reply.value, /^data:image\/png;base64,/);
    // Inspect the first exported PNG, not the live canvas after a later repaint.
    return page.evaluate(async (uri) => {
      const image = new Image();
      image.src = uri;
      await image.decode();
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(image, 0, 0);
      return [20, 70].map((x) => Array.from(ctx.getImageData(x, 20, 1, 1).data));
    }, reply.value);
  }

  await t.test("a chart with no external images is captured", async () => {
    const rect = { type: "rect", shape: { x: 0, y: 0, width: 100, height: 50 }, style: { fill: "red" } };
    assert.deepEqual(await capture([rect]), [[255, 0, 0, 255], [255, 0, 0, 255]]);
  });
  await t.test("capture waits for every image and the repaint", async () => {
    const pixels = await capture([icon("red.svg", 0), icon("blue.svg", 50)]);
    assert.deepEqual(pixels, [[255, 0, 0, 255], [0, 0, 255, 255]]);
  });
  await t.test("an image load failure is reported before capture", async () => {
    const failure = await capture([icon("missing.svg", 0)]);
    assert.equal(failure.type, "error");
    assert.ok(failure.error);
  });
});
