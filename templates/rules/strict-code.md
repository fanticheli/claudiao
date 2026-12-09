# Strict code rules (strict module)

The `claudiao-no-comments` and `claudiao-english-code` hooks enforce these rules: if a hook blocks, follow its message instead of working around it.

- **Zero comments in code:** no comments, docstrings, JSDoc, section headers or TODO/FIXME. Names, small functions and types explain the code; the "why" goes in the PR, the docs or the card. Keep other people's existing comments. Sole exception: the user asks for it in that message.
- **New files in English:** the file name and every identifier declared in a new file (and new branches) in English, ASCII only. Existing files may keep their language. End-user text and names that already exist (legacy tables, external API fields) stay as they are.
