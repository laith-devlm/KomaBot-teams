---
name: captions
description: Make SRT or VTT captions from speech in a video, check timing, and burn them in only when asked.
---

# Captions

## Get the words

- If a local speech-to-text tool is installed, use it on the audio extracted with ffmpeg
  (mono, 16 kHz WAV).
- If not, tell the person and offer two choices: they provide a transcript, or they approve installing
  a local tool. Don't send audio to an online service without a yes.

## Shape the captions

- At most two lines, about 42 characters per line.
- Each caption on screen between 1 and 7 seconds.
- Break at natural pauses, not mid-phrase.
- Fix obvious misheard words; mark unsure ones with [?] and list them.

## Output

- `edits/<name>.srt` (and `.vtt` if asked).
- Burned-in only on request: ffmpeg `subtitles` filter into a new file `edits/<name>-captioned-v1.mp4`.

Spot-check three captions against the video before reporting.
