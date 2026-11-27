import demoSeed from './seed.js';
import {statuses,people,conflicts,progress,today,overdue,validateTask,safeURL,escapeHTML as e} from './logic.js';
const $=s=>document.querySelector(s);
let state,revision=0,dirty=false,saving=false,blocked=false,currentProject='documentary',session;
const navs=[['dashboard','◫','项目总控台'],['timeline','▥','制作总排期'],['schedule','☷','任务执行表'],['projects','▣','四个项目详情'],['collaboration','♧','跨部门协作'],['review','▤','审核与版本交付'],['access','⚙','存储与访问']];
const icons=['◈','◉','▦','◇'];
const route=()=>location.hash.slice(1)||'dashboard';
const project=id=>state.projects.find(p=>p.id===id);
const pname=id=>project(id)?.name||'未知项目';
const fmt=d=>d?d.replaceAll('-','.').slice(5):'待定';
const milestoneDate=(id,fallback)=>state.milestones.find(m=>m.id===id)?.date||fallback;
const badge=s=>`<span class="badge ${s==='已完成'||s==='已交付'||s==='通过'||s==='已锁片'?'green':s==='阻塞'||s==='需修改'?'red':s==='进行中'||s==='待审核'?'blue':'amber'}">${e(s)}</span>`;
const projectOptions=(selected,all=false)=>(all?'<option value="">全部项目</option>':'')+state.projects.map(p=>`<option value="${e(p.id)}" ${p.id===selected?'selected':''}>${e(p.name)}</option>`).join('');
function toast(msg){$('#toast').textContent=msg;$('#toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').style.display='none',6500);}
function showSave(msg,error=false){$('#save-state').textContent=msg;$('#save-state').classList.toggle('save-error',error);}
const DEMO_KEY='xingang-annual-demo-v1';
async function api(path,options={}) {
 if(path==='/api/session')return {authenticated:true,passwordEnabled:false,storage:'localStorage',scope:'仅本浏览器'};
 const saved=localStorage.getItem(DEMO_KEY);
 const current=saved?JSON.parse(saved):{revision:1,data:structuredClone(demoSeed)};
 if(path==='/api/state'&&options.method==='PUT') {
  const payload=JSON.parse(options.body);
  if(payload.revision!==current.revision){const err=new Error('其他页签已更新本浏览器数据。请先导出编辑，再刷新合并。');err.status=409;throw err;}
  const data=payload.data;
  if(data.schema!==1||!['projects','tasks','milestones','collaborations','versions'].every(k=>Array.isArray(data[k])))throw new Error('备份格式无效');
  if(data.projects.length!==4||data.projects.some(p=>!p.id||!p.name||!Array.isArray(p.owners)))throw new Error('备份须保留四个项目');
  if(data.tasks.some(t=>!t.title||!Array.isArray(t.owners)||!Array.isArray(t.collaborators)||!t.start||!t.due||t.start>t.due))throw new Error('任务字段或日期无效');
  for(const key of ['tasks','versions','collaborations'])if(data[key].some(t=>!data.projects.some(p=>p.id===t.project)))throw new Error('所属项目无效');
  localStorage.setItem(DEMO_KEY,JSON.stringify({revision:current.revision+1,data}));
  return {revision:current.revision+1};
 }
 if(path==='/api/state')return current;
 return {ok:true};
}
async function load(){const b=await api('/api/state');state=b.data;revision=b.revision;dirty=false;blocked=false;showSave(`本浏览器已保存 · v${revision}`);render();}
async function persist(){
  if(saving||blocked)return;
  saving=true;showSave('正在保存…');
  const snapshot=JSON.stringify(state);let success=false;
  try{const b=await api('/api/state',{method:'PUT',body:JSON.stringify({revision,data:JSON.parse(snapshot)})});revision=b.revision;dirty=JSON.stringify(state)!==snapshot;success=true;showSave(dirty?'尚有更改待保存':`本浏览器已保存 · v${revision}`);}
  catch(err){dirty=true;if(err.status===409){blocked=true;toast(err.message);}else if(err.status===401){blocked=true;toast('登录已过期。请先导出备份保留编辑，再刷新页面重新登录。');}else toast('保存失败，编辑仍在本页。可重试保存或导出备份。'+err.message);showSave('未保存 · 请导出备份',true);}
  finally{saving=false;if(dirty&&!blocked){if(success)persist();else showSave('未保存 · 点击重试',true);}}
}
function changed(){dirty=true;render();persist();}
$('#save-state').addEventListener('click',()=>{if(dirty&&!blocked)persist();});
window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue='';}});
$('#nav').innerHTML=navs.map(([id,icon,name])=>`<a href="#${id}" data-nav="${id}"><span class="nav-icon">${icon}</span>${name}</a>`).join('');
function heading(kicker,title,subtitle,action=''){return `<div class="page-head"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;}
function riskHTML(){
 const clashes=conflicts(state.tasks);
 const late=state.tasks.filter(t=>overdue(t));
 return `<div class="risk"><b>三条实拍线：策划与分工待确认</b>车主采访、售后专题、名车维修专题仅确认选题方向；审核后再锁定拍摄细节和档期。</div><div class="risk"><b>拍摄资源需统一协调</b>${clashes.length?`发现 ${clashes.length} 组人员拍摄冲突，请到 Timeline 调整。`:'尚未安排具体拍摄。新增拍摄任务会检查负责人及协作人日期重叠。'}</div>${late.length?`<div class="risk red"><b>${late.length} 项任务已过建议DDL</b>请核对实际进度，调整日期或更新状态。</div>`:''}`;
}
function dashboard(){
 const tasks=state.tasks,done=tasks.filter(t=>t.status==='已完成').length;
 const upcoming=state.milestones.filter(m=>m.date>=today()).slice(0,5);
 return heading('ANNUAL MEETING · VIDEO PRODUCTION','2027 新港集团年会视频制作','部门统筹工作台 · 2026.12.01 — 2027.01.02',`<a class="btn primary" href="#schedule">管理制作任务</a>`)+
 `<section class="stats"><div class="stat"><div class="stat-label">并行制作项目</div><strong>${state.projects.length}<em>个</em></strong><small>部门统筹 · 漆俣颖</small></div><div class="stat"><div class="stat-label">整体任务完成率</div><strong>${progress(tasks)}<em>%</em></strong><small>${done} / ${tasks.length} 项任务已完成</small></div><div class="stat"><div class="stat-label">最终交付 · 建议</div><strong>${fmt(milestoneDate('m8','2026-12-31'))}</strong><small>${milestoneDate('m8','2026-12-31').slice(0,4)}年 · 锁片后统一交付</small></div><div class="stat"><div class="stat-label">年会播放 · 建议</div><strong>${fmt(milestoneDate('m10','2027-01-02'))}</strong><small>${milestoneDate('m10','2027-01-02').slice(0,4)}年 · 提前安排现场测试</small></div></section>`+
 `<div class="section-head"><h2>四个项目，一处统筹</h2><small>真实进度来自任务状态</small></div><section class="projects">${state.projects.map((p,i)=>{const ts=tasks.filter(t=>t.project===p.id);return `<a class="project-card" href="#projects" data-project="${e(p.id)}"><div class="card-top"><div class="project-title"><span class="project-icon">${icons[i]||'▣'}</span><h3>${e(p.name)}</h3></div>${badge(p.stage)}</div><p>${e(p.owners.join('、'))}${p.id==='owners'?' · 信息部协作':''}</p><div class="progress-track"><span style="width:${progress(ts)}%"></span></div><div class="card-meta"><span>任务完成 ${progress(ts)}%</span><span>${ts.filter(t=>t.status==='已完成').length} / ${ts.length} 项</span></div></a>`;}).join('')}</section>`+
 `<div class="grid-two"><section class="panel"><div class="section-head"><h2>下一步关键节点</h2><a href="#timeline" class="text-link">查看完整排期</a></div><div class="milestone-list">${(upcoming.length?upcoming:state.milestones.slice(-5)).map(m=>`<div class="mile"><time>${e(m.date.replaceAll('-','.'))}</time><span>${e(m.title)}</span><small>讨论建议</small></div>`).join('')}</div></section><section class="panel"><div class="section-head"><h2>需要统筹关注</h2>${badge('讨论稿')}</div>${riskHTML()}</section></div>`;
}
function taskTable(tasks){return `<div class="table-wrap"><table><thead><tr><th>任务 / 所属项目</th><th>负责人 / 协作人</th><th>开始 / DDL</th><th>交付物</th><th>状态</th><th>操作</th></tr></thead><tbody>${tasks.length?tasks.map(t=>`<tr><td class="task-title"><b>${e(t.title)}</b><small>${e(pname(t.project))} · ${e(t.type)} ${t.tentative?'· 建议待定':'· 已锁定'}</small></td><td>${e(t.owners.join('、'))}<small>协作：${e(t.collaborators.join('、')||'暂无')}</small></td><td class="nowrap ${overdue(t)?'overdue':''}">${fmt(t.start)} — ${fmt(t.due)}<small>${overdue(t)?'超过建议DDL':t.due?'日期含起止日':'待定'}</small></td><td class="deliverable">${e(t.deliverable)}</td><td>${badge(t.status)}</td><td><button class="btn" data-edit="tasks" data-id="${e(t.id)}">编辑</button></td></tr>`).join(''):'<tr><td colspan="6" class="empty">没有符合筛选条件的任务</td></tr>'}</tbody></table></div>`;}
let filters={q:'',project:'',owner:'',status:''};
function schedule(){return heading('SCHEDULE · EXECUTION','任务执行表','编辑负责人、协作人、日期与交付要求；所有初始日期均为讨论建议。',`<button class="btn primary" data-new="tasks">＋ 新建任务</button>`)+`<div class="toolbar"><input id="task-search" aria-label="搜索任务" placeholder="搜索任务或交付物…" value="${e(filters.q)}"><select id="filter-project" aria-label="筛选项目">${projectOptions(filters.project,true)}</select><select id="filter-owner" aria-label="筛选负责人"><option value="">全部人员</option>${people.map(p=>`<option ${filters.owner===p?'selected':''}>${p}</option>`).join('')}</select><select id="filter-status" aria-label="筛选状态"><option value="">全部状态</option>${statuses.map(s=>`<option ${filters.status===s?'selected':''}>${s}</option>`).join('')}</select></div><div id="task-results">${filteredTable()}</div>`;}
function filteredTable(){return taskTable(state.tasks.filter(t=>(!filters.project||t.project===filters.project)&&(!filters.owner||[...t.owners,...t.collaborators].includes(filters.owner))&&(!filters.status||t.status===filters.status)&&`${t.title} ${t.deliverable}`.toLowerCase().includes(filters.q.toLowerCase())));}
let timelineProject='';
function timeline(){
 const dates=Array.from({length:33},(_,i)=>new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10));
 const clashes=conflicts(state.tasks), clashIDs=new Set(clashes.flatMap(c=>[c.a.id,c.b.id]));
 const outOfRange=state.tasks.filter(t=>(!timelineProject||t.project===timelineProject)&&(!t.start||!t.due||t.start>dates.at(-1)||t.due<dates[0]));
 const rows=state.projects.filter(p=>!timelineProject||p.id===timelineProject).map(p=>`<div class="gantt-row project-row"><div class="gantt-label">${e(p.name)}</div><div class="gantt-track"></div></div>`+state.tasks.filter(t=>t.project===p.id).map(t=>{
 let start=dates.findIndex(d=>d>=t.start),end=dates.findLastIndex(d=>d<=t.due);
 const visible=t.start&&t.due&&t.start<=dates.at(-1)&&t.due>=dates[0];
 start=Math.max(0,start);end=Math.min(32,end);
 return `<div class="gantt-row"><div class="gantt-label"><div>${e(t.title)}<small>${e(t.owners.join('、'))} · ${fmt(t.start)}—${fmt(t.due)}</small></div></div><div class="gantt-track">${visible?`<button class="bar ${!t.tentative?'locked':''} ${t.type==='拍摄'?'shoot':''} ${clashIDs.has(t.id)?'conflict':''}" style="grid-column:${start+1}/${end+2}" data-edit="tasks" data-id="${e(t.id)}" title="${e(t.title+' · '+t.start+' 至 '+t.due+' · '+t.owners.join('、'))}">${e(t.title)}</button>`:''}</div></div>`;
 }).join('')).join('');
 return heading('TIMELINE · PRODUCTION','制作总排期','2026年12月 — 2027年1月 · 日期按天显示，点击任务条编辑。',`<button class="btn primary" data-new="tasks">＋ 安排任务</button>`)+`<div class="notice">统一里程碑均为讨论建议。三条实拍线先提交独立排期，内容审核及制作方案确认后再锁定具体拍摄日。相同人员在同一天参与两项拍摄，会按冲突提示。</div><div class="toolbar"><select id="timeline-project" aria-label="Timeline项目筛选">${projectOptions(timelineProject,true)}</select><span class="muted small">仅对类型为“拍摄”的任务检查人员占用，负责人和协作人均纳入。</span></div>${clashes.map(c=>`<div class="risk red"><b>拍摄冲突：${e(c.shared.join('、'))}</b>${e(pname(c.a.project))}「${e(c.a.title)}」与 ${e(pname(c.b.project))}「${e(c.b.title)}」日期重叠。${c.a.tentative||c.b.tentative?'其中包含建议档期，需协调后确认。':''}</div>`).join('')}<div class="timeline-legend"><span><i class="legend-swatch"></i>讨论建议 / 待锁定</span><span><i class="legend-swatch solid"></i>已锁定</span><span>绿色：拍摄 · 红色：人员冲突</span></div><div class="timeline-container"><div class="gantt"><div class="gantt-header"><div class="gantt-label">项目 / 制作任务</div><div class="gantt-days">${dates.map(d=>`<div class="gantt-day ${[0,6].includes(new Date(d).getUTCDay())?'weekend':''}">${d.endsWith('01')?d.slice(5).replace('-','/'):d.slice(-2)}</div>`).join('')}</div></div>${rows}</div></div>${outOfRange.length?`<div class="warning-line">${outOfRange.length} 项任务没有日期或处于当前时间窗口之外，请在任务执行表查看。</div>`:''}<section class="panel" style="margin-top:24px"><div class="section-head"><h2>统一里程碑</h2><small>全部为讨论建议 · 点击编辑</small></div><div class="milestone-list">${state.milestones.map(m=>`<div class="mile"><time>${e(m.date)}</time><span>${e(m.title)}</span><button class="text-link" style="margin-left:auto" data-edit="milestones" data-id="${e(m.id)}">编辑</button></div>`).join('')}</div></section>`;
}
function details(){
 const p=project(currentProject)||state.projects[0];currentProject=p.id;
 const tasks=state.tasks.filter(t=>t.project===p.id);
 return heading('PROJECTS · FOUR PRODUCTIONS','项目详情','四条制作线独立维护，统一纳入部门排期和审核。')+`<div class="project-tabs">${state.projects.map(x=>`<button class="btn ${x.id===p.id?'active':''}" data-select-project="${e(x.id)}">${e(x.name)}</button>`).join('')}</div><div class="detail-grid"><section class="panel"><div class="section-head"><h2>${e(p.name)}</h2><button class="btn" data-edit="projects" data-id="${e(p.id)}">编辑项目</button></div>${badge(p.stage)}<div class="detail-field"><h3>负责人</h3><div class="detail-copy">${e(p.owners.join('、'))}</div></div><div class="detail-field"><h3>内容策划与当前边界</h3><div class="detail-copy">${e(p.brief)}</div></div><div class="detail-field"><h3>形式与时长</h3><div class="detail-copy">${e(p.format||'待确认')}</div></div><div class="detail-field"><h3>素材与协作需求</h3><div class="detail-copy">${e(p.collaboration||'待确认')}</div></div></section><section class="panel"><h2>12月4日策划提交标准</h2><ul class="checklist"><li>主题与核心表达</li><li>内容创意及叙事结构</li><li>表现形式和预计时长</li><li>素材与跨部门协作需求</li><li>内部人员分工</li><li>独立制作 Schedule</li><li>制作难点和风险预判</li></ul><div class="notice">${p.id==='documentary'?'原纪录片 Space 保持不变。此处维护部门级摘要和执行进度，不自动复制原有内容。':'只有选题方向已确认。具体故事、脚本、拍摄及剪辑周期由负责人提交审核后锁定。'}</div><div class="card-meta"><span>任务完成率</span><b>${progress(tasks)}%</b></div><div class="progress-track"><span style="width:${progress(tasks)}%"></span></div></section></div><div class="section-head"><h2>项目任务</h2><button class="btn primary" data-new="tasks" data-project="${e(p.id)}">＋ 新建任务</button></div>${taskTable(tasks)}`;
}
function collaboration(){return heading('COLLABORATION · COORDINATION','跨部门协作','对齐需求、对接人和反馈期限。未确认的部门与日期保留“待确认”。',`<button class="btn primary" data-new="collaborations">＋ 新建协作</button>`)+`<div class="notice">车主采访由信息部协作。客户身份、联系方式、车辆识别信息及授权原件请保留在有权限的内部系统，此处仅记录协调事项。</div><div class="table-wrap"><table><thead><tr><th>所属项目</th><th>协作部门 / 对接人</th><th>协作事项</th><th>反馈DDL</th><th>状态</th><th>操作</th></tr></thead><tbody>${state.collaborations.map(c=>`<tr><td>${e(pname(c.project))}</td><td>${e(c.department)}<small>${e(c.contact)}</small></td><td>${e(c.request)}</td><td class="nowrap">${fmt(c.due)}<small>讨论建议</small></td><td>${badge(c.status)}</td><td><button class="btn" data-edit="collaborations" data-id="${e(c.id)}">编辑</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">暂无协作记录</td></tr>'}</tbody></table></div>`;}
let reviewProject='';
function reviews(){const rows=state.versions.filter(v=>!reviewProject||v.project===reviewProject);return heading('REVIEW · VERSIONS & DELIVERY','成片审核与版本交付','提交版本、记录意见、跟踪修订，保留锁片与最终交付记录。',`<button class="btn primary" data-new="versions">＋ 登记版本</button>`)+`<section class="stats"><div class="stat"><div class="stat-label">已登记版本</div><strong>${state.versions.length}</strong><small>不预置虚构成片</small></div><div class="stat"><div class="stat-label">待审核</div><strong>${state.versions.filter(v=>v.status==='待审核').length}</strong><small>逐项记录审核意见</small></div><div class="stat"><div class="stat-label">已锁片</div><strong>${state.versions.filter(v=>v.status==='已锁片').length}</strong><small>目标建议 12.29</small></div><div class="stat"><div class="stat-label">已交付</div><strong>${state.versions.filter(v=>v.status==='已交付').length}</strong><small>目标建议 12.31</small></div></section><div class="notice">仅登记受控内部文件链接，不上传视频或生成公开分享。访问素材仍需源系统权限。锁片/交付前请记录审核人、确认结论、播放规格与备份位置；本工具不会把状态登记视作正式审批签名。</div><div class="toolbar"><select id="review-project" aria-label="筛选版本项目">${projectOptions(reviewProject,true)}</select></div><section class="panel">${rows.length?rows.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(v=>`<article class="version-card"><div class="card-top"><h3>${e(v.name)}</h3>${badge(v.status)}</div><p>${e(v.notes||'尚无审核意见或交付说明')}</p><div class="version-meta"><span>${e(pname(v.project))}</span><span>${e(v.date)}</span>${safeURL(v.url)?`<a class="text-link" href="${e(safeURL(v.url))}" target="_blank" rel="noopener noreferrer">打开受控素材</a>`:''}<button class="btn" data-edit="versions" data-id="${e(v.id)}">更新审核记录</button></div></article>`).join(''):'<div class="empty"><b>还没有登记成片版本</b>初版建议于12月23日提交。现在可先创建版本记录，后续补充审核意见与交付结果。<div class="button-row" style="justify-content:center"><button class="btn" data-new="versions">登记第一个版本</button></div></div>'}</section>`;}
function access(){return heading('DEMO · PREVIEW ONLY','演示与存储说明','当前为领导预览版，不是正式部门协作系统。')+`<div class="access-grid"><section class="panel"><h2>当前：GitHub Pages 演示</h2><p>公开展示项目结构与操作方式，初始数据只有四个项目、人员分工及建议排期。没有客户信息、内部故事、素材文件或正式审核记录。</p><div class="notice">此演示链接未启用企业登录。请勿在这里填写敏感信息或粘贴内部素材链接。</div></section><section class="panel"><h2>编辑仅保存在当前浏览器</h2><p>使用 localStorage 保存。刷新可保留，但更换设备、浏览器或清理浏览器数据后不会同步。其他人的编辑不会出现在你的页面。</p><p>同一浏览器的多个页签可读取该浏览器数据，但不属于多人在线协作。无痕模式结束后数据可能被清除。</p></section><section class="panel"><h2>演示可操作内容</h2><p>可编辑项目、任务、负责人、协作人、DDL、交付物、状态；查看甘特图与拍摄冲突；登记协作及演示版本。所有初始日期均为讨论建议。</p><div class="button-row"><button class="btn" id="backup-inline">导出本机演示备份</button><button class="btn" id="import-inline">导入演示备份</button></div></section><section class="panel"><h2>正式版部署方向</h2><p>已另行实现服务器SQLite共享保存和编辑冲突保护。正式上线按已选方案配置HTTPS域名与企业登录访问名单。</p><p>本演示不连接正式数据库，不修改原纪录片Space，也不承担正式审核审批。</p></section></div>`;}
function render(){
 if(!state)return;
 let r=route();if(!navs.some(n=>n[0]===r))r='dashboard';
 $('#crumb').textContent=navs.find(n=>n[0]===r)[2];document.querySelectorAll('[data-nav]').forEach(a=>{a.classList.toggle('active',a.dataset.nav===r);if(a.dataset.nav===r)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 $('#main').innerHTML=({dashboard,timeline,schedule,projects:details,collaboration,review:reviews,access})[r]();
 bindView();
}
function bindView(){
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>edit(b.dataset.edit,b.dataset.id));
 document.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>edit(b.dataset.new,null,b.dataset.project));
 document.querySelectorAll('a[data-project]').forEach(a=>a.onclick=()=>{currentProject=a.dataset.project;if(route()==='projects')render();});
 document.querySelectorAll('[data-select-project]').forEach(b=>b.onclick=()=>{currentProject=b.dataset.selectProject;render();});
 for(const [id,key] of [['task-search','q'],['filter-project','project'],['filter-owner','owner'],['filter-status','status']]){
  const el=$('#'+id);if(el)el.addEventListener(id==='task-search'?'input':'change',()=>{filters[key]=el.value;$('#task-results').innerHTML=filteredTable();document.querySelectorAll('#task-results [data-edit]').forEach(b=>b.onclick=()=>edit(b.dataset.edit,b.dataset.id));});
 }
 if($('#timeline-project'))$('#timeline-project').onchange=ev=>{timelineProject=ev.target.value;render();};
 if($('#review-project'))$('#review-project').onchange=ev=>{reviewProject=ev.target.value;render();};
 if($('#backup-inline'))$('#backup-inline').onclick=backup;
 if($('#import-inline'))$('#import-inline').onclick=()=>$('#import-file').click();
}
const input=(label,name,value,type='text',full=false,required=false)=>`<label class="${full?'full':''}">${label}<input name="${name}" type="${type}" value="${e(value)}" ${required?'required':''}></label>`;
const area=(label,name,value)=>`<label class="full">${label}<textarea name="${name}">${e(value)}</textarea></label>`;
const select=(label,name,values,value)=>`<label>${label}<select name="${name}">${values.map(v=>`<option ${v===value?'selected':''}>${e(v)}</option>`).join('')}</select></label>`;
const projectSelect=value=>`<label>所属项目<select name="project">${projectOptions(value)}</select></label>`;
const checks=(label,name,values)=>`<div class="full"><label>${label}</label><div class="check-group">${people.map(p=>`<label><input type="checkbox" name="${name}" value="${p}" ${values.includes(p)?'checked':''}>${p}</label>`).join('')}</div></div>`;
let editing;
function edit(collection,id,projectId){
 const item=id?state[collection].find(x=>x.id===id):null;
 const p=project(projectId||currentProject)||state.projects[0];
 const defaults={tasks:{project:p.id,title:'',owners:p.owners,collaborators:[],start:'2026-12-01',due:'2026-12-04',deliverable:'',status:'待开始',type:'策划',tentative:true},versions:{project:p.id,name:'',date:today(),status:'待审核',notes:'',url:''},collaborations:{project:p.id,department:'待确认',contact:'',request:'',due:'',status:'待对接'}};
 const t=item||defaults[collection];
 editing={collection,id,original:structuredClone(t)};
 $('#dialog-title').textContent={tasks:'制作任务',projects:'项目资料',versions:'成片版本与审核',collaborations:'跨部门协作',milestones:'统一里程碑'}[collection];
 $('#dialog-kicker').textContent=id?'编辑记录':'新建记录';$('#form-error').textContent='';
 let fields='';
 if(collection==='tasks')fields=input('任务名称','title',t.title,'text',true,true)+projectSelect(t.project)+select('任务类型','type',['统筹','策划','拍摄','后期','审核','交付'],t.type)+checks('负责人（可多选）','owners',t.owners)+checks('协作人（可多选）','collaborators',t.collaborators)+input('开始日期','start',t.start,'date',false,true)+input('DDL','due',t.due,'date',false,true)+area('交付物与验收要求','deliverable',t.deliverable)+select('任务状态','status',statuses,t.status)+`<label class="check-label"><input type="checkbox" name="tentative" ${t.tentative?'checked':''}>讨论建议 / 待锁定</label><div class="notice full">拍摄任务按天检查所有参与人员占用。取消“讨论建议”前，请先确认策划审核、人员档期和出镜授权。</div>`;
 if(collection==='projects')fields=input('项目名称','name',t.name,'text',true,true)+checks('项目负责人','owners',t.owners)+select('项目阶段','stage',['筹备中','策划待提交','策划审核中','方案待确认','制作中','成片审核中','已交付'],t.stage)+area('内容策划 / 脚本摘要','brief',t.brief)+area('形式与预计时长','format',t.format||'')+area('素材与协作需求','collaboration',t.collaboration||'');
 if(collection==='collaborations')fields=projectSelect(t.project)+input('协作部门','department',t.department,'text',false,true)+input('对接人 / 内部负责人','contact',t.contact,'text',true,true)+area('需求与反馈事项','request',t.request)+input('反馈DDL（可留空）','due',t.due,'date')+select('协作状态','status',['待对接','已发起','反馈中','已完成','阻塞'],t.status);
 if(collection==='versions')fields=projectSelect(t.project)+input('版本名称（如 v0.1 初版）','name',t.name,'text',false,true)+input('提交 / 更新日期','date',t.date,'date',false,true)+select('审核与交付状态','status',['待审核','需修改','通过','已锁片','已交付'],t.status)+area('审核人、意见、修改结果 / 交付规格和备份位置','notes',t.notes)+input('受控素材链接（可留空；不创建公开分享）','url',t.url,'url',true)+`<div class="notice full">请勿粘贴带访问令牌的临时URL、客户个人信息或公开敏感视频。链接保留源系统权限。</div>`;
 if(collection==='milestones')fields=input('里程碑名称','title',t.title,'text',true,true)+input('建议日期','date',t.date,'date',true,true)+`<div class="notice full">里程碑与各项目任务分别维护。修改此日期不会自动调整任务DDL，请在 Schedule 中核对。</div>`;
 $('#form-fields').innerHTML=`<div class="form-grid">${fields}</div>`;
 $('#delete-record').hidden=!id||collection==='projects'||collection==='milestones';
 $('#editor').showModal();
}
$('#close-dialog').onclick=$('#cancel-dialog').onclick=()=>$('#editor').close();
$('#delete-record').onclick=()=>{if(confirm('确定删除此记录？可先导出备份保留数据。')){state[editing.collection]=state[editing.collection].filter(x=>x.id!==editing.id);$('#editor').close();changed();}};
$('#edit-form').onsubmit=ev=>{
 ev.preventDefault();
 const f=new FormData(ev.target),{collection,id,original}=editing;
 const t={...original,...Object.fromEntries(f),id:id||crypto.randomUUID()};
 if(['tasks','projects'].includes(collection))t.owners=f.getAll('owners');
 if(collection==='tasks'){t.collaborators=f.getAll('collaborators');t.tentative=f.has('tentative');const err=validateTask(t);if(err){$('#form-error').textContent=err;return;}}
 if(collection==='projects'&&!t.owners.length){$('#form-error').textContent='请至少选择一位负责人';return;}
 if(collection==='versions'&&t.url&&!safeURL(t.url)){$('#form-error').textContent='只支持有效的 http 或 https 素材链接';return;}
 if(collection==='tasks'){
  const candidate=[...state.tasks.filter(x=>x.id!==t.id),t];
  const clash=conflicts(candidate).find(c=>c.a.id===t.id||c.b.id===t.id);
  if(clash){$('#form-error').textContent=`无法安排：${clash.shared.join('、')} 与任务「${clash.a.id===t.id?clash.b.title:clash.a.title}」拍摄日期重叠。请调整日期或参与人员。`;return;}
 }
 if(collection==='versions'&&['已锁片','已交付'].includes(t.status)&&!t.notes.trim()){$('#form-error').textContent='锁片或交付前请记录审核确认人、结论及交付说明';return;}
 const idx=state[collection].findIndex(x=>x.id===id);if(idx>=0)state[collection][idx]=t;else state[collection].push(t);
 $('#editor').close();changed();
};
function backup(){if(!state)return;const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`新港年会DEMO-${today()}-v${revision}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);toast('已导出当前数据，包括尚未保存的编辑。请妥善保管备份。');}
$('#backup').onclick=backup;$('#import').onclick=()=>$('#import-file').click();
$('#import-file').onchange=async ev=>{const file=ev.target.files[0];if(!file)return;try{if(file.size>2_000_000)throw new Error('备份超过2MB');const data=JSON.parse(await file.text());if(data.schema!==1||!['projects','tasks','milestones','collaborations','versions'].every(k=>Array.isArray(data[k])))throw new Error('不是有效的工作台备份');if(blocked)throw new Error('请先导出当前编辑并加载本浏览器最新数据，再导入合并后的备份');if(confirm('导入将替换本浏览器的演示工作区。请确认已导出现有数据备份，并已与其他页签协调。是否继续？')){const result=await api('/api/state',{method:'PUT',body:JSON.stringify({revision,data})});state=data;revision=result.revision;dirty=false;render();showSave(`本浏览器已保存 · v${revision}`);toast('备份已导入并保存');}}catch(err){toast('导入未完成：'+err.message);}finally{ev.target.value='';}};
$('#refresh').onclick=async()=>{if((dirty||$('#editor').open)&&!confirm('当前可能有未保存编辑。建议先导出备份。确定放弃本页编辑并加载最新数据？'))return;try{$('#editor').close();await load();toast('已加载本浏览器最新数据');}catch(err){toast(err.message);}};
$('#logout').onclick=async()=>{if(dirty&&!confirm('有未保存编辑，建议先导出备份。仍要退出？'))return;await api('/api/logout',{method:'POST'});dirty=false;location.reload();};
$('#login-form').onsubmit=async ev=>{ev.preventDefault();try{await api('/api/login',{method:'POST',body:JSON.stringify({password:$('#password').value})});$('#password').value='';$('#login').close();await start();}catch(err){$('#login-error').textContent=err.message;}};
$('#login').addEventListener('cancel',ev=>ev.preventDefault());
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
async function start(){try{session=await api('/api/session');$('#logout').hidden=true;$('#storage-banner').textContent='公开 DEMO · 编辑仅保存到当前浏览器，不跨设备同步 · 尚未接入企业登录 · 日期均为讨论建议，请勿录入敏感信息';await load();}catch(err){showSave('无法读取浏览器存储',true);$('#main').innerHTML='<div class="empty"><b>浏览器存储暂不可用</b>请允许站点本地存储，再刷新页面。</div>';toast(err.message);}}
setInterval(async()=>{if(!state||dirty||saving||$('#editor').open||$('#login').open)return;try{const b=await api('/api/state');if(b.revision!==revision){state=b.data;revision=b.revision;render();showSave(`已读取本浏览器数据 · v${revision}`);}}catch{/* keep the last loaded records intact */}},15000);
start();
