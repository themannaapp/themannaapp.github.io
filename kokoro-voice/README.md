# Narrator for the "In this town" videos

This branch only carries the voice job. It holds no site files: never merge it into `main`, and it can be deleted once the videos are done.

Kokoro is by hexgrad: https://github.com/hexgrad/kokoro (package) and https://huggingface.co/hexgrad/Kokoro-82M (voice files), both Apache 2.0.

Everything stays inside this folder. Needs an Apple silicon Mac and Python 3.12 (Kokoro doesn't support 3.13 or newer).

```
cd kokoro-voice
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
export HF_HOME="$PWD/.cache"
nice .venv/bin/python make_voice.py samples
```

`samples/` then holds one short sample per voice. After a voice is picked, make one episode at a time to keep memory low:

```
nice .venv/bin/python make_voice.py af_heart excuses
nice .venv/bin/python make_voice.py af_heart breakfast
nice .venv/bin/python make_voice.py af_heart bricks
```

`voice/` then holds one WAV per line and one JSON per episode with the time of each word. To undo it all, delete the folder.
