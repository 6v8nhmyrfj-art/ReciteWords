const key='rw-test-muted';
export function muted(){try{return localStorage.getItem(key)==='1'}catch{return false}}
export function installSoundSwitch(){
 const button=document.createElement('button');
 button.type='button';
 button.style.cssText='position:fixed;right:6px;bottom:calc(env(safe-area-inset-bottom,0px) + 70px);z-index:2147483646;border:1px solid #bcd2e7;border-radius:50%;width:40px;height:40px;padding:0;background:white;font-size:19px;box-shadow:0 2px 8px #25466522';
 function draw(){button.textContent=muted()?'🔇':'🔊';button.setAttribute('aria-pressed',String(muted()));button.title=button.ariaLabel=muted()?'开启发音':'关闭发音'}
 button.onclick=()=>{localStorage.setItem(key,muted()?'0':'1');if(muted())window.speechSynthesis?.cancel();window.dispatchEvent(new Event('rw-sound'));draw()};
 function mount(){const dialogs=[...document.querySelectorAll('dialog[open]')];const host=dialogs[dialogs.length-1]||document.body;if(button.parentNode!==host)host.append(button)}
 draw();mount();new MutationObserver(mount).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});window.addEventListener('storage',draw);
}
