import { Platform, Dimensions } from "react-native";
import { stringIfy } from "../../util/toString";
import getMapData from "./map/getMapData";

const displayScale = Dimensions.get("window").scale / Dimensions.get("screen").scale;
let worldMapMessage;

// Sent once per WebView, immediately before its first map option.
export function getMapMessage(option, customMapData) {
  const map = getMapData(option, customMapData);
  if (!map) return null;
  if (customMapData) return stringIfy({ type: "registerMap", map });
  if (!worldMapMessage) {
    worldMapMessage = JSON.stringify({ type: "registerMap", map });
  }
  return worldMapMessage;
}

// Keep changing chart data out of the bootstrap script. The listener must be
// installed before RN receives "ready", even when the initial load is slow.
export default function renderChart(props) {
  const style = {
    height: `${(props.height || 400) * displayScale}px`,
    width: props.width ? `${props.width * displayScale}px` : "auto",
    background: props.backgroundColor || "transparent",
  };
  const renderer = props.renderMode === "svg" ? "svg" : "canvas";
  const formatter = stringIfy(props.formatterVariable || "");

  return String.raw`
  (function () {
    const target = ${Platform.OS === "ios" ? "window" : "document"};
    const parseStrings = ${!!props.enableParseStringFunction};
    const snapshot = ${props.renderMode === "image"};
    const renderEvent = snapshot ? "finished" : "rendered";
    let myChart, formatterVariable, snapshotTimer;
    let hasOption = false;
    let waitingForRender = true;

    function post(message) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }

    function reportError(error, message) {
      post({
        type: "error",
        requestId: message && message.requestId,
        functionName: message && message.functionName,
        error: String((error && error.message) || error)
      });
    }

    // Only tagged functions, or explicitly enabled formatter strings, are code.
    function revive(key, value) {
      if (typeof value !== "string") return value;
      if (value.startsWith("_RnText_")) return value.slice(8);
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) {
        return new Date(value);
      }
      if (value.startsWith("_PxEgEr_/")) {
        const end = value.lastIndexOf("/");
        return new RegExp(value.slice(9, end), value.slice(end + 1));
      }
      const tagged = value.startsWith("_NuFrRa_");
      if (!tagged && !parseStrings) return value;
      const source = tagged ? value.slice(8) : value.trim().replace(/;$/, "");
      if (!tagged && !/^(?:async\s+)?(?:function\b\s*[\w$]*\s*\(|(?:\([\s\S]*?\)|[\w$]+)\s*=>)/.test(source)) {
        return value;
      }
      return new Function("formatterVariable", "myChart", "echarts", "tooltipEvent",
        "return (" + source + "\n);"
      )(formatterVariable, myChart, echarts, window.tooltipEvent);
    }

    function parse(json) {
      // Avoid a JS callback on every data point in ordinary numeric series.
      if (!parseStrings && !/_NuFrRa_|_PxEgEr_|_RnText_|"\d{4}-\d{2}-\d{2}T/.test(json)) {
        return JSON.parse(json);
      }
      return JSON.parse(json, revive);
    }

    function readInstance(message) {
      const { functionName, params, requestId } = message;
      let value;
      if (functionName === "getComponentInfo") {
        const model = myChart.getModel().getComponent(params.componentType);
        value = myChart.getViewOfComponentModel(model).group.getBoundingRect();
      } else {
        value = myChart[functionName](params);
      }
      post({ type: "getInstance", requestId, functionName, value });
    }

    function onRendered() {
      // ZRender can flush a blank frame while the initial message is in flight.
      if (!hasOption || !waitingForRender) return;
      waitingForRender = false;
      if (snapshotTimer) clearTimeout(snapshotTimer);
      myChart.off(renderEvent, onRendered);
      post({ type: "rendered" });
    }

    function onMessage(event) {
      // Native WebView messages are dispatched as synthetic MessageEvents.
      if (event.isTrusted || typeof event.data !== "string") return;
      let message;
      try {
        message = parse(event.data);
        switch (message.type) {
          case "registerMap":
            echarts.registerMap("world", message.map);
            break;
          case "setOption":
            hasOption = true;
            myChart.setOption(message.option, message.optionSetting);
            // Some extensions animate indefinitely and never emit "finished".
            if (snapshot && waitingForRender && !snapshotTimer) {
              snapshotTimer = setTimeout(onRendered, 1000);
            }
            break;
          case "dispatchAction": {
            const actions = message.action;
            if (Array.isArray(actions)) {
              actions.forEach(action => myChart.dispatchAction(action));
            } else {
              myChart.dispatchAction(actions);
            }
            break;
          }
          case "getInstance":
            readInstance(message);
            break;
          case "dispose":
            dispose();
            break;
        }
      } catch (error) {
        reportError(error, message);
      }
    }

    function dispose() {
      if (snapshotTimer) clearTimeout(snapshotTimer);
      target.removeEventListener("message", onMessage);
      window.removeEventListener("pagehide", dispose);
      if (myChart) myChart.dispose();
    }

    try {
      const container = document.getElementById("main");
      Object.assign(container.style, ${JSON.stringify(style)});
      myChart = echarts.init(container, ${JSON.stringify(props.themeName || null)}, {
        renderer: "${renderer}"
      });
      window.tooltipEvent = params => post({ type: "tooltipEvent", params });
      formatterVariable = parse(${JSON.stringify(formatter)});
      if (parseStrings) window.formatterVariable = formatterVariable;

      for (const type of ${JSON.stringify(props.eventArrays || [])}) {
        myChart.on(type, params => {
          if (!hasOption) return;
          const details = { ...params, type };
          if (details.event && details.event.target) {
            // ZRender targets and the underlying DOM event contain cycles.
            const { target, topTarget, event, ...pointer } = details.event;
            details.event = pointer;
          }
          post({ type: "eventAction", params: details });
        });
      }
      myChart.on("click", params => {
        post({
          type: "click",
          componentType: params.componentType || "",
          seriesType: params.seriesType || "",
          seriesIndex: params.seriesIndex || 0,
          seriesName: params.seriesName || "",
          dataIndex: params.dataIndex || 0,
          data: params.data || {},
          dataType: params.dataType || "",
          color: params.color || "",
          name: params.name || "",
          value: params.value || 0
        });
      });
      myChart.on("datazoom", () => post({ type: "datazoom" }));
      myChart.on("legendselectchanged", params => {
        post({ type: "legendselectchanged", name: params.name });
      });
      myChart.on(renderEvent, onRendered);
      target.addEventListener("message", onMessage);
      window.addEventListener("pagehide", dispose);
      post({ type: "ready" });
    } catch (error) {
      dispose();
      reportError(error);
    }
  })();
  true;
  `;
}
