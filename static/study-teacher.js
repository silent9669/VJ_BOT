// Generated presentation never replaces canonical exercise values or answer keys.
(function () {
  const active = new Set();
  function identity() {
    try {
      const owner = typeof signedInUser === 'undefined' ? null : signedInUser?.user_id;
      if (typeof signedInUser !== 'undefined' && signedInUser?.is_admin === true) return JSON.stringify([owner,location.hash,'platform']);
      return JSON.stringify([owner,location.hash,window.usesAntigravityOAuth?.(owner),
        window.antigravityConnectionId?.(owner),owner && window.VJProfiles?.active(owner),
        document.getElementById('ai-current-model')?.textContent || '']);
    } catch {return null;}
  }
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  function refresh() {for (const entry of [...active]) entry.refresh();}
  for (const event of ['hashchange','popstate','vjbot-account-ready','vjbot-ai-changed','vjbot-voice-changed']) window.addEventListener(event,refresh);
  window.addEventListener('pagehide',()=>{for(const entry of active)entry.clear();});
  window.addEventListener('storage',refresh);
  const observer = new MutationObserver(refresh);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','class']});

  function teacherButton(text,type='button'){
    const button=document.createElement('button');
    button.type=type;button.className='study-teacher-button';button.textContent=text;
    return button;
  }

  globalThis.studyTarget = (key,element,source) => ({key,element,source:String(source ?? '')});
  globalThis.cancelPracticeCoach = () => {for(const entry of active)if(entry.practice)entry.clear();};
  globalThis.openLessonTutor = () => {
    const current=[...active].filter(entry=>entry.panel.closest('#panel-lesson.active') && entry.available());
    const focus=globalThis.teacherContext?.()?.focus;
    const entry=current.find(entry=>same(entry.focus(),focus)) || (focus?.kind!=='question'?current[0]:null);
    return entry?.open();
  };
  globalThis.mountLessonTutor = (host,{lesson,focus=null,view='checks',task=null,targets=[],title='Bài học',
    isCurrent=()=>true,revealWhen=()=>true,onApply=()=>{},coach=null,teachLabel='Nhờ thầy giải thích'}={}) => {
    const panel=document.createElement('aside');panel.className=coach?'study-teacher practice-coach':'study-teacher';
    panel.setAttribute('aria-label','Hỏi thầy Lâm');panel.setAttribute('data-teacher-exclude','');
    const toggle=teacherButton('Hỏi thầy Lâm');toggle.className+=' study-teacher-toggle';
    const box=document.createElement('div');box.className='study-teacher-content';box.id=`study-teacher-${crypto.randomUUID()}`;box.hidden=true;
    toggle.setAttribute('aria-controls',box.id);toggle.setAttribute('aria-expanded','false');
    const heading=document.createElement('strong');heading.className='study-teacher-title';heading.textContent=title;
    const actions=document.createElement('div');actions.className='study-teacher-actions';
    const coachButton=coach && teacherButton(coach.label);
    if(coachButton){coachButton.className+=' practice-coach-action';actions.append(coachButton);}
    const teach=teacherButton(teachLabel);teach.className+=' study-teacher-teach';
    const liveButton=teacherButton('Nói trực tiếp');
    liveButton.setAttribute('data-lesson-live','');
    const compare=teacherButton('Xem bản gốc');compare.className+=' study-teacher-compare';compare.hidden=true;
    actions.append(teach,liveButton,compare);
    const generated=document.createElement('section');generated.className='study-generated-fields';generated.hidden=true;
    generated.setAttribute('aria-label','Phần thầy giảng');
    const log=document.createElement('div');log.className='study-teacher-messages';log.setAttribute('role','log');log.setAttribute('aria-label','Trò chuyện với thầy Lâm');
    const form=document.createElement('form');form.className='study-teacher-compose';
    const label=document.createElement('label');label.textContent='Em muốn hỏi thầy điều gì?';
    const input=document.createElement('textarea');input.rows=2;input.maxLength=6000;input.required=true;
    input.placeholder='Ví dụ: Thầy giải thích giúp em vì sao dùng mẫu câu này nhé?';label.append(input);
    const composeActions=document.createElement('div');composeActions.className='study-teacher-actions';
    const send=teacherButton('Gửi thầy','submit'),retry=teacherButton('Gửi lại cho thầy'),edit=teacherButton('Hỏi câu khác');
    retry.hidden=true;edit.hidden=true;
    const status=document.createElement('p');status.className='study-teacher-status';status.setAttribute('role','status');
    composeActions.append(send,retry,edit);form.append(label,composeActions);
    box.append(heading,actions,generated,log,form,status);panel.append(toggle,box);host.append(panel);
    const bind=targets=>targets.filter(target=>target.element && target.source.trim());
    let bindings=bind(targets),attempt=focusedTaskAttempt(lesson,focus,view,task);
    let controller=null,ticket=null,route=null,failed=null,translated=null,disposed=false,showingGenerated=false,played=false;
    const available=()=>!disposed && panel.isConnected && !panel.hidden && isCurrent();
    const live=()=>available() && !box.hidden && ticket===identity();
    function controls(busy=false){
      teach.disabled=busy;compare.disabled=busy;if(coachButton)coachButton.disabled=busy;
      input.readOnly=busy || Boolean(failed);send.disabled=busy || Boolean(failed);retry.disabled=busy;
      retry.hidden=!failed;edit.hidden=!failed;edit.disabled=busy;form.setAttribute('aria-busy',String(busy));
    }
    function restore() {
      if(showingGenerated){
        for(const target of bindings)if(target.element.textContent===translated.get(target.key))target.element.textContent=target.source;
        onApply(null);
      }
      showingGenerated=false;compare.textContent='Xem phần thầy giảng';
      generated.hidden=true;
    }
    function clear() {
      const request=controller;controller=null;request?.abort();
      if(played){played=false;globalThis.stopSpeech?.();}
      restore();translated=null;ticket=null;route=null;failed=null;
      box.hidden=true;toggle.setAttribute('aria-expanded','false');
      log.replaceChildren();input.value='';status.textContent='';
      generated.replaceChildren();compare.hidden=true;
      controls();teach.setAttribute('aria-busy','false');teach.textContent=teachLabel;
      coachButton?.setAttribute('aria-busy','false');
    }
    function open(moveFocus=true){
      if(!available())return false;
      const owner=identity();
      if(!box.hidden && ticket!==owner)clear();
      if(box.hidden){
        ticket=owner;route=`study/${crypto.randomUUID()}`;box.hidden=false;toggle.setAttribute('aria-expanded','true');
      }
      if(moveFocus){panel.scrollIntoView?.({block:'nearest'});input.focus();}
      return true;
    }
    let opener=toggle;
    function close(){clear();(opener.isConnected && !opener.hidden && !opener.closest?.('details:not([open])')?opener:toggle).focus();opener=toggle;}
    toggle.onclick=()=>{opener=toggle;if(box.hidden)open();else close();};
    box.onkeydown=event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
      else if(event.key==='Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing && event.target===input){event.preventDefault();submit();}
    };
    const entry={panel,practice:Boolean(coach),available,focus:()=>focus,open,clear,refresh(){
      if(!panel.isConnected){cleanup();return;}
      const hidden=!revealWhen();
      if(panel.hidden!==hidden)panel.hidden=hidden;
      if(!box.hidden && !live())clear();
    }};
    function cleanup(){if(disposed)return;clear();disposed=true;active.delete(entry);panel.remove();}
    function select(selection,trigger){
      if(!same(focus,selection.focus)){
        const wasOpen=!box.hidden;
        clear();
        focus=selection.focus;task=selection.task ?? null;heading.textContent=selection.title;
        bindings=bind(selection.targets);onApply=selection.onApply || (()=>{});
        attempt=focusedTaskAttempt(lesson,focus,view,task);
        opener=toggle;
        if(wasOpen)open(false);
      }
      if(trigger){opener=trigger;open();}
    }
    function message(speaker,text,kind=''){
      const row=document.createElement('div');row.className=`study-teacher-message ${speaker==='Em'?'is-learner':'is-teacher'}`;
      const name=document.createElement('strong');name.textContent=speaker;
      const content=document.createElement('span');content.textContent=text;if(kind)content.className=kind;
      row.append(name,content);
      if(speaker!=='Em'){
        const context={lesson,focus,view,task},audioRoute=route;
        const listen=teacherButton('Nghe thầy đọc');listen.onclick=()=>{
          if(!live() || route!==audioRoute)return;
          played=true;
          playGeminiTTS(text,{...context,mode:'bilingual',privateAudio:true});
        };row.append(listen);
      }
      log.append(row);row.scrollIntoView?.({block:'nearest'});
    }
    async function run(button,pending,work,onFailure,timeout){
      if(controller || !live())return;
      if(ticket===null){status.textContent='Chưa kết nối được với AI. Em mở Cài đặt để chọn lại nhé.';return;}
      const request=new AbortController();
      controller=request;controls(true);button.setAttribute('aria-busy','true');status.textContent=pending;
      const current=()=>controller===request && !request.signal.aborted && live();
      try{await work(request,current);}
      catch(error){if(current()){status.textContent=error.name==='TimeoutError'?timeout:error.message || 'Chưa kết nối được với thầy.';onFailure?.();}}
      finally{
        if(controller===request){
          controller=null;button.setAttribute('aria-busy','false');
          if(!live())clear();else controls();
        }
      }
    }
    liveButton.onclick=()=>{
      if(!available() || box.hidden)return;
      if(!live()){clear();return;}
      const context={lesson,focus,view,task,title:heading.textContent,returnFocus:toggle,autoStart:true};
      // Leaving the dock cancels text work; Live records assistance only when needed for a turn.
      clear();
      return window.openLiveConversation?.(context);
    };
    function submit(retrying=false){
      if(retrying!==Boolean(failed))return;
      const text=input.value.trim();
      if(!retrying && !text){input.focus();return;}
      if(text.length>6000){status.textContent='Em viết câu hỏi trong 6.000 ký tự nhé.';return;}
      const turn=retrying?failed:{body:null,text};
      return run(retrying?retry:send,'Thầy đang đọc câu hỏi của em…',async(request,current)=>{
        if(!turn.body){
          const body={message:turn.text,lesson,focus,view,channel:'quick',intent:'message',
            screen:{route,title:'Hỏi thầy Lâm',level:lesson.level,text:''},request_id:crypto.randomUUID()};
          if(focus?.kind==='question'){
            if(!attempt)throw new Error('Bài đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
            const question=attempt.task;
            await recordTaskEvent(attempt,'assist',{help:'chat'});
            body.task=await taskReference(question);turn.task=body.task;
          }
          turn.body=JSON.stringify(body);
        }
        if(!current())return;
        const response=await apiFetch('/api/chat',{method:'POST',signal:AbortSignal.any([request.signal,AbortSignal.timeout(35000)]),
          headers:{'Content-Type':'application/json'},body:turn.body});
        const data=await response.json();if(!current())return;
        if(!response.ok)throw new Error(data.detail || 'Chưa gửi được câu hỏi. Em gửi lại cho thầy nhé.');
        const reply=data.reply || data.response;
        if(typeof reply!=='string' || !reply.trim())throw new Error('Chưa nhận được câu trả lời. Em gửi lại cho thầy nhé.');
        if(turn.task && (data.task?.id!==turn.task.id || data.task?.revision!==turn.task.revision))throw new Error('Bài đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
        message('Em',turn.text);message('Thầy Lâm',reply);failed=null;input.value='';status.textContent='';
      },()=>{failed=turn;},'Kết nối hơi lâu. Em bấm gửi lại cho thầy nhé.');
    }
    form.onsubmit=event=>{event.preventDefault();return submit();};
    retry.onclick=()=>submit(true);
    edit.onclick=()=>{failed=null;status.textContent='';controls();input.focus();};
    if(coachButton)coachButton.onclick=()=>run(coachButton,coach.pending,async(request,current)=>{
      const reply=await coach.request(attempt,request,current);
      if(current()){message('Thầy Lâm',reply,'practice-coach-reply');status.textContent='';}
    },null,'Chưa nhận được lời giải thích. Em có thể thử lại.');
    compare.onclick=()=>{
      if(!translated || !live())return;
      if(showingGenerated){restore();status.textContent='Đang xem nội dung gốc.';}
      else{
        for(const target of bindings)target.element.textContent=translated.get(target.key);
        showingGenerated=true;compare.textContent='Xem bản gốc';onApply(translated);
        generated.hidden=!generated.children.length;
        status.textContent='Đang xem phần thầy giảng. Em có thể mở lại bản gốc.';
      }
    };
    teach.onclick=()=>{
      if(translated){if(live())input.focus();return;}
      return run(teach,'Thầy đang xem bài của em…',async(request,current)=>{
        let reference=null;
        if(focus?.kind==='question'){
          if(!attempt)throw new Error('Bài đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
          const question=attempt.task;
          await recordTaskEvent(attempt,'assist',{help:'translation'});
          reference=await taskReference(question);
        }
        if(!current())return;
        const response=await apiFetch('/api/practice/coach',{method:'POST',signal:AbortSignal.any([request.signal,AbortSignal.timeout(35000)]),
          headers:{'Content-Type':'application/json'},body:JSON.stringify({lesson,focus,view,action:'teach',...(reference?{task:reference}:{})})});
        const data=await response.json();
        if(!current())return;
        if(!response.ok)throw new Error(data.detail || 'Chưa nhận được lời giải thích. Bài gốc vẫn được giữ nguyên.');
        if(data.action!=='teach' || !same(data.lesson,lesson) || !same(data.focus,focus) || data.view!==view
          || typeof data.reply!=='string' || !data.reply.trim() || data.reply.length>2000 || !Array.isArray(data.fields) || data.fields.length>64)throw new Error('Phản hồi không khớp bài đang mở. Em thử lại nhé.');
        if(reference && (data.task?.id!==reference.id || data.task?.revision!==reference.revision))throw new Error('Bài đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
        const fields=new Map();
        for(const field of data.fields){
          if(!field || typeof field.key!=='string' || typeof field.source!=='string' || typeof field.text!=='string'
            || !field.text.trim() || field.text.length>8000 || fields.has(field.key))throw new Error('Phần giải thích chưa đầy đủ. Em có thể thử lại.');
          fields.set(field.key,field);
        }
        for(const target of bindings){
          const field=fields.get(target.key);
          if(!field || field.source!==target.source || target.element.textContent!==target.source)throw new Error('Bài gốc đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
        }
        translated=new Map([...fields].map(([key,field])=>[key,field.text]));
        for(const target of bindings)target.element.textContent=translated.get(target.key);
        generated.replaceChildren();
        const bound=new Set(bindings.map(target=>target.key));
        for(const field of fields.values())if(!bound.has(field.key) && field.text!==field.source){
          const original=document.createElement('p');original.lang='ja';original.textContent=field.source;
          const translation=document.createElement('p');translation.textContent=field.text;
          const label=document.createElement('strong');label.textContent='Ghi chú thêm của thầy';
          generated.append(label,original,translation);
        }
        generated.hidden=!generated.children.length;
        showingGenerated=true;compare.hidden=false;compare.textContent='Xem bản gốc';
        onApply(translated);
        message('Thầy Lâm',data.reply,'study-teacher-reply');status.textContent='';
        teach.textContent='Hỏi thêm về phần giải thích';
      },()=>{teach.textContent='Nhờ thầy thử lại';},'Kết nối hơi lâu. Em nhờ thầy thử lại nhé.');
    };
    active.add(entry);
    panel.hidden=!revealWhen();
    if(coach?.automatic && open(false))void coachButton.onclick();
    return {open,select,cleanup,actions};
  };
  globalThis.mountLessonTeaching = (body,item,level,skill) => {
    const descriptor=currentLesson,lesson=buildLessonContext(item,level,skill);
    const reference=body.querySelector('#lesson-reference');
    const target=(key,selector,source)=>studyTarget(key,reference.querySelector(selector),source);
    const targets=[
      target('meaning','.lesson-meaning',item.meaning_vi),
      target('formula','.lesson-formula code',item.formula),
      target('explanation','.lesson-explain',item.explanation || item.summary),
      target('translation','.reading-translation',item.translation),
      target('script_vi','.listening-translation',item.script_vi),
      ...(item.examples || []).map((example,index)=>target(`example:${index}:vi`,`[data-teacher-example="${index}"] .example-vi`,example.vi))
    ];
    const formula=reference.querySelector('.lesson-formula code'),layout=reference.querySelector('.grammar-layout');
    const overview={focus:null,title:item.title || item.jp || 'Bài học',targets,
      onApply:()=>{if(formula && layout)layout.innerHTML=grammarFormulaHtml(formula.textContent);}};
    const dock=mountLessonTutor(reference,{lesson,...overview,
      isCurrent:()=>currentLesson===descriptor && body.dataset.mode==='read' && body.closest?.('#panel-lesson')?.hidden!==true});
    const reset=teacherButton('Hỏi về toàn bài');reset.hidden=true;dock.actions.append(reset);
    function select(selection,trigger){
      globalThis.setTeacherFocus?.(selection.focus);
      dock.select(selection,trigger);
      reset.hidden=!selection.focus;
    }
    reset.onclick=()=>select(overview,reset);
    const words=[...reference.querySelectorAll('.word-detail')].map((element,index)=>{
      const word=item.items[index],host=element.querySelector('.word-detail-body');
      const selection={focus:{kind:'word',index},title:word.jp,
        targets:[studyTarget('word:vi',host.querySelectorAll('.word-answer p')[1],word.vi),
          ...(word.examples || []).map((example,i)=>studyTarget(`word:example:${i}:vi`,host.querySelectorAll('.example-vi')[i],example.vi))]};
      const ask=teacherButton('Hỏi thầy về từ này');ask.className+=' word-teacher-button';
      ask.setAttribute('aria-label',`Hỏi thầy về từ ${word.jp}`);
      ask.onclick=()=>select(selection,ask);host.append(ask);
      return selection;
    });
    return {selectWord:index=>{if(words[index])select(words[index]);},reset:()=>select(overview)};
  };
  let releaseFlashcard=()=>{},releaseKaiwa=()=>{},releaseQuiz=()=>{};
  globalThis.clearStudySurface = kind => {
    if(kind==='flashcards'){releaseFlashcard();releaseFlashcard=()=>{};}
    if(kind==='kaiwa'){releaseKaiwa();releaseKaiwa=()=>{};}
    if(kind==='quiz'){releaseQuiz();releaseQuiz=()=>{};}
  };
  globalThis.mountFlashcardTeaching = item => {
    releaseFlashcard();
    const context=globalThis.teacherContext?.(),card=document.getElementById('flashcard-card');
    if(!context?.lesson || context.focus?.kind!=='word')return;
    const host=document.createElement('div');host.className='flashcard-teaching';card.closest('.flashcard-stage').append(host);
    const dock=mountLessonTutor(host,{lesson:context.lesson,focus:context.focus,
      isCurrent:()=>fcDeck[fcIdx]===item,revealWhen:()=>card.classList.contains('flipped'),
      targets:[studyTarget('word:vi',document.getElementById('fc-back-meaning'),item.back),
        studyTarget('word:example:0:vi',document.getElementById('fc-example-vi'),item.exampleVi)]});
    releaseFlashcard=()=>{dock.cleanup();host.remove();};
  };
  globalThis.mountKaiwaTeaching = (scenario,prompt) => {
    releaseKaiwa();
    const descriptor=findFeatureLesson('kaiwa',activeKaiwaLevel,`kaiwa-lesson:${activeKaiwaLevel}:${activeKaiwaKey}`);
    const index=descriptor?.examples?.findIndex(example=>example.jp===prompt.jp && example.vi===prompt.vi);
    if(index===undefined || index<0)return;
    const key=activeKaiwaKey,position=activeKaiwaPromptIdx,host=document.createElement('div');
    document.querySelector('.kaiwa-prompt-card').append(host);
    const dock=mountLessonTutor(host,{lesson:buildLessonContext(descriptor,activeKaiwaLevel,'listening'),focus:{kind:'example',index},
      targets:[studyTarget('example:vi',document.getElementById('kaiwa-prompt-vi'),prompt.vi)],
      isCurrent:()=>activeKaiwaKey===key && activeKaiwaPromptIdx===position});
    releaseKaiwa=()=>{dock.cleanup();host.remove();};
  };
  globalThis.mountQuizTeaching = () => {
    releaseQuiz();
    const index=examQuestionIdx,question=currentExamQuestions[index];
    const descriptor=featureLessons('quiz',activeQuizLevel).find(item=>item.examIndex===activeQuizTestIdx);
    if(!question || !descriptor)return;
    const host=document.createElement('div');document.getElementById('quiz-card').append(host);
    const buttons=[...document.querySelectorAll('#quiz-options-grid .quiz-option-label')];
    const task=lessonQuestions(descriptor,activeQuizLevel,'reading')[index];
    if(!task || task.unavailable_reason){host.remove();return;}
    const dock=mountLessonTutor(host,{lesson:buildLessonContext(descriptor,activeQuizLevel,'reading'),focus:{kind:'question',index},view:'exam',task,
      targets:buttons.map((element,i)=>studyTarget(`question:option:${i}`,element,task.opts[i])),
      isCurrent:()=>examQuestionIdx===index && currentExamQuestions[index]===question && !document.getElementById('quiz-card').hidden});
    releaseQuiz=()=>{dock.cleanup();host.remove();};
  };
})();
