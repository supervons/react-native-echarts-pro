const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const load = require("./load.cjs");

for (const os of ["ios", "android"]) {
  const { renderChart, stringIfy } = load(os);
  function boot(chart, props) {
    const emitted = [];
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
    const echarts = { init: () => chart };
    vm.runInNewContext(renderChart(props), { window, document, echarts });
    return { emitted, window, send };
  }

  test(`${os} WebView routes commands without refreshing the chart`, async () => {
    const options = [], actions = [];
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
    const { window, emitted, send } = boot(chart, { formatterVariable: { unit: "件" } });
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

  test(`${os} keeps ISO categories as strings and restores tagged dates`, () => {
    const stamp = "2026-12-26T00:00:00Z";
    const data = [];
    const { send } = boot(
      { on() {}, setOption: (value) => data.push(value) },
      { formatterVariable: { stamp } }
    );
    const option = {
      xAxis: { type: "category", data: [stamp] },
      series: [{ type: "line", data: [[stamp, 1]] }],
    };
    send({ type: "setOption", option });
    send({ type: "setOption", option: {
      ...option,
      date: new Date(stamp),
      literal: "_RnDate_" + stamp,
      tooltip: { formatter: () => formatterVariable.stamp.slice(0, 10) },
    } });
    assert.equal(data.length, 2);
    for (const value of data) {
      assert.equal(value.xAxis.data[0], stamp);
      assert.equal(value.series[0].data[0][0], stamp);
    }
    assert.equal(data[1].date.getTime(), Date.parse(stamp));
    assert.equal(data[1].literal, "_RnDate_" + stamp);
    assert.equal(data[1].tooltip.formatter(), "2026-12-26");
  });

  test(`${os} string formatters leave ordinary labels intact`, () => {
    let received;
    const { send, emitted } = boot(
      { on() {}, setOption: (option) => { received = option; } },
      { enableParseStringFunction: true }
    );
    send({
      type: "setOption",
      option: {
        title: { text: "2025 => 2026", subtext: "start => end" },
        xAxis: { data: ["2025 => 2026", "(Q1) => Q2 results"] },
        tooltip: { formatter: "value => value + 1" },
        label: { formatter: "function (v) { return v + '件'; }" },
      },
    });
    assert.deepEqual(emitted, [{ type: "ready" }]);
    assert.equal(received.title.text, "2025 => 2026");
    assert.equal(received.title.subtext, "start => end");
    assert.deepEqual(Array.from(received.xAxis.data), ["2025 => 2026", "(Q1) => Q2 results"]);
    assert.equal(received.tooltip.formatter(1), 2);
    assert.equal(received.label.formatter(2), "2件");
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
