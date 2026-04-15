import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import {
  subscribeToGame,
  subscribeToTeams,
  updateGame,
  startGame,
  advanceRound,
  processRound,
} from "../lib/firebase";
import Leaderboard from "../components/Leaderboard";

export default function AdminPage() {
  const router = useRouter();
  const { gameId } = router.query;
  const [game, setGame] = useState(null);
  const [teams, setTeams] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [totalRounds, setTotalRounds] = useState(5);

  useEffect(() => {
    if (!gameId) return;
    const unsub1 = subscribeToGame(gameId, setGame);
    const unsub2 = subscribeToTeams(gameId, setTeams);
    return () => { unsub1(); unsub2(); };
  }, [gameId]);

  if (!game) return <div className="container"><p>Loading...</p></div>;

  const totalPlayers = teams.reduce((sum, t) => sum + t.players.length, 0);
  const allInvested = teams.every((t) =>
    t.players.every((p) => p.invested)
  );

  async function handleStart() {
    await updateGame(gameId, { totalRounds });
    await startGame(gameId);
  }

  async function handleProcessAndAdvance() {
    setProcessing(true);
    try {
      await processRound(gameId);
      await advanceRound(gameId);
    } catch (e) {
      console.error(e);
    }
    setProcessing(false);
  }

  async function handleSetRounds(val) {
    const n = Math.max(1, Math.min(20, parseInt(val) || 5));
    setTotalRounds(n);
  }

  return (
    <div className="container">
      <div className="admin-panel">
        <h1>Admin Panel</h1>
        <div className="game-code-display">
          Game Code: <span className="code">{gameId}</span>
        </div>

        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-value">{teams.length}</div>
            <div className="stat-label">Teams</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{totalPlayers}</div>
            <div className="stat-label">Players</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{game.status}</div>
            <div className="stat-label">Status</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">
              {game.currentRound} / {game.totalRounds}
            </div>
            <div className="stat-label">Round</div>
          </div>
        </div>

        {game.status === "lobby" && (
          <div className="admin-controls">
            <div className="form-group">
              <label>Number of Rounds</label>
              <input
                type="number"
                value={totalRounds}
                onChange={(e) => handleSetRounds(e.target.value)}
                min={1}
                max={20}
              />
            </div>
            <button
              className="btn btn-primary full-width"
              onClick={handleStart}
              disabled={teams.length === 0}
            >
              Start Game
            </button>
          </div>
        )}

        {game.status === "playing" && (
          <div className="admin-controls">
            <div className="round-info">
              <h3>Round {game.currentRound}</h3>
              <p>
                Demand: <strong>{game.demandSequence[game.currentRound - 1]}</strong>
              </p>
              <p>
                Investments submitted:{" "}
                {allInvested ? (
                  <span className="badge badge-green">All Done</span>
                ) : (
                  <span className="badge badge-yellow">Waiting...</span>
                )}
              </p>
            </div>
            <button
              className="btn btn-primary full-width"
              onClick={handleProcessAndAdvance}
              disabled={processing}
            >
              {processing ? "Processing..." : "Process Round & Advance"}
            </button>
          </div>
        )}

        {game.status === "finished" && (
          <div className="admin-controls">
            <h2>Game Over!</h2>
          </div>
        )}

        <h2>Teams</h2>
        <div className="teams-list">
          {teams.map((team) => (
            <div key={team.id} className="team-card">
              <h3>{team.teamName}</h3>
              <p className="team-score">Score: {team.totalScore || 0}</p>
              <div className="players-list">
                {team.players.map((p, i) => (
                  <div key={i} className="player-tag">
                    <span className={`role-badge role-${p.role.toLowerCase()}`}>
                      {p.role}
                    </span>
                    {p.name}
                    {p.invested && <span className="check">&#10003;</span>}
                  </div>
                ))}
                {team.players.length < 4 && (
                  <div className="player-tag empty">
                    {4 - team.players.length} slot(s) open
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {teams.length > 0 && <Leaderboard teams={teams} />}
      </div>
    </div>
  );
}
