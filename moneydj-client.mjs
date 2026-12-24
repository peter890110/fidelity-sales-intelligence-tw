// Pace all source requests across endpoints, and respect 429 rather than retrying a burst.
let nextStart = 0;
let blockedUntil = 0;
export async function getMoneyDj(url) {
  if (Date.now() < blockedUntil) throw Error('MoneyDJ temporarily rate limited');
  const start = Math.max(Date.now(),nextStart);
  nextStart = start+1200;
  if(start>Date.now()) await new Promise(resolve=>setTimeout(resolve,start-Date.now()));
  if (Date.now() < blockedUntil) throw Error('MoneyDJ temporarily rate limited');
  const response = await fetch(url,{signal:AbortSignal.timeout(25000),cache:'no-store'});
  if(response.status===429) {
    const retry = response.headers.get('retry-after');
    const seconds = Number(retry);
    blockedUntil = Date.now()+Math.max(300000,Number.isFinite(seconds)?seconds*1000:Date.parse(retry)-Date.now()||300000);
  }
  if(!response.ok) throw Error('MoneyDJ HTTP '+response.status);
  return new TextDecoder('big5').decode(await response.arrayBuffer());
}
