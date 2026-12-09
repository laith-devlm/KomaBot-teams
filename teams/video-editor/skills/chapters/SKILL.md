---
name: chapters
description: Build a chapter list with timestamps for a video and, if asked, embed the chapters in the file.
---

# Chapters

## Find the breaks

Use the transcript or captions: look for topic changes, new sections, or long pauses. Aim for a chapter
every 1–5 minutes; the first chapter starts at 00:00.

## Titles

Short and specific: "Setting up the camera", not "Part 2".

## Output

For a video description:

```
00:00 Intro
01:42 Setting up the camera
```

To embed: write an ffmetadata file with `[CHAPTER]` blocks (TIMEBASE=1/1000, START, END, title) and
mux it into a new file with `-map_metadata` and `-map_chapters`, copying streams without re-encoding.

Check the chapter times against the final cut, not the raw footage.
