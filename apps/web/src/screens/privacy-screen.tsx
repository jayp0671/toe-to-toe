import { Link } from 'react-router';

/** Public: no sign-in needed (docs/PLAN.md §14). */
export function PrivacyScreen() {
  return (
    <main className="pt-safe px-safe pb-safe mx-auto flex max-w-[480px] flex-col gap-3 p-4">
      <h1 className="text-title">Privacy</h1>
      <h2 className="text-headline">What leaves your phone</h2>
      <p>
        Step, flight, and walking and running distance samples (time, count and source name) for
        yesterday and today. The server turns them into hourly totals and throws the samples away.
      </p>
      <p>Never heart rate, location, workouts or anything else.</p>
      <h2 className="text-headline">What we keep</h2>
      <p>
        Hourly totals for each source are deleted when your day locks. Only de-duplicated hourly
        totals are kept. We also keep your email, name, username, avatar, time zone and crew.
      </p>
      <h2 className="text-headline">What we don't do</h2>
      <p>
        No ads, no analytics, no tracking and no third-party tracking code. Your Health data is
        never sold or shared. Only your crew sees your totals.
      </p>
      <h2 className="text-headline">Deleting your data</h2>
      <p>
        Profile → Delete account removes your account and Health totals. Past games show "Former
        player".
      </p>
      <Link to="/" className="text-accent-text flex min-h-11 items-center underline">
        Back to Toe to Toe
      </Link>
    </main>
  );
}
