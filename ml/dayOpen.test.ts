/**
 * The day open used by the wall panel. Run: npx tsx ml/dayOpen.test.ts
 */
import assert from 'node:assert';
import { niftyOpenToday, rememberNiftyOpen, resolveDayOpen } from '../services/dayOpen';

const ok = (m: string) => console.log(`  ok  ${m}`);
const at = (h: number, m: number, s = 0) => Date.UTC(2026, 11, 17, h - 5, m - 30, s); // IST h:m:s

// app running at the open: the first tick at/after 09:15 is the open
const onTime = [{ t: at(9, 13), spot: 25590 }, { t: at(9, 15, 20), spot: 25600 }, { t: at(9, 16), spot: 25610 }];
assert.strictEqual(resolveDayOpen(null, onTime), 25600);
ok('on time: first tick after 09:15');

// started late (12-17: gap 09:13 -> 09:29): the 09:29 price is NOT the open
const late = [{ t: at(9, 13), spot: 25590 }, { t: at(9, 29, 39), spot: 25520 }];
assert.strictEqual(resolveDayOpen(null, late), null);
assert.strictEqual(resolveDayOpen(25596.2, late), 25596.2);
ok('late start: unknown without the official open, official open when the quote has it');

// the official open always wins
assert.strictEqual(resolveDayOpen(25601, onTime), 25601);
assert.strictEqual(resolveDayOpen(0, onTime), 25600, 'a zero open is ignored');
ok('official open wins; zero is ignored');

// remembered per IST day, only from 09:15
rememberNiftyOpen(25555, at(9, 10));
assert.strictEqual(niftyOpenToday(at(9, 10)), null, 'pre-open quote is not today\'s open');
rememberNiftyOpen(25596.2, at(9, 30));
assert.strictEqual(niftyOpenToday(at(10, 0)), 25596.2);
assert.strictEqual(niftyOpenToday(at(10, 0) + 86_400_000), null, 'yesterday\'s open is not today\'s');
ok('remembered for today only, from 09:15');

console.log('dayOpen: all passed');
