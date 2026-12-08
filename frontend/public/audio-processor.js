/**
 * AudioWorkletProcessor that downsamples browser microphone Float32 audio
 * from any native sampleRate (e.g. 44.1 kHz / 48 kHz) to 16 kHz mono Int16 PCM
 * in ~100ms (1600 samples / 3200 bytes) frames.
 */
class PCM16Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSamples = 1600; // 100ms at 16 kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
    this.paused = false;
    this.resamplePhase = 0;
    this.lastSample = 0;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "setPaused") {
        this.paused = Boolean(msg.paused);
        if (this.paused) {
          this.flush();
        }
      } else if (msg.type === "flush") {
        this.flush();
      }
    };
  }

  flush() {
    if (this.offset > 0) {
      const slice = this.buffer.slice(0, this.offset);
      this.port.postMessage(slice.buffer, [slice.buffer]);
      this.offset = 0;
    }
  }

  pushInt16(sampleFloat) {
    const clamped = Math.max(-1, Math.min(1, sampleFloat));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    this.buffer[this.offset++] = int16;

    if (this.offset >= this.chunkSamples) {
      const out = this.buffer;
      this.buffer = new Int16Array(this.chunkSamples);
      this.offset = 0;
      this.port.postMessage(out.buffer, [out.buffer]);
    }
  }

  process(inputs) {
    const inputChannels = inputs[0];
    if (!inputChannels || inputChannels.length === 0 || this.paused) {
      return true;
    }

    // Mix down to mono if multiple channels exist
    const ch0 = inputChannels[0];
    if (!ch0 || ch0.length === 0) {
      return true;
    }

    let mono = ch0;
    if (inputChannels.length > 1) {
      mono = new Float32Array(ch0.length);
      const count = inputChannels.length;
      for (let i = 0; i < ch0.length; i++) {
        let sum = 0;
        for (let c = 0; c < count; c++) {
          sum += inputChannels[c][i];
        }
        mono[i] = sum / count;
      }
    }

    // Direct passthrough when AudioContext already runs at 16 kHz
    if (sampleRate === this.targetSampleRate) {
      for (let i = 0; i < mono.length; i++) {
        this.pushInt16(mono[i]);
      }
      return true;
    }

    // Linear interpolation resampling from native sampleRate -> 16 kHz
    const ratio = sampleRate / this.targetSampleRate;
    let pos = this.resamplePhase;
    while (pos < mono.length) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = idx === 0 && pos < 1 ? this.lastSample : mono[idx];
      const s1 = idx + 1 < mono.length ? mono[idx + 1] : mono[mono.length - 1];
      const interpolated = s0 + (s1 - s0) * frac;
      this.pushInt16(interpolated);
      pos += ratio;
    }

    this.resamplePhase = pos - mono.length;
    this.lastSample = mono[mono.length - 1];
    return true;
  }
}

registerProcessor("pcm16-processor", PCM16Processor);
