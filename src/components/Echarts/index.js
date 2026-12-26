import React, { forwardRef, memo, useEffect, useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { previewKey, schedulePreview } from "./preview";
import ImageChart from "./ImageChart";
import WebChart from "./WebChart";

function SvgPreview(props) {
  const [xml, setXml] = useState(null);
  // The preview key includes every input that affects SVG output.
  useEffect(
    () =>
      schedulePreview(props, (error, svg) => {
        if (error) props.onChartError(error);
        else setXml(svg);
      }),
    []
  );
  if (!xml) return null;
  const { SvgXml } = require("react-native-svg");
  return (
    <SvgXml
      width={props.width}
      height={props.height}
      xml={xml}
      onError={props.onChartError}
    />
  );
}

const PreviewChart = forwardRef(function PreviewChart(props, ref) {
  const [activated, setActivated] = useState(props.renderMode === "svg-auto-to-webview");
  const [rendered, setRendered] = useState(false);
  const preview = !rendered && <SvgPreview key={previewKey(props)} {...props} />;

  if (props.renderMode === "svg-static") return preview;
  // Keep the same SVG mounted while the WebView starts, including previews
  // too large to fit in the cache.
  return (
    <>
      {activated && (
        <WebChart
          {...props}
          ref={ref}
          renderMode="canvas"
          onRendered={() => setRendered(true)}
        />
      )}
      {preview && (
        <TouchableOpacity
          accessibilityRole="button"
          accessible={!activated}
          disabled={activated}
          pointerEvents={activated ? "none" : "auto"}
          style={StyleSheet.absoluteFill}
          onPress={() => setActivated(true)}
        >
          {preview}
        </TouchableOpacity>
      )}
    </>
  );
});

function reportError(error) {
  console.warn("[react-native-echarts-pro]", error);
}

function Echarts(
  {
    active = true,
    width,
    height = 400,
    renderMode = "canvas",
    onChartError = reportError,
    ...props
  },
  ref
) {
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const preview =
    renderMode === "svg-static" ||
    renderMode === "svg-click-to-webview" ||
    renderMode === "svg-auto-to-webview";
  const measure = !width && (preview || renderMode === "image");
  const chartProps = {
    ...props,
    width: measure ? measuredWidth : width,
    height,
    renderMode,
    onChartError,
  };

  let content = null;
  if (active && (!measure || measuredWidth > 0)) {
    if (preview) {
      content = <PreviewChart key={renderMode} {...chartProps} ref={ref} />;
    } else if (renderMode === "image") {
      content = <ImageChart key={previewKey(chartProps)} {...chartProps} />;
    } else {
      content = <WebChart {...chartProps} ref={ref} />;
    }
  }
  return (
    <View
      style={{ flex: 1, height, backgroundColor: props.backgroundColor }}
      onLayout={
        measure ? (event) => setMeasuredWidth(event.nativeEvent.layout.width) : undefined
      }
    >
      {content}
    </View>
  );
}

export default memo(forwardRef(Echarts));
