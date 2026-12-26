
require("dotenv").config();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

let users = [];
let predictions = [];

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error("JWT_SECRET is missing in backend/.env");
  process.exit(1);
}

// Verify JWT Token
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Access denied. Please login."
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const verified = jwt.verify(token, JWT_SECRET);
    req.user = verified;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
}

// Verify Admin Role
function verifyAdmin(req, res, next) {
  if (!req.user || req.user.role !== "Admin") {
    return res.status(403).json({
      message: "Access denied. Admin only."
    });
  }

  next();
}

// Create Admin Account
async function createAdminUser() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.log("Admin credentials not configured.");
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingAdmin = users.find(
    user => user.email === normalizedEmail
  );

  if (existingAdmin) return;

  const hashedPassword = await bcrypt.hash(password, 10);

  users.push({
    id: Date.now(),
    name: "Admin",
    email: normalizedEmail,
    password: hashedPassword,
    role: "Admin"
  });

  console.log("Admin account created successfully.");
}

// Socket.IO Setup
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});

// Test API
app.get("/", (req, res) => {
  res.send("Krikbuzz Live Backend is Running!");
});

// Live Match API
app.get("/api/match", verifyToken, (req, res) => {
  res.json({
    team1: "India",
    team2: "Australia",
    score: "156/3",
    overs: "18.2",
    status: "LIVE"
  });
});

// Predictions API
app.post("/api/predictions", verifyToken, (req, res) => {
  const { runs } = req.body;

  if (![4, 6, 10].includes(runs)) {
    return res.status(400).json({
      message: "Invalid prediction"
    });
  }

  predictions.push({
    userId: req.user.id,
    runs
  });

  res.json({
    message: "Prediction submitted successfully!",
    prediction: runs
  });
});

// Admin Dashboard API
app.get(
  "/api/admin/dashboard",
  verifyToken,
  verifyAdmin,
  (req, res) => {
    res.json({
      message: "Welcome to Admin Dashboard",
      totalUsers: users.length,
      totalPredictions: predictions.length
    });
  }
);

// Socket.IO Connection and Fan Chat
io.on("connection", (socket) => {
  console.log("A fan connected:", socket.id);

  socket.on("chatMessage", (message) => {
    if (typeof message !== "string" || !message.trim()) return;

    io.emit("chatMessage", {
      user: "Fan",
      message: message.trim().slice(0, 500),
      time: new Date().toLocaleTimeString()
    });
  });

  socket.on("disconnect", () => {
    console.log("A fan disconnected:", socket.id);
  });
});

// Automatic Live Score Updates
setInterval(() => {
  io.emit("scoreUpdate", {
    team1: "India",
    team2: "Australia",
    score: "157/3",
    overs: "18.3",
    status: "LIVE"
  });
}, 5000);

// AI Cricket Assistant
app.post("/api/ask-match", (req, res) => {
  const { question } = req.body;

  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({
      answer: "Please enter a question."
    });
  }

  const match = {
    team1: "India",
    team2: "Australia",
    score: "157/3",
    overs: "18.3",
    status: "LIVE"
  };

  const answer = `Current match update: ${match.team1} are at ${match.score} in ${match.overs} overs against ${match.team2}. Match status: ${match.status}.`;

  res.json({ answer });
});

// User Signup API
app.post("/api/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "All fields are required"
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = users.find(
      user => user.email === normalizedEmail
    );

    if (existingUser) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      id: Date.now(),
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "Fan"
    };

    users.push(newUser);

    res.status(201).json({
      message: "Signup successful!",
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role
      }
    });

  } catch (error) {
    console.error("Signup error:", error.message);

    res.status(500).json({
      message: "Signup failed"
    });
  }
});

// User Login API
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Email and password are required"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = users.find(
      user => user.email === normalizedEmail
    );

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.json({
      message: "Login successful!",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Login error:", error.message);

    res.status(500).json({
      message: "Login failed"
    });
  }
});

// Start Server
const PORT = process.env.PORT || 5000;

createAdminUser()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch(error => {
    console.error("Admin setup failed:", error);
    process.exit(1);
  });
