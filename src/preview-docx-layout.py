"""Apply the measurements of the paginated preview to its Pandoc DOCX."""

from copy import deepcopy
import json
from pathlib import Path
import sys
from zipfile import ZipFile

from lxml import etree


NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
PAGE_WIDTH = 11906
PAGE_HEIGHT = 16838
CAPTION_STYLES = ("Table Caption", "Preview Figure Caption", "Table Caption EN", "Figure Caption EN")


def w(name):
    return f"{{{NS['w']}}}{name}"


def ensure(parent, name, *, first=False):
    element = parent.find(w(name))
    if element is None:
        element = etree.Element(w(name))
        parent.insert(0 if first else len(parent), element)
    return element


def set_properties(parent, properties):
    for name, attributes in properties.items():
        element = ensure(parent, name)
        element.attrib.clear()
        for key, value in attributes.items():
            element.set(w(key), str(value))


def remove(parent, *names):
    for name in names:
        for element in parent.findall(w(name)):
            parent.remove(element)


def apply_paragraph(ppr, style):
    remove(ppr, "spacing", "ind", "jc", "keepNext", "keepLines", "widowControl", "contextualSpacing")
    align = {"justify": "both", "start": "left", "end": "right"}.get(style["align"], style["align"])
    settings = {
        "spacing": {"before": round(15 * (style["before"] or 0)), "after": round(15 * (style["after"] or 0))},
        "jc": {"val": align if align in ("left", "center", "right", "both") else "left"},
        "keepNext": {"val": 0}, "keepLines": {"val": 0}, "widowControl": {"val": 0},
    }
    if style["lineHeight"]:
        # Allow an inline image or formula taller than one text line to expand the line.
        settings["spacing"].update(line=round(15 * style["lineHeight"]), lineRule="atLeast")
    indent = round(15 * (style["indent"] or 0))
    settings["ind"] = {"left": 0, "right": 0, "firstLine": max(0, indent)}
    if indent < 0:
        settings["ind"] = {"left": -indent, "right": 0, "hanging": -indent}
    set_properties(ppr, settings)


def apply_font(rpr, layout, font_size):
    remove(rpr, "rFonts", "sz", "szCs")
    fonts = {key: layout["westernFont"] for key in ("ascii", "hAnsi", "cs")}
    fonts["eastAsia"] = layout["eastAsiaFont"]
    size = round(font_size * 1.5)
    set_properties(rpr, {"rFonts": fonts, "sz": {"val": size}, "szCs": {"val": size}})


def apply_styles(styles, layout):
    specs = layout["paragraphStyles"]
    names = {}
    for style in styles.findall(w("style")):
        name_node = style.find(w("name"))
        if name_node is None:
            continue
        name = name_node.get(w("val"), "")
        names[name] = style.get(w("styleId"))
        if name in specs:
            apply_paragraph(ensure(style, "pPr"), specs[name])
            apply_font(ensure(style, "rPr"), layout, specs[name]["fontSize"])
        if name in layout["characterStyles"]:
            colors = layout["characterStyles"][name]
            props = ensure(style, "rPr")
            if colors.get("foreground"):
                set_properties(props, {"color": {"val": colors["foreground"]}})
            if colors.get("background"):
                set_properties(props, {"shd": {"val": "clear", "fill": colors["background"]}})
            if colors.get("underline"):
                set_properties(props, {"u": {"val": colors["underline"]}})
    return names


def set_table_widths(table, spec, content_width, styles, layout):
    rows = table.findall(w("tr"))
    if len(rows) != spec["rows"]:
        raise ValueError("The Word table is missing rows from the preview")
    props = ensure(table, "tblPr", first=True)
    width = min(content_width, round(spec["width"] * 15))
    set_properties(props, {
        "tblW": {"type": "dxa", "w": width},
        "tblInd": {"type": "dxa", "w": 0},
        "tblLayout": {"type": "fixed"},
        "jc": {"val": "center"},
    })
    margins = ensure(props, "tblCellMar")
    set_properties(margins, {side: {"type": "dxa", "w": round(value * 15)}
                             for side, value in zip(("top", "right", "bottom", "left"), spec["padding"])})
    borders = ensure(props, "tblBorders")
    set_properties(borders, {side: {"val": "single", "sz": 12, "color": "000000"} for side in ("top", "bottom")})
    set_properties(borders, {side: {"val": "nil"} for side in ("left", "right", "insideH", "insideV")})
    grid = table.findall(f"{w('tblGrid')}/{w('gridCol')}")
    columns = spec["columns"]
    if columns and len(columns) != len(grid):
        raise ValueError("The Word table columns differ from the preview")
    widths = columns or [int(col.get(w("w"), "1")) or 1 for col in grid]
    total = sum(widths)
    boundaries = [0]
    cumulative = 0
    for grid_column, proportion in zip(grid, widths):
        cumulative += proportion
        boundaries.append(round(width * cumulative / total))
        grid_column.set(w("w"), str(boundaries[-1] - boundaries[-2]))
    for index, row in enumerate(rows):
        row_props = ensure(row, "trPr", first=True)
        remove(row_props, "tblHeader")
        set_properties(row_props, {"cantSplit": {"val": 1}})
        before = row_props.find(w("gridBefore"))
        start = int(before.get(w("val"), "0")) if before is not None else 0
        for cell in row.findall(w("tc")):
            cell_props = ensure(cell, "tcPr", first=True)
            span = cell_props.find(w("gridSpan"))
            stop = start + (int(span.get(w("val"), "1")) if span is not None else 1)
            set_properties(cell_props, {"tcW": {"type": "dxa", "w": boundaries[stop] - boundaries[start]}, "vAlign": {"val": "center"}})
            if index + 1 == spec["headers"]:
                set_properties(ensure(cell_props, "tcBorders"), {"bottom": {"val": "single", "sz": 6, "color": "000000"}})
            for paragraph in cell.findall(w("p")):
                ppr = ensure(paragraph, "pPr", first=True)
                if "Preview Cell" in styles:
                    set_properties(ppr, {"pStyle": {"val": styles["Preview Cell"]}})
                apply_paragraph(ppr, layout["paragraphStyles"]["Preview Cell"])
                for run in paragraph.findall(".//" + w("r")):
                    rpr = ensure(run, "rPr", first=True)
                    if index < spec["headers"]:
                        set_properties(rpr, {"b": {"val": 0}})
                    apply_font(rpr, layout, layout["paragraphStyles"]["Preview Cell"]["fontSize"])
            start = stop


def set_section_orientation(section, orientation):
    width, height = (PAGE_HEIGHT, PAGE_WIDTH) if orientation == "landscape" else (PAGE_WIDTH, PAGE_HEIGHT)
    set_properties(section, {"pgSz": {"w": width, "h": height, "orient": orientation}})
    return width


def mark_section_end(marker, previous, section):
    properties = deepcopy(section)
    if previous is not None and previous.tag == w("p"):
        ensure(previous, "pPr", first=True).append(properties)
        marker.getparent().remove(marker)
    else:
        # A table cannot carry a section break. Keep the required paragraph below it short.
        marker[:] = []
        ppr = ensure(marker, "pPr")
        set_properties(ppr, {"spacing": {"before": 0, "after": 0, "line": 1, "lineRule": "exact"}})
        ppr.append(properties)


def number_equations(block, prefix, content_width):
    equations = 0
    for text in block.xpath(".//w:t", namespaces=NS):
        if not (text.text or "").startswith(prefix + "EQ"):
            continue
        number = text.text[len(prefix + "EQ"):]
        run = text.getparent()
        paragraph = run.getparent()
        ppr = ensure(paragraph, "pPr", first=True)
        tabs = ensure(ppr, "tabs")
        for align, position in (("center", content_width // 2), ("right", content_width)):
            tab = etree.SubElement(tabs, w("tab"))
            tab.set(w("val"), align)
            tab.set(w("pos"), str(position))
        leading = etree.Element(w("r"))
        etree.SubElement(leading, w("tab"))
        ppr.addnext(leading)
        text.addprevious(etree.Element(w("tab")))
        text.text = number
        equations += 1
    return equations


def apply_document(document, styles, layout):
    body = document.find(w("body"))
    section = body.find(w("sectPr"))
    margins = {side: round(value * 15) for side, value in layout["margins"].items()}
    horizontal_margins = margins["left"] + margins["right"]
    orientations = layout["pageOrientations"]
    if not orientations or len(orientations) != layout["pageCount"] or set(orientations) - {"portrait", "landscape"}:
        raise ValueError("Invalid preview page orientations")
    remove(section, "headerReference", "titlePg", "pgNumType")
    for footer in section.findall(w("footerReference")):
        if footer.get(w("type")) != "default":
            section.remove(footer)
    content_width = set_section_orientation(section, orientations[0]) - horizontal_margins
    if len(set(orientations)) > 1:
        remove(section, "type")
        section_type = etree.Element(w("type"))
        section_type.set(w("val"), "nextPage")
        section.find(w("pgSz")).addprevious(section_type)
    set_properties(section, {
        "pgMar": {**margins, "header": 0, "footer": round(margins["bottom"] / 2.5), "gutter": 0},
    })
    prefix = layout["prefix"]
    caption_ids = {styles[name] for name in CAPTION_STYLES if name in styles}
    for ppr in body.xpath(".//w:pPr[w:pStyle]", namespaces=NS):
        if ppr.find(w("pStyle")).get(w("val")) in caption_ids:
            remove(ppr, "ind", "jc")
            set_properties(ppr, {"ind": {"left": 0, "right": 0, "firstLine": 0}, "jc": {"val": "center"}})
    page_breaks = 0
    page_index = 0
    pending_break = False
    pending_table = None
    table_count = 0
    equations = 0
    previous_content = None
    for block in list(body):
        if block.tag == w("p"):
            text = "".join(block.xpath(".//w:t/text()", namespaces=NS))
            if text == prefix + "PAGE":
                page_index += 1
                orientation = orientations[page_index]
                if orientation != orientations[page_index - 1]:
                    mark_section_end(block, previous_content, section)
                    content_width = set_section_orientation(section, orientation) - horizontal_margins
                    page_breaks += 1
                else:
                    pending_break = True
                    body.remove(block)
                continue
            if text.startswith(prefix + "TABLE"):
                pending_table = int(text[len(prefix + "TABLE"):])
                body.remove(block)
                continue
            if pending_break:
                set_properties(ensure(block, "pPr", first=True), {"pageBreakBefore": {"val": 1}})
                pending_break = False
                page_breaks += 1
            previous_content = block
        elif block.tag == w("tbl"):
            if pending_table is None:
                raise ValueError("Could not locate a table in the paginated preview")
            set_table_widths(block, layout["tables"][pending_table], content_width, styles, layout)
            pending_table = None
            table_count += 1
            previous_content = block
            if pending_break:
                paragraph = etree.Element(w("p"))
                ppr = ensure(paragraph, "pPr")
                set_properties(ppr, {"pageBreakBefore": {"val": 1}, "spacing": {"before": 0, "after": 0, "line": 1, "lineRule": "exact"}})
                block.addprevious(paragraph)
                pending_break = False
                page_breaks += 1
        equations += number_equations(block, prefix, content_width)

    image_count = 0
    for details in document.xpath(".//wp:docPr", namespaces=NS):
        title = details.get("title", "")
        if not title.startswith(prefix + "IMAGE"):
            continue
        image = layout["images"][int(title[len(prefix + "IMAGE"):])]
        drawing = details.getparent()
        for extent in drawing.xpath("./wp:extent | .//a:xfrm/a:ext", namespaces=NS):
            extent.set("cx", str(max(1, round(image["width"] * 9525))))
            extent.set("cy", str(max(1, round(image["height"] * 9525))))
        offset = round(image.get("extraWidth", 0) * 15 / 2)
        if offset > 0:
            paragraph = next(details.iterancestors(w("p")), None)
            if paragraph is not None:
                set_properties(ensure(paragraph, "pPr", first=True), {
                    "ind": {"left": -offset, "right": -offset, "firstLine": 0},
                    "jc": {"val": "center"},
                })
        details.set("title", image["title"])
        image_count += 1

    if (page_index != len(orientations) - 1 or page_breaks != page_index or table_count != len(layout["tables"])
            or image_count != len(layout["images"]) or equations != layout["numberedEquations"]):
        raise ValueError(f"The converted Word file differs from the preview (page breaks: {page_breaks}, "
                         f"tables: {table_count}, images: {image_count}, equations: {equations})")


def preview_footer(archive, document, layout):
    footer = document.find(f"{w('body')}/{w('sectPr')}/{w('footerReference')}")
    if footer is None:
        return {}
    relationship_id = footer.get(f"{{{NS['r']}}}id")
    relationships = etree.fromstring(archive.read("word/_rels/document.xml.rels"))
    target = next(rel.get("Target") for rel in relationships if rel.get("Id") == relationship_id)
    root = etree.Element(w("ftr"), nsmap={"w": NS["w"]})
    paragraph = etree.SubElement(root, w("p"))
    set_properties(ensure(paragraph, "pPr"), {"jc": {"val": "center"}, "spacing": {"before": 0, "after": 0}})
    for field, text in (("PAGE", "1"), (None, " / "), ("NUMPAGES", str(layout["pageCount"]))):
        parent = paragraph
        if field:
            parent = etree.SubElement(paragraph, w("fldSimple"))
            parent.set(w("instr"), field)
        run = etree.SubElement(parent, w("r"))
        apply_font(ensure(run, "rPr"), layout, 12)
        set_properties(ensure(run, "rPr"), {"color": {"val": "4A4A4A"}})
        content = etree.SubElement(run, w("t"))
        content.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
        content.text = text
    return {"word/" + target: xml(root)}


def xml(root):
    return etree.tostring(root, encoding="UTF-8", xml_declaration=True, standalone=True)


def main(source, destination, layout_path):
    layout = json.loads(layout_path.read_text(encoding="utf-8"))
    parser = etree.XMLParser(resolve_entities=False)
    with ZipFile(source) as archive:
        document = etree.fromstring(archive.read("word/document.xml"), parser)
        styles = etree.fromstring(archive.read("word/styles.xml"), parser)
        settings = etree.fromstring(archive.read("word/settings.xml"), parser)
        remove(settings, "evenAndOddHeaders")
        core = etree.fromstring(archive.read("docProps/core.xml"), parser)
        if layout["title"]:
            title_name = "{http://purl.org/dc/elements/1.1/}title"
            title = core.find(title_name)
            if title is None:
                title = etree.SubElement(core, title_name)
            title.text = layout["title"]
        set_properties(settings, {"doNotAutoCompressPictures": {"val": 1}})
        names = apply_styles(styles, layout)
        apply_document(document, names, layout)
        replacements = {
            "word/document.xml": xml(document),
            "word/styles.xml": xml(styles),
            "word/settings.xml": xml(settings),
            "docProps/core.xml": xml(core),
            **preview_footer(archive, document, layout),
        }
        with ZipFile(destination, "w") as output:
            for part in archive.infolist():
                data = replacements.get(part.filename)
                output.writestr(part, data if data is not None else archive.read(part))


if __name__ == "__main__":
    main(*(Path(arg) for arg in sys.argv[1:]))
