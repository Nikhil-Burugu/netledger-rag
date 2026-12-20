// Optional headless browser tests. Run from the isolated test container only.
import assert from "node:assert/strict";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  args: chromium.args, executablePath: await chromium.executablePath(), headless: true
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.setViewport({width: 1366, height: 950});
  await page.goto("http://127.0.0.1:8000/");
  await page.waitForSelector("#run:enabled");
  const text = selector => page.$eval(selector, n => n.innerText);
  assert.match(await text("#status"), /^LOCAL/);
  await page.waitForSelector("#examplePath .route");
  assert.equal((await page.$$("#examplePath .route span")).length, 7);
  await page.screenshot({path: "/out/initial.png", fullPage:true});
  for (const [i, term] of ["Live forwarding", "Branch Network Ops", "10.80.7.0/24",
                           "Commit 103", "WAN-HUB-01", "TCP 443"].entries()) {
    await page.click("#examples button:nth-child("+(i+1)+")");
    await page.click("#run");
    await page.waitForSelector("#results:not([hidden])");
    assert.ok((await text("#results")).includes(term), term);
  }
  await page.$eval("#question", n=>{n.value="Who owns 192.0.2.1?"});
  await page.click("#run");
  await page.waitForSelector("#results:not([hidden])");
  assert.match(await text("#answer"), /No allocation/);
  assert.equal((await page.$$("#evidence details")).length,0);
  await page.click("#owner button");
  await page.waitForFunction(()=>document.querySelector("#lookup").innerText.includes("Branch Network Ops"));
  await page.click("#path button");
  await page.waitForSelector("#trace .route");
  assert.equal((await page.$$("#trace .route span")).length,7);
  await page.setViewport({width:390,height:844,isMobile:true});
  await page.reload();
  await page.waitForSelector("#run:enabled");
  await page.click("#run");
  await page.waitForSelector("#results:not([hidden])");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({path:"/out/mobile.png",fullPage:true});
  assert.deepEqual(errors, []);
  console.log("All six examples, missing evidence, owner and path forms, and mobile layout passed.");
} finally {
  await browser.close();
}
