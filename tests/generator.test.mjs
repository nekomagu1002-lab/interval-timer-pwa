import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_EQUIPMENT, DEFAULT_EXERCISES } from "../js/data.js";
import { generatePlan, replacePlanItem } from "../js/generator.js";

const defaults = { equipment: DEFAULT_EQUIPMENT, exercises: DEFAULT_EXERCISES, workouts: [] };
const primary = ["legs", "chest", "back", "core"];
const ids = (plan) => plan.items.map((item) => item.exerciseId);
const newCount = (plan, previous) => ids(plan).filter((id) => !ids(previous).includes(id)).length;

test("unperformed items and pending sessions do not alter selection, replacement or suggested load", (t) => {
  t.mock.method(Date, "now", () => 1000);
  const original=generatePlan({...defaults,intensity:"normal",nonce:7});
  const performed={...original,completedAt:"2026-12-02T10:00:00Z",sessionStatus:"partial",
    items:[{...original.items[0],sets:[{completed:true,weight:7.5,reps:8}]}]};
  const polluted={...performed,items:[{...performed.items[0],sets:[...performed.items[0].sets,{completed:false,weight:999,reps:999}]},
    ...original.items.slice(1).map(item=>({...item,sets:[{completed:false,weight:999,reps:999}]}))]};
  const ignored=["planned","skipped","in_progress"].map(sessionStatus=>({...polluted,sessionStatus}));
  const comparable=plan=>({...plan,id:null,generatedAt:null,items:plan.items.map(item=>({...item,id:null}))});
  const clean={...defaults,intensity:"normal",nonce:7,workouts:[performed]};
  const dirty={...clean,workouts:[...ignored,polluted]};
  assert.deepEqual(comparable(generatePlan(clean)),comparable(generatePlan(dirty)));
  assert.deepEqual(comparable(replacePlanItem({...clean,plan:original,itemIndex:0})),comparable(replacePlanItem({...dirty,plan:original,itemIndex:0})));
});

test("normal and hard cover primary movements regardless of recent group load", () => {
  const workouts = Array.from({ length: 4 }, () => ({
    intensity: "normal", completedAt: "2026-12-02T10:00:00Z", sessionStatus: "completed",
    items: primary.map((muscleGroup) => ({ muscleGroup, sets: [{completed:true}] })),
  }));
  for (const intensity of ["normal", "hard"]) {
    for (let nonce = 0; nonce < 100; nonce += 1) {
      const plan = generatePlan({ ...defaults, workouts, intensity, nonce });
      assert.equal(plan.items.length, intensity === "normal" ? 5 : 6);
      for (const group of primary) assert.ok(plan.items.some((item) => item.muscleGroup === group));
      assert.equal(new Set(ids(plan)).size, plan.items.length);
    }
  }
});

test("hard regeneration changes one or two exercises while retaining the rest", () => {
  let previousPlan = generatePlan({ ...defaults, intensity: "hard", nonce: 0 });
  for (let nonce = 1; nonce <= 100; nonce += 1) {
    const plan = generatePlan({ ...defaults, intensity: "hard", nonce, previousPlan });
    assert.ok(newCount(plan, previousPlan) >= 1 && newCount(plan, previousPlan) <= 2);
    for (const group of primary) assert.ok(plan.items.some((item) => item.muscleGroup === group));
    previousPlan = plan;
  }
});

test("normal regeneration changes membership, and hard uses the latest hard history", () => {
  for (let nonce = 1; nonce <= 50; nonce += 1) {
    const previousPlan = generatePlan({ ...defaults, intensity: "normal", nonce });
    const next = generatePlan({ ...defaults, intensity: "normal", nonce, previousPlan });
    assert.ok(newCount(next, previousPlan) >= 1);
  }
  const previous = generatePlan({ ...defaults, intensity: "hard", nonce: 1 });
  previous.completedAt = "2026-12-02T10:00:00Z";
  previous.sessionStatus = "completed";
  previous.items.forEach(item => { item.sets = [{completed:true, weight:item.suggestedWeight, reps:item.targetReps}]; });
  const next = generatePlan({ ...defaults, intensity: "hard", nonce: 2, workouts: [previous] });
  assert.ok(newCount(next, previous) >= 1 && newCount(next, previous) <= 2);
});

test("restricted equipment, unavailable groups and exhausted replacements remain valid", () => {
  const equipment = DEFAULT_EQUIPMENT.map((item) => ({ ...item, enabled: item.id === "bodyweight" }));
  const plan = generatePlan({ ...defaults, equipment, intensity: "hard", nonce: 1 });
  assert.ok(plan.items.every((item) => item.equipment.every((id) => id === "bodyweight")));
  const exercises = primary.map((group) => DEFAULT_EXERCISES.find((item) => (
    item.muscleGroup === group && item.intensities.includes("hard")
  )));
  const limited = { ...defaults, exercises, intensity: "hard", nonce: 1 };
  const previousPlan = generatePlan(limited);
  const next = generatePlan({ ...limited, previousPlan });
  assert.equal(next.items.length, 4);
  assert.equal(new Set(ids(next)).size, 4);
  assert.equal(replacePlanItem({ ...defaults, exercises, plan: next, itemIndex: 0 }), null);
  assert.equal(generatePlan({ ...defaults, intensity: "hard", exercises: exercises.map((item) => ({
    ...item, apartmentSafe: false,
  })) }), null);
});

test("light selections and prescriptions match the pre-change generator", async () => {
  // Frozen pre-change implementation imported from app-lab; no Git history required.
  const source = readFileSync(new URL("./fixtures/generator-71d4857.js", import.meta.url), "utf8")
    .replace('"./data.js"', JSON.stringify(new URL("../js/data.js", import.meta.url).href));
  const previous = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
  const comparable = (plan) => ({
    minutes: plan.estimatedMinutes,
    items: plan.items.map(({ id, ...item }) => item),
  });
  for (let nonce = 0; nonce < 100; nonce += 1) {
    const options = { ...defaults, intensity: "light", nonce };
    assert.deepEqual(comparable(generatePlan(options)), comparable(previous.generatePlan(options)));
  }
});
