"""Converte os arquivos Markdown em docs/ para JSON em site/data/."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
DATA_DIR = ROOT / "site" / "data"

HEADING_H4_RE = re.compile(r"^####\s+(.+?)\s*$")
ITALIC_LINE_RE = re.compile(r"^_(.+?)_\s*$")
BOLD_FIELD_RE = re.compile(r"^\*\*(.+?):\*\*\s*(.+?)\s*$")
LEVEL_SPELL_RE = re.compile(r"^Level\s+(\d+)\s+([A-Za-z]+)\s*\(([^)]+)\)$")
CANTRIP_SPELL_RE = re.compile(r"^([A-Za-z]+)\s+Cantrip\s*\(([^)]+)\)$")


def split_h4_sections(text: str, start_marker: str) -> list[tuple[str, list[str]]]:
    """Divide o texto a partir de `start_marker` em blocos iniciados por `####`."""
    lines = text.splitlines()
    started = False
    sections: list[tuple[str, list[str]]] = []
    current_name: str | None = None
    current_lines: list[str] = []

    for line in lines:
        if not started:
            if line.strip() == start_marker:
                started = True
            continue

        match = HEADING_H4_RE.match(line)
        if match:
            if current_name is not None:
                sections.append((current_name, current_lines))
            current_name = match.group(1)
            current_lines = []
        elif current_name is not None:
            current_lines.append(line)

    if current_name is not None:
        sections.append((current_name, current_lines))

    return sections


def parse_spell_meta(subtitle: str) -> dict[str, object]:
    """Extrai nível, escola e classes da linha de subtítulo da magia."""
    level_match = LEVEL_SPELL_RE.match(subtitle)
    if level_match:
        return {
            "level": int(level_match.group(1)),
            "school": level_match.group(2),
            "classes": [c.strip() for c in level_match.group(3).split(",")],
        }

    cantrip_match = CANTRIP_SPELL_RE.match(subtitle)
    if cantrip_match:
        return {
            "level": 0,
            "school": cantrip_match.group(1),
            "classes": [c.strip() for c in cantrip_match.group(2).split(",")],
        }

    return {}


def parse_spells(path: Path) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_h4_sections(text, "## Spell Descriptions")
    field_map = {
        "Casting Time": "castingTime",
        "Range": "range",
        "Components": "components",
        "Duration": "duration",
    }

    spells: list[dict[str, object]] = []
    for name, lines in sections:
        entry: dict[str, object] = {"name": name}
        body_lines: list[str] = []
        in_body = False

        for line in lines:
            stripped = line.strip()
            if not in_body:
                if not stripped:
                    continue
                if "subtitle" not in entry:
                    italic = ITALIC_LINE_RE.match(stripped)
                    if italic:
                        subtitle = italic.group(1)
                        entry["subtitle"] = subtitle
                        entry.update(parse_spell_meta(subtitle))
                        continue
                field = BOLD_FIELD_RE.match(stripped)
                if field and field.group(1) in field_map:
                    entry[field_map[field.group(1)]] = field.group(2)
                    continue
                in_body = True
            body_lines.append(line)

        entry["description"] = "\n".join(body_lines).strip()
        spells.append(entry)

    return spells


def parse_feats(path: Path) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_h4_sections(text, "## Feat Descriptions")

    feats: list[dict[str, object]] = []
    for name, lines in sections:
        entry: dict[str, object] = {"name": name}
        body_lines: list[str] = []
        in_body = False

        for line in lines:
            stripped = line.strip()
            if not in_body:
                if not stripped:
                    continue
                if "category" not in entry:
                    italic = ITALIC_LINE_RE.match(stripped)
                    if italic:
                        entry["category"] = italic.group(1)
                        continue
                in_body = True
            if stripped.startswith("### "):
                continue
            body_lines.append(line)

        entry["description"] = "\n".join(body_lines).strip()
        feats.append(entry)

    return feats


def parse_magic_items(path: Path) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_h4_sections(text, "## Magic Items A–Z")

    items: list[dict[str, object]] = []
    for name, lines in sections:
        entry: dict[str, object] = {"name": name}
        body_lines: list[str] = []
        in_body = False

        for line in lines:
            stripped = line.strip()
            if not in_body:
                if not stripped:
                    continue
                if "subtitle" not in entry:
                    italic = ITALIC_LINE_RE.match(stripped)
                    if italic:
                        entry["subtitle"] = italic.group(1)
                        continue
                in_body = True
            body_lines.append(line)

        entry["description"] = "\n".join(body_lines).strip()
        items.append(entry)

    return items


def write_json(path: Path, data: list[dict[str, object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    spells = parse_spells(DOCS_DIR / "spells.md")
    feats = parse_feats(DOCS_DIR / "feats.md")
    magic_items = parse_magic_items(DOCS_DIR / "magic-items.md")

    write_json(DATA_DIR / "spells.json", spells)
    write_json(DATA_DIR / "feats.json", feats)
    write_json(DATA_DIR / "magic-items.json", magic_items)

    print(f"spells.json: {len(spells)} registro(s)")
    print(f"feats.json: {len(feats)} registro(s)")
    print(f"magic-items.json: {len(magic_items)} registro(s)")


if __name__ == "__main__":
    main()
