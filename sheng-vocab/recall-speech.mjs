// Speech-to-text only. Both engines run on the device. Never start a browser
// recognizer without explicit on-device support, or send a recording to an API.
const integrity = 'sha384-nqyY8clHf93uBYFkgkACShMTuvE3U57yXSJaf0Ws+XgzcoUe6OB/1BiOfHqKOWeg';
const noSpeech = '没听清，请重试或使用键盘输入。';
const unavailable = '本机语音识别暂不可用，请使用键盘输入。';
const noMic = '未获得麦克风权限，请允许访问或使用键盘输入。';
const preferPack = new Set();
let runtime, loaded, idleTimer, active;

function loadRuntime(base) {
  if (runtime) return runtime;
  runtime = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.crossOrigin = 'anonymous';
    script.integrity = integrity;
    script.src = `${base}/vosk.js`;
    const failed = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('语音组件加载失败，请检查网络后重试。'));
    };
    const timeout = setTimeout(failed, 60000);
    script.onerror = failed;
    script.onload = () => {
      clearTimeout(timeout);
      if (window.Vosk?.Model) resolve(window.Vosk);
      else failed();
    };
    document.head.append(script);
  }).catch(e => { runtime = null; throw e; });
  return runtime;
}

// Vosk 0.0.8 caches extracted model files in IndexedDB. Keep one warm worker
// across consecutive cards, then return its memory to the browser.
function releaseModel() {
  clearTimeout(idleTimer);
  if (!loaded) return;
  const {model} = loaded;
  loaded = null;
  // Model.terminate posts an IPC message that cannot cancel a pending load.
  if (model.worker?.terminate) model.worker.terminate();
  else model.terminate();
}

function loadModel(Vosk, url, signal) {
  clearTimeout(idleTimer);
  if (loaded?.url === url && loaded.model.ready) return loaded.model;
  releaseModel();
  const model = new Vosk.Model(url, -2);
  loaded = {url, model};
  return new Promise((resolve, reject) => {
    const finish = success => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', failure);
      model.removeEventListener('load', ready);
      model.removeEventListener('error', failure);
      model.worker?.removeEventListener('error', failure);
      if (success) return resolve(model);
      if (loaded?.model === model) releaseModel();
      reject(new Error('本机语音包加载失败，请检查网络和剩余空间，或使用键盘输入。'));
    };
    const failure = () => finish(false);
    const ready = event => finish(event.detail?.result === true);
    const timeout = setTimeout(failure, 180000);
    signal.addEventListener('abort', failure, {once:true});
    model.addEventListener('load', ready);
    model.addEventListener('error', failure);
    model.worker?.addEventListener('error', failure);
  });
}

async function localEngine(lang, status, signal) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R?.available || !('processLocally' in R.prototype)) return null;
  const options = {langs:[lang], processLocally:true};
  const available = await R.available(options);
  if (signal.aborted) return null;
  if (available === 'downloadable' || available === 'downloading') {
    if (typeof R.install !== 'function') return null;
    status('正在准备浏览器本地语言包…');
    if (!await R.install(options)) return null;
    if (await R.available(options) !== 'available') return null;
    return 'installed';
  } else if (available !== 'available') return null;
  if (signal.aborted) return null;
  const recognizer = new R();
  recognizer.processLocally = true;
  if (recognizer.processLocally !== true) return null;
  recognizer.lang = lang;
  recognizer.continuous = false;
  recognizer.interimResults = false;
  return recognizer;
}

// Call directly from the microphone click. Until this resolves, cancel with
// the caller's AbortSignal. Never treat a failed transcription as an answer.
export async function startLocalSpeech({lang, onText, onStatus, onError, onReady, signal, modelBase}) {
  if (signal?.aborted) return null;
  active?.cancel();
  const controller = new AbortController();
  const task = controller.signal;
  const chinese = lang === 'zh-CN';
  const label = chinese ? '中文' : '英文';
  const status = text => { if (!task.aborted) onStatus?.(text); };
  let timer, context, mic, source, node, cleanup, stopEngine, stopping = false;
  const stopMic = () => {
    if (node) { node.onaudioprocess = null; node.disconnect(); node = null; }
    source?.disconnect();
    source = null;
    mic?.getTracks().forEach(track => track.stop());
    mic = null;
    context?.close().catch(() => {});
    context = null;
  };
  const visibility = () => { if (document.hidden) fail('已暂停录音，请重新开始。'); };
  function cancel() {
    if (task.aborted) return;
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', cancel);
    controller.abort();
    stopMic();
    try { cleanup?.(); } catch {}
    active = null;
    if (loaded) idleTimer = setTimeout(releaseModel, 90000);
  }
  function fail(message) {
    if (task.aborted) return;
    cancel();
    onError?.(message);
  }
  function prepared() {
    if (task.aborted) return null;
    cancel();
    onReady?.('语音包已就绪，请点「开始录音」并允许使用麦克风。');
    return null;
  }
  function finish(value) {
    if (task.aborted) return;
    const text = (value || '').trim();
    if (!text) return fail(noSpeech);
    cancel();
    onText(chinese ? text.replace(/\s+/g,'') : text);
  }
  function stop() {
    if (task.aborted || stopping) return;
    stopping = true;
    clearTimeout(timer);
    timer = setTimeout(() => fail(noSpeech), 5500);
    status('正在本机识别…');
    try { stopEngine(); } catch { fail(unavailable); }
  }
  function listen() {
    if (task.aborted) return null;
    clearTimeout(timer);
    timer = setTimeout(stop, 12000);
    status('正在听，请说' + label + '…');
    return active;
  }

  active = {stop, cancel};
  signal?.addEventListener('abort', cancel, {once:true});
  window.addEventListener('pagehide', cancel, {once:true});
  document.addEventListener('visibilitychange', visibility);
  if (!['en-US','zh-CN'].includes(lang) || !window.isSecureContext) {
    fail(unavailable);
    return null;
  }

  // On mobile Safari an AudioContext may only be resumed by a user gesture.
  // Unlock it now, but don't request or capture audio while downloading.
  const Audio = window.AudioContext || window.webkitAudioContext;
  const base = modelBase?.replace(/\/+$/, '');
  if (Audio && navigator.mediaDevices?.getUserMedia && /^https:\/\//.test(base)) {
    try { context = new Audio(); context.resume().catch(() => {}); } catch {}
  }
  status('正在检查本机语音识别…');
  const abort = new Promise(resolve => task.addEventListener('abort', () => resolve(null), {once:true}));
  try {
    timer = setTimeout(() => fail('本地语言包准备超时，请重试。'), 120000);
    const url = base + '/' + (chinese ? 'zh' : 'en') + '.tar.gz';
    const warm = loaded?.url === url && loaded.model.ready;
    const native = warm || preferPack.has(lang) ? null : await Promise.race([localEngine(lang, status, task).catch(() => null), abort]);
    clearTimeout(timer);
    if (task.aborted) return null;
    if (native === 'installed') return prepared();
    if (native) {
      status('正在开启麦克风…');
      const started = await Promise.race([new Promise(resolve => {
        let ready = false;
        cleanup = () => {
          native.onstart = native.onerror = native.onend = native.onresult = null;
          try { native.abort(); } catch {}
        };
        stopEngine = () => native.stop();
        native.onstart = () => { ready = true; resolve(true); };
        native.onresult = e => finish(e.results[e.resultIndex || 0]?.[0]?.transcript);
        native.onend = () => {if (ready) fail(noSpeech); else {cleanup();resolve(false)}};
        native.onerror = e => {
          if (!ready && ['service-not-allowed','language-not-supported','network'].includes(e.error)) {
            cleanup();
            resolve(false);
          } else if (e.error === 'not-allowed') fail(noMic);
          else fail(e.error === 'no-speech' ? noSpeech : unavailable);
        };
        timer = setTimeout(() => {cleanup();resolve(false)}, 10000);
        try { native.start(); } catch { cleanup(); resolve(false); }
      }), abort]);
      clearTimeout(timer);
      if (task.aborted) return null;
      if (started) { stopMic(); return listen(); }
      if (context) preferPack.add(lang);
      cleanup = null;
    }

    if (!context || !window.WebAssembly || !window.Worker) { fail(unavailable); return null; }

    if (loaded?.url !== url) status('正在加载' + label + '语音包，首次约 ' + (chinese ? 42 : 40) + ' MB…');
    // Keep installation separate from requesting capture. In particular Safari
    // may no longer have a user gesture after unpacking an offline model.
    if (!warm) {
      const Vosk = await Promise.race([loadRuntime(base), abort]);
      if (task.aborted) return null;
      await loadModel(Vosk, url, task);
      if (onReady) return prepared();
    }
    const model = loaded?.model;
    if (task.aborted) return null;
    status('正在开启麦克风…');
    timer = setTimeout(() => fail('麦克风启动超时，请重试。'), 30000);
    const stream = await Promise.race([navigator.mediaDevices.getUserMedia({
      audio:{channelCount:1, echoCancellation:true, noiseSuppression:true}, video:false
    }).then(s => {
      if (task.aborted) s.getTracks().forEach(track => track.stop());
      return s;
    }), abort]);
    if (task.aborted) return null;
    mic = stream;
    clearTimeout(timer);
    timer = setTimeout(() => fail('麦克风未启动，请再次点击录音，或在系统浏览器中打开。'), 4500);
    if (context.state !== 'running') await Promise.race([context.resume(), abort]);
    if (task.aborted) return null;
    if (context.state !== 'running') { fail('请再次点击录音以启用麦克风。'); return null; }
    const recognizer = new model.KaldiRecognizer(context.sampleRate);
    const broken = () => { releaseModel(); fail(unavailable); };
    model.worker?.addEventListener('error', broken);
    cleanup = () => {
      model.worker?.removeEventListener('error', broken);
      recognizer.remove();
    };
    recognizer.on('error', () => fail(unavailable));
    recognizer.on('result', msg => {
      if (msg.result?.text || stopping) finish(msg.result?.text);
    });
    mic.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (!stopping) fail('录音已中断，请再次点击录音。');
    }, {once:true});
    source = context.createMediaStreamSource(mic);
    // Vosk's cross-browser AudioBuffer bridge. Leave the output buffer silent.
    node = context.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = e => {
      if (stopping || task.aborted) return;
      try { recognizer.acceptWaveform(e.inputBuffer); } catch { fail(unavailable); }
    };
    source.connect(node);
    node.connect(context.destination);
    stopEngine = () => { stopMic(); recognizer.retrieveFinalResult(); };
    return listen();
  } catch (e) {
    fail(e.name === 'NotAllowedError' ? noMic :
      e.name === 'NotReadableError' ? '麦克风被占用，请关闭其他录音后再试。' :
      e.name === 'NotFoundError' ? '没有找到麦克风，请使用键盘输入。' :
      e.message?.startsWith('语音组件') || e.message?.startsWith('本机语音包') ? e.message : unavailable);
    return null;
  }
}
