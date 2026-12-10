const c = require('./config.json');
async function checkLavalink() {
  if (!process.env.LAVALINK_PASSWORD) return console.log('Lavalink check skipped: no password.');
  const base = `${c.lavalinkSecure ? 'https' : 'http'}://${c.lavalinkHost}:${c.lavalinkPort}`;
  const headers = {Authorization: process.env.LAVALINK_PASSWORD};
  try {
    const info = await fetch(base+'/v4/info', {headers, signal: AbortSignal.timeout(8000)});
    if (!info.ok) throw Error('HTTP '+info.status);
    console.log('Lavalink v4 reachable.');
    const res = await fetch(base+'/v4/loadtracks?identifier='+encodeURIComponent(c.radioUrl), {headers,signal:AbortSignal.timeout(8000)});
    if (res.ok) console.log('Lavalink source result:', (await res.json()).loadType);
  } catch(e) { console.warn('Lavalink check failed:', e.message); }
}
module.exports = {checkLavalink};
