// Current bounded machine buyer. Old signed outboxes remain recoverable with recover-brief.mjs.
// Run: node --env-file-if-exists=.env --import tsx scripts/pay-brief.mjs --help
import { main } from './buyer-agent.mjs';
main().catch(error => { console.error(`Buyer task stopped: ${error.message}`); process.exitCode = 1; });
