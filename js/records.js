import { createId } from "./data.js";

export const DAY_TYPES = { day_shift: "日勤", night_shift: "夜勤", post_night_shift: "夜勤明け", day_off: "休日", other: "その他" };
export const WEIGHT_MODES = { unknown: "不明／未設定", per_hand: "片手あたり", total: "器具全体の合計", added: "自重への追加重量", none: "重量なし" };
export const REP_MODES = { unknown: "不明／未設定", total: "合計回数", per_side: "片側あたり" };
export const STATUS_LABELS = { planned: "未開始", in_progress: "実施中", completed: "完了", partial: "途中終了", skipped: "実施せず", unknown: "状態不明" };
export function optionalNumber(value, min, max) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}
export function exactTime(value) {
  return typeof value === "string" && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)) ? value : null;
}
export function sessionInfo(workout) {
  const startedAt = exactTime(workout.startedAt), completedAt = exactTime(workout.completedAt);
  return { sessionId: workout.id, startedAt, completedAt,
    sessionStatus: Object.hasOwn(STATUS_LABELS, workout.sessionStatus) ? workout.sessionStatus : "unknown",
    conditionScore: optionalNumber(workout.conditionScore, 1, 5),
    dayType: Object.hasOwn(DAY_TYPES, workout.dayType) ? workout.dayType : null,
    sessionRpe: optionalNumber(workout.sessionRpe, 1, 10), updatedAt: exactTime(workout.updatedAt),
    sessionDurationSeconds: startedAt && completedAt && Date.parse(completedAt) >= Date.parse(startedAt)
      ? (Date.parse(completedAt) - Date.parse(startedAt)) / 1000 : null };
}
export function beginSession(plan, now = new Date()) {
  const stamp = now.toISOString();
  return { ...plan, id: plan.id, startedAt: stamp, completedAt: null, updatedAt: stamp,
    date: `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`,
    sessionStatus: "in_progress", conditionScore: null, dayType: null, sessionRpe: null, currentExerciseIndex: 0,
    items: plan.items.map(item => ({ ...item, rir: null, memo: "", conditions: "", weightMode: "unknown", repMode: "unknown",
      sets: Array.from({ length: item.plannedSets }, () => ({ id: createId("set"), updatedAt: stamp,
        weight: Number(item.suggestedWeight) || 0, reps: item.type === "reps" ? item.targetReps : null,
        durationSeconds: item.type === "time" ? item.targetSeconds : null, completed: false })) })) };
}
export function endSession(workout, now = new Date()) {
  const complete = workout.items.length > 0 && workout.items.every(item =>
    Number.isInteger(item.plannedSets) && item.plannedSets > 0
    && item.sets.filter(set => set.completed).length === item.plannedSets);
  return { ...workout, completedAt: now.toISOString(), updatedAt: now.toISOString(), sessionStatus: complete ? "completed" : "partial" };
}
