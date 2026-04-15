import { useState } from "react";
import { useRouter } from "next/router";

export default function Home() {
  const router = useRouter();

  const [screen, setScreen] = useState("home");
  const [playerName, setPlayerName] = useState("");
  const [gameId, setGameId] = useState("");
  const [error, setError] = useState("");

  // 🔥 WORKING CREATE GAME (NO FIREBASE)
  function handleCreateGame() {
    if (!playerName.trim()) {
      setError("Enter your name");
      return;
    }

    const id = Math.random().toString(36).substring(2, 8).toUpperCase();

    localStorage.setItem("playerName", playerName);
    localStorage.setItem("gameId", id);
    localStorage.setItem("isHost", "true");

    router.push(`/admin?gameId=${id}`);
  }

  function handleJoinGame() {
    if (!playerName.trim() || !gameId.trim()) {
      setError("Enter your name and game code");
      return;
    }

    localStorage.setItem("playerName", playerName);
    localStorage.setItem("gameId", gameId.toUpperCase());

    router.push(`/lobby?gameId=${gameId.toUpperCase()}`);
  }

  return (
    <div style={{ padding: "30px", maxWidth: "400px", margin: "auto" }}>
      <h1>Supply Chain Game</h1>
      <p>Multiplayer classroom simulation</p>

      {error && <p style={{ color: "red" }}>{error}</p>}

      <div style={{ marginBottom: "15px" }}>
        <label>Your Name</label>
        <input
          type="text"
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="Enter your name"
          style={{ width: "100%", padding: "8px" }}
        />
      </div>

      {screen === "home" && (
        <div>
          <button onClick={() => setScreen("create")} style={{ marginRight: "10px" }}>
            Host Game
          </button>
          <button onClick={() => setScreen("join")}>
            Join Game
          </button>
        </div>
      )}

      {screen === "create" && (
        <div>
          <button onClick={handleCreateGame} style={{ width: "100%", marginTop: "10px" }}>
            Create Game Room
          </button>
          <button onClick={() => setScreen("home")} style={{ marginTop: "10px" }}>
            Back
          </button>
        </div>
      )}

      {screen === "join" && (
        <div>
          <div style={{ marginTop: "10px" }}>
            <label>Game Code</label>
            <input
              type="text"
              value={gameId}
              onChange={(e) => setGameId(e.target.value.toUpperCase())}
              placeholder="ABC123"
              style={{ width: "100%", padding: "8px" }}
            />
          </div>

          <button onClick={handleJoinGame} style={{ width: "100%", marginTop: "10px" }}>
            Join Game
          </button>

          <button onClick={() => setScreen("home")} style={{ marginTop: "10px" }}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}