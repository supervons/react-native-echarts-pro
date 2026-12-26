import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Image } from "react-native";
import { createPreviewCache } from "./preview";
import WebChart from "./WebChart";

const snapshots = createPreviewCache();
const waiting = new Set();
let running = 0;

// Even a cold list of snapshots should only start a few WebViews at a time.
function requestSlot(start) {
  function pump() {
    if (running >= 2 || !waiting.size) return;
    const next = waiting.values().next().value;
    waiting.delete(next);
    running++;
    next();
  }
  waiting.add(start);
  pump();
  return () => {
    if (!waiting.delete(start)) running--;
    pump();
  };
}

// The parent keys this component by its render inputs. A new option cancels
// pending capture work and can never receive the old chart's snapshot.
export default function ImageChart(props) {
  const chart = useRef(null);
  const [uri, setUri] = useState(() => snapshots.get(props));
  const [granted, setGranted] = useState(false);
  const active = useRef(false);
  const option = useMemo(() => ({ ...props.option, animation: false }), [props.option]);
  const onError = useRef(props.onChartError);
  onError.current = props.onChartError;

  function fail(error) {
    if (!active.current) return;
    active.current = false;
    setUri(null);
    onError.current(error);
  }

  useLayoutEffect(() => {
    if (uri !== undefined) return;
    let timer;
    const release = requestSlot(() => {
      const cached = snapshots.get(props);
      if (cached) {
        setUri(cached);
        return;
      }
      active.current = true;
      timer = setTimeout(() => fail(new Error("Chart snapshot timed out")), 15000);
      setGranted(true);
    });
    return () => {
      active.current = false;
      clearTimeout(timer);
      release();
    };
  }, [uri]);

  async function capture() {
    const source = chart.current;
    if (!active.current || !source) return;
    try {
      const result = await source.getInstance("getDataURL", {
        type: "png",
        pixelRatio: 1,
      });
      if (!active.current || source !== chart.current) return;
      if (typeof result !== "string" || !result.startsWith("data:image/png;base64,")) {
        throw new Error("ECharts did not return a PNG snapshot");
      }
      active.current = false;
      snapshots.set(props, result);
      setUri(result);
    } catch (error) {
      if (source === chart.current) fail(error);
    }
  }

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: props.width, height: props.height }}
        resizeMode="contain"
      />
    );
  }
  if (!granted || uri === null) return null;
  // A snapshot has no interactive listeners. Changing an event name must not
  // replace the WebView while getDataURL is still in flight.
  return (
    <WebChart
      {...props}
      eventActions={undefined}
      ref={chart}
      option={option}
      onRendered={capture}
      onChartError={fail}
    />
  );
}
