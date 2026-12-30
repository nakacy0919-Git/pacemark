import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, goOffline, ref, get, set, update, serverTimestamp, onValue } from 'firebase/database';
import { makeSession, newSessionId, sessionPath, calculateProgress } from '../src/lib/session.js';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const dbHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:\d+$/.test(authHost ?? '') || !/^127\.0\.0\.1:\d+$/.test(dbHost ?? '')) throw new Error('Local auth and database emulators required.');
const apps = [];
const databases = [];
async function client(name) {
  const app = initializeApp({ apiKey: 'demo-pacemark-key', projectId: 'demo-pacemark',
    authDomain:'demo-pacemark.firebaseapp.com', databaseURL:'https://demo-pacemark-default-rtdb.firebaseio.com' },name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth,'http://'+authHost,{disableWarnings:true});
  const {user} = await signInAnonymously(auth);
  const db = getDatabase(app);
  const [host, port] = dbHost.split(':');
  connectDatabaseEmulator(db,host,Number(port));
  databases.push(db);
  return {uid:user.uid,db};
}
try {
  const [teacher,student,peer] = await Promise.all([client('teacher'),client('student'),client('peer')]);
  assert.equal(new Set([teacher.uid,student.uid,peer.uid]).size,3);
  const id = newSessionId();
  const path = sessionPath(id);
  await set(ref(teacher.db,path),makeSession(teacher.uid,{
    studentsCount:2,questionsList:[{id:'q1',label:'問題1'},{id:'q2',label:'問題2'}],
    timerMinutes:1,showProgressToAll:true
  },serverTimestamp()));
  // This URL is synthetic and handled entirely inside the emulators.
  const qr = new URL('/student?session='+id,'http://localhost:5173');
  const joinPath = sessionPath(qr.searchParams.get('session'));
  assert.equal((await get(ref(student.db,joinPath+'/settings'))).val().studentsCount,2);
  await update(ref(student.db,joinPath),{['members/'+student.uid]:'1','seats/1':{uid:student.uid,sos:false}});
  await update(ref(peer.db,joinPath),{['members/'+peer.uid]:'2','seats/2':{uid:peer.uid,sos:false}});
  await set(ref(teacher.db,path+'/settings/startTime'),serverTimestamp());
  let unsubscribe;
  const observedProgress = new Promise((resolve,reject) => {
    const timeout=setTimeout(()=>{unsubscribe?.();reject(new Error('Teacher did not receive live update'));},5000);
    unsubscribe=onValue(ref(teacher.db,path),snapshot=>{
      const session=snapshot.val();
      if (session?.seats?.[1]?.sos && session.seats[1].progress?.[1]) {
        clearTimeout(timeout); unsubscribe?.(); resolve(session);
      }
    },error=>{clearTimeout(timeout);reject(error);});
  });
  await set(ref(student.db,joinPath+'/seats/1/progress/1'),true);
  await set(ref(student.db,joinPath+'/seats/1/sos'),true);
  const session=await observedProgress;
  assert.equal(calculateProgress(session),25);
  await set(ref(teacher.db,path+'/summary'),calculateProgress(session));
  assert.equal((await get(ref(peer.db,path+'/summary'))).val(),25);
  await assert.rejects(get(ref(peer.db,path+'/seats/1')));
  await assert.rejects(set(ref(peer.db,path+'/settings/isEnded'),true));
  await set(ref(teacher.db,path+'/settings/isEnded'),true);
  await assert.rejects(set(ref(student.db,path+'/seats/1/progress/2'),true));
  console.log('PASS: actual anonymous sign-in, QR URL, two student devices, real-time teacher updates, SOS, summary, timer/end, denied cross-seat access in the local demo.');
} finally {
  databases.forEach(goOffline);
  await Promise.all(apps.map(deleteApp));
}

// The Firebase Node SDK may keep background auth/socket timers alive.
process.exit(0);
