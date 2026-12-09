const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const c = require('./config.json');

const key = process.env.YOUTUBE_STREAM_KEY;

if (!key || !/^[\w-]+$/.test(key)) {
    console.error('Set YOUTUBE_STREAM_KEY in hosting secrets.');
    process.exit(1);
}

const ff = process.env.FFMPEG_PATH || require('ffmpeg-static');

let child;
let stopping = false;
let retry;
let rotation;
let index = 0;

const dir = path.join(__dirname, 'wallpapers');

function images() {
    return fs.readdirSync(dir)
        .filter(x => /\.(png|jpe?g)$/i.test(x))
        .sort();
}

function start() {
    const list = images();

    if (!list.length) {
        console.error('No wallpapers found.');
        process.exit(1);
    }

    const image = path.join(dir, list[index % list.length]);

    const w = c.width;
    const h = c.height;
    const f = c.fps;

    const base = `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=yuv420p`;

    const filter = c.visualizer
        ? `${base}[bg];[1:a]showwaves=s=${w - 160}x120:mode=cline:rate=${f}:colors=${c.accent},format=rgba[wave];[bg][wave]overlay=80:${h - 180}[v]`
        : `${base}[v]`;

    const args = [
        '-hide_banner',
        '-loglevel', 'info',
        '-nostdin',
        '-filter_threads', '1',
        '-filter_complex_threads', '1',

        '-threads', '1',
        '-loop', '1',
        '-framerate', String(f),
        '-i', image,

        '-threads', '1',
        '-reconnect', '1',
        '-reconnect_streamed', '1',
        '-reconnect_delay_max', '5',
        '-rw_timeout', '15000000',
        '-i', c.radioUrl,

        '-filter_complex', filter,
        '-map', '[v]',
        '-map', '1:a:0',

        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-tune', 'zerolatency',
        '-threads:v', '1',
        '-pix_fmt', 'yuv420p',
        '-r', String(f),
        '-g', String(f * 2),

        '-b:v', c.videoBitrate,
        '-maxrate', c.videoBitrate,
        '-bufsize', String(parseInt(c.videoBitrate) * 2) + 'k',

        '-c:a', 'aac',
        '-threads:a', '1',
        '-b:a', c.audioBitrate,
        '-ar', '44100',
        '-ac', '2',

        '-f', 'flv',
        'rtmps://a.rtmps.youtube.com/live2/' + key
    ];

    console.log('Starting relay with ' + list[index % list.length]);
    console.log(`Resolution: ${w}x${h} at ${f} FPS`);
    console.log('FFmpeg path:', ff);

    child = spawn(ff, args, {
        stdio: ['ignore', 'ignore', 'pipe']
    });

    child.stderr.on('data', data => {
        process.stderr.write(
            data.toString().split(key).join('[REDACTED]')
        );
    });

    child.on('error', error => {
        console.error('FFmpeg launch failed:', error.code);
    });

    child.on('close', (code, signal) => {
        clearTimeout(rotation);
        child = null;

        console.log('FFmpeg exit code:', code);
        console.log('FFmpeg exit signal:', signal);

        if (!stopping) {
            console.log('Retrying in 5 seconds...');
            retry = setTimeout(start, 5000);
        }
    });

    if (list.length > 1 && c.wallpaperSeconds > 0) {
        rotation = setTimeout(() => {
            index++;
            child?.kill('SIGTERM');
        }, c.wallpaperSeconds * 1000);
    }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        stopping = true;
        clearTimeout(retry);
        clearTimeout(rotation);
        child?.kill('SIGTERM');
        setTimeout(() => process.exit(0), 3000).unref();
    });
}

start();
