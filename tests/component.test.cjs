const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const { Chart, createPreviewCache } = require("./load.cjs")();

global.self = global;
const frames = [];
global.requestAnimationFrame = (run) => frames.push(run);
const roots = [];
afterEach(() => {
  act(() => roots.splice(0).forEach((root) => root.unmount()));
  while (frames.length) frames.shift()();
});

const option = (name) => ({
  title: { text: name },
  xAxis: { type: "category" },
  yAxis: {},
  series: [{ id: "a", type: "line", data: [2, 4, 1] }],
});

function mount(props) {
  const sent = [];
  const ref = React.createRef();
  let root;
  const element = () =>
    React.createElement(Chart, { width: 320, height: 180, ...props, ref });
  act(() => {
    root = create(element(), {
      createNodeMock: () => ({ postMessage: (data) => sent.push(JSON.parse(data)) }),
    });
    roots.push(root);
  });
  const find = (type, index = 0) => root.root.findAllByType(type)[index]?.props;
  return {
    find,
    ref,
    sent,
    update(changes) {
      props = { ...props, ...changes };
      act(() => root.update(element()));
    },
    receive(data) {
      act(() => find("WebView").onMessage({ nativeEvent: { data: JSON.stringify(data) } }));
    },
  };
}

test("bootstrap is independent of data, sends latest props once, queues patches in order", () => {
  const chart = mount({ option: option("first") });
  const web = chart.find("WebView");
  const latest = option("latest");
  chart.update({ option: latest });
  const patch = Object.freeze({ series: [{ id: "a", data: [5] }] });
  chart.ref.current.setNewOption(patch, { lazyUpdate: true });
  chart.ref.current.dispatchAction({ type: "highlight" });
  assert.equal(chart.sent.length, 0);
  assert.equal(chart.find("WebView").source, web.source);
  assert.equal(chart.find("WebView").injectedJavaScript, web.injectedJavaScript);
  assert.ok(!web.injectedJavaScript.includes("first"));
  web.onLoadStart({});
  chart.receive({ type: "ready" });
  chart.receive({ type: "ready" });
  assert.deepEqual(chart.sent, [
    { type: "setOption", option: latest },
    { type: "setOption", option: patch, optionSetting: { lazyUpdate: true } },
    { type: "dispatchAction", action: { type: "highlight" } },
  ]);
  chart.update({ option: latest, onPress() {} });
  assert.equal(chart.sent.length, 3);
  web.onLoadStart({});
  chart.receive({ type: "ready" });
  assert.deepEqual(chart.sent[3].option, latest);
});

test("a startup patch cannot overwrite props that arrived after it", () => {
  for (const slow of [false, true]) {
    const chart = mount({ option: option("first") });
    if (!slow) chart.receive({ type: "ready" });
    chart.ref.current.setNewOption(option("middle"));
    chart.update({ option: option("latest") });
    if (slow) chart.receive({ type: "ready" });
    assert.deepEqual(
      chart.sent.map((m) => m.option.title.text),
      ["first", "middle", "latest"]
    );
  }
});

test("startup commands observe their own options and maps, reload uses only latest props", async () => {
  const first = { type: "FeatureCollection", features: [], name: "first" };
  const last = { ...first, name: "last" };
  const chart = mount({ option: option("a"), customMapData: first });
  const query = chart.ref.current.getInstance("getOption");
  chart.ref.current.dispatchAction({ type: "highlight" });
  chart.update({ option: { toJSON: () => assert.fail("superseded option serialized") } });
  chart.update({ option: option("b"), customMapData: last });
  assert.equal(chart.sent.length, 0);
  chart.receive({ type: "ready" });
  assert.deepEqual(chart.sent, [
    { type: "registerMap", map: first },
    { type: "setOption", option: option("a") },
    { type: "getInstance", functionName: "getOption", requestId: 1 },
    { type: "dispatchAction", action: { type: "highlight" } },
    { type: "registerMap", map: last },
    { type: "setOption", option: option("b") },
  ]);
  chart.find("WebView").onLoadStart({});
  await assert.rejects(query, /unloaded/);
  chart.receive({ type: "ready" });
  assert.deepEqual(chart.sent.slice(6), chart.sent.slice(4, 6));
});

test("optional update interval coalesces changes before serialization", async () => {
  let serialized = 0;
  const chart = mount({ option: option("start"), updateInterval: 15 });
  chart.receive({ type: "ready" });
  chart.update({
    option: {
      toJSON() {
        serialized++;
      },
    },
  });
  chart.update({ option: option("end") });
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(serialized, 0);
  assert.deepEqual(
    chart.sent.map((m) => m.option.title.text),
    ["start", "end"]
  );
});

test("instance requests handle out-of-order, falsy, failed and unmounted results", async () => {
  const chart = mount({ option: option("query") });
  chart.receive({ type: "ready" });
  const query = () => chart.ref.current.getInstance("getWidth");
  const a = query(),
    b = query();
  chart.receive({ type: "getInstance", requestId: chart.sent[2].requestId, value: false });
  chart.receive({ type: "getInstance", requestId: chart.sent[1].requestId, value: 0 });
  assert.deepEqual(await Promise.all([a, b]), [0, false]);
  const c = query();
  chart.receive({ type: "error", requestId: chart.sent[3].requestId, error: "failed" });
  await assert.rejects(c, /failed/);
  const d = query();
  chart.update({ active: false });
  assert.equal(chart.find("WebView"), undefined);
  await assert.rejects(d, /unloaded/);
});

test("register world only on demand, before data, once per page", () => {
  const chart = mount({ option: option("line") });
  chart.receive({ type: "ready" });
  chart.update({ option: { series: [{ type: "map", map: "world" }] } });
  chart.update({ option: { geo: { map: "world" } } });
  assert.deepEqual(
    chart.sent.map((m) => m.type),
    ["setOption", "registerMap", "setOption", "setOption"]
  );
  assert.ok(chart.sent[1].map.features.length > 1);
  const map = { type: "FeatureCollection", features: [] };
  chart.update({ customMapData: map });
  assert.deepEqual(chart.sent[4], { type: "registerMap", map });
});

test("real SVG SSR uses measured width, expires changed data, reuses remounted snapshots", async () => {
  const a = option("primary");
  const chart = mount({ width: undefined, option: a, renderMode: "svg-static" });
  act(() => chart.find("View", 1).onLayout({ nativeEvent: { layout: { width: 270 } } }));
  act(() => frames.shift()());
  const svg = chart.find("SvgXml");
  assert.equal(svg.width, 270);
  assert.match(svg.xml, /primary/);
  assert.match(svg.xml, /viewBox="0 0 270 180"/);
  assert.equal(chart.find("WebView"), undefined);
  chart.update({ active: false });
  await act(async () => chart.update({ active: true }));
  assert.equal(chart.find("SvgXml").xml, svg.xml);
  assert.equal(frames.length, 0);
  chart.update({ option: option("secondary") });
  act(() => frames.shift()());
  assert.match(chart.find("SvgXml").xml, /secondary/);
});

test("only one cold SVG per frame, off-screen tasks can be cancelled", () => {
  const a = mount({ option: option("skip"), renderMode: "svg-static" });
  const b = mount({ option: option("b"), renderMode: "svg-static" });
  const c = mount({ option: option("c"), renderMode: "svg-static" });
  a.update({ active: false });
  act(() => frames.shift()());
  assert.ok(b.find("SvgXml"));
  assert.equal(c.find("SvgXml"), undefined);
  act(() => frames.shift()());
  assert.ok(c.find("SvgXml"));
});

test("click activates a WebView, auto starts immediately, preview stays until first drawing", async () => {
  const chart = mount({ option: option("preview"), renderMode: "svg-click-to-webview" });
  act(() => frames.shift()());
  assert.ok(chart.find("SvgXml"));
  assert.equal(chart.find("WebView"), undefined);
  await act(async () => chart.find("TouchableOpacity").onPress());
  assert.ok(chart.find("WebView"));
  assert.ok(chart.find("SvgXml"));
  chart.receive({ type: "ready" });
  chart.receive({ type: "rendered" });
  assert.equal(chart.find("SvgXml"), undefined);
  await act(async () => chart.update({ renderMode: "svg-auto-to-webview" }));
  assert.ok(chart.find("WebView"));
  assert.ok(chart.find("SvgXml"));
});

test("PNG captures are bounded and cached, and release the temporary WebView", async () => {
  const props = { renderMode: "image", option: option("png") };
  const a = mount(props);
  const b = mount({ ...props, option: option("second") });
  const c = mount({ ...props, option: option("queued") });
  assert.ok(a.find("WebView"));
  assert.ok(b.find("WebView"));
  assert.equal(c.find("WebView"), undefined);
  a.receive({ type: "ready" });
  assert.equal(a.sent[0].option.animation, false);
  a.receive({ type: "rendered" });
  assert.equal(a.sent[1].functionName, "getDataURL");
  const uri = "data:image/png;base64,cG5n";
  await act(async () =>
    a.receive({ type: "getInstance", requestId: a.sent[1].requestId, value: uri })
  );
  assert.equal(a.find("WebView"), undefined);
  assert.equal(a.find("Image").source.uri, uri);
  assert.ok(c.find("WebView"));
  const cached = mount(props);
  assert.equal(cached.find("Image").source.uri, uri);
  assert.equal(cached.find("WebView"), undefined);
  b.update({ active: false });
  cached.update({ option: option("new") });
  assert.ok(cached.find("WebView"));
});

test("changing interactive events cannot interrupt an in-flight PNG capture", async () => {
  const errors = [];
  const chart = mount({
    renderMode: "image",
    option: option("events"),
    onChartError: (error) => errors.push(error),
  });
  chart.receive({ type: "ready" });
  chart.receive({ type: "rendered" });
  const request = chart.sent.at(-1);
  assert.equal(request.functionName, "getDataURL");
  await act(async () => chart.update({ eventActions: { rendered() {} } }));
  assert.deepEqual(errors, []);
  const uri = "data:image/png;base64,cG5n";
  await act(async () =>
    chart.receive({ type: "getInstance", requestId: request.requestId, value: uri })
  );
  assert.equal(chart.find("Image").source.uri, uri);
  assert.equal(chart.find("WebView"), undefined);
});

test("snapshot cache evicts by recency and size", () => {
  const cache = createPreviewCache();
  const entries = Array.from({ length: 33 }, () => ({ option: {} }));
  entries.slice(0, 32).forEach((props) => cache.set(props, "value"));
  assert.equal(cache.get(entries[0]), "value");
  cache.set(entries[32], "last");
  assert.equal(cache.get(entries[1]), undefined);
  assert.equal(cache.get(entries[0]), "value");
  cache.set(entries[0], "a".repeat(600000));
  assert.equal(cache.get(entries[0]), undefined);
});

test("changing a pending PNG cancels its request and stale results cannot replace the new image", async () => {
  const errors = [];
  const chart = mount({
    renderMode: "image",
    option: option("old"),
    onChartError: (error) => errors.push(error),
  });
  const oldWeb = chart.find("WebView");
  chart.receive({ type: "ready" });
  chart.receive({ type: "rendered" });
  const requestId = chart.sent[1].requestId;
  await act(async () => chart.update({ option: option("new") }));
  oldWeb.onMessage({
    nativeEvent: {
      data: JSON.stringify({
        type: "getInstance",
        requestId,
        value: "data:image/png;base64,b2xk",
      }),
    },
  });
  assert.equal(chart.find("Image"), undefined);
  assert.deepEqual(errors, []);
  assert.equal(chart.sent.at(-1).type, "dispose");
  chart.receive({ type: "ready" });
  assert.equal(chart.sent.at(-1).option.title.text, "new");
  chart.receive({ type: "error", error: "capture failed" });
  assert.equal(errors[0].message, "capture failed");
  assert.equal(chart.find("WebView"), undefined);
});

test("callback changes reuse the live chart and all event types still reach RN", () => {
  const calls = [];
  const chart = mount({
    option: option("events"),
    eventActions: { rendered: () => calls.push("obsolete") },
    onPress: (data) => calls.push(data.value),
    onDataZoom: () => calls.push("zoom"),
    legendSelectChanged: (name) => calls.push(name),
    tooltipEvent: (params) => calls.push(params.name),
  });
  chart.receive({ type: "ready" });
  const api = chart.ref.current;
  chart.update({ eventActions: { rendered: () => calls.push("draw") } });
  assert.equal(chart.ref.current, api);
  chart.receive({ type: "eventAction", params: { type: "rendered" } });
  chart.receive({ type: "click", value: 0 });
  chart.receive({ type: "datazoom" });
  chart.receive({ type: "legendselectchanged", name: "legend" });
  chart.receive({ type: "tooltipEvent", params: { name: "tip" } });
  assert.deepEqual(calls, ["draw", 0, "zoom", "legend", "tip"]);
  assert.equal(chart.sent.length, 1);
});
