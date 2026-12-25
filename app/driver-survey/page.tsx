const surveyUrl =
  "https://docs.google.com/forms/d/e/1FAIpQLSc2Hqb3icAd4xShtsQw0jrJPjM_EEMPEP5FahCxhFkhcBsBcQ/viewform";

export default function DriverSurveyPage() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-white">
      <section className="mx-auto max-w-3xl">
        <div className="rounded-[2rem] border border-white/10 bg-white/[0.06] p-6 shadow-2xl sm:p-10">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-cyan-200">
            Founding Driver Pilot · Miami-Dade & Broward
          </p>

          <h1 className="mt-5 text-4xl font-black leading-tight tracking-tight sm:text-5xl">
            Help passengers discover something new during their ride.
          </h1>

          <p className="mt-5 text-base leading-7 text-slate-300 sm:text-lg">
            We are inviting Miami-Dade and Broward rideshare drivers to help
            evaluate a removable passenger-facing QR experience. Riders can
            explore a few curated local places by mood and neighborhood, or
            tap Surprise Me—all without installing an app. This is an
            early, unpaid evaluation pilot, not an earnings program.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <p className="text-sm font-black">5 founding drivers</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">Initial recruitment target; selection is not guaranteed.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <p className="text-sm font-black">Removable display</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">Only where permitted and safe for passengers.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
              <p className="text-sm font-black">Feedback first</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">No guaranteed income or payouts during this pilot.</p>
            </div>
          </div>

          <div className="mt-7 rounded-3xl border border-cyan-300/20 bg-cyan-300/10 p-5">
            <p className="text-sm font-bold leading-6 text-cyan-100">
              We do not ask for Uber/Lyft account information, passenger
              information, or private platform data.
            </p>
          </div>

          <div className="mt-7 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <h2 className="text-lg font-black">What founding drivers will help us test</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Whether riders notice the removable display, scan voluntarily,
              understand the discovery guide, and find local recommendations useful.
              QR assignment and distribution require separate approval; please
              do not install or distribute unapproved test codes.
            </p>
            <a href="/discover"
              className="mt-4 inline-flex min-h-11 items-center rounded-full border border-white/25 px-5 py-2 text-sm font-black text-white hover:border-cyan-300">
              Preview the rider discovery experience
            </a>
          </div>

          <a
            href={surveyUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-7 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-cyan-400 px-6 text-center text-sm font-black text-slate-950 hover:bg-cyan-300 sm:w-auto"
          >
            Share Driver Feedback
          </a>

          <p className="mt-4 text-sm leading-6 text-slate-300">
            This survey is an interest and feedback step, not confirmed enrollment.
            Driver participation, display placement, and any future compensation terms
            must be approved separately. QR scans and clicks do not earn payouts.
          </p>

          <p className="mt-5 text-xs leading-5 text-slate-500">
            Independent local discovery pilot. Not affiliated with Uber, Lyft,
            or Miami-Dade County.
          </p>
        </div>
      </section>
    </main>
  );
}