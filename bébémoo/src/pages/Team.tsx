import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import FarmHeader from "../components/FarmHeader";
import { getToken } from "../Auth";
import { approveMember, deleteMember, getTeam, setMemberActive, type TeamMember } from "../api";
import { useMe } from "../useMe";
import "../css/Cow.css";

const ROLE_LABEL = { admin: "Admin", user: "User", visitor: "Visitor" } as const;

// The users of the farm. The admin can deactivate (and reactivate) or delete their accounts.
export default function Team() {
  const loggedIn = getToken() !== null;
  const { me, error: meError } = useMe();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const isAdmin = me?.role === "admin" && me.farm_id !== null;
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    getTeam()
      .then((list) => {
        if (!cancelled) setMembers(list);
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const toggleActive = async (member: TeamMember) => {
    setBusyId(member.user_id);
    setActionError("");
    try {
      const updated = await setMemberActive(member.user_id, !member.active);
      setMembers((list) => list?.map((m) => (m.user_id === updated.user_id ? updated : m)) ?? null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Something went wrong");
    }
    setBusyId(null);
  };

  const accept = async (member: TeamMember) => {
    setBusyId(member.user_id);
    setActionError("");
    try {
      const updated = await approveMember(member.user_id);
      setMembers((list) => list?.map((m) => (m.user_id === updated.user_id ? updated : m)) ?? null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Something went wrong");
    }
    setBusyId(null);
  };

  const remove = async (member: TeamMember) => {
    const question = member.approved
      ? `Delete the account of ${member.firstname} ${member.lastname}? This cannot be undone.`
      : `Refuse the request of ${member.firstname} ${member.lastname}? The account will be deleted.`;
    if (!window.confirm(question)) return;
    setBusyId(member.user_id);
    setActionError("");
    try {
      await deleteMember(member.user_id);
      setMembers((list) => list?.filter((m) => m.user_id !== member.user_id) ?? null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Something went wrong");
    }
    setBusyId(null);
  };

  const error = meError || loadError;

  return (
    <div className="fd">
      <FarmHeader farmName={me?.farm?.name} />

      <main className="fd-main">
        <div className="fd-hello">
          <h1>Team</h1>
          <p className="fd-muted">{members ? `${members.length} in ${me?.farm?.name ?? "your farm"}` : " "}</p>
        </div>

        {error && (
          <p className="fd-error" role="alert">
            {error}
          </p>
        )}
        {me && !isAdmin && <p className="fd-muted">Only the admin of the farm can manage the team.</p>}
        {isAdmin && !error && !members && <p className="fd-muted">Loading...</p>}
        {actionError && (
          <p className="fd-error" role="alert">
            {actionError}
          </p>
        )}

        {members && (
          <ul className="fd-list">
            {[...members].sort((a, b) => Number(a.approved) - Number(b.approved)).map((member) => { // pending requests first
              const isSelf = member.user_id === me?.user_id;
              const canManage = !isSelf && member.role !== "admin"; // same rules as the server
              return (
                <li key={member.user_id} className={"fd-member" + (member.active ? "" : " fd-off")}>
                  <div className="fd-member-info">
                    <span className="fd-row-tag">
                      {member.firstname} {member.lastname}
                      {isSelf && <span className="fd-muted"> (you)</span>}
                    </span>
                    <span className="fd-muted fd-member-user">@{member.username}</span>
                  </div>
                  <span className="fd-pill">{ROLE_LABEL[member.role]}</span>
                  {!member.approved && <span className="fd-pill fd-pill-sold">Waiting for approval</span>}
                  {member.approved && !member.active && <span className="fd-pill fd-pill-sold">Deactivated</span>}

                  {canManage && !member.approved && (
                    <div className="fd-sheet-actions">
                      <button type="button" className="fd-btn" disabled={busyId === member.user_id} onClick={() => accept(member)}>
                        Accept
                      </button>
                      <button type="button" className="fd-btn fd-danger" disabled={busyId === member.user_id} onClick={() => remove(member)}>
                        Refuse
                      </button>
                    </div>
                  )}

                  {canManage && member.approved && (
                    <div className="fd-sheet-actions">
                      <button type="button" className="fd-btn" disabled={busyId === member.user_id} onClick={() => toggleActive(member)}>
                        {member.active ? "Deactivate" : "Reactivate"}
                      </button>
                      <button type="button" className="fd-btn fd-danger" disabled={busyId === member.user_id} onClick={() => remove(member)}>
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
