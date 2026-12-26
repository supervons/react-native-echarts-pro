const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const load = require("./load.cjs");

for (const os of ["ios", "android"]) {
  const { renderChart, stringIfy } = load(os);
  test(`${os} WebView routes commands without refreshing the chart`, async () => {
    const emitted = [],
      options = [],
      actions = [];
    const target = new EventTarget();
    const window = os === "ios" ? target : new EventTarget();
    const document = os === "android" ? target : new EventTarget();
    document.getElementById = () => ({ style: {} });
    window.ReactNativeWebView = { postMessage: (raw) => emitted.push(JSON.parse(raw)) };
    const send = (message) =>
      target.dispatchEvent(
        new MessageEvent("message", {
          data: stringIfy(message),
        })
      );
    const listeners = {};
    let disposed = false;
    const chart = {
      setOption: (...args) => options.push(args),
      dispatchAction: (action) => actions.push(action.type),
      getWidth: () => 0,
      on: (type, callback) => {
        listeners[type] = callback;
      },
      off: (type) => {
        delete listeners[type];
      },
      dispose: () => {
        disposed = true;
      },
    };
    const echarts = { init: () => chart };
    const script = renderChart({ formatterVariable: { unit: "件" } });
    vm.runInNewContext(script, { window, document, echarts });
    listeners.rendered();
    assert.deepEqual(emitted, [{ type: "ready" }]);
    send({
      type: "setOption",
      option: {
        formatter(value) {
          return value + formatterVariable.unit;
        },
        arrow: (x) => x + 1,
        asyncArrow: async (x) => x + 2,
        async tooltip(value) {
          return value + formatterVariable.unit;
        },
        re: /\d+/g,
        label: "function () { return 99; }",
        data: ["_NuFrRa_() => 0", "_PxEgEr_/a/", "_RnText_abc"],
      },
      optionSetting: { lazyUpdate: true },
    });
    const [option, settings] = options[0];
    assert.equal(option.formatter(4), "4件");
    assert.equal(option.arrow(4), 5);
    assert.equal(await option.asyncArrow(4), 6);
    assert.equal(await option.tooltip(4), "4件");
    assert.equal(option.re.test("2"), true);
    assert.equal(typeof option.label, "string");
    assert.deepEqual(Array.from(option.data), [
      "_NuFrRa_() => 0",
      "_PxEgEr_/a/",
      "_RnText_abc",
    ]);
    assert.equal(settings.lazyUpdate, true);
    listeners.rendered();
    send({ type: "dispatchAction", action: [{ type: "foo" }, { type: "bar" }] });
    send({ type: "getInstance", requestId: 1, functionName: "getWidth" });
    send({ type: "getInstance", requestId: 2, functionName: "invalidMethod" });
    assert.deepEqual(actions, ["foo", "bar"]);
    assert.deepEqual(
      emitted.map((m) => m.type),
      ["ready", "rendered", "getInstance", "error"]
    );
    assert.equal(emitted[2].value, 0);
    assert.equal(emitted[3].requestId, 2);
    window.dispatchEvent(new Event("pagehide"));
    send({ type: "setOption", option: {} });
    assert.equal(options.length, 1);
    assert.equal(disposed, true);
  });
}

test("script length is independent of point count and maps", () => {
  const { renderChart, html } = load();
  const data = Array.from({ length: 10000 }, (_, i) => [1700000000000 + i * 1000, i % 100]);
  const script = renderChart({ option: { series: [{ type: "line", data }] } });
  assert.equal(script, renderChart({ option: { geo: [{ map: "world" }] } }));
  assert.ok(script.length < 10000);
  assert.ok(!html().includes("FeatureCollection"));
  assert.ok(html({}, "<script>init()</script>").includes("<script>init()</script>"));
});
