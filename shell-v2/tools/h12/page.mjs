import {ns,names,startupRoster} from './inventory.mjs';
import {assemble} from './assemble.mjs';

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
      else console.error('H12_START_UNAVAILABLE');
    },
    fail(){if(!authorized)set('failed')},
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
    accepts:id=>authorized&&id!==undefined&&(target===undefined||id===target)&&info.transfers===0,
    transferred(){info.transfers++}
  };
}

const hooks=`
  const engine = window.h12Link;
  const linkPhase = react.useSyncExternalStore(engine.subscribe, engine.snapshot);
  const restState = react.useSyncExternalStore(engine.subscribe, engine.restSnapshot);
  const restPhase = restState.split(':')[0];
  const h12Partial = !engine.staged && linkPhase==='partial';
  const linkStatus = linkPhase==='failed'?'连接失败，草稿已保留':
    linkPhase==='offline'?'内核未启动':
    linkPhase==='starting'?'正在启动，可继续写':
    h12Partial?'部分功能加载失败，草稿已保留':
    linkPhase==='online'&&engine.staged&&restPhase==='complete'?'全部功能已就绪':
    linkPhase==='online'&&engine.staged&&restPhase==='loading'?'核心已连接，正在加载其余功能':
    linkPhase==='online'&&engine.staged&&restPhase==='failed'?'核心已连接，其余功能加载失败':
    linkPhase==='online'&&engine.staged?'核心已连接，可继续写':'正在恢复会话';
  const launchLabel = engine.staged
    ? linkPhase==='failed'?'重新启动':linkPhase==='offline'?'启动内核':linkPhase==='online'?'已连接':'连接中…'
    : linkPhase==='failed'?'重新启动':linkPhase==='offline'?'启动内核':h12Partial?'重试加载失败功能':'连接中…';
  // 连接后可能恢复上次会话（dsh.sessions.current），草稿不能只等新建的空白会话。
  const h12SessionOpen = useSession(s => s.openState === 'open');
  react.useEffect(()=>{
    if(live&&sessionId!==void 0)engine.markSessionLive?.();
  },[live,sessionId,engine]);
  react.useLayoutEffect(()=>{
    if(!live || inert || removed || !h12SessionOpen || !localText || !engine.accepts(sessionId))return;
    const text=localText;
    if(keyboard.requestDraftInitialization({prompt:text,whenDraftExists:'keep'})==='applied' && keyboard.snapshot.draft===text){
      localText='';
      engine.transferred();
    }
  },[live,inert,removed,h12SessionOpen,sessionId,keyboard,engine]);
`;
const launch=`
  (local || h12Partial || (engine.staged && linkPhase==='online' && restPhase!=='complete')) && (0,react_jsx_runtime.jsxs)('div',{
    className:InputBar_module_css_default.accessory,
    style:{justifyContent:'space-between',flexWrap:'wrap'},
    children:[
      (0,react_jsx_runtime.jsx)('span',{role:'status',style:{color:'var(--dsw-alias-label-secondary)'},children:linkStatus}),
      (!engine.autoConnect || h12Partial) && (0,react_jsx_runtime.jsx)('button',{type:'button','data-h12-launch':true,
        disabled:!['offline','failed'].includes(linkPhase)&&!h12Partial,onClick:h12Partial?engine.retryFailed:engine.start,
        style:{border:'1px solid var(--dsw-alias-border-l2)',background:'var(--dsw-alias-interactive-bg-hover)',color:'inherit',borderRadius:20,minHeight:44,padding:'0 16px',font:'inherit'},
        children:launchLabel}),
      engine.staged && linkPhase==='online' && (0,react_jsx_runtime.jsx)('button',{type:'button','data-h12-load-rest':true,
        disabled:restPhase!=='idle',onClick:()=>engine.loadRest(),
        style:{border:'1px solid var(--dsw-alias-border-l2)',background:'var(--dsw-alias-interactive-bg-hover)',color:'inherit',borderRadius:20,minHeight:44,padding:'0 16px',font:'inherit'},
        children:restPhase==='idle'?'加载其余功能':restPhase==='loading'?'加载中…':restPhase==='complete'?'其余功能已加载':'加载失败'})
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
  const marker='const editor = local?.editor ?? keyboard?.editor ?? null;';
  src=once(src,marker,marker+hooks);
  src=once(src,'内核未启动，可先写草稿','写下草稿，连接后再发送');
  const button='accessory !== void 0 &&';
  return once(src,button,launch+button);
}
// 连接前侧栏空态是官方 UI 的「暂无会话」，容易被当成历史丢失；启动阶段临时换成连接提示。
function installSidebarHint(){
  const connectingText='正在连接，会话稍后加载';
  const emptyText='暂无会话';
  let timer=null;
  function phase(){
    try{return window.h12Link?window.h12Link.info.phase:undefined}catch(e){return undefined}
  }
  function apply(connecting){
    const drawer=document.querySelector('[data-sidebar-drawer]');
    if(!drawer)return;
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
  return assemble({roster,link:{extend,init:originals=>`(${install.toString()})(${JSON.stringify(originals)},${JSON.stringify(config)});(${installSidebarHint.toString()})();`}});
}