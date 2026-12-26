import type { ForwardRefExoticComponent, RefAttributes } from "react";

export type RenderMode =
  | "canvas"
  | "svg"
  | "svg-static"
  | "svg-click-to-webview"
  | "svg-auto-to-webview"
  | "image";

export interface RNEChartsProRef {
  setNewOption(
    option: object,
    optionSetting?:
      | boolean
      | {
          notMerge?: boolean;
          lazyUpdate?: boolean;
          silent?: boolean;
          replaceMerge?: string | string[];
        }
  ): void;
  dispatchAction(action: object | object[]): void;
  getInstance<T = any>(functionName: string, params?: any): Promise<T>;
}

export interface RNEChartsProProps {
  option: object;
  height?: number;
  width?: number;
  /** False unmounts the chart while preserving the layout of the row. */
  active?: boolean;
  /** Milliseconds to batch option prop changes in a live WebView. Default 0. */
  updateInterval?: number;
  renderMode?: RenderMode;
  fontFamilies?: Array<{ fontName: string; fontFile: string }>;
  themeName?: string;
  extension?: string[];
  customMapData?: object;
  webViewSettings?: any;
  backgroundColor?: string;
  formatterVariable?: object;
  eventActions?: Record<string, (params: any) => void>;
  enableParseStringFunction?: boolean;
  legendSelectChanged?(name: string): void;
  onDataZoom?(): void;
  onPress?(params: any): void;
  tooltipEvent?(params: any): void;
  onChartError?(error: Error): void;
}

/** The ref is attached only while an interactive WebView is mounted. */
declare const RNEChartsPro: ForwardRefExoticComponent<
  RNEChartsProProps & RefAttributes<RNEChartsProRef>
>;
export default RNEChartsPro;
