/* Turns the microphone into 16-bit frames of 50 ms and reports how loud each one is. Runs off the main thread. */
class Pcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate / 20);
    this.buf = new Int16Array(this.size);
    this.n = 0;
    this.sum = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      this.sum += s * s;
      if (this.n === this.size) {
        const pcm = this.buf.slice().buffer;
        this.port.postMessage({ pcm, rms: Math.sqrt(this.sum / this.size) }, [pcm]);
        this.n = 0;
        this.sum = 0;
      }
    }
    return true;
  }
}
registerProcessor("recorem-pcm", Pcm);
