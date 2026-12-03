// Synthetic review data only. No personal history or wall-clock dependency.
export const sampleNow = new Date("2026-12-03T03:00:00.000Z");
const curl = { id:"sample-curl", exerciseId:"dumbbell-curl", name:"ダンベルカール",
  type:"reps", muscleGroup:"arms", equipment:["dumbbell"], restSeconds:60, plannedSets:3 };
export const sampleWorkouts = [
  { id:"sample-legacy", date:"2026-12-01", intensity:"normal", completedAt:"2026-12-01T10:00:00Z",
    items:[{...curl, id:undefined, sets:[{completed:true,weight:5,reps:8}]}] },
  { id:"sample-partial", date:"2026-12-02", intensity:"normal", sessionStatus:"partial",
    startedAt:"2026-12-02T04:45:12.000Z", completedAt:"2026-12-02T05:15:12.000Z", updatedAt:"2026-12-02T05:15:12.000Z",
    conditionScore:3, dayType:"post_night_shift", sessionRpe:6,
    items:[{...curl, weightMode:"per_hand", repMode:"per_side", equipmentCount:2,
      equipmentSnapshot:[{id:"dumbbell",name:"可変式ダンベルA ×2",equipmentType:"dumbbell-adjustable-light",description:"最大10kg"}],
      rir:0,memo:"架空のレビュー用データ",conditions:"立位",
      sets:[{id:"sample-set-1",completed:true,weight:7.5,reps:10},{id:"sample-set-2",completed:true,weight:7.5,reps:8},{id:"sample-set-3",completed:false,weight:7.5,reps:10}]},
      {id:"sample-tube",exerciseId:"tube-row",name:"チューブロー",type:"reps",muscleGroup:"back",equipment:["tube"],
        plannedSets:2,restSeconds:45,weightMode:"none",repMode:"total",equipmentCount:1,
        tubeId:"home-band-yellow",tubeName:"帯状ゴムチューブ",tubeResistance:"軽負荷・黄色（kg換算なし）",
        equipmentSnapshot:[{id:"tube",name:"帯状ゴムチューブ",equipmentType:"flat-resistance-band",description:"約16cm × 125cm"}],
        rir:null,memo:"",conditions:"",
        sets:[{id:"sample-tube-set-1",completed:true,weight:0,reps:15},{id:"sample-tube-set-2",completed:false,weight:0,reps:15}]}] },
  {id:"sample-skipped",date:"2026-12-03",intensity:"light",sessionStatus:"skipped",startedAt:null,completedAt:null,updatedAt:"2026-12-03T01:00:00.000Z",
    items:[{...curl,id:"sample-skipped-item",sets:[]}]},
];
