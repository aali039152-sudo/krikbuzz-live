
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const User = require("./models/User");
const Ball = require("./models/Ball");
const Prediction = require("./models/Prediction");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;
const MATCH_ID = "demo-match-4";

if (!process.env.MONGODB_URI || !JWT_SECRET) {
  console.error("MongoDB URI or JWT_SECRET missing in .env");
  process.exit(1);
}

const allowedOrigins = [
  "http://localhost:5173",
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "20kb" }));

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "Authorization"]
  }
});

// ===============================
// HEALTH CHECK
// ===============================

app.get("/", (req, res) => {
  res.send("Krikbuzz Live Backend is Running!");
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// ===============================
// AUTHENTICATION
// ===============================

function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Access denied. Please login."
    });
  }

  try {
    const token = authHeader.split(" ")[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
}

function verifyAdmin(req, res, next) {
  if (!req.user || req.user.role !== "Admin") {
    return res.status(403).json({
      message: "Access denied. Admin only."
    });
  }

  next();
}

// ===============================
// CREATE ADMIN ACCOUNT
// ===============================

async function createAdminUser() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.log("Admin credentials not configured.");
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  let admin = await User.findOne({
    email: normalizedEmail
  });

  if (admin) {
    if (admin.role !== "Admin") {
      admin.role = "Admin";
      await admin.save();
    }

    console.log("Admin account already exists.");
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await User.create({
    name: "Admin",
    email: normalizedEmail,
    password: hashedPassword,
    role: "Admin"
  });

  console.log("Admin account created successfully.");
}

// ===============================
// MATCH DATA
// ===============================

async function getMatchData() {
  const latestBall = await Ball.findOne({
    matchId: MATCH_ID
  }).sort({ seq: -1 });

  if (!latestBall) {
    return {
      matchId: MATCH_ID,
      team1: "India",
      team2: "Australia",
      score: "0/0",
      overs: "0.0",
      status: "LIVE"
    };
  }

  const completed =
    latestBall.seq >= 120 ||
    latestBall.wickets >= 10;

  return {
    matchId: MATCH_ID,
    team1: "India",
    team2: "Australia",
    score: `${latestBall.totalRuns}/${latestBall.wickets}`,
    overs: `${latestBall.over + (latestBall.ball === 6 ? 1 : 0)}.${latestBall.ball === 6 ? 0 : latestBall.ball}`,
    status: completed ? "COMPLETED" : "LIVE"
  };
}

// ===============================
// ALL MATCHES API
// ===============================

app.get("/api/matches", async (req, res) => {
  try {
    const match = await getMatchData();
    res.json(match);
  } catch (error) {
    console.error("Matches API error:", error.message);
    res.status(500).json({
      message: "Could not fetch matches"
    });
  }
});

// ===============================
// LIVE MATCH API
// ===============================

app.get("/api/match", verifyToken, async (req, res) => {
  try {
    const match = await getMatchData();
    res.json(match);
  } catch (error) {
    res.status(500).json({
      message: "Could not fetch live match"
    });
  }
});

// ===============================
// BALL HISTORY API
// ===============================

app.get("/api/matches/:id/balls", async (req, res) => {
  try {
    const since = Math.max(
      0,
      Number(req.query.since) || 0
    );

    const balls = await Ball.find({
      matchId: req.params.id,
      seq: { $gt: since }
    })
      .sort({ seq: 1 })
      .limit(100);

    res.json(balls);
  } catch (error) {
    console.error("Ball history error:", error.message);

    res.status(500).json({
      message: "Could not fetch ball history"
    });
  }
});

// ===============================
// SIGNUP API
// ===============================

app.post(
  ["/api/signup", "/api/auth/signup"],
  async (req, res) => {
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

      const existingUser = await User.findOne({
        email: normalizedEmail
      });

      if (existingUser) {
        return res.status(409).json({
          message: "Email already registered"
        });
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const newUser = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: "Fan"
      });

      const token = jwt.sign(
        {
          id: newUser._id.toString(),
          role: newUser.role
        },
        JWT_SECRET,
        { expiresIn: "1h" }
      );

      res.status(201).json({
        message: "Signup successful!",
        token,
        user: {
          id: newUser._id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role
        }
      });

    } catch (error) {
      console.error("Signup error:", error.message);

      if (error.code === 11000) {
        return res.status(409).json({
          message: "Email already registered"
        });
      }

      res.status(500).json({
        message: "Signup failed"
      });
    }
  }
);

// ===============================
// LOGIN API
// ===============================

app.post(
  ["/api/login", "/api/auth/login"],
  async (req, res) => {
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

      const user = await User.findOne({
        email: normalizedEmail
      });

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
          id: user._id.toString(),
          role: user.role
        },
        JWT_SECRET,
        { expiresIn: "1h" }
      );

      res.json({
        message: "Login successful!",
        token,
        user: {
          id: user._id,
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
  }
);

// ===============================
// PREDICTIONS API
// ===============================

app.post("/api/predictions", verifyToken, async (req, res) => {
  try {
    const { matchId, innings, over, bucket } = req.body;

    const selectedInnings = Number(innings) || 1;
    const selectedOver = Number(over);

    if (
      !["0-5", "6-10", "11+"].includes(bucket) ||
      !Number.isInteger(selectedOver) ||
      selectedOver < 1 ||
      selectedOver > 20 ||
      ![1, 2].includes(selectedInnings)
    ) {
      return res.status(400).json({
        message: "Invalid prediction details"
      });
    }

    const prediction = await Prediction.create({
      userId: req.user.id,
      matchId: matchId || MATCH_ID,
      innings: selectedInnings,
      over: selectedOver,
      bucket
    });

    res.status(201).json({
      message: "Prediction submitted successfully!",
      prediction
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "You have already predicted for this over."
      });
    }

    console.error("Prediction error:", error.message);

    res.status(500).json({
      message: "Could not save prediction"
    });
  }
});

// ===============================
// ADMIN DASHBOARD API
// ===============================

app.get(
  "/api/admin/dashboard",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const totalUsers = await User.countDocuments();
      const totalPredictions = await Prediction.countDocuments();

      res.json({
        message: "Welcome to Admin Dashboard",
        totalUsers,
        totalPredictions
      });

    } catch (error) {
      console.error("Admin dashboard error:", error.message);

      res.status(500).json({
        message: "Could not load admin dashboard"
      });
    }
  }
);

// ===============================
// SOCKET.IO FAN CHAT
// ===============================

io.on("connection", async (socket) => {
  console.log("A fan connected:", socket.id);

  try {
    socket.emit("scoreUpdate", await getMatchData());
  } catch (error) {
    console.error("Initial score error:", error.message);
  }

  socket.on("chatMessage", (message) => {
    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      return;
    }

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

// ===============================
// T20 LIVE SCORE SIMULATOR
// ===============================

function startSimulator() {
  let processing = false;

  const timer = setInterval(async () => {
    if (processing) return;

    processing = true;

    try {
      const latestBall = await Ball.findOne({
        matchId: MATCH_ID
      }).sort({ seq: -1 });

      const seq = latestBall ? latestBall.seq : 0;
      const totalRuns = latestBall ? latestBall.totalRuns : 0;
      const wickets = latestBall ? latestBall.wickets : 0;

      if (seq >= 120 || wickets >= 10) {
        clearInterval(timer);
        console.log("T20 innings completed.");
        return;
      }

      // Simple demo delivery simulation
      const outcome = Math.random() * 100;

      let runs = 0;
      let wicket = false;

      if (outcome < 5) {
        wicket = true;
      } else if (outcome < 40) {
        runs = 0;
      } else if (outcome < 75) {
        runs = 1;
      } else if (outcome < 88) {
        runs = 2;
      } else if (outcome < 96) {
        runs = 4;
      } else {
        runs = 6;
      }

      const nextSeq = seq + 1;
      const nextRuns = totalRuns + runs;
      const nextWickets = wickets + (wicket ? 1 : 0);

      const over = Math.floor((nextSeq - 1) / 6);
      const ball = ((nextSeq - 1) % 6) + 1;

      const completed =
        nextSeq >= 120 ||
        nextWickets >= 10;

      const ballData = await Ball.create({
        matchId: MATCH_ID,
        seq: nextSeq,
        innings: 1,
        over,
        ball,
        runs,
        totalRuns: nextRuns,
        wickets: nextWickets,
        commentary: wicket
          ? "Wicket!"
          : `${runs} run(s) scored`
      });

      const update = {
        matchId: MATCH_ID,
        team1: "India",
        team2: "Australia",
        score: `${nextRuns}/${nextWickets}`,
        overs: `${over + (ball === 6 ? 1 : 0)}.${ball === 6 ? 0 : ball}`,
        status: completed ? "COMPLETED" : "LIVE",
        ball: ballData
      };

      io.emit("scoreUpdate", update);

      console.log(
        "New ball:",
        update.score,
        update.overs
      );

      if (completed) {
        clearInterval(timer);
        console.log("T20 innings completed.");
      }

    } catch (error) {
      console.error("Simulator error:", error.message);
    } finally {
      processing = false;
    }
  }, 5000);
}

// ===============================
// AI CRICKET ASSISTANT
// ===============================

app.post("/api/ask-match", async (req, res) => {
  try {
    const { question } = req.body;

    if (
      typeof question !== "string" ||
      !question.trim()
    ) {
      return res.status(400).json({
        answer: "Please enter a question."
      });
    }

    const match = await getMatchData();

    const answer =
      `Current match update: ${match.team1} are at ${match.score} in ${match.overs} overs against ${match.team2}. Match status: ${match.status}.`;

    res.json({ answer });

  } catch (error) {
    console.error("AI Assistant error:", error.message);

    res.status(500).json({
      answer: "Could not fetch match information."
    });
  }
});

// ===============================
// START SERVER
// ===============================

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Connected Successfully!");

    await createAdminUser();

    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);

      startSimulator();
    });

  } catch (error) {
    console.error("Server startup error:", error.message);
    process.exit(1);
  }
}

startServer();
