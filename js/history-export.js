import { INTENSITIES, MUSCLE_GROUPS } from "./data.js";
import { sessionInfo, optionalNumber, exactTime } from "./records.js";

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && localDay(date) === value;
}

export function historyRange(options, now = new Date()) {
  if (options.period === "all") return { start: "", end: "", error: "" };
  if (["30", "90"].includes(options.period)) {
    const start = new Date(now);
    start.setDate(start.getDate() - Number(options.period) + 1);
    return { start: localDay(start), end: localDay(now), error: "" };
  }
  if (!validDay(options.start) || !validDay(options.end)) {
    return { error: "開始日と終了日を入力してください。" };
  }
  if (options.start > options.end) return { error: "終了日は開始日以降にしてください。" };
  return { start: options.start, end: options.end, error: "" };
}

function workoutDay(workout) {
  if (validDay(workout.date)) return workout.date;
  if (!workout.startedAt && !workout.completedAt) return "";
  const date = new Date(workout.startedAt || workout.completedAt);
  return Number.isNaN(date.getTime()) ? "" : localDay(date);
}

// A row represents an actually completed set, never a planned or unfinished set.
function equipmentInfo(item) {
  // Never reinterpret old records using today's master names or resistance.
  const snapshot = item.equipmentSnapshot ?? null;
  return { equipment: snapshot ? snapshot.map(e => e.name) : [...(item.equipment || [])],
    equipmentSnapshot: snapshot ? structuredClone(snapshot) : null,
    equipmentCount: optionalNumber(item.equipmentCount, 0, 99),
    tubeId: item.tubeId ?? null, tubeName: item.tubeName ?? null, tubeResistance: item.tubeResistance ?? null };
}

export function selectHistory(workouts, equipment, options, now = new Date()) {
  const range = historyRange(options, now);
  const result = { range, rows: [], sessions: [], workoutCount: 0, exerciseCount: 0, uniqueExerciseCount: 0 };
  if (range.error) return result;
  const exerciseIds = new Set();
  const ordered = workouts.map((workout) => ({ workout, date: workoutDay(workout) }))
    .filter(({ date }) => date
      && (!range.start || date >= range.start) && (!range.end || date <= range.end))
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const { workout, date } of ordered) {
    const session = { ...sessionInfo(workout), date, intensity: workout.intensity,
      items: (workout.items || []).map((item, index) => ({
        itemId: item.id || `${workout.id}:item:${index}`, exerciseId: item.exerciseId,
        exerciseName: item.name, plannedSets: item.plannedSets ?? null,
        completedSets: (item.sets || []).filter(set => set.completed).length,
        rir: optionalNumber(item.rir, 0, 10), memo: item.memo ?? null, conditions: item.conditions ?? null,
        weightMode: item.weightMode ?? "unknown", repMode: item.repMode ?? "unknown",
        ...equipmentInfo(item),
      })) };
    result.sessions.push(session);
    if (!workout.completedAt || ["planned", "in_progress", "skipped"].includes(workout.sessionStatus)) continue;
    let recorded = false;
    for (const [itemIndex, item] of (workout.items || []).entries()) {
      const completed = (item.sets || []).filter((set) => set.completed);
      if (!completed.length) continue;
      recorded = true;
      result.exerciseCount += 1;
      if (item.exerciseId) exerciseIds.add(item.exerciseId);
      (item.sets || []).forEach((set, index) => {
        if (!set.completed) return;
        result.rows.push({
          ...sessionInfo(workout),
          itemId: item.id || `${workout.id}:item:${itemIndex}`,
          setId: set.id || `${workout.id}:item:${itemIndex}:set:${index}`,
          setUpdatedAt: exactTime(set.updatedAt), plannedSets: item.plannedSets ?? null,
          weightMode: set.weightMode ?? item.weightMode ?? "unknown", repMode: set.repMode ?? item.repMode ?? "unknown",
          rir: optionalNumber(item.rir, 0, 10), memo: item.memo ?? null, conditions: item.conditions ?? null,
          workoutId: workout.id, date, intensity: INTENSITIES[workout.intensity]?.label || workout.intensity || "",
          exerciseId: item.exerciseId || "", exerciseNumber: itemIndex + 1, exerciseName: item.name || "",
          muscleGroup: MUSCLE_GROUPS[item.muscleGroup]?.label || item.muscleGroup || "",
          ...equipmentInfo(item),
          type: item.type === "time" ? "時間" : "回数", setNumber: index + 1,
          weightKg: set.weightKg ?? set.weight ?? null, reps: item.type === "time" ? null : (set.reps ?? null),
          durationSeconds: item.type === "time" ? (set.durationSeconds ?? null) : null,
          restSeconds: item.restSeconds ?? null, completedSets: completed.length,
        });
      });
    }
    if (recorded) result.workoutCount += 1;
  }
  result.uniqueExerciseCount = exerciseIds.size;
  return result;
}

const columns = [
  ["開始日時", "startedAt"], ["終了日時", "completedAt"], ["セッション状態", "sessionStatus"],
  ["セッション経過秒数", "sessionDurationSeconds"], ["体調(1-5)", "conditionScore"], ["勤務区分", "dayType"],
  ["全体のきつさ(1-10)", "sessionRpe"], ["予定セット数", "plannedSets"], ["最終セット余力(RIR)", "rir"],
  ["重量定義", "weightMode"], ["回数定義", "repMode"], ["メモ", "memo"], ["実施条件", "conditions"],
  ["使用器具個数", "equipmentCount"], ["チューブID", "tubeId"], ["チューブ名称", "tubeName"], ["チューブ強度（kg換算なし）", "tubeResistance"],
  ["セットID", "setId"], ["更新日時", "updatedAt"],
  ["実施日", "date"], ["強度", "intensity"], ["種目名", "exerciseName"], ["対象部位", "muscleGroup"],
  ["使用器具", "equipment"], ["記録方式", "type"], ["セット番号", "setNumber"], ["重量(kg)", "weightKg"],
  ["回数", "reps"], ["実施秒数", "durationSeconds"], ["設定休憩時間(秒)", "restSeconds"],
  ["実施セット数", "completedSets"], ["トレーニングID", "workoutId"], ["種目番号", "exerciseNumber"],
];

function csvCell(value) {
  let text = Array.isArray(value) ? value.join(" / ") : String(value ?? "");
  // Prevent user-entered names from being interpreted as spreadsheet formulas.
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function historyFile(selection, format, now = new Date()) {
  const { range, rows } = selection;
  if (range.error || !(format === "json" ? selection.sessions.length : rows.length)) throw new Error(range.error || "対象の筋トレ記録がありません。");
  const suffix = range.start ? `${range.start}_to_${range.end}` : localDay(now);
  if (format === "csv") return {
    name: `workout-history_${suffix}.csv`, type: "text/csv;charset=utf-8",
    content: "\uFEFF" + [columns.map(([label]) => csvCell(label)).join(","),
      ...rows.map((row) => columns.map(([, key]) => csvCell(row[key])).join(","))].join("\r\n") + "\r\n",
  };
  return {
    name: `workout-history_${suffix}.json`, type: "application/json;charset=utf-8",
    content: JSON.stringify({ app: "my-training-workout-history", schemaVersion: 2,
      exportedAt: now.toISOString(), period: { start: range.start || null, end: range.end || null },
      workoutCount: selection.workoutCount, exerciseCount: selection.exerciseCount, setCount: rows.length,
      sessionCount: selection.sessions.length, uniqueExerciseCount: selection.uniqueExerciseCount,
      sessions: selection.sessions, records: rows }, null, 2),
  };
}
