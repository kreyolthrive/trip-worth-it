"use client";
import PilotFeedbackForm from "./PilotFeedbackForm";
// Legacy previews can still show questions, but no obsolete writer is reachable.
export default function DiscoveryFeedback({businessSlug,businessName}:{businessSlug:string;businessName:string;previewOnly?:boolean}) {
 return <PilotFeedbackForm kind="passenger" businesses={[{slug:businessSlug,name:businessName}]} initialBusinessSlug={businessSlug} previewOnly/>;
}
