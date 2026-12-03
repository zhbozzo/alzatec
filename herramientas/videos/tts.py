# Narración con tiempos por carácter (ElevenLabs with-timestamps): voz/<video>-<escena>.mp3 y .json
import json, urllib.request, base64, os, sys
VOZ = "6Gr4AVmTax1pMJO0lHRK"  # Catalina - Español Chileno
g = json.load(open("guion.json"))
for vid, escenas in g.items():
    for nombre, texto in escenas:
        base = f"voz/{vid}-{nombre}"
        if os.path.exists(base + ".json") and "--todo" not in sys.argv:
            continue
        body = json.dumps({"text": texto, "model_id": "eleven_v4", "voice_settings": {"stability": 0.55, "similarity_boost": 0.8, "style": 0.15}}).encode()
        r = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOZ}/with-timestamps?output_format=mp3_44100_128", data=body, method="POST",
                                   headers={"xi-api-key": "proxy-injected", "Content-Type": "application/json"})
        d = json.load(urllib.request.urlopen(r, timeout=180))
        open(base + ".mp3", "wb").write(base64.b64decode(d["audio_base64"]))
        al = d.get("normalized_alignment") or d["alignment"]
        json.dump({"texto": texto, "chars": al["characters"], "ini": al["character_start_times_seconds"], "fin": al["character_end_times_seconds"]}, open(base + ".json", "w"), ensure_ascii=False)
        print(base, round(al["character_end_times_seconds"][-1], 2))
