import {ns,names,startupRoster} from './inventory.mjs';
import {assemble} from './assemble.mjs';
import {createHandoff} from './handoff.mjs';
import {H12_TEXT} from './i18n.mjs';

// Installed before the seed's boot modules so H12-only boot UI follows the
// user's DSH language instead of falling back to Chinese literals.
function localeInit(){
  const data=JSON.stringify(H12_TEXT).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  return '(function(){var T='+data+';var L=["zh","en","ja","es","fr","de","ru","pt"];'+
    'function language(){var l="";try{var cs=document.cookie.split(";");for(var i=0;i<cs.length;i++){var s=cs[i].trim();if(s.indexOf("dsh_locale=")===0){l=decodeURIComponent(s.slice(11));break;}}}catch(e){}'+
    'if(!l){try{var p=window.dshNativeLocale&&JSON.parse(window.dshNativeLocale.read()||"{}");if(p&&p.preference)l=p.preference;}catch(e){}}'+
    'if(!l)l=(navigator.language||"zh");l=String(l).toLowerCase().split("-")[0];l=L.indexOf(l)>=0?l:(l.indexOf("zh")===0?"zh":"en");return l;}'+
    'window.__h12Lang=language;window.__h12T=function(k){var l=language(),d=T[l]||{};return d[k]!==undefined?d[k]:(T.en[k]!==undefined?T.en[k]:k);};'+
    '})();';
}

function install(originals,config){
  const staged=config?.staged===true,essential=new Set(config?.essential??[]);
  const parallelSync=config?.parallelSync===true;
  const parallelDefer=config?.parallelDefer===true;
  const coalesceStyles=config?.coalesceStyles===true;
  const prefetchWait=config?.prefetchWait===true;
  const preloadWait=config?.preloadWait===true;
  const yieldBeforeCreates=config?.yieldBeforeCreates===true;
  const autoConnect=config?.autoConnect===true;
  const ready=Promise.withResolvers(),listeners=new Set();
  const sessionReady=Promise.withResolvers();
  const info={phase:'offline',connected:0,graphSize:0,activated:0,failures:[],transfers:0,deferred:0,blockedWrites:0,
    total:0,applied:0,remaining:0,fullReady:false,restPhase:staged?'idle':'complete',staged,sessionLive:false,sessionLiveAt:0};
  if(autoConnect)info.phase='starting';
  const marks={};
  function selectedSession(){
    try {
      const current=JSON.parse(localStorage.getItem('dsh.sessions.current') ?? '{}');
      if(current.subagentAddress!==undefined)return null;
      return current.sessionId===undefined?'':typeof current.sessionId==='string'&&current.sessionId||null;
    } catch {return null}
  }
  const initialSession=selectedSession();
  let authorized=false,target,fullGraph=null,fullRows=null,restRequested=false,restPromise=null,syncChain=Promise.resolve();
  let entriesRef=null,originalSync=null,originalReconcile=null,parallelUsed=false,beginStyleBatch=null,endStyleBatch=null;
  const emit=()=>{for(const notify of listeners)notify()};
  const set=phase=>{if(info.phase===phase)return;info.phase=phase;emit()};
  const fetchRaw=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
    const u=new URL(input instanceof Request?input.url:input,location.href);
    const sameOrigin=u.origin===location.origin;
    if(!authorized&&sameOrigin){
      if(!['/api/session/list','/api/settings/describe'].includes(u.pathname))throw new DOMException('Offline','NetworkError');
      info.deferred++;
      await ready.promise;
    }
    const r=await fetchRaw(input,init);
    if(sameOrigin&&u.pathname==='/api/session/create' && r.ok && target===undefined){
      const value=(await r.clone().json()).result;
      if(value?.ok)target=value.value.sessionId;
    }
    return r;
  };
  const queue=window.__ModuleLoader__,create=queue.create;
  queue.create=function(options){
    const system=create.call(this,options),entries=system.entries;
    entriesRef=entries;
    originalSync=entries.sync.bind(entries);
    if(coalesceStyles){
      const publish=system.publishModules.bind(system);
      let suppressed=0,pending=false;
      system.publishModules=()=>{
        if(suppressed>0){pending=true;return}
        return publish();
      };
      beginStyleBatch=()=>{suppressed++};
      endStyleBatch=()=>{
        suppressed--;
        if(suppressed===0&&pending){pending=false;publish()}
      };
    }
    if(parallelSync){
      originalReconcile=entries.reconcile.bind(entries);
      entries.reconcile=async generation=>{
        if(marks.reconcileAt===void 0)marks.reconcileAt=performance.now();
        if(parallelUsed||!entries.current(generation))return originalReconcile(generation);
        const manifest=entries.desired;
        const wanted=new Set(manifest.plugins.map(row=>row.id));
        const revs=new Map(manifest.modules.map(row=>[row.id,row.rev]));
        const missing=manifest.modules.filter(row=>!entries.managed.has(row.id));
        const existingBad=[...entries.managed.keys()].some(id=>!wanted.has(id)||entries.revisions.get(id)!==revs.get(id));
        if(!missing.length||existingBad||missing.some(row=>row.isolation?.script))return originalReconcile(generation);
        parallelUsed=true;
        info.parallel=true;
        entries.index.update(manifest,entries.managed.keys());
        if(preloadWait){
          marks.preloadStartAt=performance.now();
          const seen=new Set();
          let count=0;
          for(const row of missing){
            if(!row.url)continue;
            const href=new URL(row.url,location.href).href;
            if(seen.has(href))continue;
            seen.add(href);
            const link=document.createElement('link');
            link.rel='preload';link.as='script';link.href=href;link.dataset.h12Preload='1';
            document.head.append(link);
            count++;
          }
          marks.preloadCount=count;
        }
        let prefetched=null;
        if(prefetchWait){
          marks.prefetchStartAt=performance.now();
          prefetched=Promise.allSettled(missing.map(async row=>{
            await entries.modules.prefetch(row.id);
            return row;
          })).then(results=>{
            marks.prefetchEndAt=performance.now();
            return results;
          });
        }
        if(parallelDefer&&!info.sessionLive){
          const waitStart=performance.now();
          await Promise.race([sessionReady.promise,new Promise(resolve=>setTimeout(resolve,2500))]);
          marks.sessionWaitMs=Math.ceil(performance.now()-waitStart);
        }
        marks.parallelStartAt=performance.now();
        return parallelReconcile(generation,prefetched);
      };
    }
    entries.sync=graph=>enqueue(graph);
    return system;
  };
  function mapRows(graph){
    const initial=window.__DSH_BOOT__;
    if(!authorized || graph.release.version!==initial.release.version || graph.release.commit!==initial.release.commit)throw Error('Mismatched release');
    return graph.entries.map(row=>{
      // rev 是 artifactRevision 按文件 stat（mtime/ctime/size）算的，新 payload 一解压就会变，不能拿来判「包变了」；能进到这里说明活动 payload 代的 payloadManifestSha256 已和种子一致，内容相同就沿用种子的 rev/url。
      // 要覆盖种子里有的全部条目，不只是 originals 那两个打了补丁的模块：只要有一条 rev 对不上，entries.reconcile 就会判 existingBad → 退回官方全量重装，中途 'root' 注册被卸掉，React 渲染抛 renderSlot('root') before any 'root' registration。
      const own=initial.entries.find(x=>x.id===row.id);
      if(own===void 0)return row;
      return {...row,rev:own.rev,url:own.url};
    });
  }
  function graphWithRows(graph,rows){
    if(!staged||restRequested)return {...graph,entries:rows};
    const ids=new Set(rows.map(row=>row.id));
    const batches=graph.batches.map(batch=>({...batch,entries:batch.entries.filter(id=>ids.has(id))})).filter(batch=>batch.entries.length>0);
    return {...graph,entries:rows,batches};
  }
  async function parallelReconcile(generation,prefetched=null){
    const entries=entriesRef,loader=entries.loader,manifest=entries.desired;
    if(!loader)throw Error('Module entries have no loader');
    entries.publish({syncing:true,failures:[]});
    const failures=[];
    const missing=manifest.modules.filter(row=>!entries.managed.has(row.id));
    marks.importStartAt=performance.now();
    if(beginStyleBatch)beginStyleBatch();
    let imports;
    try{
      if(prefetched)await prefetched;
      imports=await Promise.allSettled(missing.map(async row=>{
        await entries.modules.import(row.id,'',{});
        return row;
      }));
    }finally{
      if(endStyleBatch){
        const flushStart=performance.now();
        endStyleBatch();
        marks.styleFlushMs=Math.ceil(performance.now()-flushStart);
      }
    }
    marks.importEndAt=performance.now();
    const readyRows=[];
    imports.forEach((result,index)=>{
      const row=missing[index];
      if(result.status==='fulfilled')readyRows.push(row);
      else failures.push({id:row.id,message:String(result.reason?.message??result.reason)});
    });
    if(preloadWait)for(const link of document.querySelectorAll('link[data-h12-preload]'))link.remove();
    if(yieldBeforeCreates){
      marks.yieldStartAt=performance.now();
      await new Promise(resolve=>setTimeout(resolve,0));
      marks.yieldEndAt=performance.now();
    }
    marks.createStartAt=performance.now();
    const creates=await Promise.allSettled(readyRows.map(async row=>{
      await entries.create(loader,row.id);
      entries.revisions.set(row.id,row.rev);
      return row;
    }));
    marks.createEndAt=performance.now();
    creates.forEach((result,index)=>{
      const row=readyRows[index];
      if(result.status==='rejected')failures.push({id:row.id,message:String(result.reason?.message??result.reason)});
    });
    await loader.await();
    for(const [id,entry] of entries.managed){
      if(failures.some(failure=>failure.id===id))continue;
      if(entry.fiber?.state===2)continue;
      try{
        if(entry.fiber===void 0)throw Error(`client-modules: ${id} import failed (see console)`);
        await entry.fiber.await();
        failures.push({id,message:`client-modules: ${id} is waiting for activation`});
      }catch(error){failures.push({id,message:String(error?.message??error)})}
    }
    entries.index.prune([...loader.entries()].map(entry=>entry.options.name));
    if(entries.current(generation))entries.publish({syncing:false,failures});
    marks.publishedAt=performance.now();
  }
  async function reconcile(graph){
    if(!entriesRef||!originalSync)throw Error('Module entries are not ready');
    const rows=mapRows(graph);
    fullGraph=graph;fullRows=rows;
    const selected=staged&&!restRequested?rows.filter(row=>essential.has(row.id)):rows;
    await originalSync(graphWithRows(graph,selected));
    const failures=entriesRef.state.getSnapshot().failures.map(f=>f.id);
    info.total=rows.length;
    info.graphSize=rows.length;
    info.applied=selected.length;
    info.failures=failures;
    info.activated=entriesRef.managed.size-failures.length;
    info.remaining=Math.max(0,info.total-info.activated);
    info.fullReady=failures.length===0&&info.activated>=info.total;
    if(staged){
      if(!restRequested){
        if(failures.length)info.restPhase='core-partial';
        set(failures.length?'partial':'online');
      }else{
        info.restPhase=info.fullReady?'complete':'failed';
        if(!failures.length)set('online');
        emit();
      }
    }else{
      set(failures.length?'partial':'online');
    }
    if(marks.onlineAt===void 0)marks.onlineAt=performance.now();
  }
  function enqueue(graph){
    const run=syncChain.then(()=>reconcile(graph));
    syncChain=run.catch(()=>{});
    return run;
  }
  window.h12Link={
    marks,
    initialSession,selectedSession,attempt:0,
    autoConnect,
    info,staged,ready:ready.promise,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},snapshot:()=>info.phase,
    restSnapshot:()=>staged?info.restPhase+':'+info.remaining:'',
    sessionReady:sessionReady.promise,
    markSessionLive(){
      if(info.sessionLive)return;
      info.sessionLive=true;
      info.sessionLiveAt=performance.now();
      sessionReady.resolve();
      emit();
    },
    loadRest(){
      if(!staged)return Promise.resolve(true);
      if(restPromise)return restPromise;
      if(!fullGraph){info.restPhase='failed';emit();return Promise.resolve(false)}
      restRequested=true;
      info.restPhase='loading';
      emit();
      const run=syncChain.then(()=>reconcile(fullGraph));
      syncChain=run.catch(()=>{});
      restPromise=run.then(()=>info.fullReady,error=>{
        info.restPhase='failed';
        info.restError=String(error?.message??error);
        emit();
        return false;
      });
      return restPromise;
    },
    start(){
      if(!['offline','failed'].includes(info.phase))return;
      set('starting');
      if(typeof window.__h12StartOnly==='function')window.__h12StartOnly('start');
      else try {
        if(!JSON.parse(window.dshshell.ctlAct('h12.retry','')).ok)set('failed');
      } catch {set('failed')}
    },
    fail(mismatch=false){
      if(authorized)return false;
      window.h12Link.attempt++;
      set(mismatch?'incompatible':'failed');
      return window.h12Link.hasDraft?.() || !!document.querySelector('[data-composer-input][contenteditable=true]')?.textContent;
    },
    async verify(){
      if(info.phase!=='starting')throw Error('No active launch');
      const r=await fetchRaw('/',{redirect:'error',cache:'no-store'});
      await r.body?.cancel();
      return r.status;
    },
    async retryFailed(){
      if(!authorized||!entriesRef||info.phase!=='partial')return false;
      marks.retryStartAt=performance.now();
      set('syncing');
      let error=null;
      try{await entriesRef.retry()}catch(e){error=e}
      marks.retryEndAt=performance.now();
      const failures=entriesRef.state.getSnapshot().failures.map(f=>f.id);
      info.failures=failures;
      info.activated=entriesRef.managed.size-failures.length;
      info.remaining=Math.max(0,info.total-info.activated);
      info.fullReady=failures.length===0&&info.activated>=info.total;
      if(error)info.retryError=String(error?.message??error);
      else delete info.retryError;
      set(info.fullReady?'online':'partial');
      emit();
      return info.fullReady;
    },
    release(){
      if(info.phase!=='starting'||authorized)return;
      authorized=true;
      set('syncing');ready.resolve();
    },
    accepts:id=>authorized&&!!id&&initialSession!==null&&id===(initialSession||target)&&info.transfers===0,
    transferred(){info.transfers++}
  };
}

const hooks=`
  const engine = window.h12Link;
  const handoff = react.useSyncExternalStore(flow.subscribe,flow.snapshot);
  const queued = handoff==='queued'||handoff==='armed';
  const cancelTap = react.useRef(false);
  const conflict = handoff==='conflict' && !local;
  const linkPhase = react.useSyncExternalStore(engine.subscribe, engine.snapshot);
  const restState = react.useSyncExternalStore(engine.subscribe, engine.restSnapshot);
  const restPhase = restState.split(':')[0];
  const h12Partial = !engine.staged && linkPhase==='partial';
  const linkStatus = conflict?window.__h12T('启动时的草稿未合并'):
    queued?window.__h12T('待发到上次对话'):
    linkPhase==='incompatible'?window.__h12T('版本变更，请先复制草稿'):
    linkPhase==='failed'?window.__h12T('连接失败，草稿已保留'):
    linkPhase==='offline'?window.__h12T('内核未启动'):
    linkPhase==='starting'?(local&&flow.canArm()?window.__h12T('上次对话 · 连接中'):window.__h12T('正在连接，可先写')):
    h12Partial?window.__h12T('部分功能加载失败，草稿已保留'):
    linkPhase==='online'&&engine.staged&&restPhase==='complete'?window.__h12T('全部功能已就绪'):
    linkPhase==='online'&&engine.staged&&restPhase==='loading'?window.__h12T('核心已连接，正在加载其余功能'):
    linkPhase==='online'&&engine.staged&&restPhase==='failed'?window.__h12T('核心已连接，其余功能加载失败'):
    linkPhase==='online'&&engine.staged?window.__h12T('核心已连接，可继续写'):
    linkPhase==='online'&&local&&!engine.initialSession?window.__h12T('选择工作区后可发送'):window.__h12T('正在恢复会话');
  const launchLabel = engine.staged
    ? linkPhase==='failed'?window.__h12T('重新启动'):linkPhase==='offline'?window.__h12T('启动内核'):linkPhase==='online'?window.__h12T('已连接'):window.__h12T('连接中…')
    : linkPhase==='failed'?window.__h12T('重试'):linkPhase==='offline'?window.__h12T('启动内核'):h12Partial?window.__h12T('重试加载'):window.__h12T('连接中…');
  const h12SessionOpen = historyOpen && !removed && !inert && live && !local;
  react.useEffect(()=>{
    if(live&&sessionId!==void 0)engine.markSessionLive?.();
  },[live,sessionId,engine]);
  const handoffReady = (linkPhase==='online' || h12Partial) && h12SessionOpen && !locked && !machineBusy;
  react.useLayoutEffect(()=>{
    if(live && sessionId && !engine.accepts(sessionId) && handoff==='queued')flow.cancel();
    if(handoff==='armed'){
      flow.finish(sessionId,keyboard,handoffReady && !primaryDisabled && !primaryStops && !primaryRetries &&
        !promptDenied && !commandMenuOpen && !running && !submissionPending && !pendingHumanInput &&
        subagent===null && plainMessageDraft && !attachments.length && draft===keyboard.snapshot.draft &&
        cardRef.current?.getClientRects().length>0 && !cardRef.current.closest('[inert]'),onPrimary);
      return;
    }
    if(handoffReady && !conflict && flow.text && flow.attach(sessionId,keyboard))localText='';
  });
  react.useEffect(()=>{
    if(!handoffReady || promptDenied || primaryDisabled || primaryStops || primaryRetries || !plainMessageDraft ||
      !engine.info.fullReady || engine.marks.sendReadyAt!==undefined)return;
    engine.marks.sendReadyAt=performance.now();
    console.log('DSH_UI_SEND_READY');
  },[handoffReady,promptDenied,primaryDisabled,primaryStops,primaryRetries,plainMessageDraft,engine]);
`;
const launch=`
  (local || queued || conflict || h12Partial || (engine.staged && linkPhase==='online' && restPhase!=='complete')) && (0,react_jsx_runtime.jsxs)('div',{
    className:InputBar_module_css_default.accessory,
    'data-h12-status':linkPhase,'data-h12-state':handoff,
    children:[
      (0,react_jsx_runtime.jsx)('span',{role:'status',children:linkStatus}),
      (queued || (local && flow.canArm())) && (0,react_jsx_runtime.jsx)('button',{type:'button','data-h12-queue':true,
        'aria-label':queued?window.__h12T('取消待发'):window.__h12T('连接后发送到上次对话'),
        onMouseDown:keepFocus,
        onPointerDown:()=>{cancelTap.current=queued;if(queued)flow.cancel()},
        onClick:e=>{
          if(!e.isTrusted)return;
          if(cancelTap.current && e.detail){cancelTap.current=false;return}
          if(queued)flow.cancel();else if(local)flow.arm(draft,editor.isComposing());
        },
        children:queued?window.__h12T('取消待发'):window.__h12T('连接后发送')}),
      conflict && (0,react_jsx_runtime.jsxs)('details',{children:[
        (0,react_jsx_runtime.jsx)('summary',{children:window.__h12T('查看草稿')}),
        (0,react_jsx_runtime.jsx)('textarea',{'aria-label':window.__h12T('启动草稿'),readOnly:true,value:flow.text}),
        handoffReady && engine.accepts(sessionId) && (0,react_jsx_runtime.jsx)('button',{type:'button',onClick:()=>{if(flow.attach(sessionId,keyboard,true))localText=''},children:window.__h12T('追加到当前草稿')})
      ]}),
      linkPhase==='incompatible' && (0,react_jsx_runtime.jsx)('button',{type:'button',
        onClick:()=>window.dshshell.ctlAct('h12.direct',''),children:window.__h12T('进入直连页')}),
      (!engine.autoConnect || h12Partial || linkPhase==='failed') && (0,react_jsx_runtime.jsx)('button',{type:'button','data-h12-launch':true,
        disabled:!['offline','failed'].includes(linkPhase)&&!h12Partial,onClick:h12Partial?engine.retryFailed:engine.start,
        children:launchLabel}),
      engine.staged && linkPhase==='online' && (0,react_jsx_runtime.jsx)('button',{type:'button','data-h12-load-rest':true,
        disabled:restPhase!=='idle',onClick:()=>engine.loadRest(),
        style:{border:'1px solid var(--dsw-alias-border-l2)',background:'var(--dsw-alias-interactive-bg-hover)',color:'inherit',borderRadius:20,minHeight:44,padding:'0 16px',font:'inherit'},
        children:restPhase==='idle'?window.__h12T('加载其余功能'):restPhase==='loading'?window.__h12T('加载中…'):restPhase==='complete'?window.__h12T('其余功能已加载'):window.__h12T('加载失败')})
    ]}),
`;
function extend(id,src,once){
  if(id===ns+'api-gateway'){
    src=once(src,'async connect(){const socket=this.openSocket(REMOTE_STREAM_MUX_PATH);',
      'async connect(){await window.h12Link.ready;if(this.disposed)return;const socket=this.openSocket(REMOTE_STREAM_MUX_PATH);');
    src=once(src,'const start=()=>{if(disposed||connection.interactions===`none`)return;',
      'const start=async()=>{await window.h12Link.ready;if(disposed||connection.interactions===`none`)return;');
    return once(src,'this.ownerCtx.emit(`connection/reset`)','window.h12Link.info.connected++;this.ownerCtx.emit(`connection/reset`)');
  }
  src=once(src,"let localText = '';",`const flow = (${createHandoff.toString()})(window.h12Link,window);
    let localText = flow.text;
    window.h12Link.hasDraft=()=>!!flow.text;`);
  src=once(src,'setValue(localText);','flow.update(localText);setValue(localText);');
  const marker='const claimActive =';
  src=once(src,marker,hooks+marker);
  src=once(src,'"内核未启动，可先写草稿"','window.__h12T("写下消息…")');
  const button='accessory !== void 0 &&';
  return once(src,button,launch+button);
}
// 连接前侧栏空态是官方 UI 的「暂无会话」，容易被当成历史丢失；启动阶段临时换成连接提示。
function installSidebarHint(){
  let timer=null;
  function phase(){
    try{return window.h12Link?window.h12Link.info.phase:undefined}catch(e){return undefined}
  }
  function apply(connecting){
    const drawer=document.querySelector('[data-sidebar-drawer]');
    if(!drawer)return;
    const tt=window.__h12T||function(k){return k};
    const connectingText=tt('正在连接，会话稍后加载');
    const emptyText=tt('暂无会话');
    const want=connecting?connectingText:emptyText;
    const walker=document.createTreeWalker(drawer,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())){
      const value=node.nodeValue;
      if((value===emptyText||value===connectingText)&&value!==want)node.nodeValue=want;
    }
  }
  function boot(){
    const tick=function(){
      const p=phase();
      if(p===undefined)return;
      const connecting=p==='starting'||p==='syncing';
      apply(connecting);
      if(!connecting&&timer!==null){clearInterval(timer);timer=null;}
    };
    tick();
    timer=setInterval(tick,120);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
}

export function page({fullBoot=false,staged=false,parallelSync=false,parallelDefer=false,coalesceStyles=false,prefetchWait=false,preloadWait=false,yieldBeforeCreates=false,autoConnect=false}={}){
  if(fullBoot&&staged)throw Error('Choose either fullBoot or staged');
  const first=startupRoster();
  const roster=fullBoot?names:names.filter(n=>first.includes(n)||n===ns+'client-hmr');
  const config={staged,essential:staged?roster:[],parallelSync,parallelDefer,coalesceStyles,prefetchWait,preloadWait,yieldBeforeCreates,autoConnect};
  return assemble({roster,link:{extend,init:originals=>localeInit()+`(${install.toString()})(${JSON.stringify(originals)},${JSON.stringify(config)});(${installSidebarHint.toString()})();`}});
}
