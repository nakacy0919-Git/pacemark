// A QR link is a high-entropy invitation, not a public six-digit lookup key.
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const validSessionId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
export function newSessionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}
export function sessionPath(id) {
  if (!validSessionId(id)) throw new Error('Invalid session link');
  return `sessionsV2/${id}`;
}
export const seatNumbers = n => Array.from({ length: n }, (_, i) => String(i + 1));
function rosterKey(id) { return `pacemark_roster_v2_${id}`; }
export function saveRoster(id, names) {
  // Only the teacher's tab keeps this roster; it is never sent to Firebase.
  try { sessionStorage.setItem(rosterKey(id), JSON.stringify(names)); } catch { /* Number-only fallback. */ }
}
export function loadRoster(id) {
  try { return JSON.parse(sessionStorage.getItem(rosterKey(id))) || {}; } catch { return {}; }
}
export function calculateProgress(session) {
  const { settings, seats = {} } = session;
  const { studentsCount, absentUsers = {}, questionsList } = settings;
  const active = seatNumbers(studentsCount).filter(id => !absentUsers[id]);
  const questions = Object.values(questionsList);
  const total = active.length * questions.length;
  let complete = 0;
  active.forEach(id => questions.forEach(q => { if (seats[id]?.progress?.[q.id] === true) complete++; }));
  return total > 0 ? Math.round(complete / total * 100) : 0;
}
export function makeSession(uid, { studentsCount, questionsList, timerMinutes, showProgressToAll }, timestamp) {
  if (!Number.isInteger(studentsCount) || studentsCount < 1 || studentsCount > 100 ||
      !Number.isInteger(timerMinutes) || timerMinutes < 1 || timerMinutes > 120 ||
      !questionsList.length || questionsList.length > 100 ||
      questionsList.some(q => !q.label.trim() || q.label.length > 200 || !/^[a-zA-Z0-9_-]{1,40}$/.test(q.id)) ||
      new Set(questionsList.map(q => q.id)).size !== questionsList.length) {
    throw new Error('Invalid class settings');
  }
  questionsList = questionsList.map((q, index) => ({ id: String(index + 1), label: q.label.trim() }));
  return {
    ownerUid: uid, createdAt: timestamp,
    settings: { studentsCount, questionsCount: questionsList.length, questionsList,
      questionIds: Object.fromEntries(questionsList.map(q => [q.id, true])),
      seatIds: Object.fromEntries(seatNumbers(studentsCount).map(id => [id, true])),
      timerMinutes, showProgressToAll, isEnded: false },
    summary: 0,
  };
}
