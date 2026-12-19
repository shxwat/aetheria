"""Render an original instrumental bed for reel.mjs. Requires NumPy and SciPy."""

from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 48000
DURATION = 29
rng = np.random.default_rng(78)
mix = np.zeros((RATE * DURATION, 2))
tau = np.pi * 2


def place(start, sound, pan=0):
    i = round(start * RATE)
    target = mix[i : i + len(sound)]
    target += sound[: len(target), None] * np.sqrt([1 - pan, 1 + pan])


def noise(n, low, high):
    filt = butter(3, [low, high], "bandpass", fs=RATE, output="sos")
    x = sosfilt(filt, rng.normal(size=n))
    return x / x.std()


def strings(start, length, note, volume, pan):
    t = np.arange(round((length + 1.3) * RATE)) / RATE
    f = 440 * 2 ** ((note - 69) / 12)
    wave = np.zeros_like(t)
    for offset in (-0.003, 0.0003, 0.003):
        phase = tau * f * (1 + offset) * t + 0.036 * np.sin(31 * t + rng.random() * tau)
        for harmonic in range(1, 7):
            wave += np.sin(harmonic * phase + rng.random() * tau) / harmonic**1.65
    envelope = np.minimum(1, t / 0.85) * np.clip((length + 1.3 - t) / 1.45, 0, 1)
    place(start, wave * volume * envelope, pan)


def bell(start, note, strength):
    t = np.arange(4 * RATE) / RATE
    f = 440 * 2 ** ((note - 69) / 12)
    tone = sum(
        a * np.sin(tau * f * r * t) * np.exp(-t * d)
        for r, a, d in [
            (1, 1, 1.18),
            (2.002, 0.36, 2.4),
            (3.01, 0.16, 3.6),
            (5.06, 0.07, 5.4),
        ]
    )
    place(start, tone * strength * (1 - np.exp(-t * 160)), rng.uniform(-0.58, 0.58))


# Chord changes follow the eight camera cuts.
for start, length, chord in [
    (0, 4, [38, 45, 57, 60, 65]),
    (4, 3, [34, 41, 53, 57, 62]),
    (7, 3, [36, 43, 52, 55, 62]),
    (10, 3.5, [41, 48, 57, 60, 64]),
    (13.5, 3.5, [33, 40, 55, 60, 64]),
    (17, 5, [34, 41, 53, 57, 62]),
    (22, 2.5, [36, 43, 52, 55, 62]),
    (24.5, 4.5, [38, 45, 53, 57, 64]),
]:
    for j, note in enumerate(chord):
        strings(
            start,
            length,
            note,
            [0.104, 0.068, 0.062, 0.048, 0.041][j],
            [0, -0.3, 0.52, -0.56, 0.25][j],
        )
    for j, k in enumerate([2, 3, 4, 3]):
        bell(start + 0.12 + j * 0.31, chord[k] + 12, 0.107 if j == 2 else 0.07)

for time, note in [
    (2, 76),
    (2.7, 72),
    (5.9, 69),
    (8.9, 67),
    (11.9, 76),
    (12.5, 72),
    (15.5, 67),
    (16, 64),
    (19.7, 65),
    (20.3, 69),
    (21, 72),
    (23.5, 76),
    (24.65, 77),
    (26.2, 76),
    (26.95, 74),
]:
    bell(time, note, 0.145)

# Low drum and the wooden latch at the door reveal.
for start in [0, 10, 13.5, 18, 22, 24.5]:
    t = np.arange(2 * RATE) / RATE
    place(
        start,
        0.36 * np.sin(tau * (48 * t + 2.7 * (1 - np.exp(-24 * t)))) * np.exp(-4 * t),
    )
for start in [18, 18.09]:
    t = np.arange(RATE) / RATE
    place(start, noise(len(t), 120, 1550) * np.exp(-33 * t) * 0.095)
t = np.arange(6 * RATE) / RATE
for side in [-0.72, 0.72]:
    place(4, noise(len(t), 120, 4400) * np.sin(np.pi * t / 6) * 0.022, side)

# Independent damped stereo tails for the palace acoustics.
t = np.arange(2 * RATE) / RATE
for channel in range(2):
    impulse = noise(len(t), 100, 4600) * np.exp(-3.15 * t) * (t > 0.027)
    impulse /= np.linalg.norm(impulse)
    mix[:, channel] += 0.29 * fftconvolve(mix[:, channel], impulse)[: len(mix)]
t = np.arange(len(mix)) / RATE
mix *= (np.clip(t / 0.2, 0, 1) * np.clip((DURATION - t) / 1.55, 0, 1))[:, None]
output = Path("validation/reel/score.wav")
output.parent.mkdir(parents=True, exist_ok=True)
wavfile.write(output, RATE, (mix / np.abs(mix).max() * 30000).astype(np.int16))
