const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  matchId: {
    type: String,
    required: true
  },
  innings: {
    type: Number,
    default: 1
  },
  over: {
    type: Number,
    required: true
  },
  bucket: {
    type: String,
    enum: ["0-5", "6-10", "11+"],
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

predictionSchema.index(
  { userId: 1, matchId: 1, innings: 1, over: 1 },
  { unique: true }
);

module.exports = mongoose.model("Prediction", predictionSchema);