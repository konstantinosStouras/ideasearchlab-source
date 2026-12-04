'use strict';
const {createHash}=require('node:crypto');
const norm=x=>String(x??'').trim().toLowerCase(),hash=x=>createHash('sha256').update(x).digest('hex');
const decode=v=>'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'integerValue'in v?Number(v.integerValue):'doubleValue'in v?v.doubleValue:'timestampValue'in v?v.timestampValue:'nullValue'in v?null:'arrayValue'in v?(v.arrayValue.values||[]).map(decode):Object.fromEntries(Object.entries(v.mapValue?.fields||{}).map(([k,x])=>[k,decode(x)]));
exports.createResume=({admin,db,HttpsError,simulation,resolve,verifyToken,readPlatform,mintToken})=>async req=>{
 const data=req.data||{},token=data.platformToken,code=String(data.session||'').trim().toUpperCase();
 const fail=(message,code='permission-denied')=>{throw new HttpsError(code,message);};
 if(data.simulation!==simulation||typeof token!=='string'||!token||token.length>10000||code.length>64||code.includes('/'))fail('Invalid platform launch.','invalid-argument');
 let login;try{const app=verifyToken?null:(admin.apps.find(a=>a.name==='platform-proof')||admin.initializeApp({projectId:'simulation-platform-233cf'},'platform-proof'));login=await(verifyToken?verifyToken(token):admin.auth(app).verifyIdToken(token));}catch{fail('Sign into the Simulation Platform again.','unauthenticated');}
 async function read(path,optional=false){if(readPlatform)return readPlatform(token,path,optional);const r=await fetch('https://firestore.googleapis.com/v1/projects/simulation-platform-233cf/databases/(default)/documents/'+path,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});if(optional&&r.status===404)return null;if(!r.ok)fail('Your platform registration could not be verified. Sign into the platform again.');return decode({mapValue:{fields:(await r.json()).fields}});}
 const route=await read('simPlatformStudentSessions/'+login.uid,true),recordId=route?.recordId||login.uid;
 if(typeof recordId!=='string'||recordId.includes('/'))fail('Invalid platform registration.');
 const student=await read('simPlatformStudents/'+recordId),pair=[norm(student.email),norm(student.studentId)];if(!pair.every(Boolean))fail('Your platform registration is incomplete.');
 const approval=await read('simPlatformApprovals/'+hash(JSON.stringify(pair)));
 if(!approval||!approval.approved||norm(approval.email)!==pair[0]||norm(approval.studentId)!==pair[1])fail('Your platform registration needs instructor approval.');
 const target=await resolve(code,student);
 if(!target)fail('This class session could not be found.','not-found');
 const scope=target.id||'_none',binding=db.collection('platformResumeAccounts').doc(hash(JSON.stringify([simulation,recordId,scope])));
 function matches(p){const profile=p.platform?.profile||p.platform||{};const id=profile.studentId??p.studentId??p.participantId??p.demographics?.ucdStudentId??p.registration?.studentId;let email=profile.email??p.email;if(String(email||'').endsWith('@simplatform.stouras.com'))email='';return norm(id)===pair[1]&&(!norm(email)||norm(email)===pair[0]);}
 const old=await binding.get();let uid=old.exists?old.data().uid:null;
 if(!uid){const found=await target.candidates(student);const scoped=found.filter(d=>target.includes(d.data()));const valid=scoped.filter(d=>matches(d.data()));if(!valid.length&&scoped.some(d=>{const p=d.data(),pr=p.platform?.profile||p.platform||{};return norm(pr.studentId??p.studentId??p.participantId??p.demographics?.ucdStudentId??p.registration?.studentId)===pair[1];}))fail('Saved registration details differ from your platform profile. Ask your instructor to review them; no saved data has been changed.','failed-precondition');if(valid.length>1)fail('More than one saved attempt matches your registration. Ask your instructor to review them; no saved data has been changed.','failed-precondition');uid=valid[0]?.id||'platform-'+hash(JSON.stringify([simulation,recordId,scope]));}
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid))fail('Invalid saved participant.');
 if(!mintToken){try{const user=await admin.auth().getUser(uid);if(user.disabled||user.customClaims?.admin||user.customClaims?.role==='admin'||(user.email&&!user.email.endsWith('@simplatform.stouras.com')))fail('Use the simulation account that owns this saved record.');}catch(e){if(e.code!=='auth/user-not-found')throw e;}}
 const owner=db.collection('platformResumeOwners').doc(uid);
 await db.runTransaction(async tx=>{const [account,participant,prior]=await Promise.all([tx.get(binding),tx.get(target.participants.doc(uid)),tx.get(owner)]);if(account.exists&&account.data().uid!==uid)fail('The saved participant changed. Please retry.','aborted');if(prior.exists&&prior.data().recordId!==recordId)fail('This saved account belongs to a different registration.');if(participant.exists&&(!matches(participant.data())||!target.includes(participant.data())))fail('Saved progress belongs to another registration.');if(!participant.exists&&target.closed)fail('This session is closed to new participants.','failed-precondition');tx.set(binding,{uid,recordId,simulation,sessionId:scope},{merge:true});tx.set(owner,{recordId},{merge:true});});
 return{customToken:await(mintToken?mintToken(uid,student):admin.auth().createCustomToken(uid,simulation==='ideasearchlab'?{name:student.name||'Student'}:undefined)),uid,sessionId:scope,identity:pair};
};
