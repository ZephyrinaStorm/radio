const {spawn} = require('node:child_process');
const {pipeline} = require('node:stream');
const {Readable} = require('node:stream');
const path = require('node:path');
const c = require('./config.json');
const {checkLavalink} = require('./lavalink');
const key = process.env.YOUTUBE_STREAM_KEY;
if (!key || !/^[\w-]+$/.test(key)) { console.error('Set YOUTUBE_STREAM_KEY'); process.exit(1); }
const ff = process.env.FFMPEG_PATH || require('ffmpeg-static');
let child, controller, retry, stopping = false;
async function start() {
  controller = new AbortController();
  try {
    const response = await fetch(c.radioUrl, {signal:controller.signal});
    if (!response.ok || !response.body) throw Error('Radio HTTP '+response.status);
    if (stopping) return;
    console.log('Radio connected; starting video-copy relay.');
    child = spawn(ff, ['-hide_banner','-loglevel','warning','-nostdin','-re','-stream_loop','-1','-i',path.join(__dirname,'videos/wallpaper.mp4'),'-thread_queue_size','64','-f','mp3','-i','pipe:0','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-threads:a','1','-b:a','96k','-ar','44100','-ac','2','-shortest','-f','flv','rtmps://a.rtmps.youtube.com/live2/'+key],{stdio:['pipe','ignore','pipe']});
    child.stderr.on('data',b=>process.stderr.write(b.toString().split(key).join('[REDACTED]')));
    child.on('error',e=>console.error('FFmpeg launch:',e.code));
    child.on('close',(code,signal)=>{ console.log('FFmpeg exit:',code,signal); child=null; controller.abort(); if(!stopping) retry=setTimeout(start,5000); });
    pipeline(Readable.fromWeb(response.body),child.stdin,e=>{if(e && !stopping){console.warn('Audio pipe closed:',e.code);child?.kill('SIGTERM');}});
  } catch(e) {console.warn('Radio connection:',e.message); if(!stopping) retry=setTimeout(start,5000);}
}
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>{stopping=true;clearTimeout(retry);controller?.abort();child?.kill('SIGTERM');});
checkLavalink(); start();
