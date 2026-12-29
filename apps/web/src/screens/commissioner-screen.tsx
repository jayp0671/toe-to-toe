import { DateTime } from 'luxon';
import { Link } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Screen } from '../components/screen.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { useCommissionerData } from '../fantasy/commissioner-data.ts';
import { ConfirmAction } from '../fantasy/confirm-action.tsx';
import { SettingsForm, SettingsSummary } from '../fantasy/settings-form.tsx';
import { ShortSeason } from '../fantasy/short-season.tsx';
import { apiPost } from '../lib/api.ts';

type Me = NonNullable<ReturnType<typeof useMe>>;

const monthName = (month: string) =>
  DateTime.fromISO(month, { zone: 'utc' }).toFormat('LLLL yyyy', { locale: 'en-US' });

export function CommissionerScreen() {
  const me = useMe();
  return (
    <Screen title="Commissioner">
      {me ? <Commissioner {...me} /> : <EmptyState message="Sign in first." />}
    </Screen>
  );
}

function Commissioner({ client, profile }: Me) {
  const query = useCommissionerData(client, profile.id);
  if (query.isError) return <EmptyState message="Could not load the settings." />;
  const data = query.data;
  if (!data) return <Skeleton />;
  if (!data.isCommissioner) return <EmptyState message="Only the commissioner has settings." />;
  const post = async (path: string, body: unknown) => {
    await apiPost(client, path, body);
    await query.refetch();
  };

  return (
    <>
      <Link to="/crew" className="text-accent-text flex min-h-11 items-center">
        Invite people from the Crew tab
      </Link>
      {data.shortStart && (
        <ShortSeason
          window={data.shortStart}
          onStart={(start_date) =>
            post('admin/short-season', { crew_id: data.shortStart?.crewId, start_date })
          }
        />
      )}
      {data.seasons.length === 0 && <EmptyState message="No open or running season." />}
      {data.seasons.map((season) => (
        <Card key={season.id} title={monthName(season.month)}>
          <div className="flex flex-col gap-3">
            {season.editable ? (
              <SettingsForm
                season={season}
                onSave={(settings) => post('admin/settings', { season_id: season.id, ...settings })}
              />
            ) : (
              <>
                <p className="text-footnote text-text-2">Settings are locked for this season.</p>
                <SettingsSummary season={season} />
              </>
            )}
            <ul aria-label="Players" className="flex flex-col gap-2">
              {season.players.map((player) => (
                <li key={player.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate">{player.name}</span>
                  {player.inactive ? (
                    <span className="text-footnote text-text-2">Inactive</span>
                  ) : (
                    <div className="w-40">
                      <ConfirmAction
                        label={`Remove ${player.name}`}
                        word="REMOVE"
                        warning="Finished games stand. Their remaining games become forfeits."
                        onConfirm={() =>
                          post('admin/remove-player', {
                            season_id: season.id,
                            user_id: player.id,
                            confirm: 'REMOVE',
                          })
                        }
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <ConfirmAction
              label="Cancel season"
              word="CANCEL"
              warning="The season stays in history as Cancelled, with no champion."
              onConfirm={() =>
                post('admin/cancel-season', { season_id: season.id, confirm: 'CANCEL' })
              }
            />
          </div>
        </Card>
      ))}
    </>
  );
}
