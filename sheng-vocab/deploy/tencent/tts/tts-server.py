"""Bounded, local vocabulary speech generation. Authenticated short-lived playback grants.
Runs only on loopback; public HTTPS is terminated by Nginx. No pupil data stored or logged.
"""
import base64, hashlib, json, os, secrets, threading, time, unicodedata, urllib.error, urllib.request, wave
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import numpy as np
import sherpa_onnx

ROOT = Path(os.environ.get("RW_TTS_ROOT", "/home/ubuntu/recitewords-tts"))
MODEL = ROOT / "model"
CACHE = ROOT / "cache"
CACHE.mkdir(parents=True, exist_ok=True)
AUTH_USER = os.environ.get("RW_TTS_AUTH_USER", "http://127.0.0.1:18000/auth/v1/user")
ORIGINS = set(os.environ.get("RW_TTS_ORIGINS", "https://6v8nhmyrfj-art.github.io,https://shaneteachesenglish.icu,https://www.shaneteachesenglish.icu").split(","))
# Kokoro v1.1-zh: af_maple (0, US English); zf_001 (3, Mandarin).
SPEAKERS = {"en": 0, "zh": 3}
VERSION = "kokoro-int8-v1.1-shane-1"
GRANT_TTL = 900
MAX_GRANTS = 256
MAX_CACHE = 512 * 1024 * 1024
MAX_TEXT = 240
lock = threading.Lock()
generate_lock = threading.Lock()
capacity = threading.BoundedSemaphore(24)
grants = OrderedDict()
foreground = 0

cfg = sherpa_onnx.OfflineTtsConfig(
    model=sherpa_onnx.OfflineTtsModelConfig(
        kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
            model=str(MODEL/"model.int8.onnx"), voices=str(MODEL/"voices.bin"),
            tokens=str(MODEL/"tokens.txt"), data_dir=str(MODEL/"espeak-ng-data"),
            lexicon=f"{MODEL/'lexicon-us-en.txt'},{MODEL/'lexicon-zh.txt'}", dict_dir=str(MODEL/"dict")),
        num_threads=1, provider="cpu", debug=False),
    rule_fsts=",".join(str(MODEL/name) for name in ("date-zh.fst","number-zh.fst","phone-zh.fst")),
    max_num_sentences=1,
)
if not cfg.validate():
    raise RuntimeError("Invalid TTS config")
tts = sherpa_onnx.OfflineTts(cfg)

def clean_text(text):
    return " ".join(unicodedata.normalize("NFC", text).split())

def issue_grant():
    now=time.monotonic()
    with lock:
        while grants and (next(iter(grants.values()))<=now or len(grants)>=MAX_GRANTS):
            grants.popitem(last=False)
        token=secrets.token_urlsafe(32)
        grants[token]=now+GRANT_TTL
    return token

def valid_grant(token):
    with lock:
        return bool(grants.get(token,0)>time.monotonic())

def make_audio(text,lang,slow):
    key=hashlib.sha256(f"{VERSION}\0{lang}\0{slow}\0{text}".encode()).hexdigest()
    path=CACHE/(key+".wav")
    # Serialize CPU inference; a second concurrent request for the same audio reuses output.
    if path.exists():
        try:
            content=path.read_bytes()
            os.utime(path,None)
            return content
        except FileNotFoundError: pass
    with generate_lock:
        if path.exists(): return path.read_bytes()
        audio=tts.generate(text,sid=SPEAKERS[lang],speed=.85 if slow else .96)
        samples=np.asarray(audio.samples,dtype=np.float32)
        if not samples.size or not np.isfinite(samples).all():raise ValueError("Empty speech")
        tmp=path.with_suffix(".tmp")
        pcm=np.rint(np.clip(samples,-1,1)*32767).astype("<i2")
        with wave.open(str(tmp),"wb") as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(audio.sample_rate);w.writeframes(pcm.tobytes())
        tmp.replace(path)
        files=sorted(CACHE.glob("*.wav"), key=lambda p:p.stat().st_mtime)
        size=sum(p.stat().st_size for p in files)
        if size>MAX_CACHE:
            for f in files:
                if f==path:continue
                size-=f.stat().st_size;f.unlink(missing_ok=True)
                if size<=MAX_CACHE*.8:break
        return path.read_bytes()

class Handler(BaseHTTPRequestHandler):
    # Suppress access logs: playback URLs contain ephemeral grants and vocabulary text.
    def log_message(self,*args): pass
    def cors(self):
        origin=self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin",origin)
            self.send_header("Vary","Origin")
        self.send_header("Access-Control-Allow-Methods","GET,HEAD,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Headers","Authorization,Content-Type")
    def respond(self,status,body=b"",mime="application/json",head=False,cache="no-store"):
        self.send_response(status);self.cors();self.send_header("Content-Type",mime)
        self.send_header("Cache-Control",cache);self.send_header("Content-Length",str(len(body)))
        self.send_header("X-Content-Type-Options","nosniff");self.end_headers()
        if not head and body:
            try:self.wfile.write(body)
            except (BrokenPipeError,ConnectionResetError):pass
    def do_OPTIONS(self):
        self.respond(204 if self.headers.get("Origin") in ORIGINS else 403)
    def do_POST(self):
        if urlsplit(self.path).path!="/grant":return self.respond(404)
        if self.headers.get("Origin") not in ORIGINS:return self.respond(403)
        bearer=self.headers.get("Authorization","")
        if not bearer.startswith("Bearer ") or len(bearer)>4096:return self.respond(401)
        try:
            req=urllib.request.Request(AUTH_USER,headers={"Authorization":bearer})
            with urllib.request.urlopen(req,timeout=4) as r:user=json.load(r)
            if not user.get("id"):return self.respond(401)
        except (urllib.error.URLError,ValueError,TimeoutError):return self.respond(401)
        self.respond(200,json.dumps({"grant":issue_grant(),"expires_in":GRANT_TTL}).encode())
    def serve_audio(self,head=False):
        url=urlsplit(self.path)
        if url.path=="/health":return self.respond(200,b'{"ready":true}',head=head)
        if url.path!="/speak":return self.respond(404,head=head)
        if len(self.path)>4000:return self.respond(413,head=head)
        try:
            q=parse_qs(url.query,max_num_fields=6)
            token=q.get("grant",[""])[0];lang=q.get("lang",[""])[0]
            text=clean_text(q.get("text",[""])[0]);slow=q.get("slow",["0"])[0]=="1"
            if not valid_grant(token):return self.respond(401,head=head)
            if lang not in SPEAKERS or not text or len(text)>MAX_TEXT or any(unicodedata.category(c) in ("Cc","Cs") for c in text):return self.respond(400,head=head)
            if not capacity.acquire(blocking=False):return self.respond(503,head=head)
            global foreground
            with lock:foreground+=1
            try:
                content=make_audio(text,lang,slow)
                # Safari often issues a byte-range request for audio. Return correct 206.
                rng=self.headers.get("Range","")
                if rng.startswith("bytes=") and "," not in rng:
                    start,end=rng[6:].split("-",1);total=len(content)
                    if not start:
                        start=max(0,total-int(end));end=total-1
                    else:
                        start=int(start);end=min(total-1,int(end)) if end else total-1
                    if start<0 or start>=total or end<start:
                        self.send_response(416);self.cors();self.send_header("Content-Range",f"bytes */{total}");self.send_header("Content-Length","0");self.end_headers();return
                    part=content[start:end+1];self.send_response(206);self.cors();self.send_header("Content-Type","audio/wav");self.send_header("Content-Length",str(len(part)));self.send_header("Accept-Ranges","bytes");self.send_header("Content-Range",f"bytes {start}-{end}/{total}");self.send_header("Cache-Control","private, max-age=900");self.end_headers()
                    if not head:
                        try:self.wfile.write(part)
                        except (BrokenPipeError,ConnectionResetError):pass
                else:self.respond(200,content,"audio/wav",head=head,cache="private, max-age=900")
            finally:
                with lock:foreground-=1
                capacity.release()
        except (ValueError,IndexError):self.respond(400,head=head)
        except Exception:self.respond(503,head=head)
    def do_GET(self):self.serve_audio()
    def do_HEAD(self):self.serve_audio(True)

def prewarm():
    # Optional vocabulary-only seed: no student names, answers or account data.
    try:
        terms=json.loads((ROOT/"prewarm.json").read_text())
    except (OSError,ValueError):return
    for term in terms[:1000]:
        if not isinstance(term,str):continue
        text=clean_text(term)
        if not text or len(text)>MAX_TEXT:continue
        while True:
            with lock:busy=foreground>0
            if not busy:break
            time.sleep(.5)
        try:make_audio(text,"en",False)
        except Exception:pass
        time.sleep(2)
if __name__=="__main__":
    threading.Thread(target=prewarm,daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1",18082),Handler).serve_forever()
