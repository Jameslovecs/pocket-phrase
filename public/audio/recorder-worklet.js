// PCM capture only. Audio is never sent over the network or written to storage.
class PocketRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(2048);
    this.offset = 0;
    this.port.onmessage = ({ data }) => {
      if (data === "flush") {
        this.send();
        this.port.postMessage({ type: "flushed" });
      }
    };
  }
  send() {
    if (!this.offset) return;
    const samples = this.buffer.slice(0, this.offset);
    this.port.postMessage({ samples }, [samples.buffer]);
    this.offset = 0;
  }
  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let mono = 0;
      for (const channel of channels) mono += channel[i] / channels.length;
      this.buffer[this.offset++] = mono;
      if (this.offset === this.buffer.length) this.send();
    }
    return true;
  }
}
registerProcessor("pocket-recorder", PocketRecorder);
