# Makes the narrator lines for the "In this town" videos with Kokoro (hexgrad, Apache 2.0). Runs on the CPU, one line at a time.
#   python make_voice.py samples                 a short sample per voice, in samples/
#   python make_voice.py af_heart excuses        that episode in that voice, in voice/ (then breakfast, then bricks)
import json, os, re, sys
os.environ.setdefault("OMP_NUM_THREADS", "2")
import soundfile as sf
import torch
from kokoro import KPipeline

HERE = os.path.dirname(os.path.abspath(__file__))
LINES = json.load(open(os.path.join(HERE, "lines.json")))
VOICES = ["af_heart", "af_bella", "am_michael", "am_fenrir", "am_puck"]
SPEED = 1.15
torch.set_num_threads(2)
pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M", device="cpu")


def say(text, voice):
    """Returns the sound and, for each word, when it starts and ends in seconds."""
    marked = text.replace("Manna", "[Manna](/mˈænə/)")
    chunks, words, at = [], [], 0.0
    for r in pipe(marked, voice=voice, speed=SPEED):
        for t in r.tokens or []:
            if re.search(r"\w", t.text):  # Kokoro sometimes gives no time for the last word: then it takes the end of the one before
                a = at + t.start_ts if t.start_ts is not None else (words[-1][2] if words else at)
                words.append([t.text, round(a, 3), round(at + t.end_ts if t.end_ts is not None else a, 3)])
        chunks.append(r.audio)
        at += len(r.audio) / 24000
    return torch.cat(chunks).numpy(), words


what = sys.argv[1]
if what == "samples":
    os.makedirs(os.path.join(HERE, "samples"), exist_ok=True)
    for v in VOICES:
        audio, _ = say(" ".join(LINES["excuses"][:4]), v)
        sf.write(os.path.join(HERE, "samples", v + ".wav"), audio, 24000)
        print("sample", v, round(len(audio) / 24000, 1), "s")
else:
    ep = sys.argv[2]
    d = os.path.join(HERE, "voice", ep)
    os.makedirs(d, exist_ok=True)
    out = []
    for i, text in enumerate(LINES[ep], 1):
        audio, words = say(text, what)
        sf.write(os.path.join(d, f"{i:02d}.wav"), audio, 24000, subtype="PCM_16")
        out.append({"text": text, "file": f"{ep}/{i:02d}.wav", "seconds": round(len(audio) / 24000, 3), "words": words})
    json.dump({"voice": what, "speed": SPEED, "lines": out}, open(os.path.join(HERE, "voice", ep + ".json"), "w"), indent=1)
    print(ep, len(out), "lines")
