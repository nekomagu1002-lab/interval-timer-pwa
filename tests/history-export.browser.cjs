// Run with Playwright available in NODE_PATH. Uses an isolated browser and temporary localhost origin.
const { chromium } = require("playwright");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");

(async () => {
  const root = path.resolve(__dirname, "..");
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    try {
      const content = await fs.readFile(file);
      res.setHeader("Content-Type", ({ ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
        ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" })[path.extname(file)] || "application/octet-stream");
      res.end(content);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", dialog => dialog.accept());
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(origin + "/#/settings");
    await page.locator("#history-export-count").waitFor();
    assert.equal(await page.locator('[data-action="export-history"]').isDisabled(), true);
    await page.evaluate(async () => {
      const { putOne } = await import("./js/db.js");
      for (const date of ["2026-09-01", "2026-11-12"]) {
        await putOne("workouts", { id: date, date, intensity: "light", completedAt: `${date}T10:00:00Z`,
          items: [{ exerciseId: "plank", name: "プランク", type: "time", muscleGroup: "core", equipment: ["mat"], restSeconds: 30,
            sets: [{ completed: true, durationSeconds: 25 }, { completed: false, durationSeconds: 30 }] }] });
      }
    });
    await page.reload();
    await page.locator("#history-export-count").waitFor();
    assert.match(await page.locator("#history-export-count").textContent(), /2回.*2種目.*2セット/);
    await page.locator('[data-history-export="period"]').selectOption("custom");
    await page.locator('[data-history-export="start"]').fill("2026-11-12");
    await page.locator('[data-history-export="end"]').fill("2026-11-11");
    await page.locator('[data-history-export="end"]').blur();
    assert.equal(await page.locator('[data-action="export-history"]').isDisabled(), true);
    await page.locator('[data-history-export="end"]').fill("2026-11-12");
    await page.locator('[data-history-export="end"]').blur();
    assert.match(await page.locator("#history-export-count").textContent(), /1回.*1種目.*1セット/);
    const download = async (action) => {
      const pending = page.waitForEvent("download");
      await page.locator(`[data-action="${action}"]`).click();
      const result = await pending;
      return { name: result.suggestedFilename(), bytes: await fs.readFile(await result.path()) };
    };
    const csv = await download("export-history");
    assert.equal(csv.name, "workout-history_2026-11-12_to_2026-11-12.csv");
    assert.deepEqual([...csv.bytes.subarray(0, 3)], [239, 187, 191]);
    assert.match(csv.bytes.toString("utf8"), /プランク/);
    await page.locator('[data-history-export="format"]').selectOption("json");
    const records = JSON.parse((await download("export-history")).bytes);
    assert.equal(records.records.length, 1);
    const backup = JSON.parse((await download("export-data")).bytes);
    assert.equal(backup.data.workouts.length, 2);
    // Restore a pre-health schemaVersion 1 backup through the actual import UI.
    assert.equal(backup.schemaVersion, 1);
    await Promise.all([page.waitForEvent("load"),
      page.locator("#import-file").setInputFiles({name:"old-backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))})]);
    await page.locator("#history-export-count").waitFor();
    const restored=await page.evaluate(async()=> (await import("./js/db.js")).getAll("workouts"));
    assert.deepEqual(restored,backup.data.workouts);
    // Record-only JSON must never be accepted as a full-data restore.
    await page.locator("#import-file").setInputFiles({ name: "records.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(records)) });
    await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("対応していない"));
    assert.equal(await page.evaluate(async () => (await (await import("./js/db.js")).getAll("workouts")).length), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.goto(origin + "/#/home");
    await page.locator('[data-intensity="normal"]').click();
    await page.locator('[data-action="start-workout"]').waitFor();
    const exerciseId=await page.evaluate(async()=> (await (await import("./js/db.js")).getOne("appState","draftPlan")).value.items[0].exerciseId);
    await page.goto(origin+"/#/exercises");
    const defaults=page.locator(`[data-master="${exerciseId}"]`);
    await defaults.locator("..").locator("summary").click();
    await defaults.locator('[data-default="weightMode"]').selectOption("per_hand");
    await defaults.locator('[data-default="repMode"]').selectOption("total");
    await defaults.locator('[data-default="equipmentCount"]').fill("2");
    await defaults.locator('[data-default="tubeId"]').fill("test-band");
    await defaults.locator('[data-default="tubeName"]').fill("テストチューブ");
    await defaults.locator('[data-default="tubeResistance"]').fill("軽負荷");
    await page.waitForFunction(async id=>(await (await import("./js/db.js")).getOne("exercises",id)).recordDefaults?.tubeResistance==="軽負荷",exerciseId);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.goto(origin+"/#/today");
    const beforeStart = Date.now();
    await page.locator('[data-action="start-workout"]').click();
    await page.locator('[data-action="finish-workout"]').waitFor();
    const active = await page.evaluate(async () => (await (await import("./js/db.js")).getOne("appState","activeWorkout")).value);
    assert.ok(Date.parse(active.startedAt) >= beforeStart && Date.parse(active.startedAt) <= Date.now());
    assert.equal(active.items[0].weightMode,"per_hand");
    assert.equal(active.items[0].repMode,"total");
    assert.equal(active.items[0].equipmentCount,2);
    assert.equal(active.items[0].tubeId,"test-band");
    const originalEquipment=structuredClone(active.items[0].equipmentSnapshot);
    await page.locator("summary").filter({hasText:"種目メモ"}).click();
    await page.locator('[data-record="rir"]').selectOption("0");
    await page.locator('[data-record="weightMode"]').selectOption("total");
    await page.locator('[data-record="equipmentCount"]').fill("1");
    await page.locator('[data-record="memo"]').fill("画面移動直前のメモ");
    await page.locator('[data-action="change-exercise-index"][data-delta="1"]').click();
    await page.locator('[data-action="change-exercise-index"][data-delta="-1"]').click();
    await page.locator("summary").filter({hasText:"種目メモ"}).click();
    assert.equal(await page.locator('[data-record="memo"]').inputValue(),"画面移動直前のメモ");
    await page.locator("summary").filter({hasText:"今日の調子"}).click();
    await page.locator('[data-record="conditionScore"]').selectOption("3");
    await page.locator('[data-record="dayType"]').selectOption("post_night_shift");
    await page.locator('[data-record="sessionRpe"]').selectOption("6");
    await page.locator('[data-action="toggle-set-complete"]').first().click();
    await page.locator('[data-action="toggle-set-complete"]').nth(1).click();
    await page.locator("summary").filter({hasText:"種目メモ"}).click();
    // No blur/change needed: the input event must be captured before saving/navigating.
    await page.locator('[data-record="memo"]').fill("保存直前のメモ");
    const beforeEnd=Date.now();
    await page.locator('[data-action="finish-workout"]').evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.locator('[data-action="finish-workout"]').click();
    await page.waitForURL("**/#/history");
    const saved=await page.evaluate(async id => (await import("./js/db.js")).getOne("workouts",id),active.id);
    assert.equal(saved.sessionStatus,"partial");
    assert.ok(Date.parse(saved.completedAt)>=beforeEnd);
    assert.equal(saved.items[0].plannedSets,3);
    assert.equal(saved.items[0].sets.filter(s=>s.completed).length,2);
    assert.equal(saved.items[0].rir,0);
    assert.equal(saved.items[0].memo,"保存直前のメモ");
    assert.equal(saved.items[0].weightMode,"total"); assert.equal(saved.items[0].equipmentCount,1);
    assert.equal(saved.items[0].repMode,"total"); assert.equal(saved.items[0].tubeResistance,"軽負荷");
    assert.deepEqual(saved.items[0].equipmentSnapshot,originalEquipment);
    assert.equal(await page.evaluate(async()=> (await (await import("./js/db.js")).getOne("appState","activeWorkout"))),undefined);
    const stable=await page.evaluate(async({id,exerciseId})=>{
      const db=await import("./js/db.js");
      const master=await db.getOne("exercises",exerciseId); master.recordDefaults.equipmentCount=9; await db.putOne("exercises",master);
      const equipment=await db.getAll("equipment");
      for(const e of equipment){e.name="変更後";await db.putOne("equipment",e);}
      const history=await db.getAll("workouts");
      const {selectHistory}=await import("./js/history-export.js");
      return {saved:await db.getOne("workouts",id),exported:selectHistory(history,equipment,{period:"all"})};
    },{id:active.id,exerciseId});
    assert.deepEqual(stable.saved,saved);
    assert.equal(stable.exported.workoutCount,3);
    assert.equal(stable.exported.rows.find(r=>r.workoutId===active.id).equipmentCount,1);
    assert.deepEqual(stable.exported.rows.find(r=>r.workoutId===active.id).equipment,originalEquipment.map(e=>e.name));
    assert.equal(saved.conditionScore,3); assert.equal(saved.dayType,"post_night_shift"); assert.equal(saved.sessionRpe,6);
    // An earlier day's draft must remain a separate planned record after regeneration.
    await page.evaluate(async()=>{
      const db=await import("./js/db.js");
      const previous=(await db.getAll("workouts")).find(w=>w.sessionStatus==="partial");
      const draft={...previous,id:"old-planned-day",date:"2000-01-01",sessionStatus:"planned",startedAt:null,completedAt:null,
        items:previous.items.map(item=>({...item,sets:[]}))};
      await db.putOne("workouts",draft); await db.saveAppState("draftPlan",draft);
    });
    await page.reload();
    await page.goto(origin+"/#/home");
    await page.locator('[data-intensity="light"]').click();
    const planState=await page.evaluate(async()=>{
      const db=await import("./js/db.js");
      return {old:await db.getOne("workouts","old-planned-day"),current:(await db.getOne("appState","draftPlan")).value};
    });
    assert.equal(planState.old.date,"2000-01-01"); assert.equal(planState.old.sessionStatus,"planned");
    assert.notEqual(planState.current.id,planState.old.id);
    await page.locator('[data-action="skip-workout"]').click();
    await page.waitForURL("**/#/history");
    assert.ok(await page.evaluate(async()=> (await (await import("./js/db.js")).getAll("workouts")).some(w=>w.sessionStatus==="skipped" && w.startedAt===null)));
    await page.goto(origin+"/#/home");
    await page.locator('[data-intensity="light"]').click();
    await page.locator('[data-action="start-workout"]').click();
    for(let i=0;i<3;i++) {
      const sets=page.locator('[data-action="toggle-set-complete"]');
      await sets.first().waitFor();
      const count=await sets.count();
      for(let s=0;s<count;s++) await sets.nth(s).click();
      if(i<2) await page.locator('[data-action="change-exercise-index"][data-delta="1"]').click();
    }
    await page.locator('[data-action="finish-workout"]').evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.locator('[data-action="finish-workout"]').click();
    await page.waitForURL("**/#/history");
    const complete=await page.evaluate(async()=> (await (await import("./js/db.js")).getAll("workouts")).find(w=>w.sessionStatus==="completed"));
    assert.ok(complete.items.every(item=>item.sets.filter(s=>s.completed).length===item.plannedSets));
    await page.goto(origin+"/#/settings");
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await page.locator("#history-export-count").waitFor();
    assert.match(await page.locator("#history-export-count").textContent(), /4回/);
    assert.deepEqual(errors, []);
    console.log("PASS: 390px UI, periods/downloads, legacy backup restore, mixed history, master defaults/snapshots, immediate input/navigation/save, next-day plan protection, partial/skipped/completed, offline reload");
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
