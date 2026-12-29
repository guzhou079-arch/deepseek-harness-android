import assert from 'node:assert/strict';
import test from 'node:test';
import {createHandoff} from '../tools/h12/handoff.mjs';

const content='第一行\n第二行';
function scenario(initial='a',saved=new Map()) {
  const win=new EventTarget();
  win.document=new EventTarget();
  win.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  const subscribers=[];
  const link={
    info:{fullReady:false,transfers:0},initialSession:initial,selected:initial,phase:'starting',
    selectedSession:()=>link.selected,snapshot:()=>link.phase,
    subscribe:fn=>subscribers.push(fn),
    phaseTo(next){link.phase=next;link.info.fullReady=next==='online';subscribers.forEach(f=>f())},
    accepts:id=>link.phase==='online'&&id===(initial||'new')&&!link.info.transfers,
    transferred:()=>link.info.transfers++
  };
  const state={draft:'',phase:'plain',attachmentIds:[],queue:[]};
  const keyboard={snapshot:state,editor:{isComposing:()=>false},requestDraftInitialization({prompt,whenDraftExists}){
    if(state.phase!=='plain')return 'blocked';
    if((state.draft||state.attachmentIds.length)&&whenDraftExists==='keep')return 'preserved';
    state.draft+=prompt;
    return 'applied';
  }};
  const flow=createHandoff(link,win);
  const calls=[];
  const queue=()=>{flow.update(content);flow.arm(content,false)};
  const attach=()=>{link.phaseTo('online');return flow.attach(link.selected,keyboard)};
  const finish=(allowed=true,k=keyboard)=>flow.finish(link.selected,k,allowed,()=>calls.push(state.draft));
  return {win,link,state,keyboard,flow,calls,queue,attach,finish,saved};
}

test('只在明确授权后提交一次，重复挂载和同步不会重发',()=>{
  const s=scenario();s.queue();s.link.phaseTo('syncing');s.finish();
  assert.equal(s.calls.length,0);assert(s.attach());s.finish();s.finish();
  assert(!s.attach());assert.deepEqual(s.calls,[content]);assert.equal(s.link.info.transfers,1);
});
test('新建会话只交接文本；未知目标、命令和输入法组合不能待发',()=>{
  const s=scenario('');s.queue();assert.equal(s.flow.snapshot(),'draft');
  s.link.selected='new';assert(s.attach());s.finish();assert.equal(s.state.draft,content);assert.deepEqual(s.calls,[]);
  for(const [initial,value,ime] of [[null,content,false],['a','  ',false],['a',' /help',false],['a',content,true]]){
    const {flow}=scenario(initial);flow.update(value);flow.arm(value,ime);assert.equal(flow.snapshot(),'draft');
  }
});
for(const reason of ['cancel','edit','failed','partial','beforeinput','compositionstart','popstate','pagehide','visibilitychange','pointerdown']){
  test(`取消后仅留草稿：${reason}`,()=>{
    const s=scenario();s.queue();
    if(reason==='cancel')s.flow.cancel();
    else if(reason==='edit'){s.flow.update(content+'改');s.flow.update(content)}
    else if(reason==='failed'||reason==='partial'){s.link.phaseTo(reason);s.link.phaseTo('starting')}
    else if(reason==='visibilitychange'){s.win.document.hidden=true;s.win.document.dispatchEvent(new Event(reason));s.win.document.hidden=false}
    else s.win.dispatchEvent(new Event(reason));
    s.attach();s.finish();assert.equal(s.state.draft,content);assert.deepEqual(s.calls,[]);
  });
}
test('重载不持久化发送许可，草稿不跨会话',()=>{
  const s=scenario();s.queue();s.win.dispatchEvent(new Event('pagehide'));
  assert.equal(scenario('b',s.saved).flow.text,'');
  const recovered=scenario('a',s.saved);assert.equal(recovered.flow.text,content);
  recovered.attach();recovered.finish();assert.deepEqual(recovered.calls,[]);assert.equal(s.saved.size,0);
});
test('已有草稿不覆盖；手动追加不触发发送',()=>{
  const s=scenario();s.state.draft='原文';s.queue();assert(!s.attach());assert.equal(s.state.draft,'原文');
  assert.equal(s.flow.snapshot(),'conflict');assert.equal(s.flow.text,content);
  assert(s.flow.attach('a',s.keyboard,true));s.finish();assert.deepEqual(s.calls,[]);assert.equal(s.state.draft,'原文'+content);
});
test('恢复到不同会话时不注入或发送',()=>{
  const s=scenario();s.queue();s.link.selected='b';assert(!s.attach());s.finish();
  assert.equal(s.state.draft,'');assert.equal(s.flow.text,content);assert.deepEqual(s.calls,[]);
});
for(const guard of ['blocked','selection','keyboard','content','busy','attachment','queue','composing','partial']){
  test(`提交前二次核对：${guard}`,()=>{
    const s=scenario();s.queue();s.attach();
    if(guard==='selection')s.link.selected='b';
    if(guard==='content')s.state.draft+='!';
    if(guard==='busy')s.state.phase='sending';
    if(guard==='attachment')s.state.attachmentIds.push('file');
    if(guard==='queue')s.state.queue.push('earlier');
    if(guard==='composing')s.keyboard.editor.isComposing=()=>true;
    if(guard==='partial')s.link.info.fullReady=false;
    s.finish(guard!=='blocked',guard==='keyboard'?{...s.keyboard}:s.keyboard);s.finish();assert.deepEqual(s.calls,[]);
  });
}
