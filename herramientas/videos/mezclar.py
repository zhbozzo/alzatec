import json, subprocess, sys
tipo, salida = sys.argv[1], sys.argv[2]
tiempos = json.load(open(f"tiempos-{tipo}.json"))
cmd = ["ffmpeg", "-v", "error", "-y", "-i", f"video-{tipo}.webm"]
filtros, etiquetas = [], []
for i, t in enumerate(tiempos, start=1):
    cmd += ["-i", f"voz-{tipo}-{t['nombre']}.mp3"]
    ms = int((t["t"] + 0.3) * 1000)
    filtros.append(f"[{i}:a]adelay={ms}|{ms},aresample=48000[a{i}]")
    etiquetas.append(f"[a{i}]")
dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f"video-{tipo}.webm"]).decode())
filtros.append(f"{''.join(etiquetas)}amix=inputs={len(etiquetas)}:normalize=0,afade=t=out:st={dur-1.2:.2f}:d=1.2[voz]")
filtros.append(f"[0:v]fade=t=in:st=0:d=0.5,fade=t=out:st={dur-1.2:.2f}:d=1.2,format=yuv420p[v]")
cmd += ["-filter_complex", ";".join(filtros), "-map", "[v]", "-map", "[voz]", "-c:v", "libx264", "-preset", "medium", "-crf", "21",
        "-r", "30", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-t", f"{dur:.2f}", salida]
subprocess.run(cmd, check=True)
print(salida, round(dur, 1), "s")
