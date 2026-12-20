// Run with the browser-test image sharing the Week 2 netledger container's network.
// Only LIVE_EXAMPLE=true makes a hosted generation call.
import assert from "node:assert/strict";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  args: chromium.args, executablePath: await chromium.executablePath(), headless: true
});
try {
  const page = await browser.newPage();
  const errors = [];
  const base = "http://127.0.0.1:8081";
  let generationCalls = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", r => { if (r.url().endsWith("/investigate")) generationCalls++; });
  page.setDefaultTimeout(12000);
  const click = async text => {
    const btn = await page.waitForFunction(t => Array.from(document.querySelectorAll("button")).find(b=>b.innerText.includes(t)&&!b.disabled),{},text);
    await btn.asElement().click();
  };
  const shown = async text => page.waitForFunction(t => document.querySelector("main")?.innerText.toLowerCase().includes(t.toLowerCase()), {}, text);
  const fit = async () => assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewport({width:1440,height:950});
  await page.goto(base+"/ipam/blocks");
  await shown("172.16.0.0/12");
  await page.click('a[href="/ipam/intelligence"]');
  await shown("AZ-FW-01");
  await shown("HTTPS verification runbook");
  await shown("Branch Network Ops");
  await shown("Cloud Network Ops");
  await page.evaluate(()=>document.fonts.ready);
  await fit();
  await page.screenshot({path:"/out/netledger.png",fullPage:true});
  assert.equal(generationCalls,0);
  if(process.env.LIVE_EXAMPLE==="true"){
    const response = page.waitForResponse(r=>r.url().endsWith("/investigate"),{timeout:105000});
    await click("Generate explanation");
    const result=await (await response).json();
    console.log(JSON.stringify({source:result.answer_source,answer:result.answer,ranking:result.investigation?.retrieval}));
    assert.equal(result.answer_source, "OpenRouter");
    assert.deepEqual(result.investigation.retrieval.added, []);
    await shown("No additional records.");
    await page.screenshot({path:"/out/netledger-generated.png",fullPage:true});
    assert.equal(generationCalls,1);
  }
  await page.click('main a[href^="/ipam/lookup"]');
  await shown("Branch North users");
  await page.click('a[href="/ipam/intelligence"]');
  await shown("AZ-FW-01");
  await click("Firewall checks");
  await click("Inspect records");
  await shown("No direct match");
  for(const [label,expected] of [["Ownership","Branch Network Ops"],["Drift","10.80.7.0/24"],["Changes","Commit "],["Path","WAN-HUB-01"],["Runbooks","TCP 443"]]){
    await click(label);
    await click("Inspect records");
    await shown(expected);
  }
  const demos='select[aria-label="Demo scenarios"]';
  assert.equal(await page.$eval(demos, select=>select.options.length),22);
  await page.select(demos,"Who owns 172.24.10.45?");
  await click("Inspect records");
  await shown("Physical Security");
  await page.click('a[href$="?view=graph"]');
  await shown("Explore relationships");
  await page.type('input[aria-label="Find graph node"]',"172.24.10.45");
  await click("172.24.10.0/24");
  await shown("Physical Security");
  await fit();
  await page.screenshot({path:"/out/netledger-graph.png",fullPage:true});
  await page.click('nav a[href$="?view=sync"]');
  await shown("Published blocks");
  await shown("Synchronized");
  await click("Rebuild");
  await shown("Confirm rebuild");
  await click("Cancel");
  await fit();
  await page.screenshot({path:"/out/netledger-sync.png",fullPage:true});
  await page.setViewport({width:390,height:844,isMobile:true});
  await page.goto(base+"/ipam/intelligence");
  await shown("AZ-FW-01");
  await page.click('button[title="Dark"]');
  await page.screenshot({path:"/out/netledger-mobile.png",fullPage:true});
  await fit();
  for (const [view,title] of [["graph","Explore relationships"],["sync","Published blocks"]]) {
    await page.click('nav a[href$="?view='+view+'"]');
    await shown(title);
    await fit();
  }
  assert.equal(generationCalls,process.env.LIVE_EXAMPLE==="true"?1:0);
  assert.deepEqual(errors,[]);
  console.log("NetLedger tab, links to Lookup, scenario selector, graph, synchronization, theme and mobile layout passed.");
} finally {
  await browser.close();
}
