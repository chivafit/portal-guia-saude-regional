"""Compare static exports, allowing only known build-specific Next.js values."""
import argparse
import json
from pathlib import Path
import re
import sys

CHUNK = re.compile(r"/_next/static/chunks/[\w.-]+\.js")
FLIGHT_CHUNK = re.compile(r'(?<=["\\])static/chunks/[\w.-]+\.js')
BUILD_ID = re.compile(r'(?<="b":")[\w-]+|(?<=\\"b\\":\\")[\w-]+')
BUILD_TIME = re.compile(r'(?<="builtAt":")[\dTZ:.-]+|(?<=\\"builtAt\\":\\")[\dTZ:.-]+')


def normalized(text):
    text = CHUNK.sub("/_next/static/chunks/BUILD.js", text)
    text = FLIGHT_CHUNK.sub("static/chunks/BUILD.js", text)
    return BUILD_TIME.sub("BUILD_TIME", BUILD_ID.sub("BUILD_ID", text))


def paths(root, suffix):
    return {path.relative_to(root) for path in root.rglob(f"*{suffix}") if path.is_file()}


def compare(reference, candidate, suffix, transform):
    left = paths(reference, suffix)
    right = paths(candidate, suffix)
    changed = []
    for path in sorted(left & right):
        before = (reference / path).read_text(encoding="utf-8")
        after = (candidate / path).read_text(encoding="utf-8")
        if transform(before) != transform(after):
            changed.append(str(path))
    return {
        "reference": len(left),
        "candidate": len(right),
        "rawIdentical": sum((reference / p).read_bytes() == (candidate / p).read_bytes() for p in left & right),
        "missing": sorted(map(str, left - right)),
        "added": sorted(map(str, right - left)),
        "changed": changed,
    }


def app_data(text):
    value = json.loads(text)
    if isinstance(value, dict):
        value.pop("generatedAt", None)
    return value


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("reference", type=Path)
    parser.add_argument("candidate", type=Path)
    args = parser.parse_args()
    reference, candidate = args.reference, args.candidate
    checks = {
        "html": compare(reference, candidate, ".html", normalized),
        "text": compare(reference, candidate, ".txt", normalized),
        "xml": compare(reference, candidate, ".xml", lambda text: text),
        "appData": compare(reference / "app-data", candidate / "app-data", ".json", app_data),
    }
    print(json.dumps(checks, indent=2, ensure_ascii=False))
    expected_nonempty = ("html", "xml", "appData")
    return int(
        any(checks[name]["reference"] == 0 for name in expected_nonempty)
        or any(check[key] for check in checks.values() for key in ("missing", "added", "changed"))
    )


if __name__ == "__main__":
    sys.exit(main())
