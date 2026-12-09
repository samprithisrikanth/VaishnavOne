import { useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Loader2,
  UserCheck,
  Crown,
  Search,
  Copy,
  CheckCircle2,
} from 'lucide-react';
import {
  createEventTeam,
  getEventTeams,
  getMyEventTeam,
  joinEventTeam,
} from '@/lib/events';
import type { CampusEvent, EventTeam } from './event.types';

interface EventTeamRegistrationProps {
  event: CampusEvent;
  onRegistered: (registrationId: string) => void;
}

type TeamView = 'my_team' | 'browse' | 'create';

export function EventTeamRegistration({
  event,
  onRegistered,
}: EventTeamRegistrationProps) {
  const [view, setView] = useState<TeamView>('my_team');
  const [myTeam, setMyTeam] = useState<EventTeam | null>(null);
  const [teams, setTeams] = useState<EventTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [teamSearch, setTeamSearch] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    void loadData();
  }, [event.id]);

  async function loadData() {
    setLoading(true);
    setError('');

    try {
      const [currentTeam, allTeams] = await Promise.all([
        getMyEventTeam(event.id),
        getEventTeams(event.id),
      ]);
      setMyTeam(currentTeam);
      setTeams(allTeams);
      if (currentTeam) setView('my_team');
      else setView('browse');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load team data.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateTeam() {
    if (!newTeamName.trim()) {
      setError('Please enter a team name.');
      return;
    }

    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const team = await createEventTeam({
        event_id: event.id,
        team_name: newTeamName.trim(),
      });
      setMyTeam(team);
      setSuccess(
        `Team "${team.team_name}" created! Share your team ID with teammates.`
      );
      setView('my_team');
      await loadData();

      // The create_event_team RPC returns the registration_id in team.id context
      // Notify parent if the registration was auto-created
      if (team.id) {
        onRegistered(team.id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create team.'
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleJoinTeam(teamId: string) {
    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const registrationId = await joinEventTeam(teamId);
      setSuccess('You have joined the team successfully!');
      await loadData();
      onRegistered(registrationId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to join team.'
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function copyTeamId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard API not available; silently ignore
    }
  }

  const filteredTeams = teams.filter(
    (t) =>
      t.team_name.toLowerCase().includes(teamSearch.toLowerCase())
  );

  const minSize = event.min_team_size ?? 2;
  const maxSize = event.max_team_size ?? 5;

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading team data...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Team size info */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-700">
        <Users className="h-4 w-4 shrink-0" />
        <span>
          Team size: <strong>{minSize}–{maxSize}</strong> members.
          Register as a team to participate.
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {/* Nav tabs */}
      {!myTeam && (
        <div className="flex gap-2 border-b border-slate-100 pb-2">
          {[
            { id: 'browse' as TeamView, label: 'Browse Teams' },
            { id: 'create' as TeamView, label: 'Create a Team' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                view === tab.id
                  ? 'bg-brand-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* My Team view */}
      {myTeam && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="mb-3 flex items-center gap-2 text-emerald-800">
            <CheckCircle2 className="h-5 w-5" />
            <span className="font-semibold">You are in a team</span>
          </div>

          <div className="mb-3">
            <h4 className="text-base font-semibold text-slate-900">
              {myTeam.team_name}
            </h4>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xs text-slate-500">
                Team ID: {myTeam.id.slice(0, 8)}...
              </span>
              <button
                type="button"
                onClick={() => void copyTeamId(myTeam.id)}
                className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700"
              >
                {copiedId === myTeam.id ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy ID
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Members ({myTeam.member_count}/{maxSize})
            </p>
            {myTeam.members.map((member) => (
              <div
                key={member.student_id}
                className="flex items-center gap-2 rounded-lg bg-white px-3 py-2"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                  {member.student_name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-800">
                    {member.student_name}
                  </p>
                </div>
                {member.is_leader && (
                  <span title="Team Leader">
  <Crown className="h-4 w-4 text-amber-500" />
</span>
                )}
              </div>
            ))}
            {myTeam.member_count < minSize && (
              <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-700">
                Share your Team ID with {minSize - myTeam.member_count} more
                member{minSize - myTeam.member_count > 1 ? 's' : ''} to meet
                the minimum team size.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Browse teams */}
      {!myTeam && view === 'browse' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Search teams..."
              className="input pl-9"
            />
          </div>

          {filteredTeams.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <Users className="h-9 w-9 text-slate-300" />
              <p className="text-sm text-slate-500">
                {teamSearch
                  ? 'No teams match your search.'
                  : 'No teams yet. Create the first one!'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTeams.map((team) => {
                const full = team.member_count >= maxSize;
                return (
                  <div
                    key={team.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {team.team_name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {team.member_count}/{maxSize} members
                        {full && (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">
                            Full
                          </span>
                        )}
                      </p>
                      <div className="mt-2 flex gap-1">
                        {team.members.slice(0, 5).map((m) => (
                          <div
                            key={m.student_id}
                            title={m.student_name}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700 ring-1 ring-white"
                          >
                            {m.student_name.charAt(0).toUpperCase()}
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleJoinTeam(team.id)}
                      disabled={full || actionLoading}
                      className="btn-primary shrink-0 text-sm"
                    >
                      {actionLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserCheck className="h-4 w-4" />
                      )}
                      Join
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create team */}
      {!myTeam && view === 'create' && (
        <div className="space-y-4">
          <div>
            <label className="label">Team Name *</label>
            <input
              type="text"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="Enter your team name"
              className="input"
              maxLength={80}
            />
          </div>

          <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            <p className="font-medium">What happens next?</p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-xs">
              <li>You become the team leader.</li>
              <li>
                Share your Team ID with teammates so they can join from "Browse
                Teams".
              </li>
              <li>
                You need at least {minSize} members (including yourself) to
                participate.
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => void handleCreateTeam()}
            disabled={!newTeamName.trim() || actionLoading}
            className="btn-primary"
          >
            {actionLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Create Team &amp; Register
          </button>
        </div>
      )}
    </div>
  );
}
