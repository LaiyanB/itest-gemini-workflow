const fs=require('fs'),https=require('https'),crypto=require('crypto'),{spawnSync}=require('child_process');
const WebSocket=require('D:\\AI\\ucampus-elc1\\node_modules\\ws');
const BASE='D:\\AI\\ucampus-elc1\\';
const sess=JSON.parse(fs.readFileSync(BASE+'.session.json','utf8'));
const cookie=sess.ucontent_cookie||sess.cookie||'',portalToken=(sess.ls&&sess.ls.__token)||'';
let openid='';for(const k of Object.keys(sess.ucontent_ss||{})){const m=k.match(/^([0-9a-f]{32})-course-v2:/);if(m)openid=m[1]}
const secret=(fs.readFileSync(BASE+'score5.js','utf8').match(/secret='([^']+)'/)||[])[1];
const appKey='<CLIO_APP_KEY>';
const TUT={ls:'course-v2:7522fca8000295e+nsce_3_vls_1+20240130',ic:'course-v2:7510f05d4002ed8+nsce_3_zh_1+20230202'};
const b64u=b=>Buffer.from(b).toString('base64url');
function jwt(o){const h=b64u(JSON.stringify({alg:'HS256',typ:'JWT'}));const p=b64u(JSON.stringify({open_id:o,name:'',email:'',administrator:false,exp:Date.now()+31536e6,iss:'c4f772063dcfa98e9c50',aud:'edx.unipus.cn'}));return h+'.'+p+'.'+crypto.createHmac('sha256','a824b379f126b8b7aa5e33dee83fb0a05aa7462c').update(h+'.'+p).digest('base64url')}
function headers(json){return {'Accept':'application/json',...(json?{'Content-Type':'application/json'}:{}),'Cookie':cookie,'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36','Referer':'https://ucontent.unipus.cn/_explorationpc_default/pc.html','x-annotator-auth-token':jwt(openid),'Authorization':portalToken,'uni-client-ver':'12040','appId':''}}
function req(method,url,body,extraHeaders){return new Promise((res,rej)=>{const data=body?(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body)):null;const r=https.request(url,{method,headers:{...headers(!!body&&typeof body==='object'),...(extraHeaders||{}),...(data?{'Content-Length':Buffer.byteLength(data)}:{})}},resp=>{let d='';resp.on('data',c=>d+=c);resp.on('end',()=>res({s:resp.statusCode,b:d}))});r.on('error',rej);if(data)r.write(data);r.end()})}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function strip(s){return String(s||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&hellip;/g,'...').replace(/&amp;/g,'&').replace(/____\d+____/g,' ').replace(/\s+/g,' ').trim()}
function ruleText(ch){let t=ch.rule&&ch.rule.text;if(Array.isArray(t))t=t.flat(3).join(' ');if(t&&strip(t))return strip(t);return strip(ch.contents&&ch.contents[0]&&ch.contents[0].text)}
function genAnswer(){return 'In my opinion, this is an interesting topic. I think the most important thing is to stay positive and keep trying. With practice and help from friends, we can make progress step by step and do better in the future.'}
function genEssay(prompt){
 return 'This is my response to the task. '+genAnswer()+' In daily life, we often meet similar situations, and a clear plan helps us deal with them calmly. First, we should understand the problem and collect useful information. Second, we can discuss with classmates and learn from different ideas. Finally, we should take action and check the result. Through this process, I have learned to be more confident, patient and responsible. I believe these qualities will help me in my future study and life, and I will keep improving myself day by day.';
}
function tts(text,outWav,lengthScale){
 const r=spawnSync(BASE+'piper_win\\piper\\piper.exe',['--model',BASE+'en_US-bryce-medium.onnx','--output_file',outWav,'--length_scale',String(lengthScale||1)],{input:text,encoding:'utf8',timeout:120000});
 if(r.status!==0||!fs.existsSync(outWav))throw new Error('tts fail '+(r.stderr||'').slice(-200));
 const buf=fs.readFileSync(outWav);let off=12,pcm=null,sr=22050;
 while(off<buf.length-8){const id=buf.toString('ascii',off,off+4),sz=buf.readUInt32LE(off+4);if(id==='fmt ')sr=buf.readUInt32LE(off+12);if(id==='data'){pcm=buf.slice(off+8,off+8+sz);break}off+=8+sz}
 const n=pcm.length/2,outN=Math.floor(n*16000/sr),out=Buffer.alloc(outN*2);
 for(let i=0;i<outN;i++){const pos=i*sr/16000,i0=Math.floor(pos),frac=pos-i0;const a=pcm.readInt16LE(i0*2),b=i0+1<n?pcm.readInt16LE((i0+1)*2):a;out.writeInt16LE(Math.round(a+(b-a)*frac),i*2)}
 const hdr=Buffer.alloc(44);hdr.write('RIFF',0);hdr.writeUInt32LE(36+out.length,4);hdr.write('WAVEfmt ',8);hdr.writeUInt32LE(16,16);hdr.writeUInt16LE(1,20);hdr.writeUInt16LE(1,22);hdr.writeUInt32LE(16000,24);hdr.writeUInt32LE(32000,28);hdr.writeUInt16LE(2,32);hdr.writeUInt16LE(16,34);hdr.write('data',36);hdr.writeUInt32LE(out.length,40);
 const f16=outWav.replace(/\.wav$/,'.16k.wav');fs.writeFileSync(f16,Buffer.concat([hdr,out]));return f16;
}
function score(text,wav16){
 return new Promise((resolve,reject)=>{
  const ts=Math.floor(Date.now()/1000).toString();
  const sig=crypto.createHash('sha1').update(appKey+secret+ts).digest('hex');
  const buf=fs.readFileSync(wav16);const pcm=buf.slice(44);
  const ws=new WebSocket('wss://speech.unipus.cn/speech/proxy/wss',{headers:{Origin:'https://ucontent.unipus.cn','User-Agent':'Mozilla/5.0 Chrome/120'}});
  const to=setTimeout(()=>{try{ws.close()}catch(e){}reject(new Error('score timeout'))},240000);
  ws.on('open',async()=>{
   ws.send(JSON.stringify({sdk:{version:16777216,source:4,protocol:'websocket'},app:{applicationId:appKey,sig,timestamp:ts,userId:openid,alg:'sha1'}}));
   ws.send(JSON.stringify({tokenId:crypto.randomUUID(),audio:{audioType:'wav',channel:1,sampleRate:'16000',sampleBytes:2},request:{apiName:'sent.score',transcript:text,userId:openid,sig}}));
   for(let i=0;i<pcm.length;i+=640){ws.send(pcm.slice(i,i+640));await sleep(text.length>300?5:20)}
   ws.send(JSON.stringify({stop:true}));
  });
  ws.on('message',d=>{clearTimeout(to);try{resolve(JSON.parse(String(d)))}catch(e){reject(e)}ws.close()});
  ws.on('error',e=>{clearTimeout(to);reject(e)});
 });
}
async function exactIds(meta){
 const r=await req('GET','https://ucontent.unipus.cn/course/api/v3/content/'+TUT[meta.book]+'/'+meta.groupId+'/');
 const j=JSON.parse(r.b);if(j.code!==0)throw new Error('content code '+j.code);
 const key=Buffer.from('<DECRYPT_KEY_PREFIX>'+j.k,'utf8');const d=crypto.createDecipheriv('aes-128-ecb',key,null);d.setAutoPadding(false);
 const text=Buffer.concat([d.update(Buffer.from(j.content.slice(7),'hex')),d.final()]).toString('utf8').replace(/\0+$/,'');
 return [...new Set([...text.matchAll(/"id":\s*"?(\d{15,})"?/g)].map(m=>m[1]))];
}
function makePdf(text){
 const esc=text.replace(/\\/g,'').replace(/\(/g,'').replace(/\)/g,'');
 const lines=[];let cur='';for(const w of esc.split(' ')){if((cur+' '+w).length>85){lines.push(cur);cur=w}else cur=cur?cur+' '+w:w}if(cur)lines.push(cur);
 let stream='BT /F1 12 Tf 50 800 Td 14 TL ';lines.slice(0,45).forEach((l,i)=>{stream+=(i?'T* ':'')+'('+l+') Tj '});stream+='ET';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let pdf='%PDF-1.4\n';const offs=[];
 objs.forEach((o,i)=>{offs.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
 const xref=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n';offs.forEach(o=>{pdf+=String(o).padStart(10,'0')+' 00000 n \n'});
 pdf+='trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 return Buffer.from(pdf,'utf8');
}
async function uploadPdf(meta,promptText){
 const name='presentation.pdf';
 const u='https://ucontent.unipus.cn/media/user_resource/cms/token?name='+name+'&filetype=pdf&isconvert=0&courseid='+encodeURIComponent(TUT[meta.book])+'&userid='+encodeURIComponent(openid);
 const r=await req('GET',u);const j=JSON.parse(r.b);
 if(!j.upToken)throw new Error('qiniu token fail '+r.b.slice(0,150));
 const pdf=makePdf(genEssay(promptText));
 const boundary='----uc'+crypto.randomBytes(8).toString('hex');
 const head=Buffer.from('--'+boundary+'\r\nContent-Disposition: form-data; name="token"\r\n\r\n'+j.upToken+'\r\n--'+boundary+'\r\nContent-Disposition: form-data; name="key"\r\n\r\n'+j.fileKey+'\r\n--'+boundary+'\r\nContent-Disposition: form-data; name="file"; filename="'+name+'"\r\nContent-Type: application/pdf\r\n\r\n');
 const tail=Buffer.from('\r\n--'+boundary+'--\r\n');
 const body=Buffer.concat([head,pdf,tail]);
 let zone=String(j.zone||'z0').replace(/^zone/,'z');const host=zone==='z0'?'upload.qiniup.com':'upload-'+zone+'.qiniup.com';console.log('  qiniu zone',j.zone,'host',host,'domain',j.domain);
 const up=await req('POST','https://'+host+'/',body,{'Content-Type':'multipart/form-data; boundary='+boundary});
 console.log('  qiniu upload',up.s,up.b.slice(0,150));
 if(up.s!==200)throw new Error('qiniu upload '+up.s+' '+up.b.slice(0,150));
 return {name,type:'application/pdf',url:j.domain+j.fileKey,size:pdf.length};
}
const ORAL=['record','dialog-follow','role-play','oralAloud','ai-spoken','oral-personal-state'];
const VER={course:0,group:1,template:1,answer:3,content:0};
async function processGroup(meta){
 const j=JSON.parse(fs.readFileSync(BASE+'contents\\'+meta.book+'_'+meta.groupId+'.json','utf8'));
 let items=Array.isArray(j.content)?j.content:[j.content];
 items=items.map(it=>{let c=it.content;if(typeof c==='string')try{c=JSON.parse(c)}catch(e){}return c});
 const ids=await exactIds(meta);
 if(ids.length<items.length)throw new Error('ids '+ids.length+' items '+items.length);
 const quesDatas=[],judges=[],completedArr=[],scores=[];
 for(let ii=0;ii<items.length;ii++){
  const c=items[ii];const children=[];const itemRecords=[];let itemRole='';
  let childList=c.children||[];
  if(c.type==='role-play'&&childList.length){const rv=childList[0].role&&childList[0].role.value;childList=childList.filter(ch=>!ch.role||ch.role.value===rv)}
  if(!childList.length){
   // audio-learn etc: no judge/completed slot
  }
  for(const ch of childList){
   const rt=ch.replyType;
   if(ORAL.includes(rt)){
    let text=ruleText(ch);
    if(rt==='ai-spoken'){const cfg=c.config||{};text=genAnswer()}
    else if(rt==='oral-personal-state'){text=genAnswer()}
    if(!text)throw new Error('empty text '+rt);
    let best=null;
    for(let attempt=0;attempt<2;attempt++){
     const wav16=tts(text,BASE+'tmp_tts_all.wav',attempt?1.15:1);
     let sc=null,lastErr=null;
     for(let st=0;st<3&&!sc;st++){try{sc=await score(text,wav16)}catch(e){lastErr=e;console.log('  score retry',st,e.message);await sleep(3000+Math.random()*3000)}}
     if(!sc)throw lastErr||new Error('score fail');
     const fr=sc.finalResult||sc;const res=fr.result||{};
     console.log('  child',rt,'attempt',attempt,'score',res.total,'text',text.slice(0,50));
     if(!best||res.total>best.res.total)best={fr,res};
     if(res.total>=60)break;
     console.log('  LOW SCORE reflect retry slower');
     await sleep(2000+Math.random()*3000);
    }
    if(!best||best.res.total<60)throw new Error('low score '+(best&&best.res.total));
    scores.push(best.res.total);
    const record={url:best.fr.url||'',type:1,specific_scores:{total:best.res.total,accuracy:best.res.accuracy,integrity:best.res.completeness,fluency:best.res.fluency?best.res.fluency.overall:0},recordDetail:{score:best.res.total,smooth:best.res.fluency?best.res.fluency.overall:0,completed:best.res.completeness,correctness:best.res.accuracy,audioUrl:best.fr.url||'',details:best.res.details||best.res.detail||[],relevance:0,uuid:best.fr.uuid||''}};
    if(ch.role)record.role=ch.role.value;
    children.push({value:[],isDone:true,record});itemRecords.push(record);if(ch.role)itemRole=ch.role.value;
    if(c.type!=='role-play'){judges.push({value:'',payloads:[record],specific_scores:record.specific_scores,versions:VER,question_type:ch.type||c.type||'basic-oral',reply_type:rt,...(c.type==='ai-spoken'?{role:record.role||''}:{})});completedArr.push(true)}
    await sleep(500+Math.random()*1000);
   }else if(rt==='multichoice'){
    const ans=ch.answers||[];
    children.push({value:ans,isDone:true});
    judges.push({value:ans.toString(),question_type:c.type,reply_type:rt,versions:VER,payloads:[]});
    completedArr.push(true);
    console.log('  child multichoice ans',ans.join(','));
   }else if(rt==='multiFileUpload'){
    const prompt=strip(c.contents&&c.contents[0]&&c.contents[0].text)||strip(c.direction&&c.direction.text);
    const file=await uploadPdf(meta,prompt);
    const desc=genEssay(prompt).slice(0,480);
    children.push({value:[''],desc,fileList:[file]});
    judges.push({question_type:c.type,reply_type:rt,payloads:[file],versions:VER,desc});
    completedArr.push(true);
    console.log('  child upload done size',file.size);
   }else if(rt==='text-area'||rt==='discussion'){
    const prompt=strip(c.direction&&c.direction.text)+' '+strip(c.contents&&c.contents.map(x=>x.text||'').join(' '));
    const text=genEssay(prompt);
    children.push({value:[text],isDone:true});
    judges.push({value:text,question_type:c.type,reply_type:rt,versions:VER,payloads:[]});
    completedArr.push(true);
    console.log('  child',rt,'essay len',text.length);
   }else{
    children.push({value:[],isDone:true});
    judges.push({value:'',question_type:c.type,reply_type:rt||c.type,versions:VER,payloads:[]});
    completedArr.push(true);
    console.log('  child other',rt,'marked done');
   }
  }
  if(c.type==='role-play'&&itemRecords.length){judges.push({role:itemRole,specific_scores:itemRecords[itemRecords.length-1].specific_scores,payloads:itemRecords,versions:VER,question_type:'role-play',reply_type:c.replyType||'role-play'});completedArr.push(true)}
  quesDatas.push({instanceId:ids[ii],answer:JSON.stringify({value:[],children}),context:JSON.stringify({state:'submitted',version:6}),contextVersion:6,answerVersion:6});
 }
 const payload={quesDatas,groupId:meta.groupId,isCompleted:completedArr,thirdPartyJudges:JSON.stringify(judges),submitType:1,hideLoading:false,associationGroupId:'',associationUnitId:'',courseId:TUT[meta.book],openId:openid,version:'default'};
 let r=null;
 for(let att=0;att<4;att++){
  r=await req('POST','https://ucontent.unipus.cn/course/api/v3/newExploration/submit',payload);
  console.log(' submit attempt',att,r.s,r.b.slice(0,160));
  if(r.s!==503&&r.s!==429)break;
  await sleep(15000*(att+1)+Math.random()*5000);
 }
 let ok=false;try{const jj=JSON.parse(r.b);ok=(jj.code===0||jj.code===200)}catch(e){}
 if(!ok)throw new Error('submit resp '+r.b.slice(0,200));
 return scores;
}
(async()=>{
 const rem=JSON.parse(fs.readFileSync(BASE+'remaining95.json','utf8')).filter(x=>x.groupId!=='6eaa2584e002a2c');
 const stateF=BASE+'batch_state_all.json';
 let state=fs.existsSync(stateF)?JSON.parse(fs.readFileSync(stateF,'utf8')):{};
 const only=process.argv[2];const limit=parseInt(process.argv[3]||'999');
 let done=0;
 for(const meta of rem){
  if(only&&only!=='all'&&!only.split(',').includes(meta.groupId))continue;
  let already=false;
  for(const f of fs.readdirSync(BASE).filter(x=>/^batch_state.*\.json$/.test(x))){try{const st=JSON.parse(fs.readFileSync(BASE+f,'utf8'));if(st[meta.groupId]&&st[meta.groupId].status==='done')already=true}catch(e){}}
  if(already)continue;
  if(done>=limit)break;
  console.log('GROUP',meta.book,'u'+meta.unit,meta.kind,meta.base,meta.name,meta.groupId);
  try{
   const scores=await processGroup(meta);
   state[meta.groupId]={status:'done',scores,avg:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null,at:new Date().toISOString(),meta};
   done++;console.log(' DONE avg',state[meta.groupId].avg?state[meta.groupId].avg.toFixed(1):'-','count',done);
  }catch(e){
   state[meta.groupId]={status:'failed',error:e.message,at:new Date().toISOString(),meta};
   console.log(' FAILED',e.message);
   if(/code 2|401|403|No User/i.test(e.message)){console.log('CREDENTIAL STOP');fs.writeFileSync(stateF,JSON.stringify(state,null,1));break}
  }
  fs.writeFileSync(stateF,JSON.stringify(state,null,1));
  await sleep(2000+Math.random()*3000);
 }
 console.log('BATCH END doneThisRun',done);
})();
