// Procedural WebAudio: engine hum tied to throttle, gate chime, pod thump.
export function createAudio() {
  let ctx = null, osc = null, gain = null, muted = false;
  function ensure() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 72;
      const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
      gain = ctx.createGain(); gain.gain.value = 0;
      osc.connect(filt).connect(gain).connect(ctx.destination); osc.start();
    } catch { ctx = null; }
  }
  return {
    start() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    engine(throttle, playing) {
      if (!ctx) return;
      osc.frequency.value = 58 + throttle * 64;
      gain.gain.value = muted || !playing ? 0 : 0.028 + throttle * 0.03;
    },
    chime(freq = 880) {
      if (!ctx || muted) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.5);
    },
  };
}
