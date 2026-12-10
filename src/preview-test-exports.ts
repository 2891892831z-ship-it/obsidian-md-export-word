// @ts-nocheck
// 测试专用出口：从 preview.ts 导出可独立加载的纯逻辑与 DOM 处理函数。
// obsidian 在测试中被 stub（见 scripts/test-preview.mjs）。
export {
  PLACEHOLDER_PATTERN,
  buildPreviewCss,
  collectEnTableCaptions,
  countLabelNumbers,
  applyCitationLanguageFix,
  applyEqRowLayout,
  applyFigureCaptionNumbers,
  applyTableCaptions,
  applyTableNoteStyle,
  replaceCrossReferences,
  stripCellAlignment,
  fixCitationLanguageDoc,
  fixResidualCrossrefsDoc,
  smartTableColumnsDoc
} from "./preview";
