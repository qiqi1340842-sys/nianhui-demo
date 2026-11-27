export const statuses = ['待开始','进行中','待审核','需修改','已完成','阻塞'];
export const people = ['漆俣颖','黄司成','彭文'];
export function overlaps(a,b) { return Boolean(a.start && a.due && b.start && b.due && a.start <= b.due && b.start <= a.due); }
export function conflicts(tasks) {
  const shoots = tasks.filter(t=>t.type==='拍摄' && t.status!=='已完成');
  const result=[];
  for(let i=0;i<shoots.length;i++) for(let j=i+1;j<shoots.length;j++) {
    const a=shoots[i], b=shoots[j];
    const shared=[...new Set([...a.owners,...a.collaborators].filter(x=>[...b.owners,...b.collaborators].includes(x)))];
    if(shared.length && overlaps(a,b)) result.push({a,b,shared});
  }
  return result;
}
export function progress(tasks) { return tasks.length ? Math.round(tasks.filter(t=>t.status==='已完成').length/tasks.length*100):0; }
export function today() { return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
export function overdue(task,date=today()) { return Boolean(task.due && task.due<date && task.status!=='已完成'); }
export function validateTask(t) { if(!t.title.trim()) return '请填写任务名称'; if(!t.owners.length) return '请至少选择一位负责人'; if(!t.start || !t.due) return '请填写开始日期和DDL'; if(t.start>t.due) return 'DDL不能早于开始日期'; return ''; }
export function safeURL(value) { try { const url=new URL(value); return ['https:','http:'].includes(url.protocol)?url.href:null; } catch { return null; } }
export function escapeHTML(value) { return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
