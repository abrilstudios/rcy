// Forwards every render quantum of the tab's audio, all channels, as Float32.
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length) {
      const chans = input.length === 1 ? [input[0], input[0]] : [input[0], input[1]];
      this.port.postMessage(chans.map((c) => c.slice()));
    }
    return true;
  }
}
registerProcessor("capture", Capture);
