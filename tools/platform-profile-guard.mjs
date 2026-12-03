import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { webcrypto } from 'node:crypto'
import vm from 'node:vm'
import { platformProfile, platformProfileColumns, PLATFORM_PROFILE_FIELDS } from '../src/utils/platformProfile.js'

const profile = { name:'Synthetic Student', email:'profile@example.test', studentId:'PROFILE001', age:'25-34', gender:'Female', nationality:'Ireland', country:'Ireland', levelOfStudy:'Postgraduate', workExperience:0, occupation:'Student', industry:'Education', englishFluency:'Fluent', createdAt:'2026-12-03T10:00:00Z', updatedAt:'2026-12-03T11:00:00Z' }
let handoff={v:2,launchId:'test-launch',sim:'ideasearchlab',session:'TEST',profile,uid:'platform-uid',ts:Date.now()}
const snapshot=platformProfile(handoff)
for(const key of Object.keys(PLATFORM_PROFILE_FIELDS))assert.equal(snapshot[key],String(profile[key]),key)
assert.equal(snapshot.uid,'platform-uid')
assert.equal(snapshot.launchId,'test-launch')
assert.equal(snapshot.source,'simulation-platform')
assert.equal(platformProfileColumns(snapshot)['Platform Work Experience'],'0')
assert.equal(Object.keys(platformProfileColumns(snapshot)).length,14)
assert.equal(platformProfile(null),null)

const storage=new Map();let created=0,signedOut=0
const context={console,Date,JSON,Number,Array,Object,String,Uint8Array,URLSearchParams,crypto:webcrypto,
  window:{simpReadHandoff:()=>handoff},location:{search:''},isPreview:()=>false,COUNTRIES:['Ireland'],
  sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
  localStorage:{getItem:()=>null},browserSessionPersistence:{},setPersistence:async()=>{},
  signOut:async auth=>{signedOut++;auth.currentUser=null},
  createUserWithEmailAndPassword:async(auth,email)=>{created++;const user={uid:'synthetic-'+created,email,getIdToken:async()=>{}};auth.currentUser=user;return {user}},
  updateProfile:async(user,data)=>Object.assign(user,data)}
const source=(await readFile(new URL('../src/utils/simplatform.js',import.meta.url),'utf8'))
  .replace(/^import .*$/gm,'').replace(/^export /gm,'')
vm.createContext(context);vm.runInContext(source+'\nglobalThis.testAPI={prepareStudentAccount,registrationAnswers,platformHandoff};',context)
const api=context.testAPI
const auth={app:{name:'simp-student:profile-test'},currentUser:null}
const results=await Promise.all(Array.from({length:100},()=>api.prepareStudentAccount(auth)))
assert.equal(created,1,'concurrent mount attempts create one account')
assert.ok(results.every(user=>user.uid===results[0].uid))
assert.equal(auth.currentUser.displayName,profile.name)
assert.equal((await api.prepareStudentAccount(auth)).uid,results[0].uid,'same identity resumes same auth account')
assert.equal(signedOut,0,'named participant app never signs out instructor app')
const secondAuth={app:{name:'simp-student:second-profile'},currentUser:null}
handoff={...handoff,profile:{...profile,studentId:'PROFILE002',email:'second@example.test'}}
await api.prepareStudentAccount(secondAuth)
assert.notEqual(secondAuth.currentUser.uid,auth.currentUser.uid,'different registered students have distinct game UIDs')
assert.equal(auth.currentUser.uid,results[0].uid,'first student login remains intact')
const legacyAuth={app:{name:'[DEFAULT]'},currentUser:{uid:'previous-student'}}
await api.prepareStudentAccount(legacyAuth)
assert.notEqual(legacyAuth.currentUser.uid,'previous-student','unbound legacy login is not attributed to new profile')
assert.equal(signedOut,1)
const fields=[{id:'ucdStudentId',type:'text',required:true}]
assert.equal(api.registrationAnswers(fields,profile).ucdStudentId,profile.studentId)
assert.equal(Object.keys(snapshot).filter(key=>key in PLATFORM_PROFILE_FIELDS).length,14,'custom one-field registration still retains entire platform snapshot')
handoff=null
assert.equal(api.platformHandoff(),null,'authoritative reader rejection cannot fall back to another student')

for(let i=0;i<500;i++){
  const record=platformProfile({profile:{...profile,studentId:'S'+i,email:'s'+i+'@example.test'}})
  const row=platformProfileColumns(record)
  assert.equal(row['Platform Student ID'],'S'+i)
  assert.equal(row['Platform Email'],'s'+i+'@example.test')
}
console.log('PLATFORM PROFILE OK: all fields, short forms, 100 concurrent account requests, identity isolation, 500 export profiles')
