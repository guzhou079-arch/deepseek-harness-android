import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ns, names, versionId, commitId, pkgDir, local} from './inventory.mjs';
import {adapt,offlineInit} from './offline.mjs';

// 用当前 DSH 的官方 Web 客户端模块注册表组装 H12 种子页的 HTML；
// fetchLocal 只解析页面需要的静态资源，不启动引擎。
const modules = local(ns+'client-modules');
const {renderIndexInjections} = local(ns+'host-webserver');
const dist = join(pkgDir(ns+'web-frontend'),'dist');
const read = file => readFileSync(join(dist,file));
const MIME = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
export const origin = 'https://h12.invalid';
export function assemble({roster=names,offline=false,link,release}={}) {
  const registry = Object.assign(Object.create(modules.ClientModuleRegistry.prototype),{
    table:new Map(), sources:new Map(), responses:new Map(), batchResponses:new Map(),
    release:release ?? {version:versionId,commit:commitId}, syncedConfig:{apply:entries=>entries}, readSourceMap:()=>undefined,
    locatePkgJson: name=>({packageName:name, path:join(pkgDir(name),'package.json')})
  });
  for(const name of roster){
    assert(names.includes(name));
    const row={fiber:{},options:{name,id:name},parent:{tree:{ctx:{baseUrl:'file:///h12/'}}}};
    assert(registry.processOne(name,[row],e=>{throw e}),name);
  }
  const originals={};
  if(offline || link){
    assert(!(offline&&link));
    for (const name of ['client-ui-conversation','api-gateway']){
      const record=registry.table.get(ns+name);
      originals[record.entry.id]=record.entry.rev;
      adapt(record,link?.extend);
    }
  }
  const graph=registry.compose();
  assert.equal(graph.entries.length,roster.length);
  assert.equal(graph.batches.filter(b=>b.phase==='bootstrap').length,1);
  const rows=modules.bootInjections(graph);
  if(link) rows.splice(1,0,{kind:'script',placement:'head',text:link.init(originals)});
  // 安卓壳恒用应用内目录浏览器（browse）；宿主启动时才注入的目录选择器通告到不了先于宿主加载的种子页，
  // 缺了它工作区的「添加工作区」入口不会出现。插在 link.init 之后，别动了它原本紧随 bootRows[0] 的位置。
  if(link) rows.splice(2,0,{kind:'script',placement:'head',text:'globalThis["__DSH_DIRECTORY_PICKER_BACKEND__"]={"kind":"browse"}'});
  // 本机页面是 owner；宿主的真页面带这份远程访问基线，种子页缺了它 remoteAccess 一直是 closed，
  // HMR 的 pluginEvents/follow 被 whenAccess 挡住 → 只加载启动插件，后面 80 多个插件（设置页按钮、
  // 输入栏加号菜单、目录选择器）全不出现。
  if(link) rows.splice(3,0,{kind:'script',placement:'head',text:'globalThis["__DSH_REMOTE_ACCESS__"]={"type":"baseline","owner":true}'});
  if(offline) rows.unshift({kind:'script',placement:'head',text:offlineInit});
  const page=read('index.html').toString();
  const html=renderIndexInjections(page,rows);
  async function fetchLocal(url) {
    const u=new URL(url);
    if(u.origin!==origin || u.username || u.password) return null;
    if(u.pathname==='/') return {body:Buffer.from(html),type:MIME['.html']};
    if(u.pathname.startsWith('/plugins/')) {
      const res=await registry.fetchBundle(new Request(url));
      if(!res.ok) return null;
      return {body:Buffer.from(await res.arrayBuffer()),type:res.headers.get('Content-Type')};
    }
    const file=u.pathname.slice(1);
    if(!/^(?:assets\/)?[a-zA-Z0-9_.-]+$/.test(file)) return null;
    const type=MIME[file.slice(file.lastIndexOf('.'))];
    if(!type) return null;
    try{return {body:read(file),type}}catch(e){if(e.code==='ENOENT')return null;throw e}
  }
  return {graph,html,fetchLocal};
}
