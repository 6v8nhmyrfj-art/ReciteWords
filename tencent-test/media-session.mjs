// The browser owns physical output volume. Never set device/system volume.
// iOS may select a recording or ambient audio category automatically; set the
// intended category before sound/capture and recover playback after every exit.
let sequence=0;
const captures=new Set();
function setType(type){try{const session=globalThis.navigator?.audioSession;if(session&&session.type!==type)session.type=type}catch{}}
export function playbackRoute(){if(captures.size)return false;setType('playback');return true}
export function recordingActive(){return captures.size>0}
export function beginMicrophone(){
 const id=++sequence;captures.add(id);
 globalThis.dispatchEvent?.(new Event('rw-audio-capture'));
 setType('play-and-record');
 let ended=false;return ()=>{if(ended)return;ended=true;captures.delete(id);if(!captures.size)setType('playback')};
}
