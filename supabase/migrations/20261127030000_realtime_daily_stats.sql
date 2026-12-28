-- P1.5: live leaderboard. Realtime applies the daily_stats row-level security to each subscriber.
alter publication supabase_realtime add table public.daily_stats;
