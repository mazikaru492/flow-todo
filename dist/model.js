export const STORAGE_KEY = 'flow-todo-v1';
export const COLORS = ['#8b80e9','#65a7c5','#d6a365','#7eab8e','#cc88a2','#668bed'];
export function dayKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
export function offsetDay(offset) { const date = new Date(); date.setDate(date.getDate()+offset); return dayKey(date); }
export function validDate(value) { if(value === '') return true; if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const d = new Date(`${value}T12:00:00`); return Number.isFinite(d.getTime()) && dayKey(d) === value; }
export function normalizeData(data) {
  if(!data || data.version !== 1 || !Array.isArray(data.tasks) || !Array.isArray(data.projects) || data.tasks.length > 10000 || data.projects.length > 200) throw new Error('Flow形式のバックアップを選んでください。');
  const projectIds = new Set(), taskIds = new Set();
  const projects = data.projects.map((p,index) => {
    if(!p || typeof p.id !== 'string' || !p.id || p.id.length>100 || projectIds.has(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length>40) throw new Error('プロジェクトの形式が正しくありません。');
    projectIds.add(p.id);
    return {id:p.id,name:p.name.trim(),color:COLORS.includes(p.color)?p.color:COLORS[index%COLORS.length]};
  });
  const tasks = data.tasks.map(t => {
    if(!t || typeof t.id !== 'string' || !t.id || t.id.length>100 || taskIds.has(t.id) || typeof t.title !== 'string' || !t.title.trim() || t.title.length>180 || typeof t.notes !== 'string' || t.notes.length>5000 || !validDate(t.due) || !['high','normal','low'].includes(t.priority) || typeof t.done !== 'boolean' || !Number.isFinite(t.createdAt)) throw new Error('タスクの形式が正しくありません。');
    taskIds.add(t.id);
    return {id:t.id,title:t.title.trim(),notes:t.notes,due:t.due,priority:t.priority,project:projectIds.has(t.project)?t.project:'',done:t.done,createdAt:t.createdAt};
  });
  return {version:1,projects,tasks};
}
export function mergeData(current, incoming) {
  const checked = normalizeData(incoming);
  const projectIds = new Set(current.projects.map(p=>p.id));
  const taskIds = new Set(current.tasks.map(t=>t.id));
  return normalizeData({version:1,projects:[...current.projects,...checked.projects.filter(p=>!projectIds.has(p.id))],tasks:[...current.tasks,...checked.tasks.filter(t=>!taskIds.has(t.id))]});
}
export function selectTasks(tasks,{view='all',status='active',query='',sort='created',today=dayKey()} = {}) {
  const weight = {high:0,normal:1,low:2};
  return tasks.filter(t => {
    if(view === 'completed') { if(!t.done) return false; }
    else if(status === 'active' && t.done) return false;
    if(view==='today' && t.due!==today) return false;
    if(view==='upcoming' && (!t.due || t.due<=today)) return false;
    if(view.startsWith('project:') && t.project!==view.slice(8)) return false;
    return `${t.title}\n${t.notes}`.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim());
  }).sort((a,b) => {
    if(a.done !== b.done && view!=='completed') return Number(a.done)-Number(b.done);
    if(sort==='due') return (a.due||'9999').localeCompare(b.due||'9999') || b.createdAt-a.createdAt;
    if(sort==='priority') return weight[a.priority]-weight[b.priority] || b.createdAt-a.createdAt;
    if(sort==='title') return a.title.localeCompare(b.title,'ja');
    return b.createdAt-a.createdAt;
  });
}
export function seedData() {
  const projects=[{id:'personal',name:'プライベート',color:COLORS[0]},{id:'work',name:'仕事・プロジェクト',color:COLORS[1]},{id:'learning',name:'勉強・スキルアップ',color:COLORS[2]}];
  const guides=[
    {title:'今日やることを、ひとつ書き出そう',notes:'これは使い方のサンプルです。上の入力欄から、あなたのタスクを追加してみましょう。',due:dayKey(),project:'personal',priority:'high'},
    {title:'タスクを開いて、期限と優先度を設定',notes:'タスク名や右の「…」を押すと編集できます。サンプルは削除して構いません。',due:dayKey(),project:'work',priority:'normal'},
    {title:'プロジェクトで、やることを整理しよう',notes:'左のプロジェクトの「＋」で、新しい分類を追加できます。',due:offsetDay(1),project:'learning',priority:'low'},
    {title:'ひとつ終わったら、チェックを入れる',notes:'チェックを押すと完了します。完了したタスク画面から元に戻せます。',due:'',project:'personal',priority:'normal'},
    {title:'Flow を開く',notes:'準備完了。自分のペースで始めましょう。',due:dayKey(),project:'personal',priority:'normal',done:true}
  ];
  return {version:1,projects,tasks:guides.map((t,i)=>({id:`guide-${i}`,done:false,...t,createdAt:Date.now()-i*1000}))};
}
