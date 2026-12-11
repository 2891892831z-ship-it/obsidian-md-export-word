// @ts-nocheck
// 测试专用出口：导出预览的纯逻辑与 DOM 处理函数。
// obsidian 在测试中被 stub（见 scripts/test-preview.mjs）。
export {
  PLACEHOLDER_PATTERN,
  annotateCitationAnchors,
  buildPreviewCss,
  applyEqRowLayout,
  applyFigureCaptionNumbers,
  applyTableCaptions,
  applyTableNoteStyle,
  collectEnTableCaptions,
  countLabelNumbers,
  keyIndexAtOffset,
  replaceCrossReferences,
  resolvePreviewClickAction,
  stripCellAlignment
} from "./preview";
export { tableRowCuts } from "./preview-tables";
export { preparePreviewBibliography } from "./preview-bibliography";
export { parsePreviewImageWidth } from "./preview-logic";
export { fixCitationLanguageDoc, fixResidualCrossrefsDoc, normalizeLocalPreviewImagePaths, renderCrossReferences, smartTableColumnsDoc } from "./preview-logic";
export { applyPreviewImageWidths, resolvePreviewImages, bibliographyPageBlocks, backfillFigureGaps, buildDocTitleHtml, cloneKeepHead, collectTableCaptions, computePageBreaks, detectDocumentLanguage, ensureBundledPandocStyle, entryLanguageType, extractBibEntries, extractCitedKeys, findOrphanTableLabels, isSplittableParagraph, isTableCaptionLine, mapScrollRatio, pandocStyleFallback, parseBibLanguages, planParagraphSplit, resolveStylePath, splitParagraphAt } from "./preview-logic";
