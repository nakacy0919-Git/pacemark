import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { db, ensureIdentity } from '../lib/firebase';
import { validSessionId, sessionPath } from '../lib/session';
import { ref, onValue, update } from 'firebase/database';
import { Check, Flame, AlertCircle, Award } from 'lucide-react'; // アイコン追加
import CountdownTimer from '../components/CountdownTimer';

export default function StudentView() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session');
  
  const [settings, setSettings] = useState(null);
  const [uid, setUid] = useState(null);
  const [myId, setMyId] = useState('');
  const [mySeat, setMySeat] = useState({});
  const [classProgressPercent, setClassProgressPercent] = useState(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);
  const [isTimeUp, setIsTimeUp] = useState(false);

  useEffect(() => {
    if (!validSessionId(sessionId)) return;
    let disposed = false;
    const unsubs = [];
    setSettings(null);
    setUid(null);
    setMyId('');
    setError('');
    const fail = () => { if (!disposed) setError('授業が見つからないか、参加期限が切れました。先生のQRコードを確認してください。'); };
    ensureIdentity().then(userId => {
      if (disposed) return;
      setUid(userId);
      const path = sessionPath(sessionId);
      unsubs.push(onValue(ref(db, path + '/settings'), snap => setSettings(snap.val()), fail));
      unsubs.push(onValue(ref(db, path + '/members/' + userId), snap => {
        setMyId(snap.val() || '');
        setMySeat({});
      }, fail));
    }).catch(fail);
    return () => { disposed = true; unsubs.forEach(unsub => unsub()); };
  }, [sessionId]);

  useEffect(() => {
    if (!validSessionId(sessionId) || !myId || !uid) return;
    return onValue(ref(db, sessionPath(sessionId) + '/seats/' + myId),
      snap => setMySeat(snap.val() || {}), () => setMySeat({}));
  }, [sessionId, myId, uid]);

  useEffect(() => {
    setIsTimeUp(false);
    if (!settings?.startTime) return;
    const endTime = settings.startTime + settings.timerMinutes * 60 * 1000;
    const checkTime = () => setIsTimeUp(Date.now() >= endTime);
    checkTime();
    const interval = setInterval(checkTime, 1000);
    return () => clearInterval(interval);
  }, [settings?.startTime, settings?.timerMinutes]);

  const isLessonEnded = settings?.isEnded || isTimeUp;
  useEffect(() => {
    setClassProgressPercent(null);
    if (!validSessionId(sessionId) || !uid || !(settings?.showProgressToAll || isLessonEnded)) return;
    return onValue(ref(db, sessionPath(sessionId) + '/summary'), snap =>
      setClassProgressPercent(snap.exists() ? snap.val() : null), () => setClassProgressPercent(null));
  }, [sessionId, uid, settings?.showProgressToAll, isLessonEnded]);

  const myProgress = mySeat.progress || {};
  const isMySos = mySeat.sos === true;
  const handleToggleQuestion = async qId => {
    if (!myId || mySeat.uid !== uid || isLessonEnded || settings?.absentUsers?.[myId]) return;
    try { await update(ref(db, sessionPath(sessionId) + '/seats/' + myId + '/progress'), { [qId]: !myProgress[qId] }); }
    catch { alert('進捗を更新できませんでした。接続と授業の状態を確認してください。'); }
  };
  const handleToggleSos = async () => {
    if (!myId || mySeat.uid !== uid || isLessonEnded || settings?.absentUsers?.[myId]) return;
    try { await update(ref(db, sessionPath(sessionId) + '/seats/' + myId), { sos: !isMySos }); }
    catch { alert('更新できませんでした。'); }
  };
  const handleSelectName = async numStr => {
    if (!uid || joining || myId || isLessonEnded || settings?.absentUsers?.[numStr]) return;
    setJoining(true);
    try {
      await update(ref(db, sessionPath(sessionId)), {
        [`members/${uid}`]: numStr, [`seats/${numStr}`]: { uid, sos: false }
      });
    } catch { alert('すでに使用されている番号、または参加できない番号です。先生に確認してください。'); }
    finally { setJoining(false); }
  };
  const handleChangeName = async () => {
    if (!myId || !uid || joining || isLessonEnded) return;
    if (!window.confirm('現在の番号での進捗をリセットしますか？')) return;
    setJoining(true);
    try {
      await update(ref(db, sessionPath(sessionId)), { [`members/${uid}`]: null, [`seats/${myId}`]: null });
    } catch { alert('番号を変更できませんでした。'); }
    finally { setJoining(false); }
  };

  if (!validSessionId(sessionId)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-6">
        <p className="text-slate-500 font-bold">この参加リンクは無効です。先生から新しいQRコードを受け取ってください。</p>
        <Link to="/" className="px-6 py-3 bg-blue-500 text-white font-bold rounded-2xl shadow-[0_4px_0_rgb(59,130,246,0.5)] hover:bg-blue-400 active:translate-y-1 active:shadow-none transition-all">トップ画面に戻る</Link>
      </div>
    );
  }
  
  if (error) return <div className="p-8 text-center text-slate-500 font-bold">{error}</div>;
  if (!settings || !uid) return <div className="p-8 text-center text-slate-500 font-bold">授業データを読み込み中...</div>;

  const absentUsers = settings.absentUsers || {};
  const finalQuestionsList = Object.values(settings.questionsList || {});
  if (!myId && isLessonEnded) return <div className="p-8 text-center text-slate-500 font-bold">授業は終了しました。</div>;
  if (!myId) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-slate-100 max-w-2xl w-full text-center">
          <h1 className="text-2xl font-extrabold text-slate-800 mb-6">自分の出席番号を選んでね</h1>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto p-2">
            {Array.from({ length: settings.studentsCount }, (_, i) => i + 1).map(num => {
              if (absentUsers[num]) return null;
              const studentName = `生徒 ${num}`;
              return (
                <button key={num} disabled={joining} onClick={() => handleSelectName(num.toString())} className="py-3 px-2 rounded-xl bg-slate-50 text-slate-600 border border-slate-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 active:scale-95 transition-all flex flex-col items-center justify-center gap-1">
                  <span className="text-xs font-bold text-slate-400">{num}番</span>
                  <span className="font-extrabold truncate w-full">{studentName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const myName = `生徒 ${myId}`;
  if (absentUsers[myId]) return <div className="p-8 text-center text-slate-500 font-bold">先生がこの番号を欠席に設定しています。</div>;
  if (mySeat.uid !== uid && !isLessonEnded) return <div className="p-8 text-center text-slate-500 font-bold">参加データを読み込み中...</div>;

  // ★ 授業終了時、操作をロックしてアナウンス画面を表示
  if (isLessonEnded) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <div className="bg-white p-10 rounded-3xl shadow-xl border border-slate-100 text-center max-w-md w-full animate-fade-in">
          <div className="w-24 h-24 bg-blue-100 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
            <Award size={48} strokeWidth={2.5} />
          </div>
          <h1 className="text-4xl font-extrabold text-slate-800 mb-4 tracking-tight">終了！</h1>
          <p className="text-slate-500 font-bold mb-8">お疲れ様でした。<br/>顔を上げて先生の指示を聞きましょう。</p>
          
          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
            <p className="text-sm text-slate-400 font-bold mb-2">クラス全体のミッション達成率</p>
            <div className="text-5xl font-extrabold text-blue-500">
              {classProgressPercent === null ? "集計中" : <>{classProgressPercent}<span className="text-3xl">%</span></>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 以下、通常の授業中画面
  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8 font-sans flex flex-col items-center">
      <div className="max-w-3xl w-full">
        {settings.showProgressToAll && (
          <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm mb-6">
            <div className="flex justify-between items-end mb-2">
              <div className="flex items-center gap-2 text-blue-600 font-bold text-sm">
                <Flame size={16} className={classProgressPercent === 100 ? "text-orange-500 animate-bounce" : ""} />
                <span>クラス全体のミッション</span>
              </div>
              <span className="text-lg font-extrabold text-slate-700">{classProgressPercent === null ? "集計中" : `${classProgressPercent}%`}</span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-blue-400 to-blue-500 transition-all duration-500 ease-out" style={{ width: `${classProgressPercent ?? 0}%` }}></div>
            </div>
          </div>
        )}

        <div className="bg-white p-5 md:p-6 rounded-3xl shadow-sm border border-slate-100 mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <div>
              <h1 className="text-xl font-extrabold text-slate-800">{myName}</h1>
              <button onClick={handleChangeName} className="mt-2 text-sm text-slate-400 hover:text-slate-600 font-bold underline whitespace-nowrap">番号を変更する</button>
            </div>
            <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end">
              <button onClick={handleToggleSos} className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm ${isMySos ? 'bg-red-500 text-white animate-pulse shadow-[0_4px_0_rgb(220,38,38,0.5)] active:translate-y-1 active:shadow-none' : 'bg-yellow-50 text-yellow-700 border border-yellow-200 hover:bg-yellow-100 active:scale-95'}`}>
                <AlertCircle size={18} /> {isMySos ? '先生を呼んでいます...' : '先生、教えて！'}
              </button>
              {settings.startTime ? <CountdownTimer startTime={settings.startTime} timerMinutes={settings.timerMinutes} /> : <div className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-500 font-bold font-mono">待機中...</div>}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 border-t border-slate-100 pt-6">
            {finalQuestionsList.map(q => {
              const isCompleted = myProgress[q.id] || false;
              return (
                <button
                  key={q.id} onClick={() => handleToggleQuestion(q.id)}
                  className={`relative p-4 rounded-2xl font-extrabold text-sm md:text-base transition-all active:scale-95 break-words ${isCompleted ? 'bg-blue-500 text-white shadow-[0_4px_0_rgb(59,130,246,0.5)] active:translate-y-1 active:shadow-none' : 'bg-white text-slate-600 border-2 border-slate-200 shadow-[0_4px_0_rgb(226,232,240,1)] hover:border-blue-200 hover:text-blue-500 active:translate-y-1 active:shadow-none'}`}
                >
                  {isCompleted && <span className="absolute top-2 right-2 bg-white text-blue-500 rounded-full p-0.5"><Check size={14} strokeWidth={4} /></span>}
                  {q.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}