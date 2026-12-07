---
name: task
description: Opens a coding task with scope, files, pattern to follow and definition of done before any edit.
argument-hint: "<objective>"
disable-model-invocation: true
---

Task: $ARGUMENTS

Before editing any file, answer in up to 5 lines:
1. Objective in one sentence.
2. Files you intend to touch (real paths, confirmed with a search).
3. Existing pattern you will copy (reference file).
4. Definition of done: which test, typecheck and lint commands will pass, and what evidence you will show.
5. What is OUT of scope.

If any of this information is missing and cannot be discovered in the code, ask a single question.

If the task touches more than 3 files, propose the plan and wait for my ok before editing.

Do not commit, merge, deploy or write to a remote environment unless I ask.
