/* The wait this patch replaces since 2.1.349, verbatim from the 2.1.351 webview
   bundle (2.1.349 and 2.1.350 are the same), with the helpers it calls and the
   constants it reads. The breaker calls it as `xRn(store, done)`. Kept as the
   baseline the test runs beside the patch. */
var kRn = 3000, yRn = 3;
function xRn(e,t){let n,o,r=()=>{n=void 0,o=setTimeout(t,kRn)};if(document.visibilityState==="hidden")r();else n=zmt(e,()=>{n=zmt(e,r)});return()=>{n?.(),clearTimeout(o)}}function zmt(e,t){let n=SRn(e),o=requestAnimationFrame(()=>{n(),t()});return()=>{n(),cancelAnimationFrame(o)}}function SRn(e){let t=new AbortController,n=0,o=setInterval(()=>{if(++n<yRn)return;clearInterval(o);let r=e.value.unfinishedOpen,a=Date.now();e.update({unfinishedOpen:r&&{...r,unseenAt:a}}),window.addEventListener("pagehide",()=>window.localStorage.setItem(ige(a),""),{signal:t.signal})},1000);return()=>{clearInterval(o),t.abort()}}
function ige(e){return`claude-vscode-unseen-open.${e}`}
