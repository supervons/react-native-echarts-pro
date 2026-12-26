import { stringIfy } from "../../util/toString";
import { getMapMessage } from "./renderChart";

// One bridge per WebView. Hold raw options until the page is listening so
// rapid prop updates during startup only serialize the most recent data.
export default function createBridge(postMessage) {
  let ready = false;
  let option;
  let customMapData;
  let mapRegistered = false;
  let updateTimer;
  let nextId = 0;
  const commands = [];
  const requests = new Map();

  function send(message) {
    if (message.type === "setOption" && !mapRegistered) {
      const map = getMapMessage(message.option, customMapData);
      if (map) {
        postMessage(map);
        mapRegistered = true;
      }
    }
    postMessage(stringIfy(message));
  }

  function flushOption() {
    clearTimeout(updateTimer);
    updateTimer = undefined;
    send({ type: "setOption", option });
  }

  function command(message) {
    if (!ready) {
      commands.push(message);
      return;
    }
    // An action or query must observe all previous prop changes.
    if (updateTimer != null) flushOption();
    send(message);
  }

  function settle({ requestId, error, value }) {
    const request = requests.get(requestId);
    if (!request) return;
    if (!ready) {
      const index = commands.findIndex((item) => item.requestId === requestId);
      if (index !== -1) commands.splice(index, 1);
    }
    requests.delete(requestId);
    clearTimeout(request.timer);
    if (error) request.reject(new Error(error));
    else request.resolve(value === undefined ? "notDefined" : value);
  }

  function reset() {
    ready = false;
    mapRegistered = false;
    clearTimeout(updateTimer);
    updateTimer = undefined;
    commands.length = 0;
    for (const requestId of requests.keys()) {
      settle({ requestId, error: "Chart was unloaded" });
    }
  }

  return {
    sync(nextOption, nextMap, interval) {
      if (customMapData !== nextMap) mapRegistered = false;
      option = nextOption;
      customMapData = nextMap;
      if (!ready) return;
      if (!(interval > 0)) flushOption();
      else if (updateTimer == null) updateTimer = setTimeout(flushOption, interval);
    },
    start() {
      if (ready) return;
      ready = true;
      flushOption();
      for (const message of commands.splice(0)) {
        if (!message.requestId || requests.has(message.requestId)) send(message);
      }
    },
    reload() {
      // The initial load event can arrive after the parent queued commands.
      if (ready) reset();
    },
    dispose() {
      // A page may disappear before native can deliver this last command.
      // The pagehide listener also releases the chart in that case.
      if (ready) postMessage('{"type":"dispose"}');
      reset();
    },
    reset,
    settle,
    api: {
      setNewOption(option, optionSetting) {
        command({ type: "setOption", option, optionSetting });
      },
      dispatchAction(action) {
        command({ type: "dispatchAction", action });
      },
      getInstance(functionName, params) {
        const requestId = ++nextId;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            settle({ requestId, error: `Chart request timed out: ${functionName}` });
          }, 10000);
          requests.set(requestId, { resolve, reject, timer });
          try {
            command({ type: "getInstance", requestId, functionName, params });
          } catch (error) {
            settle({ requestId, error: error.message });
          }
        });
      },
    },
  };
}
