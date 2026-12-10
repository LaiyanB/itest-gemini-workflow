const fs=require('fs'),crypto=require('crypto');
const sig=JSON.parse(fs.readFileSync('D:\\AI\\ucampus-elc1\\test1_clio_sig.json','utf8'));
const text=process.argv[2], wav=process.argv[3], api=process.argv[4]||'sent.score', user=process.argv[5]||'cliotestStudent';
const buf=fs.readFileSync(wav);
// parse wav data chunk
let off=12,pcm=null;
while(off<buf.length-8){const id=buf.toString('ascii',off,off+4),sz=buf.readUInt32LE(off+4);if(id==='data'){pcm=buf.slice(off+8,off+8+sz);break}off+=8+sz}
console.log('pcm bytes',pcm.length);
const ws=new WebSocket('wss://test-speech.unipus.cn/speech/proxy/wss');
ws.binaryType='arraybuffer';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
ws.onopen=async()=>{
 ws.send(JSON.stringify({sdk:{version:16777216,source:4,protocol:'websocket'},app:{applicationId:'<CLIO_APP_KEY>',sig:sig.sig,timestamp:sig.timestamp,userId:user,alg:'sha1'}}));
 ws.send(JSON.stringify({tokenId:crypto.randomUUID(),audio:{audioType:'wav',channel:1,sampleRate:'16000',sampleBytes:2},request:{apiName:api,transcript:text,userId:user,sig:sig.sig}}));
 for(let i=0;i<pcm.length;i+=640){ws.send(pcm.slice(i,i+640));await sleep(20)}
 ws.send(JSON.stringify({stop:true}));
 console.log('sent, waiting');
};
ws.onmessage=e=>{console.log('MSG',String(e.data).slice(0,3000));fs.writeFileSync('D:\\AI\\ucampus-elc1\\test1_score_raw.json',String(e.data));ws.close();process.exit(0)};
ws.onerror=e=>{console.log('ERR',e.message||e.type)};
setTimeout(()=>{console.log('TIMEOUT');process.exit(2)},45000);
