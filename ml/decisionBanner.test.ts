/** components/ops/DecisionBanner.tsx isLocalHost: where the Mac's own server is reachable. npx tsx ml/decisionBanner.test.ts */
import { isLocalHost } from '../components/ops/DecisionBanner.tsx';
let failures = 0;
const check = (name: string, cond: boolean) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); if (!cond) failures++; };
for (const h of ['localhost', '127.0.0.1', '::1', '192.168.1.20', '10.0.0.5', '172.16.4.2', '172.31.255.1', 'macbook.local']) check(`local: ${h}`, isLocalHost(h));
for (const h of ['fyers-nifty50-live.vercel.app', '172.32.0.1', '8.8.8.8', 'example.com']) check(`remote: ${h}`, !isLocalHost(h));
if (failures) process.exit(1); console.log('all decision-banner checks passed');
