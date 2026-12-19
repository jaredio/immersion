/* MAIN world: route navbar search interactions to the owned search panel. */
(() => {
  if(window!==window.top)return;
  const marked='input[data-kr-native-search]',fieldSelector='[data-kr-search-field]';
  const pointerTypes=new Set(['pointerdown','mousedown','click']);
  for(const type of [...pointerTypes,'focus','focusin','blur','focusout','input','change','keydown','keypress','keyup','submit'])window.addEventListener(type,event=>{
    const flags=document.documentElement?.dataset;
    if(flags?.krEnabled!=='true')return;
    const target=event.composedPath()[0];
    if(flags.krSearchReady==='true'&&pointerTypes.has(type)){
      const launcher=target?.closest?.('button[data-testid="navbar-search"],nav[data-header-scroll-nav] button[aria-label="Search"]');
      if(launcher){
        event.stopImmediatePropagation();
        if(type==='click'){
          event.preventDefault();
          launcher.dispatchEvent(new CustomEvent('kick-refined-native-search-toggle',{bubbles:true}));
        }
        return;
      }
    }
    const field=pointerTypes.has(type)?target?.closest?.(fieldSelector):null;
    const input=target instanceof HTMLInputElement?target:type==='submit'?target?.querySelector?.(marked):field?.querySelector(marked);
    if(!(input instanceof HTMLInputElement)||!input.hasAttribute('data-kr-native-search'))return;
    event.stopImmediatePropagation();
    if(type==='submit'){event.preventDefault();return;}

    if(type==='keydown'){
      const local=new KeyboardEvent('kick-refined-native-search-keydown',{
        key:event.key,code:event.code,ctrlKey:event.ctrlKey,altKey:event.altKey,shiftKey:event.shiftKey,metaKey:event.metaKey,isComposing:event.isComposing,bubbles:true,cancelable:true
      });
      if(!input.dispatchEvent(local))event.preventDefault();
    }else if(type==='pointerdown'||type==='focusin'||type==='input'){
      if(type==='pointerdown'&&target!==input)event.preventDefault();
      input.dispatchEvent(new CustomEvent(type==='input'?'kick-refined-native-search-input':'kick-refined-native-search-focusin',{bubbles:true}));
    }else if(type==='click'&&target?.closest?.('button[aria-label="Clear search"]')){
      event.preventDefault();
      input.value='';
      input.dispatchEvent(new CustomEvent('kick-refined-native-search-input',{bubbles:true}));
    }
  },{capture:true});
})();
