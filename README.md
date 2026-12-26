
# react-native-echarts-pro
[![NPM Version](https://img.shields.io/npm/v/react-native-echarts-pro.svg?style=flat)](https://www.npmjs.com/package/react-native-echarts-pro)
[![NPM Version](https://img.shields.io/npm/dm/react-native-echarts-pro.svg?style=flat)](https://www.npmjs.com/package/react-native-echarts-pro)
[![license](https://img.shields.io/badge/license-MIT%20License-00AAAA.svg)](https://github.com/supervons/react-native-echarts-pro/blob/master/LICENSE)

English  [简体中文](/README_CN.md "中文介绍")
### A React-Native charts based on Apache ECharts, support various charts and map.

# PreView
## Basic
<img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/pieDemo.png" alt="iOS基本使用" height="500" align="bottom" /><img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/pieDemo_android.png" alt="androd基本使用"  height="500" align="bottom"/>

## Map
<img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/mapDemo.png" alt="iOS地图图片" height="500" align="bottom" /><img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/mapDemo_android.png" alt="android地图图片" height="500" align="bottom" />

## Getting started

```sh
npm install react-native-echarts-pro react-native-webview react-native-svg echarts@^5.4.2
```

It is super easy to `use Apache ECharts in react-native`. Have a look at our [Get Started Documentation](https://supervons.github.io/react-native-echarts-pro-docs/docs/intro) and onboard your app within minutes. Our detailed documentation is available as well.

## Chart lists and previews

| `renderMode` | WebView lifetime |
| --- | --- |
| `canvas` (default), `svg` | Interactive from mount |
| `svg-static` | No WebView. ECharts SSR generates SVG for `react-native-svg` |
| `svg-click-to-webview` | Show SVG until the first tap activates an interactive chart |
| `svg-auto-to-webview` | Mount immediately and show SVG until the first drawing |
| `image` | On a cache miss, capture a PNG in a temporary WebView and replace it with an RN Image |

For a scrolling report, pass visibility from `FlatList`'s `onViewableItemsChanged`. See the [full list example](README_CN.md#多图列表和静态预览).

```jsx
<RNEChartsPro
  height={220}
  option={item.option}
  active={visible.has(item.id)}
  renderMode="svg-click-to-webview"
/>
```

- Setting `active={false}` preserves row height, cancels queued work and unmounts the chart. Reactivation uses the current option and resets tap-to-activate charts to their preview.
- SVG generation starts at most one uncached chart per frame. A complex chart can still block the JS thread. SVG previews support JS functions and ECharts templates. Use `image` for WebView extensions or string functions.
- Up to two PNG captures run concurrently. Capture waits for ECharts to load and repaint images. Once images are ready, it uses the current frame if animation prevents `finished` for one second. Cross-origin images must allow anonymous CORS requests. Image load failures and snapshot timeouts trigger `onChartError` without caching a partial image. Each in-memory cache holds up to 32 entries and skips oversized results. Reuse unchanged option and configuration objects, then replace them when the data changes.
- Set `updateInterval={100}` to batch WebView option prop changes within 100 ms (default 0). Before the WebView is ready, only consecutive prop updates are batched, preserving their order relative to commands. For a partial update give the series a stable ID, then call `ref.current?.setNewOption({ series: [{ id: "sales", data }] }, { lazyUpdate: true })`. Imperative commands run in order.
- The ref is attached only while an interactive WebView is mounted. Update static charts through the option prop. Handle render and snapshot failures with `onChartError`. Instance queries reject on errors, unload or a 10-second timeout.

## Documentation
[react-native-echarts-pro-docs](https://supervons.github.io/react-native-echarts-pro-docs/)

# Contributors

[@supervons](https://github.com/supervons)

[@ljh257110](https://github.com/ljh257110)

[@congshengwu](https://github.com/congshengwu)

[@RengeRenge](https://github.com/RengeRenge)

[@ivantrejo41](https://github.com/ivantrejo41)
