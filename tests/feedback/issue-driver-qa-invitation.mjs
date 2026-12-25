// Node 24+; existing disposable local QA environment only. Never distribute to real drivers.
import { feedbackConfig, issueDriverInvitation, utcWeek, verifyDriverInvitation } from '../../lib/rlgFeedbackAuthority.ts';
const cfg=feedbackConfig(process.env);
if(!cfg) throw Error('Disposable local QA configuration required.');
const [placementId,assignmentId,driverId,campaignCode]=process.argv.slice(2);
const now=Date.now();
const claims={placementId,assignmentId,driverId,campaignCode,audience:'rlg-driver-weekly-qa',week:utcWeek(now),expiresAt:now+86400000};
const token=issueDriverInvitation(claims,cfg.driverKey);
if(!verifyDriverInvitation(token,cfg.driverKey,now)) throw Error('Invalid local QA placement/assignment/driver reference.');
// Treat this synthetic invitation as a secret; do not log it or add to a URL.
process.stdout.write(token+'\n');
