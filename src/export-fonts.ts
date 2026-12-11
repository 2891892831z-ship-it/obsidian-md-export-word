export const DEFAULT_EAST_ASIA_FONT = "宋体";
export const DEFAULT_WESTERN_FONT = "Times New Roman";

export const EAST_ASIA_FONTS = [
  DEFAULT_EAST_ASIA_FONT, "黑体", "楷体", "仿宋", "微软雅黑", "等线", "思源宋体", "思源黑体",
  "PingFang SC", "Noto Serif CJK SC", "Noto Sans CJK SC"
];

export const WESTERN_FONTS = [
  DEFAULT_WESTERN_FONT, "Arial", "Calibri", "Cambria", "Aptos", "Georgia", "Garamond",
  "Palatino Linotype", "Helvetica", "Verdana"
];

export function effectiveEastAsiaFont(config: {
  east_asia_font?: string;
  western_font?: string;
  use_east_asia_font_in_english?: boolean;
}, english: boolean): string {
  return english && config.use_east_asia_font_in_english !== true
    ? config.western_font || DEFAULT_WESTERN_FONT
    : config.east_asia_font || DEFAULT_EAST_ASIA_FONT;
}
