import test from "node:test";
import assert from "node:assert/strict";
import { beginSession, endSession, sessionInfo, DAY_TYPES, optionalNumber, actualWorkouts, reusePlannedId, recordDefaults } from "../js/records.js";
import { selectHistory, historyFile } from "../js/history-export.js";
import { getExerciseHistory } from "../js/generator.js";
const plan = {id:"plan-1",intensity:"normal",items:[{id:"item-1",exerciseId:"curl",name:"カール",type:"reps",plannedSets:3,targetReps:10,equipment:[],muscleGroup:"arms"}]};
const start = new Date("2026-12-02T13:45:12+09:00"), end = new Date("2026-12-02T14:15:12+09:00");
test("exact timestamps, statuses and actual/planned counts survive export",()=>{
 const active=beginSession(plan,start);
 assert.equal(active.startedAt,start.toISOString());
 assert.equal(active.sessionStatus,"in_progress");
 active.items[0].sets[0].completed=true; active.items[0].sets[1].completed=true;
 active.items[0].rir=0;
 const partial=endSession(active,end);
 assert.equal(partial.completedAt,end.toISOString()); assert.equal(partial.sessionStatus,"partial");
 const selection=selectHistory([partial],[],{period:"all"});
 assert.equal(selection.rows.length,2);
 const row=selection.rows[0];
 assert.equal(row.plannedSets,3); assert.equal(row.completedSets,2); assert.equal(row.rir,0);
 assert.equal(row.startedAt,start.toISOString()); assert.equal(row.completedAt,end.toISOString());
 assert.equal(row.sessionDurationSeconds,1800);
 assert.equal(new Set(selection.rows.map(r=>r.setId)).size,2);
 assert.deepEqual(selectHistory([partial],[],{period:"all"}).rows.map(r=>r.setId),selection.rows.map(r=>r.setId));
 active.items[0].sets[2].completed=true;
 assert.equal(endSession(active,end).sessionStatus,"completed");
 assert.equal(endSession(beginSession(plan,start),end).sessionStatus,"partial");
});

test("master defaults and equipment are independent snapshots, including timed N/A", () => {
 const equipment=[{id:"tube",name:"帯状チューブ",description:"軽負荷",equipmentType:"flat-resistance-band"}];
 const exercise={id:"curl",type:"reps",recordDefaults:{weightMode:"none",repMode:"per_side",equipmentCount:1,tubeId:"my-band-1",tubeName:"黄色バンド",tubeResistance:"軽負荷"}};
 const source={...plan,items:[{...plan.items[0],equipment:["tube"]}]};
 const active=beginSession(source,start,[exercise],equipment);
 const snapshot=JSON.stringify(active);
 exercise.recordDefaults.equipmentCount=2; exercise.recordDefaults.weightMode="total";
 equipment[0].name="改名後"; equipment[0].description="強負荷";
 assert.equal(JSON.stringify(active),snapshot);
 assert.equal(active.items[0].equipmentCount,1); assert.equal(active.items[0].weightMode,"none");
 assert.equal(active.items[0].tubeResistance,"軽負荷");
 assert.equal(beginSession(source,start,[exercise],equipment).items[0].equipmentCount,2);
 const legacy={...plan.items[0],type:"time"};
 assert.equal(recordDefaults(legacy).repMode,"not_applicable");
 assert.equal(recordDefaults(legacy).weightMode,"unknown");
 assert.equal(legacy.repMode,undefined);
 const unknownCount=beginSession({...plan,items:[{...plan.items[0],equipment:["dumbbell"]}]},start,[],[{id:"dumbbell",name:"ダンベル ×2"}]);
 assert.equal(unknownCount.items[0].equipmentCount,null);
 active.items[0].sets[0].completed=true;
 const finished=endSession(active,end);
 const exported=selectHistory([finished],equipment,{period:"all"});
 assert.deepEqual(exported.rows[0].equipment,["帯状チューブ"]);
 assert.equal(exported.rows[0].tubeId,"my-band-1");
 assert.equal(exported.sessions[0].items[0].equipmentSnapshot[0].description,"軽負荷");
 assert.equal(exported.rows[0].weightKg,0); // No invented kg conversion of band resistance.
 assert.equal(exported.rows[0].equipmentCount,1);
});

test("performance consumers only receive completed sets from ended sessions",()=>{
 const finished=endSession(beginSession(plan,start),end);
 finished.items[0].sets[0]={completed:true,weight:7.5,reps:10};
 finished.items[0].sets[1]={completed:false,weight:999,reps:999};
 finished.items.push({...finished.items[0],exerciseId:"never-done",sets:[{completed:false,weight:999}]});
 const pending=["planned","skipped","in_progress"].map(sessionStatus=>({...finished,id:sessionStatus,sessionStatus}));
 const data=[...pending,finished]; const original=JSON.stringify(data);
 const actual=actualWorkouts(data);
 assert.equal(actual.length,1); assert.equal(actual[0].items.length,1);
 assert.equal(actual[0].items[0].sets.length,1);
 assert.equal(getExerciseHistory("never-done",data).length,0);
 assert.equal(getExerciseHistory("curl",data)[0].item.sets[0].weight,7.5);
 assert.equal(JSON.stringify(data),original);
});

test("plans are reused only on the same local day, never overwritten by later starts",()=>{
 const draft={...plan,date:"2026-12-01",sessionStatus:"planned"};
 assert.equal(reusePlannedId(draft,"2026-12-01"),draft.id);
 assert.equal(reusePlannedId(draft,"2026-12-02"),null);
 assert.equal(reusePlannedId({...draft,sessionStatus:"skipped"},draft.date),null);
 assert.notEqual(beginSession(draft,start).id,draft.id);
 assert.equal(draft.sessionStatus,"planned"); assert.equal(draft.date,"2026-12-01");
});

test("mixed legacy and new exports keep counts and unknown metadata distinct",()=>{
 const legacy={id:"old",date:"2026-12-01",completedAt:"2026-12-01T10:00:00Z",items:[{...plan.items[0],sets:[{completed:true,weight:5,reps:8}]}]};
 const current=beginSession(plan,start); current.items[0].sets[0].completed=true;
 const finished=endSession(current,end);
 const planned={...plan,id:"new-plan",date:"2026-12-03",sessionStatus:"planned"};
 const selection=selectHistory([legacy,finished,planned],[],{period:"all"});
 const json=JSON.parse(historyFile(selection,"json").content);
 assert.equal(json.schemaVersion,2); assert.equal(json.sessionCount,3);
 assert.equal(json.workoutCount,2); assert.equal(json.exerciseCount,2);
 assert.equal(json.uniqueExerciseCount,1); assert.equal(json.setCount,2);
 assert.equal(json.records[0].startedAt,null); assert.equal(json.records[0].weightMode,"unknown");
 assert.equal(json.records[0].equipmentCount,null); assert.equal(json.records[0].dayType,null);
 assert.equal(json.sessions[2].items[0].completedSets,0);
});
test("optional values keep zero RIR and never invent old health or status data",()=>{
 const old={id:"old",date:"2020-01-01",items:[]};
 assert.deepEqual(sessionInfo(old),{sessionId:"old",startedAt:null,completedAt:null,sessionStatus:"unknown",conditionScore:null,dayType:null,sessionRpe:null,updatedAt:null,sessionDurationSeconds:null});
 for(let n=1;n<=5;n++)assert.equal(sessionInfo({...old,conditionScore:n}).conditionScore,n);
 for(const dayType of Object.keys(DAY_TYPES))assert.equal(sessionInfo({...old,dayType}).dayType,dayType);
 for(let n=1;n<=10;n++)assert.equal(sessionInfo({...old,sessionRpe:n}).sessionRpe,n);
 assert.equal(optionalNumber("",0,10),null); assert.equal(optionalNumber(0,0,10),0);
 assert.equal(sessionInfo({...old,startedAt:"2020-01-01"}).startedAt,null);
 assert.equal(JSON.parse(historyFile(selectHistory([old],[],{period:"all"}),"json").content).sessions[0].dayType,null);
});
test("planned/skipped have session metadata but no invented set rows; previous history excludes live session",()=>{
 const finished=endSession(beginSession(plan,start),end);
 finished.items[0].sets[0].completed=true;
 finished.items[0].sets[0].weight=15;
 const live=beginSession(plan,start); live.id="live";
 const history=getExerciseHistory("curl",[live,finished]);
 assert.equal(history.length,1); assert.equal(history[0].item.sets[0].weight,15);
 assert.equal(history[0].item.sets[0].reps,10);
 const skipped={...plan,date:"2026-12-02",sessionStatus:"skipped",startedAt:null,completedAt:null};
 const selection=selectHistory([skipped],[],{period:"all"});
 assert.equal(selection.rows.length,0); assert.equal(selection.sessions[0].sessionStatus,"skipped");
 assert.ok(historyFile(selection,"json").content.includes('"skipped"'));
});
