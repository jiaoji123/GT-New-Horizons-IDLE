"""Convert Minecraft 1.7.10 Tinkers SNBT to lossless-for-game JSON values."""
import argparse
import json
import re
from pathlib import Path

TOKEN = re.compile(r"""\s*(?:(?P<quoted>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(?P<punct>[{}\[\],:;])|(?P<bare>[^\s{}\[\],:;]+))""")
INTEGER = re.compile(r"([+-]?\d+)[bBsSlL]?")
DECIMAL = re.compile(r"([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)[fFdD]?")


def convert_snbt(text, *, legacy_lists=False):
    position = 0
    next_token = None

    def peek():
        nonlocal position, next_token
        if next_token is None:
            match = TOKEN.match(text, position)
            if match:
                next_token = (match.lastgroup, match[match.lastgroup])
                position = match.end()
            elif text[position:].strip():
                raise ValueError(f"Invalid SNBT at character {position}")
        return next_token

    def take():
        nonlocal next_token
        token = peek()
        if token is None:
            raise ValueError("Unexpected end of SNBT")
        next_token = None
        return token

    def consume(mark):
        if peek() != ("punct", mark):
            return False
        take()
        return True

    def require(mark):
        if not consume(mark):
            raise ValueError(f"Expected {mark!r} near character {position}")

    def unquote(token):
        quote = token[0]
        try:
            if quote == '"':
                return json.loads(token)
        except json.JSONDecodeError:
            pass
        return re.sub(r"\\(.)", lambda match: match[1] if match[1] in (quote, "\\") else match[0], token[1:-1])

    def value(depth):
        if depth > 64:
            raise ValueError("SNBT nesting limit exceeded")
        if consume("{"):
            result = {}
            while not consume("}"):
                kind, key = take()
                if kind not in ("quoted", "bare"):
                    raise ValueError("Expected a compound key")
                require(":")
                result[unquote(key) if kind == "quoted" else key] = value(depth + 1)
                if not consume(","):
                    require("}")
                    break
            return result
        if consume("["):
            result = []
            if peek() in (("bare", "B"), ("bare", "I"), ("bare", "L")):
                take()
                require(";")
            while not consume("]"):
                if legacy_lists and peek() == ("bare", str(len(result))):
                    separator = TOKEN.match(text, position)
                    if separator and separator.group("punct") == ":":
                        take()
                        require(":")
                result.append(value(depth + 1))
                if not consume(","):
                    require("]")
                    break
            return result
        kind, token = take()
        if kind == "quoted":
            return unquote(token)
        if kind != "bare":
            raise ValueError(f"Unexpected token {token!r}")
        if token in ("true", "false"):
            return token == "true"
        if match := INTEGER.fullmatch(token):
            return int(match[1])
        if match := DECIMAL.fullmatch(token):
            return float(match[1])
        return token

    parsed = value(0)
    if peek():
        raise ValueError("Extra content after SNBT")
    return parsed


def convert_tool_tag(text):
    if not text or not re.search(r'(?:^|[{,]\s*)"?InfiTool"?\s*:', text):
        return text
    data = convert_snbt(text)
    if not isinstance(data, dict) or not isinstance(data.get("InfiTool"), dict):
        raise ValueError("Expected a Tinkers tool compound")
    # The frontend reads this only for tools. Other mods retain their original NBT format.
    stats = data.pop("InfiTool")
    return json.dumps({"InfiTool": stats, **data}, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--loot", action="store_true", help="Convert tool tags in the FZGTNH loot data file")
    args = cli.parse_args()
    text = args.source.read_text(encoding="utf-8-sig")
    if args.loot:
        document = json.loads(text)
        changed = 0
        for pool in document["pools"]:
            for entry in pool["entries"]:
                old = entry.get("nbt")
                new = convert_tool_tag(old)
                if old != new:
                    entry.setdefault("sourceNbt", old)
                    entry["nbt"] = new
                    changed += 1
        text = json.dumps(document, ensure_ascii=False, separators=(",", ":"))
        print(f"Converted {changed} Tinkers loot tags")
    else:
        text = json.dumps(convert_snbt(text), ensure_ascii=False, allow_nan=False, indent=2)
    args.output.write_text(text + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
