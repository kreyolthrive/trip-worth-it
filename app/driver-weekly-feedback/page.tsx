import PilotFeedbackForm from "@/components/PilotFeedbackForm";
import { feedbackConfig } from "@/lib/rlgFeedbackAuthority";
import type { Metadata } from "next";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Weekly Driver Feedback | RLG QA", robots:{index:false,follow:false} };
export default function DriverWeeklyFeedbackPage() {
  return <main className="mx-auto max-w-xl px-4 py-8">{feedbackConfig(process.env) ? <PilotFeedbackForm kind="driver"/> : <p>Weekly driver feedback is not available.</p>}</main>;
}
