import {STORAGE_KEY,COLORS,dayKey,offsetDay,normalizeData,mergeData,selectTasks,seedData} from './model.js';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const icons = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data, storageFailure=false, corruptedStorage=false, view='all', status='active', editingId=null, undoAction=null, toastTimer;
try { const saved=localStorage.getItem(STORAGE_KEY); try { data=saved===null?seedData():normalizeData(JSON.parse(saved)); } catch { data={version:1,projects:[],tasks:[]};storageFailure=true;corruptedStorage=true; } } catch { data=seedData();storageFailure=true; }
function notify(message,undo=null) { clearTimeout(toastTimer); $('#toast-text').textContent=message; $('#toast').hidden=false; undoAction=undo; $('#undo').hidden=!undo; toastTimer=setTimeout(()=>{$('#toast').hidden=true;undoAction=null;},undo?10000:5500); }
function persist() {
  if(corruptedStorage) { notify('保存データを読み込めません。既存データを保護するため保存を停止しています。'); return; }
  try { localStorage.setItem(STORAGE_KEY,JSON.stringify(data)); storageFailure=false; } catch { storageFailure=true; notify('保存できませんでした。データを書き出して保管してください。'); }
  $('#save-status').textContent=storageFailure?'保存できませんでした':'このブラウザに自動保存';
}
function change(mutator,message) {
  if(corruptedStorage) { notify('保存データを読み込めないため変更できません。設定からバックアップを書き出せます。'); return; }
  const before=structuredClone(data);mutator();persist();render();if(message)notify(message,()=>{data=before;persist();render();});
}
const titles={all:'すべてのタスク',today:'今日やること',upcoming:'今後の予定',completed:'完了したタスク'};
function currentTitle() { return titles[view] || data.projects.find(p=>p.id===view.slice(8))?.name || 'タスク'; }
function closeSidebar() { $('#sidebar').classList.remove('open');$('#sidebar-shade').hidden=true;$('#menu').setAttribute('aria-expanded','false');document.body.classList.remove('menu-open'); }
function switchView(next) {view=next;status=next==='completed'?'all':'active';$('#search').value='';closeSidebar();render();}
function dueLabel(due) {
  if(due===dayKey())return '今日';if(due===offsetDay(1))return '明日';if(due===offsetDay(-1))return '昨日';
  const d=new Date(`${due}T12:00:00`);return new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric'}).format(d);
}
function render() {
  if(view.startsWith('project:')&&!data.projects.some(p=>p.id===view.slice(8)))view='all';
  $('[data-mobile-view]').forEach(button=>{if(button.dataset.mobileView===view)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
  const today=dayKey(),active=data.tasks.filter(t=>!t.done),todayTasks=data.tasks.filter(t=>t.due===today),doneToday=todayTasks.filter(t=>t.done).length;
  $('#today-date').textContent=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'short'}).format(new Date());
  $('#page-title').replaceChildren(document.createTextNode(currentTitle()));const dot=document.createElement('span');dot.className='title-dot';dot.textContent='.';$('#page-title').append(dot);
  $('#breadcrumb-title').textContent=currentTitle();
  $('#page-subtitle').textContent=({today:'今日の小さな一歩を、ここから。',upcoming:'これからの予定を、少し先まで見渡そう。',completed:'積み重ねた達成を、振り返ろう。'})[view]||'頭の中を整理して、大切なことから始めよう。';
  $('#count-all').textContent=active.length;$('#count-today').textContent=active.filter(t=>t.due===today).length;$('#count-upcoming').textContent=active.filter(t=>t.due>today).length;$('#count-completed').textContent=data.tasks.length-active.length;
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  $('#project-list').innerHTML=data.projects.map(p=>`<button class="project-button${view===`project:${p.id}`?' active':''}" data-project="${esc(p.id)}"><span class="project-dot" style="--project-color:${p.color}"></span><span class="project-name">${esc(p.name)}</span><b>${active.filter(t=>t.project===p.id).length}</b></button>`).join('');
  $('#progress-text').textContent=`${doneToday} / ${todayTasks.length}`;$('#progress-bar').style.width=`${todayTasks.length?doneToday/todayTasks.length*100:0}%`;
  $('#overview-title').textContent=todayTasks.length&&doneToday===todayTasks.length?'今日のタスク、すべて達成！':'今日も、ひとつずつ。';
  const overdue=active.filter(t=>t.due&&t.due<today).length;
  $('#overview-description').textContent=overdue?`期限を過ぎたタスクが ${overdue} 件あります。無理のない予定に見直そう。`:todayTasks.length?`今日の残りは ${todayTasks.length-doneToday} 件。自分のペースで進めよう。`:'小さな一歩を、今日の達成に。';
  const query=$('#search').value,sort=$('#sort').value;
  const tasks=selectTasks(data.tasks,{view,status,query,sort,today});
  if(view==='all'&&sort==='created'&&!query){const rank=t=>t.done?4:t.due&&t.due<today?0:t.due===today?1:t.due?2:3;tasks.sort((a,b)=>rank(a)-rank(b)||b.createdAt-a.createdAt);}
  $('#active-count').textContent=selectTasks(data.tasks,{view:view==='completed'?'all':view,status:'active',today}).length;
  $$('.tab').forEach(b=>{b.classList.toggle('active',b.dataset.status===status);b.setAttribute('aria-pressed',String(b.dataset.status===status));});
  $('.tabs').hidden=view==='completed';$('#quick-add').hidden=view==='completed';
  let previousGroup='';
  $('#task-list').innerHTML=tasks.map(t=>{
    const p=data.projects.find(p=>p.id===t.project);
    const group=t.done?'完了したタスク':t.due&&t.due<today?'期限を過ぎたタスク':t.due===today?'今日':t.due?'今後の予定':'期限なし';
    const showGroup=sort==='created' && !$('#search').value && view==='all';
    const header=showGroup&&group!==previousGroup?`<div class="group-header">${group}</div>`:'';previousGroup=group;
    return `${header}<article class="task-row${t.done?' done':''}"><button class="task-check" data-toggle="${esc(t.id)}" aria-label="${esc(t.title)}を${t.done?'未完了':'完了'}にする" aria-pressed="${t.done}">${icons('check')}</button><button class="task-main" data-edit="${esc(t.id)}"><span class="task-title">${esc(t.title)}</span><span class="task-meta">${p?`<span class="task-project"><span class="project-dot" style="--project-color:${p.color}"></span>${esc(p.name)}</span>`:'<span>プロジェクトなし</span>'}${t.due?`<span class="due-date ${t.due<today&&!t.done?'overdue':t.due===today?'today':''}">${icons('calendar')}${dueLabel(t.due)}</span>`:''}${t.notes?`<span class="task-notes">${esc(t.notes)}</span>`:''}</span></button><span class="priority ${t.priority}" title="優先度：${{high:'高い',normal:'通常',low:'低い'}[t.priority]}">${icons('flag')}${{high:'高い',normal:'通常',low:'低い'}[t.priority]}</span><button class="row-menu icon-button" data-edit="${esc(t.id)}" aria-label="${esc(t.title)}を編集">${icons('more')}</button></article>`;
  }).join('');
  $('#empty-state').hidden=tasks.length>0;
  const scopedTasks=selectTasks(data.tasks,{view,status:'all',today});
  const empty=query?'見つかりませんでした':view==='completed'?'これからの達成を、ここに。':view==='today'?'今日は、すっきり。':view==='upcoming'?'次の予定は、これから。':scopedTasks.length?'すべてのタスクを達成！':'さあ、最初のタスクを。';
  $('#empty-title').textContent=empty;$('#empty-description').textContent=query?'別のキーワードでもう一度探してみてください。':view==='completed'?'タスクを完了すると、ここに表示されます。':data.tasks.length?'新しいタスクを追加して、次の一歩へ。':'やることを書き出して、頭の中をすっきり。';
  $('#empty-add').hidden=Boolean(query)||view==='completed';$('#list-summary').textContent=`${tasks.length} 件のタスク${query?'（検索結果）':''}`;
}
function openTask(id=null) {
  const task=data.tasks.find(t=>t.id===id);editingId=task?.id||null;const form=$('#task-form');form.reset();
  $('#dialog-title').textContent=task?'タスクを編集':'タスクを追加';$('#delete-task').hidden=!task;
  $('#task-project').innerHTML='<option value="">プロジェクトなし</option>'+data.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  const defaults={title:'',notes:'',due:view==='today'?dayKey():view==='upcoming'?offsetDay(1):'',priority:'normal',project:view.startsWith('project:')?view.slice(8):''};
  for(const key of ['title','notes','due','priority','project']) form.elements[key].value=(task||defaults)[key];
  $('#task-dialog').showModal();form.elements.title.focus();
}
function createTask(values) { data.tasks.unshift({id:crypto.randomUUID(),title:values.title.trim(),notes:values.notes||'',due:values.due||'',priority:values.priority||'normal',project:values.project||'',done:false,createdAt:Date.now()}); }
$('#navigation').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)switchView(b.dataset.view);});
$('#project-list').addEventListener('click',e=>{const b=e.target.closest('[data-project]');if(b)switchView(`project:${b.dataset.project}`);});
$$('.tab').forEach(b=>b.addEventListener('click',()=>{status=b.dataset.status;render();}));
$('#search').addEventListener('input',render);$('#sort').addEventListener('change',render);
$('#new-task').addEventListener('click',()=>openTask());$('#empty-add').addEventListener('click',()=>openTask());
$('#task-list').addEventListener('click',e=>{const toggle=e.target.closest('[data-toggle]'),edit=e.target.closest('[data-edit]');if(toggle){const task=data.tasks.find(t=>t.id===toggle.dataset.toggle);if(task)change(()=>{task.done=!task.done;},task.done?'未完了に戻しました':'タスクを完了しました');}else if(edit)openTask(edit.dataset.edit);});
$('#quick-add').addEventListener('submit',e=>{e.preventDefault();const input=$('#quick-title');if(!input.value.trim())return;change(()=>createTask({title:input.value,project:view.startsWith('project:')?view.slice(8):'',due:view==='today'?dayKey():view==='upcoming'?offsetDay(1):''}),'タスクを追加しました');input.value='';input.focus();});
$('#task-form').addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget;const values=Object.fromEntries(new FormData(form));if(!values.title.trim()){form.elements.title.setCustomValidity('タスク名を入力してください。');form.elements.title.reportValidity();return;}change(()=>{if(editingId){const task=data.tasks.find(t=>t.id===editingId);if(task)Object.assign(task,values,{title:values.title.trim()});}else createTask(values);},editingId?'タスクを更新しました':'タスクを追加しました');$('#task-dialog').close();});
$('#task-form').elements.title.addEventListener('input',e=>e.target.setCustomValidity(''));
$('#delete-task').addEventListener('click',()=>{change(()=>{data.tasks=data.tasks.filter(t=>t.id!==editingId);},'タスクを削除しました');$('#task-dialog').close();});
$$('[data-close]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.close).close()));
$('#add-project').addEventListener('click',()=>{$('#project-form').reset();$('#project-dialog').showModal();});
$('#project-form').addEventListener('submit',e=>{e.preventDefault();const name=e.currentTarget.elements.name.value.trim();if(!name)return;if(data.projects.some(p=>p.name===name)){notify('同じ名前のプロジェクトがあります');return;}if(data.projects.length>=200){notify('プロジェクトは200件までです');return;}const id=crypto.randomUUID();change(()=>data.projects.push({id,name,color:COLORS[data.projects.length%COLORS.length]}),'プロジェクトを追加しました');$('#project-dialog').close();switchView(`project:${id}`);});
$('#settings').addEventListener('click',()=>$('#settings-dialog').showModal());
$('#export').addEventListener('click',()=>{let payload=JSON.stringify(data,null,2);if(corruptedStorage){try{payload=localStorage.getItem(STORAGE_KEY)||payload;}catch{}}const blob=new Blob([payload],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`flow-backup-${dayKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('バックアップを書き出しました');});
$('#import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>5*1024*1024)throw new Error('5MB以下のバックアップを選んでください。');const incoming=JSON.parse(await file.text());const merged=mergeData(data,incoming);if(corruptedStorage)corruptedStorage=false;change(()=>{data=merged;},'バックアップを読み込みました');}catch(error){notify(error instanceof SyntaxError?'JSONファイルを読み込めませんでした。':error.message);}finally{e.target.value='';}});
$('#clear-completed').addEventListener('click',()=>{if(!data.tasks.some(t=>t.done)){notify('完了したタスクはありません');return;}change(()=>{data.tasks=data.tasks.filter(t=>!t.done);},'完了したタスクを削除しました');});
$('#undo').addEventListener('click',()=>{const action=undoAction;undoAction=null;if(action)action();$('#toast').hidden=true;});
$('#menu').addEventListener('click',()=>{const open=!$('#sidebar').classList.contains('open');$('#sidebar').classList.toggle('open',open);$('#sidebar-shade').hidden=!open;$('#menu').setAttribute('aria-expanded',String(open));document.body.classList.toggle('menu-open',open);if(open)$('#navigation button').focus();});
$('[data-mobile-view]').forEach(button=>button.addEventListener('click',()=>switchView(button.dataset.mobileView)));
$('#sidebar-shade').addEventListener('click',()=>$('#menu').focus());$('#sidebar-shade').addEventListener('click',closeSidebar);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSidebar();if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!$('dialog[open]')){e.preventDefault();$('#search').focus();}});
window.addEventListener('storage',e=>{if(e.key!==STORAGE_KEY)return;try{data=e.newValue===null?{version:1,projects:[],tasks:[]}:normalizeData(JSON.parse(e.newValue));corruptedStorage=false;render();}catch{notify('別のタブのデータを読み込めませんでした。');}});
// Keep editing sheets above the on-screen keyboard without preventing page zoom.
function syncVisualViewport() {
  const viewport=window.visualViewport;
  if(!viewport || viewport.scale>1.05)return;
  document.documentElement.style.setProperty('--visual-height',viewport.height+'px');
  const inset=Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop);
  document.documentElement.style.setProperty('--keyboard-inset',inset+'px');
  document.body.classList.toggle('keyboard-open',inset>120);
}
window.visualViewport?.addEventListener('resize',syncVisualViewport);
window.visualViewport?.addEventListener('scroll',syncVisualViewport);
window.addEventListener('resize',syncVisualViewport);
syncVisualViewport();
let lastDay=dayKey();setInterval(()=>{if(lastDay!==dayKey()){lastDay=dayKey();render();}},30000);
render();if(storageFailure){$('#save-status').textContent='保存データを確認してください';notify(corruptedStorage?'保存データを読み込めませんでした。既存データは変更していません。':'このブラウザに保存できません。バックアップをご利用ください。');}else persist();
