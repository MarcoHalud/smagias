"""Converte os arquivos Markdown em docs/ para JSON em site/data/."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
DATA_DIR = ROOT / "site" / "data"

HEADING_H2_RE = re.compile(r"^##\s+(.+?)\s*$")
HEADING_H4_RE = re.compile(r"^####\s+(.+?)\s*$")
ITALIC_LINE_RE = re.compile(r"^_(.+?)_\s*$")
BOLD_FIELD_RE = re.compile(r"^\*\*(.+?):\*\*\s*(.+?)\s*$")

SPELL_PATTERNS = {
    "en": {
        "level": re.compile(r"^Level\s+(\d+)\s+([A-Za-z]+)\s*\(([^)]+)\)$"),
        "cantrip": re.compile(r"^([A-Za-z]+)\s+Cantrip\s*\(([^)]+)\)$"),
    },
    "pt-br": {
        "level": re.compile(r"^Nível\s+(\d+)\s+([^\s(]+)\s*\(([^)]+)\)$"),
        "cantrip": re.compile(r"^Truque\s+de\s+([^\s(]+)\s*\(([^)]+)\)$"),
    },
}

H2_DATASETS = {
    "en": {
        "classes": "classes.md",
        "animals": "animals.md",
        "character-creation": "character-creation.md",
        "character-origins": "character-origins.md",
        "equipment": "equipment.md",
        "gameplay-toolbox": "gameplay-toolbox.md",
        "monsters-a-z": "monsters-A-Z.md",
        "monsters": "monsters.md",
        "playing-the-game": "playing-the-game.md",
        "rules-glossary": "rules-glossary.md",
    },
    "pt-br": {
        "classes": "classes.pt-br.md",
        "animals": "animals.pt-br.md",
        "character-creation": "character-creation.pt-br.md",
        "character-origins": "character-origins.pt-br.md",
        "equipment": "equipment.pt-br.md",
        "gameplay-toolbox": "gameplay-toolbox.pt-br.md",
        "monsters-a-z": "monsters-A-Z.pt-br.md",
        "monsters": "monsters.pt-br.md",
        "playing-the-game": "playing-the-game.pt-br.md",
        "rules-glossary": "rules-glossary.pt-br.md",
    },
}

LANGUAGE_CONFIG = {
    "en": {
        "suffix": "",
        "spells": ("spells.md", "## Spell Descriptions"),
        "feats": ("feats.md", "## Feat Descriptions"),
        "magic_items": ("magic-items.md", "## Magic Items A–Z"),
        "field_map": {
            "Casting Time": "castingTime",
            "Range": "range",
            "Components": "components",
            "Duration": "duration",
        },
    },
    "pt-br": {
        "suffix": ".pt-br",
        "spells": ("spells.pt-br.md", "## Descrições das Magias"),
        "feats": ("feats.pt-br.md", "## Descrições de Talentos"),
        "magic_items": ("magic-items.pt-br.md", "## Itens Mágicos A–Z"),
        "field_map": {
            "Tempo de Conjuração": "castingTime",
            "Alcance": "range",
            "Componentes": "components",
            "Duração": "duration",
        },
    },
}


def split_sections(
    text: str, heading_re: re.Pattern[str], start_marker: str | None = None
) -> list[tuple[str, list[str]]]:
    """Divide o texto a partir de `start_marker` (opcional) em blocos por `heading_re`."""
    lines = text.splitlines()
    started = start_marker is None
    sections: list[tuple[str, list[str]]] = []
    current_name: str | None = None
    current_lines: list[str] = []

    for line in lines:
        if not started:
            if line.strip() == start_marker:
                started = True
            continue

        match = heading_re.match(line)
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


def split_h4_sections(text: str, start_marker: str) -> list[tuple[str, list[str]]]:
    """Divide o texto a partir de `start_marker` em blocos iniciados por `####`."""
    return split_sections(text, HEADING_H4_RE, start_marker)


def parse_spell_meta(subtitle: str, lang: str) -> dict[str, object]:
    """Extrai nível, escola e classes da linha de subtítulo da magia."""
    patterns = SPELL_PATTERNS[lang]
    level_match = patterns["level"].match(subtitle)
    if level_match:
        return {
            "level": int(level_match.group(1)),
            "school": level_match.group(2),
            "classes": [c.strip() for c in level_match.group(3).split(",")],
        }

    cantrip_match = patterns["cantrip"].match(subtitle)
    if cantrip_match:
        return {
            "level": 0,
            "school": cantrip_match.group(1),
            "classes": [c.strip() for c in cantrip_match.group(2).split(",")],
        }

    return {}


def parse_spells(path: Path, start_marker: str, field_map: dict[str, str], lang: str) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_h4_sections(text, start_marker)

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
                        entry.update(parse_spell_meta(subtitle, lang))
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


def parse_feats(path: Path, start_marker: str) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_h4_sections(text, start_marker)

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


def parse_magic_items(path: Path, start_marker: str) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_h4_sections(text, start_marker)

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


def parse_h2_sections(path: Path) -> list[dict[str, object]]:
    text = path.read_text(encoding="utf-8")
    sections = split_sections(text, HEADING_H2_RE)
    return [
        {"name": name, "description": "\n".join(lines).strip()}
        for name, lines in sections
    ]


def write_json(path: Path, data: list[dict[str, object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def build_language(lang: str) -> None:
    cfg = LANGUAGE_CONFIG[lang]
    suffix = cfg["suffix"]

    spells_file, spells_marker = cfg["spells"]
    feats_file, feats_marker = cfg["feats"]
    items_file, items_marker = cfg["magic_items"]

    spells = parse_spells(DOCS_DIR / spells_file, spells_marker, cfg["field_map"], lang)
    feats = parse_feats(DOCS_DIR / feats_file, feats_marker)
    magic_items = parse_magic_items(DOCS_DIR / items_file, items_marker)

    write_json(DATA_DIR / f"spells{suffix}.json", spells)
    write_json(DATA_DIR / f"feats{suffix}.json", feats)
    write_json(DATA_DIR / f"magic-items{suffix}.json", magic_items)

    print(f"[{lang}] spells{suffix}.json: {len(spells)} registro(s)")
    print(f"[{lang}] feats{suffix}.json: {len(feats)} registro(s)")
    print(f"[{lang}] magic-items{suffix}.json: {len(magic_items)} registro(s)")

    for key, filename in H2_DATASETS[lang].items():
        records = parse_h2_sections(DOCS_DIR / filename)
        write_json(DATA_DIR / f"{key}{suffix}.json", records)
        print(f"[{lang}] {key}{suffix}.json: {len(records)} registro(s)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build JSON data files from docs/*.md")
    parser.add_argument(
        "--lang",
        choices=["en", "pt-br", "all"],
        default="all",
        help="Language dataset to generate (default: all)",
    )
    args = parser.parse_args()

    languages = ["en", "pt-br"] if args.lang == "all" else [args.lang]
    for lang in languages:
        build_language(lang)


if __name__ == "__main__":
    main()
