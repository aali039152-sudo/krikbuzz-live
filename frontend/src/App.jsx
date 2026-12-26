
import { useEffect, useState, useRef } from 'react'
import { io } from 'socket.io-client'
import './App.css'

function App() {
  const [serverStatus, setServerStatus] = useState("Checking...")
  const [match, setMatch] = useState(null)
  const [prediction, setPrediction] = useState(null)
  const [chatInput, setChatInput] = useState("")
  const [messages, setMessages] = useState([])
  const [aiQuestion, setAiQuestion] = useState("")
  const [aiAnswer, setAiAnswer] = useState("")
  const [page, setPage] = useState("login")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [user, setUser] = useState(() => {
    const savedUser = sessionStorage.getItem("user")
    return savedUser ? JSON.parse(savedUser) : null
  })
  const [authMessage, setAuthMessage] = useState("")
  const socketRef = useRef(null)

  useEffect(() => {
    fetch("http://localhost:5000/")
      .then(res => res.text())
      .then(data => setServerStatus(data))
      .catch(() => setServerStatus("Backend Offline"))

    const savedToken = sessionStorage.getItem("token")

    if (savedToken) {
      fetch("http://localhost:5000/api/match", {
        headers: {
          Authorization: `Bearer ${savedToken}`
        }
      })
        .then(res => {
          if (!res.ok) throw new Error("Authentication failed")
          return res.json()
        })
        .then(data => setMatch(data))
        .catch(error => console.log(error))
    }

    const socket = io("http://localhost:5000")
    socketRef.current = socket

    socket.on("chatMessage", data => {
      setMessages(prev => [...prev, data])
    })

    socket.on("scoreUpdate", data => {
      setMatch(data)
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  const handleAuth = async () => {
    setAuthMessage("Please wait...")

    const endpoint = page === "signup" ? "signup" : "login"

    const body = page === "signup"
      ? { name, email, password }
      : { email, password }

    try {
      const response = await fetch(
        `http://localhost:5000/api/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(body)
        }
      )

      const data = await response.json()

      if (!response.ok) {
        setAuthMessage(data.message || "Something went wrong")
        return
      }

      if (page === "login") {
        sessionStorage.setItem("token", data.token)
        sessionStorage.setItem("user", JSON.stringify(data.user))

        setUser(data.user)
        setAuthMessage("Login successful!")
      } else {
        setAuthMessage("Signup successful! Please login.")
        setPage("login")
        setPassword("")
      }
    } catch (error) {
      console.log(error)
      setAuthMessage("Backend connection failed")
    }
  }

  const logout = () => {
    sessionStorage.removeItem("token")
    sessionStorage.removeItem("user")
    setUser(null)
    setMatch(null)
    setAuthMessage("")
    setPage("login")
    setEmail("")
    setPassword("")
  }

  const sendMessage = () => {
    if (chatInput.trim() && socketRef.current) {
      socketRef.current.emit("chatMessage", chatInput)
      setChatInput("")
    }
  }

  const submitPrediction = () => {
    if (prediction === null) return

    const token = sessionStorage.getItem("token")

    fetch("http://localhost:5000/api/predictions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ runs: prediction })
    })
      .then(res => res.json())
      .then(data => alert(data.message))
      .catch(() => alert("Prediction failed"))
  }

  const askAI = async () => {
    if (!aiQuestion.trim()) return

    try {
      const response = await fetch(
        "http://localhost:5000/api/ask-match",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ question: aiQuestion })
        }
      )

      const data = await response.json()
      setAiAnswer(data.answer)
    } catch {
      setAiAnswer("AI Assistant is unavailable.")
    }
  }

  if (!user) {
    return (
      <div className="auth-container">
        <h1>🏏 KRIKBUZZ LIVE</h1>

        <h2>
          {page === "signup" ? "Create Account" : "Fan Login"}
        </h2>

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
              setPage("signup")
              setAuthMessage("")
            }}>
              Create Account
            </button>
          </p>
        ) : (
          <p>
            Already registered?{" "}
            <button onClick={() => {
              setPage("login")
              setAuthMessage("")
            }}>
              Login
            </button>
          </p>
        )}
      </div>
    )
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
        <span>Home</span>
        <span>Live Matches</span>
        <span>Predictions</span>
        <span>Fan Chat</span>
        <span>AI Assistant</span>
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
              <p>{match.team2}: Yet to Bat</p>
            </>
          ) : (
            <p>Loading match...</p>
          )}
        </div>

        <h2>Next Over Prediction</h2>

        <div className="match">
          <p>Predict India's next over runs:</p>

          <button onClick={() => setPrediction(4)}>4 Runs</button>
          <button onClick={() => setPrediction(6)}>6 Runs</button>
          <button onClick={() => setPrediction(10)}>10 Runs</button>

          {prediction !== null && (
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
              if (e.key === "Enter") sendMessage()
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

          {aiAnswer && (
            <div>
              <h3>AI Answer:</h3>
              <p>{aiAnswer}</p>
            </div>
          )}
        </div>
      </main>

      <footer>© 2026 Krikbuzz Live</footer>
    </div>
  )
}

export default App
