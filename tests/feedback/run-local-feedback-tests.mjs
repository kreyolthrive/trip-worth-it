// Node 24: resolve only known local TS imports; stub Next's server-only marker
// only for the server reader under test. The actual application retains the marker.
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,nextResolve){
 const parent=context.parentURL??"";
 if(parent.endsWith('/lib/rlgPilotImpactServer.ts') && specifier==='server-only') return {url:'data:text/javascript,export%20%7B%7D',shortCircuit:true};
 if((parent.endsWith('/lib/rlgFeedbackRequest.ts')||parent.endsWith('/lib/rlgPilotImpactServer.ts')) && ['./rlgFeedbackAuthority','./rlgPilotFeedback','./rlgPilotImpact'].includes(specifier)) return nextResolve(specifier+'.ts',context);
 return nextResolve(specifier,context);
}});
await import('./pilot-feedback.node-test.mjs');
await import('./pilot-impact.node-test.mjs');
