"""Targeted regressions for PR #12 and article compatibility."""
import copy
import importlib.util
import os
import tempfile
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
from lxml import etree

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('exporter', root / 'runtime/scripts/md_export_word_template.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

# Bibliography dialog settings: zero left/right, hanging two characters.
from zipfile import ZipFile

for template in (root / 'runtime/Word-Template').glob('*.docx'):
    with ZipFile(template) as archive:
        styles = etree.fromstring(archive.read('word/styles.xml'))
    style_id = m.get_style_id(m.style_id_map(styles), 'Bibliography')
    document = etree.Element(m.W('document'))
    body = etree.SubElement(document, m.W('body'))
    heading = etree.SubElement(body, m.W('p'))
    etree.SubElement(etree.SubElement(heading, m.W('r')), m.W('t')).text = '参考文献'
    config = dict(body_line_spacing=1.5, east_asia_font='SimSun',
                  western_font='Times New Roman', body_size_pt=12)
    m.insert_bibliography_field(document, bibliography_style_id=style_id,
                                format_config=config)
    # Rendered bibliography entries inherit the field paragraph's properties.
    body.append(copy.deepcopy(body[-1]))
    fields = document.xpath('.//w:instrText/text()', namespaces=m.NS)
    other_styles = [etree.tostring(s) for s in styles.findall(m.W('style'))
                    if s.get(m.W('styleId')) != style_id]
    m.patch_bibliography_indents(document, styles, format_config=config)
    indents = document.xpath('.//w:pPr[w:pStyle/@w:val=$sid]/w:ind',
                             namespaces=m.NS, sid=style_id)
    indents += styles.xpath('./w:style[@w:styleId=$sid]/w:pPr/w:ind',
                             namespaces=m.NS, sid=style_id)
    assert len(indents) == 3
    for indent in indents:
        assert indent.get(m.W('hangingChars')) == '200'
        for attribute in ('left', 'right', 'leftChars', 'rightChars'):
            assert indent.get(m.W(attribute)) == '0'
        assert indent.get(m.W('firstLine')) is None
        assert indent.get(m.W('firstLineChars')) is None
        # Allow Latin text to wrap mid-word (DOIs/URLs must not overflow).
        parent_ppr = indent.getparent()
        word_wrap = parent_ppr.find(m.W('wordWrap'))
        assert word_wrap is not None and word_wrap.get(m.W('val')) == '0'
        # OOXML CT_PPr order: wordWrap must precede ind and jc.
        assert parent_ppr.index(word_wrap) < parent_ppr.index(indent)
        jc = parent_ppr.find(m.W('jc'))
        if jc is not None:
            assert jc.get(m.W('val')) == 'both'
            assert parent_ppr.index(word_wrap) < parent_ppr.index(jc)
    assert fields == document.xpath('.//w:instrText/text()', namespaces=m.NS)
    assert other_styles == [etree.tostring(s) for s in styles.findall(m.W('style'))
                            if s.get(m.W('styleId')) != style_id]
    before = etree.tostring(document)
    m.patch_bibliography_indents(document, styles, format_config=config)
    assert before == etree.tostring(document)

# Entry-language split: Chinese entries hang two Chinese characters,
# English-only entries hang two English characters (one character unit,
# since one Chinese character is as wide as two Latin characters).
# GB/T bilingual styles insert Chinese connectors ("和"/"等") even into
# English entries, so the split uses the CJK share instead of presence.
config = dict(body_line_spacing=1.5, east_asia_font='SimSun',
              western_font='Times New Roman', body_size_pt=12)
document = etree.Element(m.W('document'))
body = etree.SubElement(document, m.W('body'))
entry_texts = (
    'Benson S M, Surles T. Carbon dioxide capture and storage[J].',
    'Akbarabadi M, Piri M, 和 Carr N. Relative permeability[J].',
    '张三, 李四. 二氧化碳捕集与封存研究[J]. 岩石学报, 2020.',
    '李四, 王五. Progress of CO2 geological storage[J]. 天然气工业, 2020.',
)
for text in entry_texts:
    paragraph = etree.SubElement(body, m.W('p'))
    paragraph_ppr = etree.SubElement(paragraph, m.W('pPr'))
    etree.SubElement(paragraph_ppr, m.W('pStyle')).set(m.W('val'), 'Bibliography')
    etree.SubElement(etree.SubElement(paragraph, m.W('r')), m.W('t')).text = text
# The bare Zotero field paragraph (no text yet) keeps the default indent.
field_paragraph = etree.SubElement(body, m.W('p'))
field_ppr = etree.SubElement(field_paragraph, m.W('pPr'))
etree.SubElement(field_ppr, m.W('pStyle')).set(m.W('val'), 'Bibliography')
styles = etree.Element(m.W('styles'))
bibliography_style = etree.SubElement(styles, m.W('style'))
bibliography_style.set(m.W('styleId'), 'Bibliography')
etree.SubElement(bibliography_style, m.W('name')).set(m.W('val'), 'Bibliography')
m.patch_bibliography_indents(document, styles, format_config=config)
indents = document.xpath('.//w:pPr[w:pStyle/@w:val=$sid]/w:ind',
                         namespaces=m.NS, sid='Bibliography')
assert len(indents) == 5
assert [indent.get(m.W('hangingChars')) for indent in indents] == [
    '100', '100', '200', '200', '200']
assert indents[0].get(m.W('hanging')) == str(int(round(12 * 1 * 20)))
assert indents[2].get(m.W('hanging')) == str(int(round(12 * 2 * 20)))
assert indents[4].get(m.W('hanging')) == str(int(round(12 * 2 * 20)))

body_text = {"t": "Para", "c": [{"t": "Str", "c": "Main text"}]}
appendix = {"t": "Header", "c": [1, ["appendix", [], []], [{"t": "Str", "c": "Appendix"}]]}
existing = {"t": "Header", "c": [2, ["refs-heading", [], []], [{"t": "Str", "c": "References"}]]}
entry = {"t": "Para", "c": [{"t": "Str", "c": "Manual reference"}]}
for language, label in (("zh-CN", "参考文献"), ("en-US", "Reference")):
    ast = {"blocks": [copy.deepcopy(body_text)]}
    assert m.prepare_bibliography(ast, {"document_language": language})
    assert ast["blocks"][-1]["c"][0] == 1
    assert m.stringify_inlines(ast["blocks"][-1]["c"][2]) == label
ast = {"blocks": [body_text, existing, appendix]}
assert m.prepare_bibliography(ast, {"document_language": "en-US"})
assert ast["blocks"] == [body_text, existing, appendix]
ast = {"blocks": [body_text, existing, entry, appendix]}
assert not m.prepare_bibliography(ast, {"document_language": "en-US"})
assert ast["blocks"][2]["c"][1] == [entry] and ast["blocks"][-1] == appendix
ast = {"blocks": [body_text, existing, entry, appendix]}
assert not m.prepare_bibliography(ast, {"include_bibliography": False})
assert ast["blocks"] == [body_text, appendix]

cases = [
    ('---\ntitle: Article\n---\n# Article\n\n# Background\n\n# Methods\n', 'Article', True),
    ('---\ntitle: Thesis\n---\n# 第1章 绪论\n\n# 第2章 方法\n', 'Thesis', False),
    ('---\ntitle: Thesis\n---\n# Chapter I Introduction\n', 'Thesis', False),
    ('---\ntitle: Article\n---\n# Abstract\n\n# Methods\n', 'Article', False),
    ('---\ntitle: Metadata\n---\n````markdown\n# Chapter 1 Fake\n```\n# Fake again\n````\n<!--\n# Chapter 2 Comment\n-->\n$$\n# Chapter 3 Math\n$$\n# Actual title\n', 'Actual title', True),
]
cases.append(('---\ntitle: Metadata\n---\n```\n<!--\n%%\n$$\n# Fake\n```\n# Actual title\n', 'Actual title', True))
for text, title, suppressed in cases:
    result, actual, removed = m.suppress_frontmatter_title_when_h1_exists(text)
    assert (actual, removed) == (title, suppressed), (actual, removed)
    if suppressed:
        assert '\ntitle:' not in result
    else:
        assert result == text

for title in ['图1-1: 题名', '图 1.2 题名', 'Figure 2–3 Caption', 'Table 3—2 Caption', '图1 题名', '图1：题名']:
    assert m.valid_caption_text(title, ('图', 'Figure', 'Table')), title
for title in ['图 1- Caption', 'Figure Caption', '图 1-2', '图1-']:
    assert not m.valid_caption_text(title, ('图', 'Figure', 'Table')), title

assert m.visible_markdown_heading('2026 年 CO<sub>2</sub>赋存测试 ##') == '2026 年 CO2赋存测试'
assert m.visible_markdown_heading('**m<sup>3</sup>** a<b') == 'm3 a<b'

citations = [{'citationId': key, 'citationMode': {'t':'NormalCitation'}} for key in ['sec:intro', 'lst:code', 'fig:a', 'tbl:a', 'eq:a', 'real']]
ast = {'meta':{}, 'blocks':[{'t':'Para', 'c':[{'t':'Cite', 'c':[citations, []]}]}]}
assert m.ast_inventory(ast)['citekeys'] == ['real']
assert m.ast_inventory(ast)['citation_clusters'] == 1
crossrefs = copy.deepcopy(ast)
crossrefs['blocks'][0]['c'][0]['c'][0] = citations[:-1]
assert m.ast_inventory(crossrefs)['citation_clusters'] == 0
assert m.unresolved_citation_cluster_count(crossrefs, {'sec:intro','lst:code'}) == 0

# Locale overrides are removed only from the Pandoc child process.
with tempfile.TemporaryDirectory() as temporary:
    folder = Path(temporary)
    output = folder / '输出.docx'
    def fake_run(command, **kwargs):
        assert 'LC_ALL' not in kwargs['env']
        assert 'LC_CTYPE' not in kwargs['env']
        assert kwargs['env']['LANG'] == 'zh_CN.UTF-8'
        assert str(folder / '中文稿件.md') in command
        squeeze = command.index(str(folder / 'squeeze.lua'))
        assert command[squeeze - 1] == '--lua-filter'
        assert command.index(str(folder / 'crossref')) < squeeze
        output.touch()
        return SimpleNamespace(returncode=0, stdout='', stderr='')
    with patch.dict(os.environ, {'LC_ALL':'C.UTF-8', 'LC_CTYPE':'C', 'LANG':'zh_CN.UTF-8'}):
        with patch.object(m.subprocess, 'run', side_effect=fake_run):
            m.run_pandoc(pandoc=folder/'pandoc', crossref=folder/'crossref',
                true_scripts=folder/'scripts.lua', cjk_xref_squeeze=folder/'squeeze.lua',
                zotero_filter=folder/'zotero.lua',
                template=folder/'template.docx', input_path=folder/'中文稿件.md',
                input_format='markdown', raw_docx=output, vault_root=folder, md_parent=folder)
        assert os.environ['LC_ALL'] == 'C.UTF-8'
        assert os.environ['LC_CTYPE'] == 'C'

def paragraph(label=None, tail=None):
    p = etree.Element(m.W('p'))
    if label:
        bookmark = etree.SubElement(p, m.W('bookmarkStart'))
        bookmark.set(m.W('name'), 'eq:' + label)
    math = etree.SubElement(etree.SubElement(p, '{'+m.NS['m']+'}oMathPara'), '{'+m.NS['m']+'}oMath')
    for value in ['x = y'] + ([tail] if tail else []):
        etree.SubElement(etree.SubElement(math, '{'+m.NS['m']+'}r'), '{'+m.NS['m']+'}t').text = value
    return p

for modes in [('old','new'), ('new','old'), ('new','new')]:
    doc = etree.Element(m.W('document'))
    body = etree.SubElement(doc, m.W('body'))
    unnumbered = paragraph()
    body.append(unnumbered)
    for i, mode in enumerate(modes):
        body.append(paragraph(str(i), '('+str(i+1)+')' if mode=='old' else None))
    assert m.wrap_numbered_display_equations(doc, max_width_dxa=9000,
        format_config=m.DEFAULT_FORMAT_CONFIG, equation_numbers=[3,7]) == 2
    assert unnumbered.getparent() is body
    assert doc.xpath('.//w:tbl/w:tr/w:tc[2]//w:t/text()', namespaces=m.NS) == ['（3）','（7）']
    assert m.wrap_numbered_display_equations(doc, max_width_dxa=9000,
        format_config=m.DEFAULT_FORMAT_CONFIG, equation_numbers=[3,7]) == 0
print('Thesis regressions: title compatibility, code/comment/math exclusion, chapter captions, crossrefs, mixed equation layouts passed.')
