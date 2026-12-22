import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ns} from './inventory.mjs';

export const offlineInit=`(()=>{
  const denied=Object.create(null);
  const deny=endpoint=>{
    const key=String(endpoint).split('?')[0].slice(0,96);
    denied[key]=(denied[key]||0)+1;
    throw new DOMException('Engine not started', 'NetworkError');
  };
  const offlineFetch=async input=>deny(typeof input==='string'?input:input.url);
  window.__H12_COUNTS__=denied;
  window.__DSH_TRANSPORT__=Object.freeze({fetch:offlineFetch,openStream:deny});
  window.fetch=offlineFetch;
})();`;

const draftHook=`
let localText = '';
function useLocalDraft(enabled) {
  const [value, setValue] = react.useState(localText);
  const runtime = react.useMemo(() => {
    if (!enabled) return null;
    const draft = new DraftEditorRuntime({
      onUpdate: () => {
        draft.refreshProjection();
        localText = draft.projection.clipboardText;
        setValue(localText);
      },
      openReference: () => false,
      resolveLexicon: () => undefined,
      lexicon: () => EMPTY_LEXICON$1,
      quoteLabels: () => ({remove:''})
    });
    return draft;
  }, [enabled]);
  react.useLayoutEffect(() => {
    if (!runtime) return;
    const off = runtime.register();
    if (localText) runtime.setDraft(localText);
    return off;
  }, [runtime]);
  return runtime && {editor:runtime.editor, value};
}
`;

function once(code,from,to){
  assert.equal(code.split(from).length,2,'H12 runtime patch anchor not unique: '+from);
  return code.replace(from,()=>to);
}
export function adapt(record,extend){
  const original=record.bundle.toString();
  let src=original;
  if(record.entry.id===ns+'client-ui-conversation'){
    const start='const InputBar = (0, react.memo)(function InputBar({';
    src=once(src,start,draftHook+start);
    src=once(src,'const draft = input?.draft ?? "";',`const local = useLocalDraft(inert && sessionId === void 0 && !removed && keyboard === void 0 && !live);
      const draft = local?.value ?? input?.draft ?? "";`);
    src=once(src,'const editor = keyboard?.editor ?? null;', 'const editor = local?.editor ?? keyboard?.editor ?? null;');
    src=once(src,'const workspaceTrigger = inert &&','const workspaceTrigger = !local && inert &&');
    src=once(src,'const editorDisabled = removed || (locked && !workspaceTrigger);','const editorDisabled = !local && (removed || (locked && !workspaceTrigger));');
    src=once(src,'const editable = live && !locked && !machineBusy;','const editable = !!local || (live && !locked && !machineBusy);');
    src=once(src,'const placeholderText =','const placeholderText = local ? "内核未启动，可先写草稿" :');
    src=once(src,'phase: input?.phase ?? "inert",','phase: local ? "local-draft" : input?.phase ?? "inert",');
  }else if(record.entry.id===ns+'api-gateway'){
    if(!extend)src=once(src,'if(disposed||connection.interactions===`none`)return;', 'if(disposed||connection.interactions===`none`||globalThis.__H12_COUNTS__)return;');
  }else throw Error('Unexpected adapter');
  if(extend)src=extend(record.entry.id,src,once);
  record.bundle=Buffer.from(src);
  const prev=record.entry.rev;
  const next=createHash('sha256').update(record.bundle).digest('hex').slice(0,12);
  record.entry={...record.entry,rev:next,url:record.entry.url.replace(prev,next)};
}
