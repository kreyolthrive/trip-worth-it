// Read an explicitly exported QA fixture; never query hosted or live databases.
import { readFileSync } from 'node:fs';
import { summarizeQaFeedback } from '../../lib/rlgPilotFeedback.ts';
const [file,runId]=process.argv.slice(2);
if(!file||!runId) throw Error('Usage: node tests/feedback/report-qa.mjs <qa-export.json> <qa-run-uuid>');
const rows=JSON.parse(readFileSync(file,'utf8'));
if(!Array.isArray(rows)) throw Error('Expected a QA feedback row array');
console.log(JSON.stringify(summarizeQaFeedback(rows,runId),null,2));
