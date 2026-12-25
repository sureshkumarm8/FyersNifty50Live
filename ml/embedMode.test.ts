/** services/embedMode.ts: which requests the embedded (Android) viewer may not send. npx tsx ml/embedMode.test.ts */
import { isBlockedWrite } from '../services/embedMode.ts';
let failures = 0;
const check = (name: string, cond: boolean) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`); if (!cond) failures++; };
check('Redis snapshot save blocked', isBlockedWrite('/api/save-redis-data', 'POST'));
check('co-pilot snapshot blocked', isBlockedWrite('/api/ops/state', 'POST'));
check('journal append blocked', isBlockedWrite('/api/journal/state', 'POST'));
check('absolute URL to a sink blocked', isBlockedWrite('http://localhost:5173/api/journal/decisions', 'post'));
check('agent note blocked', isBlockedWrite('/api/ops/agent-note', 'POST'));
check('reading ops state allowed', !isBlockedWrite('/api/ops/state', 'GET'));
check('Paytm login allowed', !isBlockedWrite('/api/paytm-generate', 'POST'));
check('kill switch allowed', !isBlockedWrite('/api/kill', 'POST'));
check('quotes allowed', !isBlockedWrite('/api/paytm/quotes?x=1', 'GET'));
if (failures) process.exit(1); console.log('all embed-mode checks passed');
