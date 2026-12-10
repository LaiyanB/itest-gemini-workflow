const fs=require('fs'),https=require('https'),crypto=require('crypto');
const BASE='D:\\AI\\ucampus-elc1\\';
const stateF=BASE+'test1_state.json';
if(fs.existsSync(stateF)){const st=JSON.parse(fs.readFileSync(stateF,'utf8'));if(st.submitted){console.log('ALREADY SUBMITTED, skip');process.exit(0)}}
const sess=JSON.parse(fs.readFileSync(BASE+'.session.json','utf8'));
const cookie=sess.ucontent_cookie||'',portalToken=(sess.ls&&sess.ls.__token)||'';
let openid='';for(const k of Object.keys(sess.ucontent_ss||{})){const m=k.match(/^([0-9a-f]{32})-course-v2:/);if(m)openid=m[1]}
const b64u=b=>Buffer.from(b).toString('base64url');
function makeJwt(o){const h=b64u(JSON.stringify({alg:'HS256',typ:'JWT'}));const p=b64u(JSON.stringify({open_id:o,name:'',email:'',administrator:false,exp:Date.now()+31536e6,iss:'c4f772063dcfa98e9c50',aud:'edx.unipus.cn'}));return h+'.'+p+'.'+crypto.createHmac('sha256','a824b379f126b8b7aa5e33dee83fb0a05aa7462c').update(h+'.'+p).digest('base64url')}
const headers={'Accept':'application/json','Content-Type':'application/json','Cookie':cookie,'User-Agent':'Mozilla/5.0','x-annotator-auth-token':makeJwt(openid),'Authorization':portalToken,'uni-client-ver':'12040','appId':'','Referer':'https://ucontent.unipus.cn/_explorationpc_default/pc.html'};
function post(url,body){return new Promise((res,rej)=>{const data=JSON.stringify(body);const u=new URL(url);const r=https.request({hostname:u.hostname,path:u.pathname,method:'POST',headers:{...headers,'Content-Length':Buffer.byteLength(data)}},resp=>{let d='';resp.on('data',c=>d+=c);resp.on('end',()=>res({s:resp.statusCode,b:d}))});r.on('error',rej);r.end(data)})}
const plain=JSON.parse(fs.readFileSync(BASE+'test1_plain.json','utf8'));
const quesId='1324509597026869248';
const children=[],judges=[];
for(let i=0;i<6;i++){
 const sc=JSON.parse(fs.readFileSync(BASE+'test1_score_'+i+'.json','utf8'));
 const fr=sc.finalResult||sc; const res=fr.result||{};
 const record={url:fr.url||'',type:1,specific_scores:{total:res.total,accuracy:res.accuracy,integrity:res.completeness,fluency:res.fluency?res.fluency.overall:0},recordDetail:{score:res.total,smooth:res.fluency?res.fluency.overall:0,completed:res.completeness,correctness:res.accuracy,audioUrl:fr.url||'',details:res.details||res.detail||[],relevance:0,uuid:fr.uuid||''}};
 children.push({value:[],isDone:true,record});
 judges.push({value:'',payloads:[record],specific_scores:record.specific_scores,versions:{course:0,group:1,template:1,answer:3,content:0},question_type:'basic-oral',reply_type:'record'});
}
const payload={quesDatas:[{instanceId:quesId,answer:JSON.stringify({value:[],children}),context:JSON.stringify({state:'submitted',version:6}),contextVersion:6,answerVersion:6}],groupId:'6eaa2584e002a2c',isCompleted:[true,true,true,true,true,true],thirdPartyJudges:JSON.stringify(judges),submitType:1,hideLoading:false,associationGroupId:'',associationUnitId:'',courseId:'course-v2:7522fca8000295e+nsce_3_vls_1+20240130',openId:openid,version:'default'};
fs.writeFileSync(BASE+'test1_submit_payload.json',JSON.stringify({...payload,openId:'<redacted>'},null,1));
(async()=>{
 const r=await post('https://ucontent.unipus.cn/course/api/v3/newExploration/submit',payload);
 console.log('submit status',r.s);
 console.log(r.b.slice(0,600));
 fs.writeFileSync(BASE+'test1_submit_resp.json',r.b);
 let ok=false; try{const j=JSON.parse(r.b); ok=(j.code===0||j.code===200||j.success===true)}catch(e){}
 fs.writeFileSync(stateF,JSON.stringify({submitted:ok,at:new Date().toISOString(),status:r.s},null,1));
 console.log('state submitted=',ok);
})();
