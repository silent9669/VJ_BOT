// Review retains original task positions; source-key agreement is not verified mastery.
function createPracticeRound(questions,indices=questions.map((_,index)=>index)){
  return {indices,index:0,correct:0,missed:[],blocked:0,unassessed:0,checked:false,
    answer(value){
      const originalIndex=this.indices[this.index],task=questions[originalIndex];
      if(this.checked || !task || task.unavailable_reason)return null;
      if(task.mode==='choice' && (!Number.isInteger(value) || value<0 || value>=task.opts.length))return null;
      if(['recall','writing'].includes(task.mode) && (typeof value!=='string' || !value.trim()))return null;
      this.checked=true;
      const correct=task.mode==='writing'?null:task.mode==='choice'?value===task.answer_index:
        (task.accepted_answers || []).some(answer=>answer.normalize('NFC').trim()===value.normalize('NFC').trim());
      if(correct===null)this.unassessed++;else if(correct)this.correct++;else this.missed.push(originalIndex);
      return {correct,originalIndex,selected:value};
    },
    next(){if(!this.checked)return false;this.index++;this.checked=false;return true;}
  };
}

let practiceRunRefresh = null;
function mountPracticeCoach(section, container, lesson, question, index, result, presentation={}) {
  const host=document.createElement('div');
  section.querySelector('.practice-actions').before(host);
  const owner=typeof signedInUser==='undefined'?null:signedInUser?.user_id;
  const action=result?'feedback':'hint';
  const dock=globalThis.mountLessonTutor?.(host,{...presentation,lesson,focus:{kind:'question',index},task:question,
    title:`Câu ${index+1}`,teachLabel:question.mode==='choice'?'Hiểu đề và các lựa chọn':'Hiểu đề bài',
    isCurrent:()=>!container.hidden && container.closest?.('#panel-lesson')?.hidden!==true
      && owner===(typeof signedInUser==='undefined'?null:signedInUser?.user_id) && presentation.isCurrent?.()!==false,
    coach:{
      label:result ? question.mode==='choice'?'Thầy giải thích câu này nhé':'Thầy xem câu em viết nhé' : 'Thầy gợi ý cho em nhé',
      pending:result && question.mode==='writing'?'Thầy đang đọc bài em viết…':'Thầy đang xem câu này cùng em…',
      automatic:Boolean(result?.saved && question.mode==='writing' && question.criteria?.length),
      async request(attempt,controller,current){
        if(!attempt)throw new Error('Bài đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
        await recordTaskEvent(attempt,'assist',{help:result?'chat':'hint'});
        const task=await taskReference(question);
        if(!current())return;
        const response=await apiFetch('/api/practice/coach',{method:'POST',
          headers:{'Content-Type':'application/json'},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)]),
          body:JSON.stringify({lesson,question_index:index,item_id:question.item_id,task,action,attempt_id:attempt.id,
            ...(attempt.sessionId?{session_id:attempt.sessionId}:{}),
            ...(result?question.mode==='choice'?{answer_index:result.selected}:{response_text:result.selected}:{})})});
        const data=await response.json();if(!current())return;
        if(!response.ok)throw new Error(data.detail||'Chưa nhận được lời giải thích của thầy. Em vẫn có thể tiếp tục làm bài.');
        const resultMatches=!result || (question.mode==='writing'
          ?data.source_correct===null && data.assessment?.comparison==='unassessed'
          :data.answer_index===question.answer_index && data.correct===result.correct);
        if(data.item_id!==question.item_id || data.action!==action || typeof data.reply!=='string' || !data.reply.trim()
          || data.task?.id!==task.id || data.task?.revision!==task.revision || !resultMatches)throw new Error('Câu hỏi hoặc đáp án đã thay đổi. Em mở lại câu này trước khi hỏi nhé.');
        return data.reply;
      }
    }});
  return ()=>{dock?.cleanup();host.remove();};
}
for(const event of ['hashchange','popstate','pagehide','vjbot-account-ready'])globalThis.addEventListener?.(event,()=>practiceRunRefresh?.());

function taskAssessmentMessage(assessment,matched){
  if(assessment?.comparison==='orthographic_difference')return 'Câu của em chỉ khác mẫu ở cách viết, như dấu câu hoặc khoảng trắng.';
  return matched?'Câu này khớp một cách viết mẫu.':'Câu của em khác bài mẫu; chưa thể kết luận sai nghĩa hay ngữ pháp.';
}
function practiceTaskIndices(item,questions,{reference=false}={}){
  if(Number.isInteger(item.reviewQuestionIndex) && item.reviewQuestionIndex>=0 && item.reviewQuestionIndex<questions.length)return [item.reviewQuestionIndex];
  const ids=reference?item.reference_task_ids:item.practice_path || item.guided_steps?.flatMap(step=>step.task_ids);
  if(ids?.length)return ids.map(id=>questions.findIndex(task=>task.task_id===id)).filter(index=>index>=0);
  return questions.map((_,index)=>index).filter(index=>questions[index].exchange?.stage!=='delayed');
}
function renderPracticeSession(container,item,level,skill){
  const questions=lessonQuestions(item,level,skill),lesson=buildLessonContext(item,level,skill);
  const scopedReview=Number.isInteger(item.reviewQuestionIndex) && item.reviewQuestionIndex>=0 && item.reviewQuestionIndex<questions.length;
  const initialIndices=practiceTaskIndices(item,questions),sessionId=crypto.randomUUID(),savedResponses=new Map();
  const runAccount=typeof signedInUser==='undefined'?null:signedInUser?.user_id;
  const currentRun=()=>runAccount===(typeof signedInUser==='undefined'?null:signedInUser?.user_id);
  let round=createPracticeRound(questions,initialIndices),review=scopedReview;
  const section=document.createElement('section');section.className='practice-session';container.append(section);
  const completion=document.getElementById('lesson-completion');
  const invalidateRun=()=>{
    if(!section.isConnected || currentRun())return false;
    globalThis.cancelPracticeCoach?.();savedResponses.clear();section.replaceChildren();
    const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Tài khoản đã đổi. Em mở lại bài để tiếp tục nhé.';
    section.append(message);completion.hidden=true;
    return true;
  };
  practiceRunRefresh=invalidateRun;
  function show(focus=false){
    if(!currentRun()){invalidateRun();return;}
    globalThis.cancelPracticeCoach?.();section.replaceChildren();
    if(round.index===round.indices.length){
      delete section.dataset.teacherQuestion;globalThis.setTeacherFocus?.(null);
      section.innerHTML=`<div class="practice-result"><h3 tabindex="-1">${review?'Kết quả lượt ôn':'Kết quả lượt luyện'}</h3>
        ${round.indices.length-round.blocked-round.unassessed>0?`<p class="practice-score">${round.correct}<span> / ${round.indices.length-round.blocked-round.unassessed} câu khớp đáp án hoặc mẫu có sẵn${review?' khi ôn':''}</span></p>`:''}
        <p>${round.indices.length-round.blocked-round.unassessed>0?'Các câu được kiểm tra bằng đáp án hoặc mẫu có sẵn. ':''}${round.unassessed?`${round.unassessed} câu tự viết đã lưu, chưa chấm đúng/sai. `:''}Lượt luyện này chưa xác nhận mức thành thạo. Nhận xét AI chỉ để tham khảo.</p>
        ${round.blocked?`<p>${round.blocked} câu đang tạm ngừng, chưa tính vào kết quả.</p>`:''}
        <div class="practice-result-actions"></div></div>`;
      const practiceResult=section.querySelector('.practice-result');
      if(practiceResult)globalThis.setTimeout?.(() => window.SakugaUI?.celebrate?.(practiceResult), 0);
      const actions=section.querySelector('.practice-result-actions');
      if(round.missed.length){
        const retry=document.createElement('button');retry.type='button';retry.textContent=`Ôn ${round.missed.length} câu chưa khớp`;
        retry.onclick=()=>{round=createPracticeRound(questions,round.missed);review=true;show(true);};actions.append(retry);
      }
      const restart=document.createElement('button');restart.type='button';restart.textContent='Luyện lại phần này';
      restart.onclick=renderPracticeSessionAfterReset;actions.append(restart);
      if(item.reference_task_ids?.length && !scopedReview){
        const reference=document.createElement('button');reference.type='button';reference.textContent='Luyện nhớ theo mẫu';
        reference.onclick=()=>{round=createPracticeRound(questions,practiceTaskIndices(item,questions,{reference:true}));review=true;show(true);};actions.append(reference);
      }
      if(item.delayed_review_task_id){
        const note=document.createElement('p');note.textContent='Em có thể thử tình huống mới trong phiên khác, sau ít nhất 24 giờ kể từ khi hoàn tất các bước tự viết.';actions.append(note);
      }
      completion.hidden=round.blocked>0 || scopedReview;
      if(focus)section.querySelector('h3').focus();
      return;
    }
    completion.hidden=true;
    const originalIndex=round.indices[round.index],question=questions[originalIndex];
    section.dataset.teacherQuestion=String(originalIndex);
    const attempt=taskAttempt(lesson,question,originalIndex,'checks',true);attempt.sessionId=sessionId;
    if(!container.hidden)globalThis.setTeacherFocus?.({kind:'question',index:originalIndex});
    const stage=item.guided_steps?.find(step=>step.task_ids.includes(question.task_id));
    const readingRecall=question.mode==='recall' && question.task_id?.includes(':question:recall:reading:');
    const recallHeading=readingRecall?'Cách đọc':null;
    const previous=(question.exchange?.prior_task_ids || []).map(id=>savedResponses.get(id)).filter(value=>typeof value==='string');
    section.innerHTML=`<div class="practice-meter"><span>${review?'Luyện lại':'Luyện tập'}</span><span>${round.index+1} / ${round.indices.length}</span>
      <progress value="${round.index}" max="${round.indices.length}" aria-label="Câu đã xem"></progress></div>
      ${stage?`<aside class="task-stage"><h3>${escapeHtml(stage.title)}</h3><p>${escapeHtml(stage.note)}</p><p lang="ja">${escapeHtml(stage.example.jp)}</p><details><summary>Cách đọc và nghĩa của ví dụ</summary><p lang="ja">${escapeHtml(stage.example.reading)}</p><p>${escapeHtml(stage.example.vi)}</p></details></aside>`:''}
      ${previous.length?`<aside data-teacher-exclude><strong>${['accept','refuse'].includes(question.exchange.stage)?'Lời mời em vừa viết trong phiên này':'Câu em viết ở bước trước trong phiên này'}</strong>${previous.map(text=>`<p lang="ja">${escapeHtml(text)}</p>`).join('')}</aside>`:''}
      ${question.exchange?.partner_reply?`<p class="task-partner" lang="ja">${escapeHtml(question.exchange.partner_reply)}</p><p>Đây là lời đáp soạn sẵn để em luyện tiếp.</p>`:''}
      <fieldset><legend tabindex="-1">${escapeHtml(recallHeading || taskInstruction(question) || (question.mode==='writing'?'Viết câu trả lời của em':question.mode==='recall'?'Câu trả lời của em':'Chọn một đáp án'))}</legend>
      ${taskPromptHtml({...question,instruction:recallHeading?question.instruction:''})}<div class="practice-options"></div></fieldset>
      ${question.criteria?.length?`<section class="task-writing-criteria"${question.exchange?.stage==='delayed'?' hidden':''}><h4>Thầy sẽ xem những điểm này</h4><ul>${question.criteria.map(text=>`<li>${escapeHtml(text)}</li>`).join('')}</ul></section>`:''}
      <div class="practice-feedback" role="status" hidden></div><div class="practice-actions"><button type="button" class="practice-primary" disabled>${question.mode==='writing'?'Gửi thầy nhận xét':'Kiểm tra'}</button></div>`;
    const options=section.querySelector('.practice-options'),action=section.querySelector('.practice-primary'),feedback=section.querySelector('.practice-feedback');
    if(question.unavailable_reason){
      feedback.hidden=false;feedback.textContent=taskUnavailableMessage(question);
      action.disabled=false;action.textContent='Bỏ qua câu này';action.onclick=()=>{round.blocked++;round.checked=true;round.next();show(true);};
      if(focus)section.querySelector('legend').focus();return;
    }
    if(question.script_jp){
      const listen=document.createElement('button');listen.type='button';listen.className='task-listen';listen.textContent='Nghe ngữ cảnh câu hỏi';
      listen.onclick=()=>playGeminiTTS(question.script_jp,{language:'ja-JP',lesson,focus:{kind:'question',index:originalIndex},task:question});
      section.querySelector('fieldset').prepend(listen);
    }
    let selected=null,pending=null;
    const optionTexts=[];
    const renderFeedback=()=>{
      if(question.mode==='choice' || question.mode==='writing'){feedback.replaceChildren();feedback.hidden=true;return;}
      if(!pending?.saved){feedback.replaceChildren();feedback.hidden=true;return;}
      feedback.hidden=false;
      const result=document.createElement('p');result.textContent=taskAssessmentMessage(pending?.assessment,pending?.correct);
      feedback.replaceChildren(result);
      const answers=question.accepted_answers || [];
      if(answers.length){
        const index=Math.max(0,answers.findIndex(answer=>answer.normalize('NFC').trim()===String(pending?.selected || '').normalize('NFC').trim()));
        const answer=document.createElement('p');answer.className='practice-sample';answer.lang='ja';answer.textContent=answers[index];
        const label=document.createElement('strong');label.textContent='Một cách viết';
        feedback.append(label,answer);
        if(answers.length>1){
          const variants=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('ul');
          variants.className='practice-variants';summary.textContent=`Các cách viết khác (${answers.length-1})`;
          answers.forEach((text,position)=>{if(position!==index){const row=document.createElement('li');row.lang='ja';row.textContent=text;list.append(row);}});
          variants.append(summary,list);feedback.append(variants);
        }
      }
      if(question.explanation){
        const details=document.createElement('details'),summary=document.createElement('summary'),reason=document.createElement('p');
        details.className='practice-reason';summary.textContent='Vì sao?';reason.textContent=question.explanation;
        details.append(summary,reason);feedback.append(details);
      }
    };
    if(question.mode==='choice'){
      for(const [index,option] of question.opts.entries()){
        const label=document.createElement('label');label.className='practice-option';
        const input=document.createElement('input');input.type='radio';input.name='practice-answer';input.value=String(index);
        const number=document.createElement('span');number.className='practice-option-number';number.textContent=String(index+1);
        const text=document.createElement('span');text.textContent=option;optionTexts.push(text);
        const select=()=>globalThis.setTeacherFocus?.({kind:'question',index:originalIndex});input.addEventListener('focus',select);
        input.onchange=()=>{select();selected=index;action.disabled=false;};label.append(input,number,text);options.append(label);
      }
    }else if(['recall','writing'].includes(question.mode)){
      const label=document.createElement('label');label.textContent='Câu trả lời của em';
      const input=document.createElement(question.mode==='writing'?'textarea':'input');
      if(question.mode==='recall')input.type='text';else input.rows=4;
      input.maxLength=4000;input.lang='ja';input.autocomplete='off';
      input.oninput=()=>{selected=input.value;action.disabled=!selected.trim();};
      input.addEventListener('focus',()=>globalThis.setTeacherFocus?.({kind:'question',index:originalIndex}));
      label.append(input);options.append(label);
    }else{
      feedback.hidden=false;feedback.textContent='Mở hoạt động nghe tương ứng để làm dạng bài này.';
      action.disabled=false;action.textContent='Bỏ qua câu này';action.onclick=()=>{round.blocked++;round.checked=true;round.next();show(true);};return;
    }
    const presentation={targets:optionTexts.map((element,index)=>({key:`question:option:${index}`,element,source:question.opts[index]})),
      isCurrent:()=>!container.hidden && round.indices[round.index]===originalIndex,
      onApply:()=>{if(pending?.saved)renderFeedback();}};
    let removeCoach=mountPracticeCoach(section,container,lesson,question,originalIndex,null,presentation);
    async function save(){
      if(!currentRun()){invalidateRun();return;}
      action.disabled=true;action.textContent='Đang lưu câu trả lời…';
      try{
        const receipt=await recordTaskEvent(attempt,'answer',question.mode==='choice'?{answer_index:selected}:{response_text:selected});
        if(!section.isConnected)return;
        pending.assessment=receipt.assessment;pending.saved=true;
        savedResponses.set(question.task_id,selected);
        const criteria=section.querySelector('.task-writing-criteria');if(criteria)criteria.hidden=false;
        if(!pending.coachReady){
          removeCoach();removeCoach=mountPracticeCoach(section,container,lesson,question,originalIndex,pending,presentation);pending.coachReady=true;
        }
        renderFeedback();
        feedback.dataset.correct=receipt.assessment?.comparison==='orthographic_difference' || question.mode==='writing' || question.mode==='recall' && !pending.correct?'unknown':String(pending.correct);
        action.textContent=round.index+1===round.indices.length?'Xem kết quả':'Tiếp tục';action.disabled=false;
        action.onclick=()=>{round.next();show(true);};action.focus();
      }catch(error){
        if(!section.isConnected)return;
        feedback.hidden=false;feedback.textContent=error.message || 'Chưa lưu được câu trả lời. Em thử lại nhé.';action.textContent='Thử lại';action.disabled=false;action.onclick=save;action.focus();
      }
    }
    action.onclick=async()=>{
      if(!currentRun()){invalidateRun();return;}
      const answer=round.answer(selected);if(!answer)return;
      pending={...answer,saved:false};removeCoach();
      options.querySelectorAll('input,textarea').forEach((input,index)=>{
        input.disabled=true;
        if(question.mode==='choice'){
          input.closest('label').dataset.state=index===question.answer_index?'correct':index===selected?'incorrect':'idle';
          input.setAttribute('aria-label',`${index+1}. ${optionTexts[index].textContent}${index===selected?' · em đã chọn':''}${index===question.answer_index?' · đáp án có sẵn':''}`);
        }
      });
      feedback.hidden=true;feedback.textContent='';
      section.querySelector('progress').value=round.index+1;await save();
    };
    if(focus){section.querySelector('legend').focus();section.scrollIntoView({block:'nearest'});}
  }
  function renderPracticeSessionAfterReset(){
    if(!currentRun()){invalidateRun();return;}
    globalThis.cancelPracticeCoach?.();section.remove();renderPracticeSession(container,item,level,skill);
    container.querySelector('.practice-session legend')?.focus();
  }
  show();
}
