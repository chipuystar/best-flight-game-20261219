// Synthesised sound only: engine hum, wind, ring chimes, warnings.
// Nothing loads; the first key press or click wakes the audio context.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

  function wake() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0.0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
  }

  function tone(freq, dur, type = 'sine', vol = 0.12, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    wake,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    update(state) {
      if (!ctx) return;
      const on = !muted && state.phase === 'flying';
      engine.frequency.value = 52 + state.throttle * 88 + state.speed * 0.08;
      engineGain.gain.value = on ? 0.016 + state.throttle * 0.03 : 0;
      windGain.gain.value = on ? Math.min(0.05, state.speed / 9000) : 0;
    },
    event(name) {
      if (name === 'ring') { tone(880, 0.16); tone(1318, 0.22, 'sine', 0.1, 0.07); }
      if (name === 'miss') tone(220, 0.25, 'triangle', 0.1);
      if (name === 'cargo-good') { tone(659, 0.18); tone(988, 0.3, 'sine', 0.11, 0.1); }
      if (name === 'cargo-bad') tone(164, 0.4, 'triangle', 0.12);
      if (name === 'scrape') tone(92, 0.35, 'square', 0.09);
      if (name === 'finish') { tone(523, 0.25); tone(659, 0.25, 'sine', 0.11, 0.14); tone(784, 0.45, 'sine', 0.12, 0.28); }
    },
  };
}
