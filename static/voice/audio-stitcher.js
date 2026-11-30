(function () {
  const floor=10**(-48/20), gatePower=10**(-36/10), rmsTarget=10**(-15/20), peakLimit=0.98;
  const volumeKey='vjbot_teacher_volume', outputs=new Set();
  let volume=100, ceiling;
  const clampVolume=value=>Math.min(150,Math.max(70,Math.round(value)));
  const readVolume=()=>{
    const value=Number(window.localStorage?.getItem(volumeKey) || 100);
    return Number.isFinite(value) ? clampVolume(value) : 100;
  };
  try {volume=readVolume();} catch { /* Storage can be disabled. */ }
  function refreshVolume() {
    for (const output of outputs) output();
    for (const [input,readout] of volumeControls) {
      input.value=String(volume);readout.textContent=`${volume}%`;
      input.setAttribute('aria-valuetext',`${volume}%`);
    }
  }
  const volumeControls=[];
  for (const id of ['voice-v2-volume','live-volume']) {
    const input=window.document?.getElementById(id), readout=window.document?.getElementById(id+'-value');
    if (!input || !readout) continue;
    volumeControls.push([input,readout]);
    input.addEventListener('input',()=>{
      volume=clampVolume(Number(input.value));
      try {window.localStorage?.setItem(volumeKey,String(volume));} catch { /* Still apply it in this tab. */ }
      refreshVolume();
    });
  }
  window.addEventListener?.('storage',event=>{
    if (event.key!==volumeKey && event.key!==null) return;
    try {volume=readVolume();refreshVolume();} catch { /* Leave the current level intact. */ }
  });
  refreshVolume();

  function createOutput(context,destination=context.destination) {
    if (!context.createDynamicsCompressor || !context.createWaveShaper) return null;
    const input=context.createGain(), compressor=context.createDynamicsCompressor();
    const headroom=context.createGain(),limit=context.createWaveShaper();
    compressor.threshold.value=-6;compressor.knee.value=3;compressor.ratio.value=6;
    compressor.attack.value=0.003;compressor.release.value=0.08;
    // Give the soft ceiling room for transients that escape the compressor attack.
    // Preserve unity at ordinary speech levels instead of hard clipping at ±1.
    const range=8,knee=0.8;
    headroom.gain.value=1/range;
    ceiling??=Float32Array.from({length:2049},(_,i)=>{
      const sample=range*(i/1024-1),magnitude=Math.abs(sample),room=peakLimit-knee;
      return magnitude<=knee ? sample : Math.sign(sample)*(knee+room*Math.tanh((magnitude-knee)/room));
    });
    limit.curve=ceiling;
    input.connect(compressor).connect(headroom).connect(limit).connect(destination);
    input.gain.value=volume/100;
    const update=()=>input.gain.setTargetAtTime(volume/100,context.currentTime,0.02);
    outputs.add(update);
    return {input,disconnect(){outputs.delete(update);input.disconnect();compressor.disconnect();headroom.disconnect();limit.disconnect();}};
  }
  const pause={start:0,inline:0.055,sentence:0.2,arrow:0.26,blank:0.5};
  const maxSeconds=90;
  function bounded(promise,signal,milliseconds,detail) {
    return new Promise((resolve,reject)=>{
      if (signal.aborted) {reject(signal.reason);return;}
      const timer=setTimeout(()=>finish(reject,new Error(detail)),milliseconds);
      const cancel=()=>finish(reject,signal.reason);
      function finish(settle,value) {clearTimeout(timer);signal.removeEventListener('abort',cancel);settle(value);}
      signal.addEventListener('abort',cancel,{once:true});
      promise.then(value=>finish(resolve,value),error=>finish(reject,error));
    });
  }
  function create({audioContext,sink}={}) {
    const Context=window.AudioContext || window.webkitAudioContext;
    if (!audioContext && !Context) throw new Error('Trình duyệt không hỗ trợ ghép âm thanh.');
    const abort=new AbortController(), context=audioContext || new Context({sampleRate:24000});
    const destination=sink || context.destination;
    const ready=context.state==='running' ? Promise.resolve()
      : bounded(context.resume(),abort.signal,5000,'Trình duyệt chưa cho phát âm thanh. Bấm Nghe lại.');
    ready.catch(()=>{});
    let next=0, closed=false;
    let previousVoice, previousModel, previousGain;
    const active=new Set();
    let output;
    let tail=Promise.resolve();
    async function append(segment) {
      await ready;
      if (closed) return;
      if (active.size>=2) await active.values().next().value.done;
      if (closed) return;
      const uri=audioDataUrl(segment);
      const encoded=Uint8Array.from(atob(uri.slice(uri.indexOf(',')+1)),character=>character.charCodeAt(0));
      const buffer=await bounded(context.decodeAudioData(encoded.buffer),abort.signal,5000,'Không giải mã được âm thanh.');
      if (closed) return;
      if (!Number.isFinite(buffer.duration) || buffer.duration<=0 || buffer.duration>maxSeconds || ![1,2].includes(buffer.numberOfChannels))
        throw new Error('Định dạng hoặc thời lượng đoạn âm thanh không được hỗ trợ.');
      const channels=Array.from({length:buffer.numberOfChannels},(_,index)=>buffer.getChannelData(index));
      let first=buffer.length,last=-1;
      for (const channel of channels) {
        for (let i=0;i<first;i++) if (Math.abs(channel[i])>=floor) {first=i;break;}
        for (let i=channel.length-1;i>last;i--) if (Math.abs(channel[i])>=floor) {last=i;break;}
      }
      if (last<first) throw new Error('Nhà cung cấp trả về đoạn âm thanh im lặng.');
      let squares=0,samples=0,allSquares=0,peak=0;
      const frame=Math.round(buffer.sampleRate*0.02);
      for (let at=first;at<=last;at+=frame) {
        let power=0;
        const end=Math.min(last+1,at+frame), count=(end-at)*channels.length;
        for (const channel of channels) for (let i=at;i<end;i++) {
          const sample=channel[i];power+=sample*sample;peak=Math.max(peak,Math.abs(sample));
        }
        allSquares+=power;
        if (power/count>=gatePower) {squares+=power;samples+=count;}
      }
      const mean=samples ? squares/samples : allSquares/((last-first+1)*channels.length);
      const {voice,model}=segment;
      const labelled=typeof voice==='string' && voice.trim() && typeof model==='string' && model.trim();
      let gain=Math.min(rmsTarget/Math.sqrt(mean),4);
      if (labelled && voice===previousVoice && model===previousModel)
        gain=Math.min(previousGain*1.35,Math.max(previousGain*0.75,gain));
      if (output===undefined) output=createOutput(context,destination);
      const playbackGain=output ? gain : Math.min(gain*volume/100,peakLimit/peak);
      const lead=Math.min(first,Math.round(buffer.sampleRate*0.025));
      const trail=Math.min(buffer.length-1-last,Math.round(buffer.sampleRate*0.04));
      first-=lead;last+=trail;
      const source=context.createBufferSource(), envelope=context.createGain();
      source.buffer=buffer;source.playbackRate.value=segment.speed;
      source.connect(envelope).connect(output?.input || destination);
      const start=Math.max(context.currentTime+0.015,next+(pause[segment.boundary] || 0));
      const seconds=(last-first+1)/buffer.sampleRate, duration=seconds/segment.speed;
      const sampleTime=1/(buffer.sampleRate*segment.speed);
      const fadeIn=Math.min(0.008,lead*sampleTime+0.003,duration/2);
      const fadeOut=Math.min(0.01,trail*sampleTime+0.003,duration/2);
      envelope.gain.setValueAtTime(0,start);envelope.gain.linearRampToValueAtTime(playbackGain,start+fadeIn);
      envelope.gain.setValueAtTime(playbackGain,start+duration-fadeOut);envelope.gain.linearRampToValueAtTime(0,start+duration);
      next=start+duration;
      let settle;
      const entry={source,done:new Promise(resolve=>{settle=resolve;}),finish(){
        if (!active.delete(entry)) return;
        source.onended=null;source.disconnect();envelope.disconnect();settle();
      }};
      active.add(entry);source.onended=entry.finish;tail=entry.done;
      source.start(start,first/buffer.sampleRate,seconds);
      previousVoice=labelled ? voice : undefined;
      previousModel=labelled ? model : undefined;
      previousGain=output ? gain : playbackGain/(volume/100);
    }
    function stop() {
      if (closed) return;
      closed=true;abort.abort();
      for (const entry of active) {
        try {entry.source.stop();} catch { /* Already ended. */ }
        entry.finish();
      }
      output?.disconnect();
      if (!audioContext) context.close().catch(()=>{});
    }
    return {append,finish:async()=>{
      await tail;
      // The compressor delays the final samples by a few milliseconds.
      if (output && !closed) await new Promise(resolve=>setTimeout(resolve,10));
    },stop};
  }
  window.VJVoiceStitcher=Object.freeze({create,createOutput});
})();
