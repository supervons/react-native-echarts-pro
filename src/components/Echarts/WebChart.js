import React, {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { Platform } from "react-native";
import WebView from "react-native-webview";
import HtmlWeb from "../Utils/HtmlWeb";
import createBridge from "./bridge";
import renderChart from "./renderChart";

function buildHtml(fontFamilies, extension) {
  const fonts = { fontTypeString: "", fontFamilyString: "" };
  for (const font of fontFamilies) {
    fonts.fontTypeString += `<div style="font-family: ${font.fontName};height:0px">&nbsp;</div>`;
    fonts.fontFamilyString += font.fontFile;
  }
  const scripts = extension
    .map((script) =>
      script.startsWith("http")
        ? `<script src="${script}"></script>`
        : `<script>${script}</script>`
    )
    .join("");
  return HtmlWeb(fonts, scripts);
}

let sessionId = 0;

function WebChart(props, ref) {
  const webView = useRef(null);
  const {
    width,
    height,
    backgroundColor,
    themeName,
    renderMode,
    formatterVariable,
    enableParseStringFunction,
    fontFamilies,
    extension,
    webViewSettings,
    option,
    customMapData,
    updateInterval,
  } = props;
  const html = useMemo(
    () => buildHtml(fontFamilies || [], extension || []),
    [fontFamilies, extension]
  );
  const source = useMemo(() => ({ html }), [html]);
  const eventNames = JSON.stringify(Object.keys(props.eventActions || {}).sort());
  const script = useMemo(
    () =>
      renderChart({
        width,
        height,
        backgroundColor,
        themeName,
        renderMode,
        formatterVariable,
        enableParseStringFunction,
        eventArrays: JSON.parse(eventNames),
      }),
    [
      width,
      height,
      backgroundColor,
      themeName,
      renderMode,
      formatterVariable,
      enableParseStringFunction,
      eventNames,
    ]
  );

  // injectedJavaScript runs only at page load. A new page is needed only
  // when its bootstrap or resources change, never for a data update.
  const { id, bridge } = useMemo(
    () => ({
      id: ++sessionId,
      bridge: createBridge((message) => webView.current?.postMessage(message)),
    }),
    [source, script]
  );

  useLayoutEffect(() => bridge.dispose, [bridge]);
  useLayoutEffect(() => {
    bridge.sync(option, customMapData, updateInterval);
  }, [bridge, option, customMapData, updateInterval]);
  useImperativeHandle(ref, () => bridge.api, [bridge]);

  function onMessage(event) {
    let message;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    switch (message?.type) {
      case "ready":
        bridge.start();
        break;
      case "rendered":
        props.onRendered?.();
        break;
      case "getInstance":
        bridge.settle(message);
        break;
      case "error":
        if (message.requestId != null) bridge.settle(message);
        else props.onChartError(new Error(message.error));
        break;
      case "datazoom":
        props.onDataZoom?.();
        break;
      case "legendselectchanged":
        props.legendSelectChanged?.(message.name);
        break;
      case "tooltipEvent":
        props.tooltipEvent?.(message.params);
        break;
      case "click":
        props.onPress?.(message);
        break;
      case "eventAction":
        props.eventActions?.[message.params.type]?.(message.params);
        break;
      default:
        // Custom extension scripts may also send their own events.
        if (message?.type) props.eventActions?.[message.type]?.(message);
    }
  }

  return (
    <WebView
      key={id}
      textZoom={100}
      scrollEnabled={true}
      style={{ height, backgroundColor: backgroundColor || "transparent" }}
      startInLoadingState={true}
      scalesPageToFit={Platform.OS !== "ios"}
      originWhitelist={["*"]}
      {...webViewSettings}
      ref={webView}
      source={source}
      injectedJavaScript={script}
      onLoadStart={(event) => {
        bridge.reload();
        webViewSettings?.onLoadStart?.(event);
      }}
      onError={(event) => {
        bridge.reset();
        webViewSettings?.onError?.(event);
        props.onChartError(new Error(event.nativeEvent.description || "WebView load failed"));
      }}
      onMessage={onMessage}
    />
  );
}

export default forwardRef(WebChart);
