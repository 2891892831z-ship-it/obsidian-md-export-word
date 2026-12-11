# 原子部署插件文件到 Obsidian 插件目录（避免拷贝中途被 Obsidian 读取到残缺文件）
param([string]$SourceDir = ".")
$dest = "C:\Users\wanxi\Desktop\长大\OB知识宝库\.obsidian\plugins\md-export-word"
foreach ($f in @("main.js", "manifest.json", "styles.css", "versions.json")) {
  $src = Join-Path $SourceDir $f
  if (-not (Test-Path $src)) { continue }
  $tmp = Join-Path $dest ($f + ".deploying")
  Copy-Item $src $tmp -Force
  Move-Item $tmp (Join-Path $dest $f) -Force
  Write-Host "deployed $f"
}
Write-Host "完成。请在 Obsidian 中禁用再启用插件（或重启 Obsidian）以加载新代码。"
