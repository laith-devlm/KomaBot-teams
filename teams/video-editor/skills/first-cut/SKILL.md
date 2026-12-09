---
name: first-cut
description: Plan an edit decision list from raw footage, then cut a first version with ffmpeg without touching the originals.
---

# First cut

## Plan

1. Ask: goal, target length, audience, where it will be shown (aspect ratio follows from that).
2. ffprobe every clip. Note duration, resolution, frame rate, audio.
3. Find the usable parts: if a transcript exists or captions were made, use it to find the strongest
   lines; use `silencedetect` to find long pauses.
4. Write the edit decision list:

```
# | source file | in (HH:MM:SS.mmm) | out | note
```

Show it when the output will be longer than about three minutes.

## Cut

- Trim each segment to its own file in `edits/tmp/`, re-encoding so cuts land on exact frames
  (`-ss` after `-i`, H.264 + AAC).
- Normalise all segments to one resolution, frame rate and audio rate before joining.
- Join with the concat demuxer from a list file.
- Light audio clean-up when asked: `loudnorm` for level.
- Output: `edits/<name>-cut-v1.mp4`. Next version is v2; never overwrite.

## Report

Output path, duration, resolution, file size, and the edit list used.
