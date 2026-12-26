
# react-native-echarts-pro
[![NPM Version](https://img.shields.io/npm/v/react-native-echarts-pro.svg?style=flat)](https://www.npmjs.com/package/react-native-echarts-pro)
[![NPM Version](https://img.shields.io/npm/dm/react-native-echarts-pro.svg?style=flat)](https://www.npmjs.com/package/react-native-echarts-pro)
[![license](https://img.shields.io/badge/license-MIT%20License-00AAAA.svg)](https://github.com/supervons/react-native-echarts-pro/blob/master/LICENSE)

[English](/README.md "english readme")  简体中文
###  基于 Apache ECharts 并支持各种图表、地图的 React-Native 图表库.

# 预览
## 基础
<img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/pieDemo.png" alt="iOS基本使用" height="500" align="bottom" /><img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/pieDemo_android.png" alt="androd基本使用"  height="500" align="bottom"/>

## 地图
<img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/mapDemo.png" alt="iOS地图图片" height="500" align="bottom" /><img style={{height:400}} src="https://cdn.jsdelivr.net/gh/supervons/ImageLibrary@v1.0.0/react-native-echarts-pro/mapDemo_android.png" alt="android地图图片" height="500" align="bottom" />


## 开始

```sh
npm install react-native-echarts-pro react-native-webview react-native-svg echarts@^5.4.2
```

在你的RN项目中接入 `Apache ECharts` 非常简单，查看 [开始文档](https://supervons.github.io/react-native-echarts-pro-docs/zh-cn/docs/intro)。

## 多图列表和静态预览

| `renderMode` | WebView 创建时机 | 适用场景 |
| --- | --- | --- |
| `canvas`（默认）、`svg` | 挂载时 | 可交互图表 |
| `svg-static` | 全程不创建 | 只读报表，使用 ECharts SSR 和 `react-native-svg` |
| `svg-click-to-webview` | 首次点击时 | 先显示静态 SVG，点击后切换到交互图表 |
| `svg-auto-to-webview` | 挂载时 | 用 SVG 覆盖加载过程，首次绘制后移除预览 |
| `image` | PNG 缓存未命中时 | 临时创建 WebView 截图，完成后释放并显示 RN Image |

列表里可用 `active` 控制可见项。`active={false}` 只保留布局高度，卸载图表并取消排队任务。再次激活时使用最新的 `option`，点击模式会回到预览状态。

```jsx
import React, { useRef, useState } from "react";
import { FlatList } from "react-native";
import RNEChartsPro from "react-native-echarts-pro";

function Report({ charts }) {
  const [visible, setVisible] = useState(new Set());
  const onChange = useRef(({ viewableItems }) => {
    setVisible(new Set(viewableItems.map(({ item }) => item.id)));
  }).current;

  return (
    <FlatList
      data={charts}
      keyExtractor={(item) => String(item.id)}
      extraData={visible}
      onViewableItemsChanged={onChange}
      renderItem={({ item }) => (
        <RNEChartsPro
          option={item.option}
          height={220}
          active={visible.has(item.id)}
          renderMode="svg-click-to-webview"
        />
      )}
    />
  );
}
```

- SVG 每帧最多生成一张新预览，单张复杂图仍会占用 JS 线程。预览支持 JS 函数和 ECharts 模板，不执行 WebView 扩展或字符串函数。依赖浏览器环境的图表可用 `image`。
- PNG 同时最多有两个截图任务。截图会等待 ECharts 加载图片并重绘。图片就绪后，若动画持续 1 秒仍未触发 `finished`，则截取当前画面。跨域图片需允许匿名 CORS 请求。图片加载失败或截图超时会触发 `onChartError`，不缓存失败结果。SVG 和 PNG 各自最多缓存 32 项，超出大小限制的结果仅显示。缓存按对象引用和尺寸区分，请复用未变化的 `option` 和配置对象，数据变化时传入新对象。
- 交互模式可设 `updateInterval={100}` 合并 100ms 内的 `option` 属性更新，默认值为 0。WebView 就绪前只合并相邻的属性更新，保留更新与命令的先后顺序。需要局部更新时，给初始系列指定相同的 `id`，再调用 `ref.current?.setNewOption({ series: [{ id: "sales", data }] }, { lazyUpdate: true })`。命令按顺序执行，不会合并。
- 只有交互 WebView 挂载时 `ref.current` 才可用。静态模式通过 `option` 更新。图表加载、绘制或截图失败可通过 `onChartError` 处理。`getInstance` 查询失败、图表卸载或超过 10 秒无响应时 Promise 会被拒绝。

## 详细文档
[react-native-echarts-pro-docs](https://supervons.github.io/react-native-echarts-pro-docs/zh-cn/)

## 贡献者

[@supervons](https://github.com/supervons)

[@ljh257110](https://github.com/ljh257110)

[@congshengwu](https://github.com/congshengwu)

[@RengeRenge](https://github.com/RengeRenge)

[@ivantrejo41](https://github.com/ivantrejo41)
