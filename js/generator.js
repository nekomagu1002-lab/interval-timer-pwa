import { INTENSITIES, MUSCLE_GROUPS, createId } from "./data.js";
import { actualWorkouts } from "./records.js";

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function hashNumber(value) {
  let hash = 2166136261;
  const text = String(value);

  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return (hash >>> 0) / 4294967295;
}

function enabledEquipmentIds(equipment) {
  return new Set(equipment.filter((item) => item.enabled).map((item) => item.id));
}

export function isExerciseAvailable(exercise, equipment) {
  const available = enabledEquipmentIds(equipment);
  return exercise.enabled !== false
    && exercise.apartmentSafe === true
    && exercise.equipment.every((id) => available.has(id));
}

export function getExerciseHistory(exerciseId, workouts, limit = 5) {
  const matches = [];

  for (const workout of actualWorkouts(workouts)) {
    if (["planned", "in_progress", "skipped"].includes(workout.sessionStatus)) continue;
    const item = workout.items?.find((entry) => entry.exerciseId === exerciseId);
    if (item && (item.sets || []).some(set => set.completed)) {
      matches.push({
        workoutId: workout.id,
        completedAt: workout.completedAt,
        intensity: workout.intensity,
        item,
      });
    }
    if (matches.length >= limit) {
      break;
    }
  }

  return matches;
}

export function formatSetSummary(item) {
  const completedSets = (item.sets || []).filter((set) => set.completed);
  if (completedSets.length === 0) {
    return "記録なし";
  }

  if (item.type === "time") {
    return completedSets.map((set) => set.durationSeconds == null ? "秒数不明" : `${set.durationSeconds}秒`).join(" / ");
  }

  const weights = completedSets.map((set) => Number(set.weight) || 0);
  const sameWeight = weights.every((weight) => weight === weights[0]);
  const reps = completedSets.map((set) => set.reps || 0).join(" / ");

  if (sameWeight && weights[0] > 0) {
    return `${formatWeight(weights[0])}kg × ${reps}`;
  }
  if (sameWeight) {
    return `${item.weightMode === "none" ? "外部重量なし" : "0kg（定義は記録参照）"} × ${reps}`;
  }

  return completedSets
    .map((set) => `${formatWeight(set.weight ?? 0)}kg×${set.reps || 0}`)
    .join(" / ");
}

function formatWeight(value) {
  return Number.isInteger(Number(value)) ? String(Number(value)) : Number(value).toFixed(1);
}

function recentExercisePenalty(exercise, workouts) {
  let penalty = 0;

  workouts.slice(0, 4).forEach((workout, workoutIndex) => {
    if (workout.items?.some((item) => item.exerciseId === exercise.id)) {
      const freshness = [5, 3, 1.5, 0.5][workoutIndex];
      penalty += exercise.foundation ? freshness * 0.55 : freshness;
    }
  });

  return penalty;
}

function recentGroupLoad(groupId, workouts) {
  return workouts.slice(0, 4).reduce((load, workout, index) => {
    const groupHits = new Set((workout.items || []).map((item) => item.muscleGroup));
    return load + (groupHits.has(groupId) ? [8, 4, 2, 1][index] : 0);
  }, 0);
}

function exerciseCategory(exercise) {
  if (exercise.equipment?.includes("tube")) {
    return "tube";
  }
  if (exercise.equipmentType?.startsWith("dumbbell") || exercise.equipment?.some((id) => id.includes("dumbbell"))) {
    return "dumbbell";
  }
  if (exercise.equipment?.includes("bodyweight")) {
    return "bodyweight";
  }
  return exercise.equipmentType || exercise.equipment?.[0] || "other";
}

function chooseGroups(candidates, count, workouts, nonce, intensity) {
  const availableGroups = Object.keys(MUSCLE_GROUPS).filter((groupId) => (
    candidates.some((exercise) => exercise.muscleGroup === groupId)
  ));

  const ranked = availableGroups
    .map((groupId) => ({
      groupId,
      score: recentGroupLoad(groupId, workouts) + hashNumber(`${nonce}-${groupId}`) * 1.25,
    }))
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.groupId);
  if (intensity === "light") {
    return ranked.slice(0, count);
  }
  const primary = ["legs", "chest", "back", "core"].filter((id) => availableGroups.includes(id));
  return [...primary, ...ranked.filter((id) => !primary.includes(id))].slice(0, count);
}

function latestCompletedItem(exerciseId, workouts) {
  return getExerciseHistory(exerciseId, workouts, 1)[0]?.item || null;
}

function createPlanItem(exercise, intensity, workouts) {
  const config = INTENSITIES[intensity];
  const previous = latestCompletedItem(exercise.id, workouts);
  const previousSets = (previous?.sets || []).filter((set) => set.completed);
  const lastWeight = previousSets.find((set) => Number(set.weight) > 0)?.weight || 0;
  const sets = Math.min(4, Math.max(2, exercise.defaultSets + config.setAdjustment));
  const lastReps = previousSets.map((set) => Number(set.reps) || 0).filter(Boolean);
  const previousAverage = lastReps.length
    ? Math.round(lastReps.reduce((total, value) => total + value, 0) / lastReps.length)
    : null;
  const targetReps = exercise.type === "reps"
    ? Math.max(1, previousAverage ? Math.min(exercise.defaultReps + 2, previousAverage) : exercise.defaultReps)
    : null;

  return {
    id: createId("plan-item"),
    exerciseId: exercise.id,
    name: exercise.name,
    muscleGroup: exercise.muscleGroup,
    equipment: [...exercise.equipment],
    type: exercise.type,
    targetReps,
    targetSeconds: exercise.type === "time" ? exercise.defaultSeconds : null,
    plannedSets: sets,
    restSeconds: exercise.restSeconds,
    suggestedWeight: Number(lastWeight) || 0,
    previousWeight: Number(lastWeight) || 0,
    commonWeights: [...(exercise.commonWeights || [])],
    highLoadWeights: [...(exercise.highLoadWeights || [])],
    weightRange: exercise.weightRange ? { ...exercise.weightRange } : null,
    equipmentType: exercise.equipmentType || null,
    previousSummary: previous ? formatSetSummary(previous) : null,
    progressionHint: previous
      ? "前回を基準に、余裕があれば1回だけ上乗せ"
      : "まずはフォームを崩さず基準回数を目安に",
  };
}

function chooseExerciseForGroup(groupId, candidates, workouts, nonce, intensity, excludedIds = []) {
  const excluded = new Set(excludedIds);
  const categoryUses = candidates
    .filter((exercise) => excluded.has(exercise.id))
    .reduce((counts, exercise) => {
      const category = exerciseCategory(exercise);
      counts.set(category, (counts.get(category) || 0) + 1);
      return counts;
    }, new Map());
  const diversityPenalty = intensity === "normal" ? 2.5 : intensity === "hard" ? 1.3 : 0.35;
  return candidates
    .filter((exercise) => exercise.muscleGroup === groupId && !excluded.has(exercise.id))
    .map((exercise) => ({
      exercise,
      score:
        (exercise.foundation ? 4 : 0)
        + (Number(exercise.priorityByIntensity?.[intensity]) || 0)
        - recentExercisePenalty(exercise, workouts)
        - (categoryUses.get(exerciseCategory(exercise)) || 0) * diversityPenalty
        + hashNumber(`${nonce}-${exercise.id}`) * 2.5,
    }))
    .sort((a, b) => b.score - a.score)[0]?.exercise || null;
}

export function estimatePlanMinutes(items) {
  const seconds = items.reduce((total, item) => {
    const activePerSet = item.type === "time" ? item.targetSeconds : item.targetReps * 3.5;
    const restTotal = Math.max(0, item.plannedSets - 1) * item.restSeconds;
    // Include a small setup/changeover allowance so the estimate reflects real use.
    return total + activePerSet * item.plannedSets + restTotal + 80;
  }, 0);

  return Math.max(1, Math.round(seconds / 60));
}

// Keep most of a menu stable and rotate a small number of same-group slots.
function varySelectedExercises(selected, candidates, workouts, nonce, intensity, reference) {
  if (intensity === "light") return;
  const referenceIds = new Set((reference?.items || []).map((item) => item.exerciseId));
  const targetChanges = intensity === "hard" ? 1 + Math.floor(hashNumber(`${nonce}-variation-count`) * 2) : 1;
  const changedCount = () => selected.filter((item) => !referenceIds.has(item.id)).length;
  const slots = selected.map((item, index) => ({
    index,
    // Supplementary slots rotate first; primary movement coverage stays intact.
    score: (["arms", "shoulders"].includes(item.muscleGroup) ? 0 : 1)
      + hashNumber(`${nonce}-variation-${item.id}`),
  })).sort((a, b) => a.score - b.score);
  let changes = 0;
  for (const { index } of slots) {
    if (referenceIds.size ? changedCount() >= targetChanges : changes >= targetChanges) break;
    const current = selected[index];
    const excluded = [...selected.map((item) => item.id), ...referenceIds];
    const replacement = chooseExerciseForGroup(current.muscleGroup, candidates, workouts,
      `${nonce}-variation`, intensity, excluded);
    if (replacement) {
      selected[index] = replacement;
      changes += 1;
    }
  }
}

export function generatePlan({ intensity, equipment, exercises, workouts, nonce = Date.now(), previousPlan = null }) {
  workouts = actualWorkouts(workouts);
  const config = INTENSITIES[intensity] || INTENSITIES.normal;
  const candidates = exercises.filter((exercise) => (
    isExerciseAvailable(exercise, equipment) && exercise.intensities.includes(config.id)
  ));

  if (candidates.length === 0) {
    return null;
  }

  const groups = chooseGroups(candidates, config.exerciseCount, workouts, nonce, config.id);
  const selected = [];
  const reference = previousPlan?.intensity === config.id ? previousPlan
    : config.id === "hard" ? workouts.find((workout) => workout.intensity === "hard") : null;

  groups.forEach((groupId) => {
    const previousItem = reference?.items.find((item) => item.muscleGroup === groupId);
    const retained = config.id !== "light" && candidates.find((item) => (
      item.id === previousItem?.exerciseId && item.muscleGroup === groupId
    ));
    const exercise = retained || chooseExerciseForGroup(
      groupId,
      candidates,
      workouts,
      nonce,
      config.id,
      selected.map((item) => item.id),
    );
    if (exercise) {
      selected.push(exercise);
    }
  });

  if (selected.length < config.exerciseCount) {
    candidates
      .filter((exercise) => !selected.some((item) => item.id === exercise.id))
      .sort((a, b) => (
        ((b.foundation ? 1 : 0) + (Number(b.priorityByIntensity?.[config.id]) || 0))
        - ((a.foundation ? 1 : 0) + (Number(a.priorityByIntensity?.[config.id]) || 0))
        || hashNumber(`${nonce}-${a.id}`) - hashNumber(`${nonce}-${b.id}`)
      ))
      .slice(0, config.exerciseCount - selected.length)
      .forEach((exercise) => selected.push(exercise));
  }

  if (config.id === "hard" || reference) {
    varySelectedExercises(selected, candidates, workouts, nonce, config.id, reference);
  }
  const items = selected.map((exercise) => createPlanItem(exercise, config.id, workouts));

  return {
    id: createId("plan"),
    date: localDateKey(),
    generatedAt: new Date().toISOString(),
    intensity: config.id,
    nonce,
    estimatedMinutes: estimatePlanMinutes(items),
    items,
  };
}

export function replacePlanItem({ plan, itemIndex, equipment, exercises, workouts }) {
  workouts = actualWorkouts(workouts);
  const current = plan.items[itemIndex];
  if (!current) {
    return null;
  }

  const candidates = exercises.filter((exercise) => (
    isExerciseAvailable(exercise, equipment)
    && exercise.intensities.includes(plan.intensity)
    && exercise.muscleGroup === current.muscleGroup
  ));
  const usedIds = plan.items.map((item) => item.exerciseId);
  const replacement = chooseExerciseForGroup(
    current.muscleGroup,
    candidates,
    workouts,
    `${Date.now()}-${itemIndex}`,
    plan.intensity,
    usedIds,
  );

  if (!replacement) {
    return null;
  }

  // Plan data is JSON-safe. Keep the clone compatible with older Safari versions.
  const nextPlan = JSON.parse(JSON.stringify(plan));
  nextPlan.items[itemIndex] = createPlanItem(replacement, plan.intensity, workouts);
  nextPlan.generatedAt = new Date().toISOString();
  nextPlan.estimatedMinutes = estimatePlanMinutes(nextPlan.items);
  return nextPlan;
}
