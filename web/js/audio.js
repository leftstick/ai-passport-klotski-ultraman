/* Tiny WebAudio cue kit. No audio payload, instant on mobile. */
window.UK = window.UK || {};

(function () {
  var ctx = null;
  var muted = false;
  var noiseBuffer = null;
  var master = null;

  function ensure() {
    if (muted) return null;
    try {
      if (!ctx) {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function noise() {
    var ac = ensure();
    if (!ac) return null;
    if (!noiseBuffer) {
      var len = Math.floor(ac.sampleRate * 0.5);
      noiseBuffer = ac.createBuffer(1, len, ac.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    var src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    return src;
  }

  function tone(freq, duration, type, volume, delay, endFreq) {
    var ac = ensure();
    if (!ac) return;
    var t0 = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume || 0.12), t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function noiseHit(duration, volume, lowpass, delay) {
    var ac = ensure();
    if (!ac) return;
    var src = noise();
    if (!src) return;
    var t0 = ac.currentTime + (delay || 0);
    var filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass || 900, t0);
    var gain = ac.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, volume || 0.1), t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  function arp(notes, step, volume, type) {
    for (var i = 0; i < notes.length; i += 1) {
      tone(notes[i], step * 2.2, type || 'triangle', volume || 0.1, i * step);
    }
  }

  function play(name) {
    if (muted) return;
    switch (name) {
      case 'ui':
        tone(440, 0.05, 'sine', 0.05);
        break;
      case 'select':
        tone(620, 0.06, 'triangle', 0.07);
        break;
      case 'tap':
        tone(720, 0.04, 'sine', 0.045);
        break;
      case 'move':
        noiseHit(0.09, 0.11, 1200);
        tone(150, 0.08, 'sine', 0.06, 0, 95);
        break;
      case 'invalid':
        tone(150, 0.12, 'square', 0.055);
        tone(110, 0.14, 'square', 0.035, 0.05);
        break;
      case 'star':
        arp([1046, 1318, 1568, 2093], 0.055, 0.08, 'sine');
        break;
      case 'coin':
        tone(1174, 0.07, 'triangle', 0.07);
        tone(1760, 0.1, 'triangle', 0.05, 0.06);
        break;
      case 'skill':
        tone(300, 0.32, 'sawtooth', 0.05, 0, 1400);
        noiseHit(0.28, 0.06, 2400);
        break;
      case 'undo':
        tone(900, 0.12, 'sine', 0.07, 0, 420);
        break;
      case 'hint':
        tone(1320, 0.08, 'sine', 0.06);
        tone(990, 0.12, 'sine', 0.05, 0.07);
        break;
      case 'boss':
        noiseHit(0.7, 0.18, 260);
        tone(72, 0.8, 'sawtooth', 0.08, 0, 48);
        tone(108, 0.5, 'square', 0.04, 0.1, 60);
        break;
      case 'gate':
        tone(523, 0.5, 'sine', 0.05);
        tone(784, 0.6, 'sine', 0.04, 0.08);
        tone(1046, 0.8, 'sine', 0.03, 0.16);
        break;
      case 'win':
        arp([523, 659, 784, 1046, 1318], 0.11, 0.1, 'triangle');
        noiseHit(0.5, 0.07, 3000, 0.4);
        tone(196, 1.0, 'sine', 0.05, 0.15);
        break;
      case 'boss-win':
        arp([392, 523, 659, 784, 1046, 1568], 0.1, 0.11, 'triangle');
        noiseHit(0.9, 0.12, 1600, 0.35);
        tone(98, 1.4, 'sine', 0.06, 0.1);
        break;
      case 'fail':
        tone(220, 0.3, 'sawtooth', 0.05, 0, 110);
        tone(165, 0.5, 'sawtooth', 0.04, 0.15, 82);
        break;
      case 'revive':
        arp([392, 523, 659, 784], 0.08, 0.09, 'sine');
        break;
      default:
        tone(520, 0.04, 'sine', 0.04);
    }
  }

  UK.Audio = {
    unlock: ensure,
    play: play,
    setMuted: function (value) { muted = !!value; },
    isMuted: function () { return muted; }
  };
})();
