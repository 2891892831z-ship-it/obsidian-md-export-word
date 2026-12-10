---
date modified: 2026.11.22 16:23:01
---

# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/) 的组织方式和
[Semantic Versioning](https://semver.org/)。

## [Unreleased]

### Fixed

- 修复预览内点击文献引用跳错条目的问题：GB/T 等样式会按引用编号重排同一引用簇内的条目，渲染顺序与书写顺序不一致；现改用 citeproc 自带的条目级锚点（link-citations）定位，点哪条跳哪条，不再依赖位置推算。
- 修复不按 Ctrl 点击引用时预览跳到空白处的问题：引用锚点统一指向文献表真实条目 id，未按 Ctrl 时点击不再触发任何跳转。
- 修复预览与导出 PDF 中部分参考文献带下划线的问题：引用统一渲染为纯蓝色、无下划线，与 Word 导出一致；图表编号同样去除常驻下划线（悬停提示保留）。
- 优化预览导出 PDF 的分页：打印页高改为与 A4 精确相等的 297mm（旧的 1123px 会逐页累积约 0.5px 漂移，产生窄条空白页或分割线漂移）；末页不再多出一张空白页；分页测量改用相邻元素实际堆叠位置（计入外边距折叠）；超高图片按版心等比缩放，与 Word 导出行为一致。

### Added

- 预览面板与 Markdown 编辑器双向滚动同步：滚动任一侧另一侧按比例跟随（防乒乓、帧节流）；设置页新增开关，默认开启。

### Planned

- 为 Linux 增加独立运行时；
- 把遗留 UI 代码完全迁移为严格 TypeScript；
- 增加模板可视化预览。

## [1.7.0] - 2026-12-10

### Added

- 导出效果演练预览：右侧面板按 A4 纸张近似分页渲染当前笔记，图表/公式/文献编号与三线表、双语题注、页边距等排版与正式导出一致；不生成 Word 文件；
- 预览内交互：Ctrl+点击图表/公式编号跳转到对应位置，点击文献引用跳转到文末文献表条目（黄色高亮 4 秒定位），工具条提供刷新与导出 PDF 按钮，面板内右键菜单同样可用；
- 源笔记保存后约 1.5 秒自动刷新预览，工具条刷新按钮与右键「刷新预览」手动重跑；
- 「预览导出效果」入口：编辑器右键菜单、命令面板、导出模式弹窗与格式设置弹窗（「预览当前格式」）四处可达；
- 智能表格列宽：预览按各列内容长度分配列宽，长文本列不再挤压编号/名称列；
- 公式排版：display 公式居中、编号（式 N）靠右，MathML 字体与正文协调。

### Changed

- 预览格式跟随上次导出使用的格式方案；格式设置弹窗中的「预览当前格式」按弹窗内当前参数即时渲染；
- 英文表题（Table Caption EN）在预览中移到表格上方（中文表题之下），英文图题保持在图下；
- 预览内英文条目的 et al. 按条目语言自动修正（GB/T 中文样式不再误用「等」）。

### Fixed

- 修复预览管线与 pandoc-crossref 组合时全部文献引用回退为原文的问题（预览管线不再加载 crossref，编号改由本地计算注入）。

## [1.6.8] - 2026-11-22

### Changed

- 文献表悬挂缩进按条目语言区分：汉字主导的条目悬挂 2 个中文字符（`hangingChars=200`），拉丁字母主导的条目悬挂 2 个英文字符（一个中文字符宽，`hangingChars=100`）；判定按汉字占字母数比例（阈值 8%）而非是否含汉字，GB/T 双语样式插入英文条目的「和/等」不影响判定；Zotero 文献域占位段落与未渲染条目维持默认两字符悬挂。

### Fixed

- 手动热更新 runtime（如直接替换 runtime-manifest.json）后未重载插件时，“运行时版本与插件版本不一致”不再阻断导出、重着色与 doctor，仅在状态栏提示版本差异；运行时安装完成后的配套校验保持严格。

## [1.6.7] - 2026-11-20

### Added

- 正文引用支持跳转文献表：导出的 Word 中 Ctrl+点击正文引用可跳到文末对应参考文献条目，Zotero 域保持不变；多引用簇按 CSL 分隔符拆分后逐条链接。在 Word 中执行 Zotero Refresh 会重写域结果并丢失链接，重新导出即恢复。

### Changed

- 文献表段落新增 `wordWrap="0"`，允许西文在单词中间换行，修复 DOI/URL 溢出右边界与两端对齐拉花中文字距的问题。

### Fixed

- 正文范围号（如 `0.05%~0.1%`、`500~1000 ppm`）不再被 Pandoc 误配对为下标：`prepare_markdown` 新增 `normalize_markdown_range_tildes()`，`~` 前为数字/百分号且后为数字时自动转义；`CO~2~` 等字母下标记法不受影响。
- GB/T 7714 双语样式下英文文献条目显示「等」而非 "et al."：渲染文献表时对无 `language` 字段且题名/作者均无 CJK 的条目自动推断 `language="en"`，不修改 Zotero 原始数据。

## [1.6.6] - 2026-11-09

### Fixed

- 文献表条目统一使用两字符悬挂缩进。

## [1.6.5] - 2026-11-03

### Fixed

- 双语表题统一排列为中文表题、英文表题、表格、表注；兼容自动编号生成的隐藏书签，保留交叉引用。
- Markdown 标题级别直接对应 Word 标题级别；文档题目使用独立 Title 样式，摘要及章节使用一级标题。
- 一级章节标题字号可单独设置；参考文献标题使用一级标题。

## [1.6.3] - 2026-11-01

### Added

- 新增 `cjk-xref-squeeze.lua`（紧跟 pandoc-crossref 运行）：中文交叉引用前缀与编号之间不留空格（`图 1` → `图1`），图注/表注题名前的冒号改为空格（`图 1: 题名` → `图1 题名`）；英文前缀保留半角空格（`Fig. 1`）。
- `true_scripts.lua` v2：Unicode 上下标字符（CO₂、10⁸、m³、μg·g⁻¹ 等）转换为 Word 原生上下标，图题、表题内同样生效。
- 英文稿件选择中文引用样式时，自动沿用稿件 frontmatter 的 `csl`，避免引用被渲染成全角括号；英文稿件 Zotero 域内字体统一为西文字体。

### Changed

- `document_language` 默认留空，跟随 frontmatter `lang` 判断文档语言。
- 题注编号后可直接接题名（`图1 题名`），但 `图1-` 这类残缺编号仍判为无效。

### Fixed

- 一级标题含 `<sub>`/`<sup>` 等行内 HTML（如 `CO<sub>2</sub>`）时，严格模式不再误报“正文题目数量不一致：期望 1，实际 0”；默认导出文件名也不再带 `<`、`>`。
- 句内引用（`zotero-author-in-text: true`）的域外作者名不再一律追加半角空格：仅当作者名含拉丁字母时保留间隔（`Smith (2024)`），中文作者与全角年份括号之间不再出现多余空格（`李剑等（2024）`），并与 Word 中 Zotero Refresh 后的排布一致。

## [1.6.1] - 2026-10-16

### Added

- 中文稿导出可选择包含或省略已有英文图题／表题，默认包含，支持保存到格式方案；英文稿保留英文题名。
- 在解析后的文档结构中筛选双语英文题注，引用统计与输出保持一致，保留代码示例和其他内容，源 Markdown 不变。

### Changed

- Word 文件名移至导出格式窗口首项，使用整行、54px 高的输入框及 20px 字体。

## [1.6.0] - 2026-10-16

### Added

- 导出窗口可读取本机 Zotero 安装的引用样式，支持自定义数据目录、依赖样式与重新读取。
- 默认先生成可读引文及参考文献，同时保留 Zotero 动态域；也可选择在 Word 中手动刷新。
- 对 Pandoc 不支持的多语言 CSL layout 使用内置 citeproc-js 处理器；此兼容路径需要系统 PATH 中的 Node.js。
- 导出窗口显示实际字体、字号、行距、缩进和引用样式，并支持分别选择中文与英文稿件格式。

### Fixed

- 仅文章总标题居中，其余章节标题左对齐并清除继承缩进。
- 英文稿的字体、标点、首行缩进和两端对齐按英文规则处理；Zotero 文档设置保留实际选中样式。
- 图表及公式交叉引用的名称与编号之间使用普通半角空格；修复拆分 Word run 时重复空格的问题。
- 下一行的图片标签在临时导出副本中与图片保持连接，防止图题编号丢失；不修改原稿。
- 大图缩放为长图题预留空间；图题引用只统计一次，英文正文引文前的正常空格得到保留。

### Notes

- 新安装默认沿用稿件样式，样式列表来自使用者自己的 Zotero；不附带维护者的个人默认设置。
- 渲染失败会明确提示并保留可在 Word 中刷新的域，不静默替换用户选择的样式。

## [1.5.4] - 2026-08-09

### Fixed

- Better BibTeX 返回当前 citekey、同时在 CSL `id` 中保留旧 citekey 时，
  严格模式现在能够识别该别名，并为旧键引用生成可刷新的 Zotero 域，
  不再误报文献缺失或造成引文域数量不一致。
- 英文稿的“首行缩进 2 字符”改按两个半角拉丁字符计算；中文稿继续按
  两个全角汉字计算。严格校验会分别检查物理缩进和东亚字符缩进属性。
- 图注和表注的默认行距由 1.5 倍改为单倍行距，导出预检摘要同步显示
  图表注行距。

## [1.5.3] - 2026-08-02

### Fixed

- English documents declared with `lang: en-US` now use the configured Western
  font in all Word font slots and inherited styles. Refreshed Zotero citation
  fields and bibliography entries therefore keep Times New Roman punctuation.
- English exports now replace inherited Chinese Zotero document preferences
  with the APA English style and normalize citation parentheses to ASCII before
  Word is written, so Zotero Refresh no longer restores full-width brackets.
- Obsidian `==highlight==` markup now becomes native yellow Word highlighting;
  inline HTML `<mark style="background-color:...">...</mark>` spans preserve
  their exact CSS background color as Word shading. Neither form leaves literal
  Markdown or HTML delimiters in the exported document.
- Chinese documents retain the configured East Asian/Western font pairing.

## [1.5.2] - 2026-07-31

### Fixed

- 修复英文所有格和缩写中的弯撇号，以及英文弯引号被错误套用中文字体的
  问题；导出器现在依据相邻文本语言选择字体，并正确处理单独位于 Word run
  中的标点，同时保留中文引号的东亚字体。

## [1.5.1] - 2026-07-30

### Added

- 新增“跟随 Obsidian”“简体中文”和 “English” 三种界面语言模式；切换后，
  设置页、运行时安装窗口和导出窗口会立即更新，无需重启 Obsidian。
- 运行时下载窗口新增实时百分比、下载速度和预计剩余时间；GitHub 未返回
  总大小时仍显示已下载大小和速度。
- 下载窗口支持“后台继续”和“取消下载”。取消仅作用于运行时 ZIP 下载阶段；
  下载完成后进入校验、解压和 Python 环境配置时不再提供取消操作。
- 临时网络错误最多自动重试 3 次，并在重试间保留已完成安装流程的安全边界。
- 安装器会读取 Release 中当前平台的 `SHA256SUMS-<平台>.txt`，在解压前验证
  运行时 ZIP 的 SHA-256；校验不一致时停止安装。

### Changed

- 运行时安装提示由阶段与累计用时通知升级为独立下载窗口；隐藏窗口不会中断
  下载，完成、取消或失败仍会给出 Obsidian 通知。

### Fixed

- 修复 Markdown `####` 三级节标题在导出 Word 时被降级为正文的问题；现在会
  保留为 Word Heading 4，并应用三级节标题格式。
- 修复运行时下载直接使用 Node HTTP 连接、无法继承 Obsidian 系统代理的问题；
  下载与 SHA-256 清单现统一通过 Obsidian 网络层请求，运行时 ZIP 默认按
  4 MB 分块下载，并严格校验每个字节范围。

## [1.4.6] - 2026-07-27

### Fixed

- 修复重复触发运行时安装时，并发流程共用并删除同一临时 ZIP，导致 macOS
  `ditto` 报 `No such file or directory` 的问题。
- 修复新运行时已经通过自检后，临时文件清理失败仍可能误触发回滚的问题。
- 每次安装改用独立临时工作区；安装失败时可靠恢复旧运行时，回滚失败则保留
  备份并在提示中显示路径。

### Changed

- 重复执行安装命令，或由导出、Zotero 引文处理同时触发安装时，复用同一个
  在途任务，不再重复下载或解压。
- 新增插件目录原子安装锁，阻止 BRAT 热重载或多个 Obsidian 窗口同时替换
  同一个运行时；进程异常退出后的陈旧锁会在下次安装时自动恢复。
- 设置页在安装期间禁用仓库、平台、安装和自检控件，并明确显示“正在安装”。
- 下载提示持续显示当前阶段、累计用时和包体积估计；下载超过 5 分钟时给出
  GitHub 网络与 Release 资产检查建议。
- 解压前新增 ZIP 响应格式、原子落盘和文件大小校验，并区分下载、解压、
  Python 环境配置与最终自检错误。
- 新增安装单任务、跨实例锁、超时、唯一工作区和异常响应校验单元测试。

## [1.4.5] - 2026-07-27

### Changed

- 普通导出默认保持 Markdown 中的图片位置，不再自动移动图片后的正文。
- 导出格式窗口顶部新增“保持图片原位（默认）”与“自动回填分页空白”按钮，
  每次导出都能直接确认或切换图片分页方式。
- 新增独立命令
  `Export current Markdown to Word (auto-fill figure page gaps)`，可在
  Obsidian 快捷键设置中单独绑定；原导出命令保留原 ID，并明确为保持图片位置。
- CMD/直接 Python 导出同样默认关闭图片回填，只有显式配置后才启用。
- 跨平台烟雾测试同时覆盖“默认不移动”和“显式启用回填”两种行为。

## [1.4.4] - 2026-07-27

### Fixed

- 修复大图分页回填时把中文图名、英文图名误当正文提前到图片前的问题。
- 中英文图名、图注和跨引用书签现在作为同一图块处理，不会被分页回填拆散。
- Markdown 同时包含图片替代文字和显式中英文图名时，自动清理 Pandoc
  生成的重复图名；只修改导出副本，不修改源 Markdown。
- 新增双语图名、双语图注与跨引用书签组合的回归测试。

## [1.4.3] - 2026-07-27

### Added

- 新增“图片换页自动回填”，默认开启。较大图片在当前页放不下时，
  导出器会把图片后同一小节的连续正文提前到图片前，填补原本的大段空白；
  不跨越标题、表格、公式、图注或另一张图片，也不修改源 Markdown。
- 纵向超高图片会按版心建议高度等比例缩放，为图题和短图注保留空间。
- 导出进度和成功摘要新增纵向缩放图片数、回填图片数及提前正文段数。
- 新增大图分页跨平台回归测试，校验正文回填、章节边界、纵向高度上限和
  Markdown 哈希不变。

## [1.4.2] - 2026-07-27

### Added

- 新增命令 “Reapply blue Zotero citations to exported Word”。Zotero Refresh
  后可选择当前 Markdown 同目录的 Word，一键生成时间戳副本；正文
  `ZOTERO_ITEM` 引文恢复为蓝色，文末 `ZOTERO_BIBL` 参考文献保持黑色。
- 引文着色只修改 DOCX 中的显示格式，不删除 Zotero 域，也不覆盖源 Word；
  Windows 与 macOS 使用同一套 OOXML 处理和自动校验。

## [1.4.1] - 2026-07-27

### Fixed

- 严格模式不再把合法的英文 `Fig.`、`Figure` 和 `Table` 图表题误判为
  中文格式错误。
- 图表题校验不再与 Zotero 严格/兼容模式绑定，并会读取 Markdown
  `figureTitle`、`tableTitle` 元数据中的自定义题名前缀。
- 新增“严格模式 + 英文 Figure/Table”真实 Word 回归测试。

### Added

- 导出进度窗口中的实时过程支持鼠标选择和系统复制。
- 运行中和成功后可一键复制当前过程；失败后可一键复制完整错误日志。
- 失败窗口新增“打开日志文件”，Windows 与 macOS 均可直接调用默认应用。

### Changed

- 图表题校验失败时，日志会同时列出实际题名与本次允许的题名前缀。
- 跨平台运行时烟雾测试新增严格模式英文表题回归场景。

## [1.4.0] - 2026-07-26

### Added

- 新增 macOS Apple Silicon（arm64）与 macOS Intel（x64）独立运行时。
- 插件自动识别 Windows/macOS 与 CPU 架构，也可在设置中手动选择运行时。
- 新增跨平台 Python 环境自检、macOS 安装脚本和 Finder 双击导出入口。
- GitHub Actions 在 Windows x64、macOS arm64、macOS x64 三个平台执行
  真实导出烟雾测试并分别构建运行时。

### Changed

- 插件直接调用私有 Python 导出器，不再把 Windows CMD 作为必经入口。
- 自动打开 Word 在 Windows 使用系统文件关联，在 macOS 使用 `open`。
- 运行时资产名称包含操作系统与 CPU 架构，避免用户下载错误版本。
- 运行时安装采用临时目录、平台清单校验和失败回滚。

## [1.3.1] - 2026-07-26

### Changed

- 导出和自动自检成功后默认自动打开生成的 Word，可在插件设置中关闭。
- 导出过程改为 Obsidian 实时进度窗口，成功时不再生成日志文件。

### Added

- 失败时生成独立 `导出失败.log.txt`，包含异常信息和插件捕获的进程输出。
- 发布流程同时验证成功导出和预期失败两条路径，并保留 CI 的 Obsidian 库根标记。
- Word 文件名默认使用 Markdown 文章一级标题，并可在导出窗口中直接修改。
- 同名 Word 自动添加年月日与时间戳另存，保留已有文件不被覆盖。

## [1.3.0] - 2026-07-26

### Added

- 可由 BRAT 安装的标准 Obsidian 插件资产；
- 同版本 Windows 运行时 Release 资产；
- 插件内运行时安装、修复和环境自检；
- 独立用户模板目录；
- 严格/兼容 Zotero 模式；
- 可保存的格式预设；
- GitHub CI、Release、Issue 和 PR 模板；
- 完整中文安装、使用、迁移和故障排查文档。

### Changed

- 所有运行路径改为插件相对路径；
- Python 改为插件私有虚拟环境优先；
- 不再依赖个人 Obsidian 库目录或 Codex 运行时。
