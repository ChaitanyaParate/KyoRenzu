import sys
import os
import re
import difflib

ANSI_ESCAPE = re.compile(r'\x1b\[[0-9;]*[a-zA-Z]')
PREFIX_REGEX = re.compile(r'^\s*[\(\[]?\d+[\)\]\.\:\-]?\s*')


def clean_title(s: str) -> str:
    # Remove terminal ANSI codes
    s = ANSI_ESCAPE.sub('', s)
    # Remove leading numbering like '1) ' or '[1]'
    s = PREFIX_REGEX.sub('', s)
    # Remove extra whitespace
    return s.strip().lower()


def main():
    prompt = " ".join(sys.argv[1:]).strip().lower()
    raw_input = sys.stdin.read().strip()
    if not raw_input:
        sys.exit(1)

    lines = [line for line in raw_input.splitlines() if line.strip()]
    if not lines:
        sys.exit(1)

    cleaned_lines = [clean_title(line) for line in lines]

    # 1. Post-playback loop menu (next / replay / previous / select / change_quality / quit)
    if "playing episode" in prompt or ("quit" in cleaned_lines and "next" in cleaned_lines):
        for line, cleaned in zip(lines, cleaned_lines):
            if cleaned == "quit":
                print(line)
                return
        print("quit")
        return

    # 2. Episode selection prompt
    if "select episode" in prompt:
        target_ep = os.environ.get("TARGET_EPISODE", "").strip().lower()
        if target_ep:
            for line, cleaned in zip(lines, cleaned_lines):
                if cleaned == target_ep or line.strip().lower() == target_ep:
                    print(line)
                    return
        print(lines[0])
        return

    # 3. Anime selection prompt (default)
    target = os.environ.get("TARGET_ANIME_TITLE", "").strip().lower()
    if not target:
        print(lines[0])
        return

    best_match = lines[0]
    best_score = -1.0

    for line, clean in zip(lines, cleaned_lines):
        if not clean:
            continue

        # Exact match gets highest score
        if target == clean:
            ratio = 1.0
        elif target in clean or clean in target:
            ratio = 0.85 + (len(target) / max(len(clean), 1)) * 0.1
        else:
            ratio = difflib.SequenceMatcher(None, target, clean).ratio()

        if ratio > best_score:
            best_score = ratio
            best_match = line

    print(best_match)


if __name__ == "__main__":
    main()
