# Strict code rules (strict module)

These rules come with the `strict` module and are enforced by the `claudiao-no-comments` and `claudiao-english-code` hooks: if a hook blocks, rewrite following the rule, without trying to work around it.

## 1. Zero comments in code

- Do not add comments to implementation: no `//`, `/* */`, `#`, `--`, `<!-- -->`, `{/* */}`, docstrings, JSDoc, section headers, TODO/FIXME or narration of what the code does.
- The code explains itself: descriptive names, small functions, clear types.
- Business context or the "why" goes in the PR body, in the docs (`.md`) or in the card description, never in the code.
- When editing, do not remove existing comments from other people unless the task asks for it.
- Sole exception: the user explicitly asks for it in that message.

## 2. New files are born 100% in English

- **NEW file:** the file name and everything you declare in it in English, including variables, constants, functions, methods, classes, interfaces, types, enums, parameters, columns and test names. New branches too.
- **EXISTING file:** changes may keep the language that is already there, without forcing renames.
- No accents or non-ASCII characters in identifiers.
- **May stay in the product's language:** end-user-facing text (labels, UI messages, copy, message templates) and string content required by the business.
- **Names that already exist** (legacy table, external API field, database enum) are referenced as they are; what you create to deal with them is in English.
