
import { useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

function App() {
  const [serverStatus, setServerStatus] = useState("Checking...");
  const [match, setMatch] = useState(null);
  const [prediction, setPrediction] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [page, setPage] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [adminData, setAdminData] = useState(null);
  const [adminMessage, setAdminMessage] = useState("");
  const socketRef = useRef(null);

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("user")) || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    fetch(`${API}/`)
      .then(res => res.text())
      .then(setServerStatus)
      .catch(() => setServerStatus("Backend Offline"));

    fetch(`${API}/api/matches`)
      .then(res => {
        if (!res.ok) throw new Error("Match loading failed");
        return res.json();
      })
      .then(setMatch)
      .catch(console.error);

    const socket = io(API);
    socketRef.current = socket;

    socket.on("chatMessage", data => {
      setMessages(prev => [...prev, data]);
    });

    socket.on("scoreUpdate", data => {
      setMatch(data);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const handleAuth = async () => {
    setAuthMessage("Please wait...");

    const endpoint = page === "signup" ? "signup" : "login";
    const body = page === "signup"
      ? { name, email, password }
      : { email, password };

    try {
      const response = await fetch(`${API}/api/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (!response.ok) {
        setAuthMessage(data.message || "Something went wrong");
        return;
      }

      if (page === "login") {
        sessionStorage.setItem("token", data.token);
        sessionStorage.setItem("user", JSON.stringify(data.user));
        setUser(data.user);
        setAuthMessage("Login successful!");
      } else {
        setAuthMessage("Signup successful! Please login.");
        setPage("login");
        setPassword("");
      }
    } catch {
      setAuthMessage("Backend connection failed");
    }
  };

  const logout = () => {
    sessionStorage.clear();
    setUser(null);
    setPage("login");
    setPassword("");
    setMatch(null);
  };

  const sendMessage = () => {
    if (chatInput.trim() && socketRef.current) {
      socketRef.current.emit("chatMessage", chatInput);
      setChatInput("");
    }
  };

 const submitPrediction = async () => {
  if (!prediction) {
    alert("Please select a prediction");
    return;
  }

  if (match?.status === "COMPLETED") {
    alert("Match completed. Prediction is closed.");
    return;
  }

  const token = sessionStorage.getItem("token");
  const currentOver = Number.parseInt(match?.overs || "0", 10);
  const nextOver = currentOver + 1;

  try {
    const response = await fetch(`${API}/api/predictions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        matchId: match?.matchId || "demo-match-3",
        innings: 1,
        over: nextOver,
        bucket: prediction
      })
    });

    const data = await response.json();
    alert(data.message || "Prediction submitted");
  } catch (error) {
    alert("Prediction failed. Check backend connection.");
  }
};

  const askAI = async () => {
    if (!aiQuestion.trim()) return;

    try {
      const response = await fetch(`${API}/api/ask-match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: aiQuestion })
      });

      const data = await response.json();
      setAiAnswer(data.answer || "No answer available.");
    } catch {
      setAiAnswer("AI Assistant is unavailable.");
    }
  };

  const loadAdminDashboard = async () => {
    const token = sessionStorage.getItem("token");

    try {
      const response = await fetch(`${API}/api/admin/dashboard`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const data = await response.json();

      if (!response.ok) {
        setAdminMessage(data.message || "Access denied");
        return;
      }

      setAdminData(data);
      setAdminMessage("");
    } catch {
      setAdminMessage("Unable to load Admin Dashboard");
    }
  };

  if (!user) {
    return (
      <div className="auth-container">
        <h1>🏏 KRIKBUZZ LIVE</h1>
        <h2>{page === "signup" ? "Create Account" : "Fan Login"}</h2>

        {page === "signup" && (
          <input
            placeholder="Your Name"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        )}

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={e => setEmail(e.target.value)}
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
        />

        <button onClick={handleAuth}>
          {page === "signup" ? "Sign Up" : "Login"}
        </button>

        <p>{authMessage}</p>

        {page === "login" ? (
          <p>
            New fan?{" "}
            <button onClick={() => {
              setPage("signup");
              setAuthMessage("");
            }}>
              Create Account
            </button>
          </p>
        ) : (
          <p>
            Already registered?{" "}
            <button onClick={() => {
              setPage("login");
              setAuthMessage("");
            }}>
              Login
            </button>
          </p>
        )}
      </div>
    );
  }

  if (page === "admin") {
    return (
      <div className="match">
        <h1>Admin Dashboard</h1>
        <p>Welcome, {user.name}</p>
        {adminMessage && <p>{adminMessage}</p>}

        {adminData && (
          <>
            <h2>Total Users: {adminData.totalUsers}</h2>
            <h2>Total Predictions: {adminData.totalPredictions}</h2>
            <p>{adminData.message}</p>
          </>
        )}

        <button onClick={loadAdminDashboard}>Refresh Dashboard</button>
        <button onClick={() => setPage("home")}>Back to Home</button>
      </div>
    );
  }

  return (
    <div>
      <header>
        <h1>🏏 KRIKBUZZ LIVE</h1>
        <p>Live Cricket. Real-Time Action. AI Insights.</p>
        <p>Welcome, {user.name} ({user.role})</p>
        <button onClick={logout}>Logout</button>
      </header>

      <nav>
        <span onClick={() => setPage("home")}>Home</span>
        <span>Live Matches</span>
        <span>Predictions</span>
        <span>Fan Chat</span>
        <span>AI Assistant</span>

        {user.role === "Admin" && (
          <button onClick={() => {
            setPage("admin");
            loadAdminDashboard();
          }}>
            Admin Dashboard
          </button>
        )}
      </nav>

      <main>
        <p>Backend: {serverStatus}</p>

        <h2>Live Match Centre</h2>
        <div className="match">
          {match ? (
            <>
              <span className="live">● {match.status}</span>
              <h3>{match.team1} 🇮🇳 vs 🇦🇺 {match.team2}</h3>
              <h1>{match.score}</h1>
              <h3>{match.overs} Overs</h3>
            </>
          ) : (
            <p>Loading match...</p>
          )}
        </div>

        <h2>Next Over Prediction</h2>
        <div className="match">
          <p>Predict India's next over runs:</p>
          {["0-5", "6-10", "11+"].map(option => (
            <button
              key={option}
              onClick={() => setPrediction(option)}
            >
              {option} Runs
            </button>
          ))}

          {prediction && (
            <>
              <h3>Your Prediction: {prediction} Runs</h3>
              <button onClick={submitPrediction}>
                Submit Prediction
              </button>
            </>
          )}
        </div>

        <h2>Fan Chat</h2>
        <div className="match">
          {messages.map((msg, index) => (
            <p key={index}>
              <strong>{msg.user}:</strong> {msg.message}
              <small> ({msg.time})</small>
            </p>
          ))}

          <input
            placeholder="Write your message..."
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") sendMessage();
            }}
          />
          <button onClick={sendMessage}>Send Message</button>
        </div>

        <h2>AI Cricket Assistant</h2>
        <div className="match">
          <input
            placeholder="Ask about the match..."
            value={aiQuestion}
            onChange={e => setAiQuestion(e.target.value)}
          />
          <button onClick={askAI}>Ask the Match AI</button>
          {aiAnswer && <p>{aiAnswer}</p>}
        </div>
      </main>

      <footer>© 2026 Krikbuzz Live</footer>
    </div>
  );
}

export default App;
