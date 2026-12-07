#!/usr/bin/env python3
import argparse
import glob
import json
import os
import re
import sys
import tempfile
import time
from urllib.parse import unquote

HOME = os.path.expanduser('~')
REPLACEMENT = '[REDACTED]'
DEFAULT_TARGETS = [
    f'{HOME}/.claude/projects/**/*.jsonl',
    f'{HOME}/.claude/projects/**/tool-results/*',
    f'{HOME}/.claude/history.jsonl',
    f'{HOME}/.claude/paste-cache/*',
    f'{HOME}/.claude/file-history/**/*',
    f'{HOME}/.claude/shell-snapshots/*',
    f'{tempfile.gettempdir()}/claude-{os.getuid()}/**/*',
]
QUOTE = r"""(?:\\*["']|)"""
VALUE = r"""([^\s"'\\@&;|]+)"""
SECRET_PATTERNS = [
    re.compile(r"PGPASSWORD=" + QUOTE + r"""([^\s"'\\]+)"""),
    re.compile(r"(?:PASSWORD|PASSWD|SECRET_ACCESS_KEY|API_KEY|AUTH_TOKEN)\w{0,40}=" + QUOTE + VALUE),
    re.compile(r"password=" + QUOTE + VALUE),
    re.compile(r"(?:postgres(?:ql)?|redshift|mysql|mongodb(?:\+srv)?|redis|amqps?)://[^:/\s\"'@]+:([^@\s\"']+)@"),
]
PLACEHOLDER = re.compile(r"^\$|\$\{|<[^>]*>|\*\*\*|your|fake|example|dummy|password|changeme|placeholder|redacted|xxxx|secret_here|test|process\.env|environ|getenv|env_var|vault|arn:|ssm", re.IGNORECASE)
MIN_LENGTH = 10


def looks_like_secret(value):
    if len(value) < MIN_LENGTH or PLACEHOLDER.search(value):
        return False
    classes = sum(bool(re.search(pattern, value)) for pattern in (r"[a-z]", r"[A-Z]", r"\d", r"[^A-Za-z0-9]"))
    return classes >= 2


def read_text(path):
    try:
        with open(path, 'r', encoding='utf-8', errors='strict') as handle:
            return handle.read()
    except (UnicodeDecodeError, IsADirectoryError, PermissionError, FileNotFoundError, OSError):
        return None


PREFILTER = re.compile(r"PASSWORD|PASSWD|SECRET_ACCESS_KEY|API_KEY|AUTH_TOKEN|password=|://[^/\s]{1,200}@")


def collect_secrets(text):
    found = set()
    if not PREFILTER.search(text):
        return found
    for pattern in SECRET_PATTERNS:
        for match in pattern.finditer(text):
            value = match.group(1).rstrip('\\').rstrip(')')
            for candidate in {value, unquote(value)}:
                if looks_like_secret(candidate):
                    found.add(candidate)
    return found


def encoded_variants(secret):
    json_escaped = json.dumps(secret)[1:-1]
    return sorted({secret, json_escaped, json.dumps(json_escaped)[1:-1]}, key=len, reverse=True)


def build_matcher(secrets):
    return sorted({variant for secret in secrets for variant in encoded_variants(secret)}, key=len, reverse=True)


def redact(text, variants):
    count = 0
    for variant in variants:
        if variant in text:
            count += text.count(variant)
            text = text.replace(variant, REPLACEMENT)
    return text, count


def atomic_write(path, text):
    mode = os.stat(path).st_mode & 0o777
    directory = os.path.dirname(path)
    fd, temp_path = tempfile.mkstemp(dir=directory, prefix='.redact-')
    with os.fdopen(fd, 'w', encoding='utf-8') as handle:
        handle.write(text)
    os.chmod(temp_path, mode)
    os.replace(temp_path, path)


def live_session_ids():
    ids = set()
    for session_file in glob.glob(f'{HOME}/.claude/sessions/*.json'):
        try:
            with open(session_file, encoding='utf-8') as handle:
                session = json.load(handle)
            with open(f"/proc/{session['pid']}/cmdline", 'rb') as handle:
                command = handle.read().split(b'\0')[0]
        except (OSError, ValueError, KeyError, TypeError):
            continue
        if os.path.basename(command) == b'claude' and session.get('sessionId'):
            ids.add(session['sessionId'])
    return ids


def expand(patterns):
    paths = set()
    for pattern in patterns:
        for path in glob.glob(pattern, recursive=True):
            if os.path.isfile(path) and not os.path.islink(path):
                paths.add(path)
    return sorted(paths)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--file', action='append', default=[])
    parser.add_argument('--extra-source', action='append', default=[])
    parser.add_argument('--skip-recent-minutes', type=float, default=10)
    parser.add_argument('--hook', action='store_true')
    args = parser.parse_args()

    if args.hook:
        try:
            payload = json.load(sys.stdin)
        except json.JSONDecodeError:
            return
        transcript = payload.get('transcript_path')
        if not transcript:
            return
        args.file = [transcript]
        args.apply = True
        args.skip_recent_minutes = 0

    targets = args.file or expand(DEFAULT_TARGETS)
    sources = expand(args.extra_source) + targets
    texts = {}
    secrets = set()
    for path in sources:
        text = read_text(path)
        if text is None:
            continue
        texts[path] = text
        secrets |= collect_secrets(text)

    matcher = build_matcher(secrets)
    live_ids = set() if args.hook else live_session_ids()
    now = time.time()
    total = 0
    skipped = []
    changed = []
    for path in targets:
        text = texts.get(path)
        if text is None:
            continue
        redacted, count = redact(text, matcher)
        if not count:
            continue
        in_live_session = path.endswith(f'{os.sep}history.jsonl') is False and path.endswith('.jsonl') and any(session_id in path for session_id in live_ids)
        if in_live_session or (args.skip_recent_minutes and now - os.path.getmtime(path) < args.skip_recent_minutes * 60):
            skipped.append((path, count))
            continue
        total += count
        changed.append((path, count))
        if args.apply:
            atomic_write(path, redacted)

    if args.hook:
        return
    print(f"credenciais distintas detectadas: {len(secrets)}")
    print(f"{'mascaradas' if args.apply else 'seriam mascaradas'}: {total} ocorrências em {len(changed)} arquivos")
    for path, count in changed[:40]:
        print(f"  {count:4}  {path.replace(HOME, '~')}")
    for path, count in skipped:
        print(f"  PULADO (em uso, alterado há < {args.skip_recent_minutes:g} min): {count} em {path.replace(HOME, '~')}")


if __name__ == '__main__':
    main()
