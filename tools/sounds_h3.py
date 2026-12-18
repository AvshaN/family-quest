#!/usr/bin/env python3
"""The creature's sounds made on Avsha's PC: MiniMax H3 in ComfyUI (http://127.0.0.1:8188), text to video with
sound, of which only the sound is kept (round 5 of SOUNDS.md; since 2026-12-18, in place of Suno's).

    python tools/sounds_h3.py JOBS.json OUT_DIR NAMES|all SEEDS [--size=512x288] [--video]

JOBS.json is tools/sounds_h3.json: {"style": ..., "tail": ..., "jobs": [{"name", "prompt", "seconds"}]}; a job's
own "style" or "tail" stands in for the file's (the chimes may not be told "no music"). Each job is
rendered once a seed (SEEDS: "1,2,3"), and its sound saved as OUT_DIR/NAME_sSEED.flac (and with --video the picture
too, as OUT_DIR/NAME_sSEED.mp4, to see what the sound was made for). A take already in OUT_DIR is not made again.

H3 makes a picture and its sound together, and the sound follows the picture: so a prompt is a short film of the
moment (a small creature eating, a sponge on fur), its "Audio:" line says what is heard and what is not. The picture
is made small (512 x 288) and never decoded unless asked: the sound is the same length whatever its size, and the
picture's decoder is most of the time. The text-only model is fl2va with its 8-step turbo LoRA, as the Fight Night
trailer's opener (C:\\Users\\user\\Projects\\fight-night-private\\recap\\trailer-tools\\render_trailer.py).
Runs with any Python (it only talks to ComfyUI); cut the takes with tools/sounds.py (with ComfyUI's Python here)."""
import json, os, shutil, sys, time
from urllib import request, error

HOST = "http://127.0.0.1:8188"
COMFY_OUT = r"C:\Users\user\ComfyUI\output"
FPS = 24


def h3_length(seconds):
    a = max(5, round(seconds * FPS))
    return a + (5 - (a % 17)) % 17


def build(prompt, seconds, width, height, seed, prefix, video):
    wf = {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "minimax_h3_fl2va_pruned_int8_convrot.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "LoraLoaderModelOnly", "inputs": {"model": ["1", 0], "lora_name": "minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors", "strength_model": 1}},
        "3": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors", "type": "minimax", "device": "default"}},
        "4": {"class_type": "VAELoader", "inputs": {"vae_name": "minimax_h3_video_vae_int8_convrot.safetensors"}},
        "5": {"class_type": "VAELoader", "inputs": {"vae_name": "minimax_h3_audio_vae_fp32.safetensors"}},
        "6": {"class_type": "MiniMaxH3ImageToVideo", "inputs": {"clip": ["3", 0], "vae": ["4", 0], "prompt": prompt, "width": width, "height": height, "length": h3_length(seconds)}},
        "7": {"class_type": "BasicGuider", "inputs": {"model": ["2", 0], "conditioning": ["6", 0]}},
        "8": {"class_type": "BasicScheduler", "inputs": {"model": ["2", 0], "scheduler": "simple", "steps": 8, "denoise": 1}},
        "9": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "res_multistep"}},
        "10": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "11": {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["10", 0], "guider": ["7", 0], "sampler": ["9", 0], "sigmas": ["8", 0], "latent_image": ["6", 1]}},
        "12": {"class_type": "VAEDecodeAudio", "inputs": {"samples": ["11", 0], "vae": ["5", 0]}},
        "17": {"class_type": "AudioAdjustVolume", "inputs": {"audio": ["12", 0], "volume": -6}},   # headroom: its loudest samples were at full scale
        "13": {"class_type": "SaveAudio", "inputs": {"audio": ["17", 0], "filename_prefix": prefix}},
    }
    if video:
        wf["14"] = {"class_type": "VAEDecode", "inputs": {"samples": ["11", 0], "vae": ["4", 0]}}
        wf["15"] = {"class_type": "CreateVideo", "inputs": {"images": ["14", 0], "audio": ["12", 0], "fps": FPS}}
        wf["16"] = {"class_type": "SaveVideo", "inputs": {"video": ["15", 0], "filename_prefix": prefix, "format": "mp4", "format.codec": "auto"}}
    return wf


def call(path, payload=None):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    with request.urlopen(request.Request(HOST + path, data=data, headers={"Content-Type": "application/json"}), timeout=60) as r:
        return json.loads(r.read())


def run(wf):
    t0 = time.time()
    try:
        pid = call("/prompt", {"prompt": wf})["prompt_id"]
    except error.HTTPError as e:
        return [], "REJECTED %s %s" % (e.code, e.read().decode("utf-8", "replace")[:2000]), 0
    while time.time() - t0 < 1800:
        h = call("/history/" + pid)
        if pid in h:
            st = h[pid].get("status", {})
            errs = [json.dumps(m[1])[:1500] for m in st.get("messages", []) if m[0] in ("execution_error", "execution_interrupted")]
            files = [os.path.join(COMFY_OUT, i.get("subfolder", ""), i["filename"]) for o in h[pid].get("outputs", {}).values()
                     for k in ("audio", "images", "videos", "video", "gifs") for i in (o.get(k) or []) if isinstance(i, dict) and "filename" in i]
            return (files if st.get("status_str") == "success" else []), "; ".join(errs) or st.get("status_str"), time.time() - t0
        time.sleep(2)
    return [], "TIMEOUT", time.time() - t0


def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    o = dict((x[2:].split("=", 1) + [""])[:2] for x in sys.argv[1:] if x.startswith("--"))
    if len(a) < 4: sys.exit(__doc__)
    spec = json.load(open(a[0], encoding="utf-8"))
    out, seeds = a[1], [int(s) for s in a[3].split(",")]
    w, h = (int(v) for v in o.get("size", "512x288").split("x"))
    os.makedirs(out, exist_ok=True)
    wanted = None if a[2] == "all" else set(a[2].split(","))
    for job in spec["jobs"]:
        if wanted is not None and job["name"] not in wanted: continue
        prompt = "\n\n".join(p for p in (job.get("style", spec.get("style", "")), job["prompt"], job.get("tail", spec.get("tail", ""))) if p)
        for seed in seeds:
            dest = os.path.join(out, "%s_s%d.flac" % (job["name"], seed))
            if os.path.exists(dest): print("%s: there already" % os.path.basename(dest)); continue
            files, status, secs = run(build(prompt, job.get("seconds", 5), w, h, seed, "aura_sfx/%s_s%d" % (job["name"], seed), "video" in o))
            for f in files:
                ext = os.path.splitext(f)[1]
                shutil.copyfile(f, os.path.join(out, "%s_s%d%s" % (job["name"], seed, ext)))
            print("%s %-12s s%-3d %-6s %5.0f s  %s" % (time.strftime("%H:%M:%S"), job["name"], seed, "ok" if files else "FAILED", secs, "" if files else status), flush=True)


if __name__ == "__main__":
    main()
