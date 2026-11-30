class VJBotVadProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.squares=0;
    this.samples=0;
    this.phase=0;
    this.sum=0;
    this.pcm=new DataView(new ArrayBuffer(960)); // 30 ms of 16 kHz PCM16
    this.offset=0;
  }
  process(inputs) {
    const channel=inputs[0]?.[0];
    if (channel) {
      for (const sample of channel) {
        this.squares+=sample*sample;this.samples++;
        // Average source samples over each 16 kHz output sample, including fractional overlaps.
        let remaining=16000;
        while (remaining>0) {
          const weight=Math.min(remaining,sampleRate-this.phase);
          this.sum+=sample*weight;this.phase+=weight;remaining-=weight;
          if (this.phase<sampleRate) continue;
          const mean=Math.max(-1,Math.min(1,this.sum/sampleRate));
          this.pcm.setInt16(this.offset,Math.round(mean*(mean<0?32768:32767)),true);
          this.offset+=2;this.phase=0;this.sum=0;
          if (this.offset!==this.pcm.byteLength) continue;
          const pcm=this.pcm.buffer;
          this.port.postMessage({rms:Math.sqrt(this.squares/this.samples),pcm},[pcm]);
          this.pcm=new DataView(new ArrayBuffer(960));this.offset=0;
          this.samples=0;this.squares=0;
        }
      }
    }
    return true;
  }
}
registerProcessor('vjbot-vad-processor',VJBotVadProcessor);
