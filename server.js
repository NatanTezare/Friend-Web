require("dotenv").config();
const express = require("express");
const mysql = require("mysql2");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const bodyParser = require("body-parser");

const app = express();
const port = 3000;

app.use(express.json());
app.use(bodyParser.urlencoded({ extended: true }));

// MySQL Connection
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "Natan@123",
  database: "FriendConnectDB",
});

db.connect((err) => {
  if (err) {
    console.error("❌ MySQL Connection Failed:", err.message);
  } else {
    console.log("✅ Connected to MySQL Database!");
  }
});

// Middleware: Verify Token
const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Access denied. Token missing." });
  }

  const token = authHeader.split(" ")[1];
  try {
    const verified = jwt.verify(token, process.env.JWT_SECRET);
    req.user = verified;
    next();
  } catch (err) {
    res.status(401).json({ error: "Invalid token." });
  }
};

// Middleware: Verify Admin
const verifyAdmin = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Access denied. Token missing." });
  }

  const token = authHeader.split(" ")[1];
  try {
    const verified = jwt.verify(token, process.env.JWT_SECRET);
    if (verified.role !== "admin") {
      return res.status(403).json({ error: "Access denied. Admins only." });
    }
    req.user = verified;
    next();
  } catch (err) {
    res.status(401).json({ error: "Invalid token." });
  }
};

// Register
app.post("/register", async (req, res) => {
  const { first_name, last_name, email, password } = req.body;

  if (!first_name || !last_name || !email || !password) {
    return res.status(400).json({ error: "All fields are required!" });
  }

  db.query("SELECT * FROM users WHERE email = ?", [email], async (err, results) => {
    if (err) return res.status(500).json({ error: "Database error: " + err.message });
    if (results.length > 0) return res.status(400).json({ error: "Email already in use!" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const createdAt = new Date();

    db.query(
      "INSERT INTO users (first_name, last_name, email, password, created_at) VALUES (?, ?, ?, ?, ?)",
      [first_name, last_name, email, hashedPassword, createdAt],
      (err) => {
        if (err) return res.status(500).json({ error: "Failed to register user: " + err.message });
        res.status(201).json({ message: "User registered successfully!" });
      }
    );
  });
});

// Login (User)
app.post("/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: "Email and password are required." });

  db.query("SELECT * FROM users WHERE email = ?", [email], (err, results) => {
    if (err || results.length === 0) return res.status(400).json({ error: "Invalid email or password" });

    const user = results[0];
    bcrypt.compare(password, user.password, (err, isMatch) => {
      if (!isMatch) return res.status(400).json({ error: "Invalid email or password" });

      const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: "1h" });
      res.json({ message: "Login successful", token });
    });
  });
});

// Login (Admin)
app.post("/admin-login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: "Email and password are required." });

  db.query("SELECT * FROM admins WHERE email = ?", [email], (err, results) => {
    if (err || results.length === 0) return res.status(400).json({ error: "Invalid email or password" });

    const admin = results[0];
    bcrypt.compare(password, admin.password, (err, isMatch) => {
      if (!isMatch) return res.status(400).json({ error: "Invalid email or password" });

      const token = jwt.sign({ id: admin.id, email: admin.email, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "1h" });
      res.json({ message: "Admin login successful", token });
    });
  });
});



// Submit/Update Questionnaire
app.post("/submit-questionnaire", verifyToken, (req, res) => {
  const userId = req.user.id;
  const { age_group, gender, social_energy, free_time, lifestyle, preferred_people, dream_job, occupation } = req.body;

  if (!age_group || !gender || !social_energy || !free_time || !lifestyle || !preferred_people || !dream_job || !occupation) {
    return res.status(400).json({ error: "Please fill in all fields." });
  }

  const freeTimeString = Array.isArray(free_time) ? free_time.join(",") : free_time;

  const sql = `
    INSERT INTO user_profiles (
      user_id, age_group, gender, social_energy, free_time,
      lifestyle, preferred_people, dream_job, occupation
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      age_group = VALUES(age_group),
      gender = VALUES(gender),
      social_energy = VALUES(social_energy),
      free_time = VALUES(free_time),
      lifestyle = VALUES(lifestyle),
      preferred_people = VALUES(preferred_people),
      dream_job = VALUES(dream_job),
      occupation = VALUES(occupation)
  `;

  db.query(sql, [userId, age_group, gender, social_energy, freeTimeString, lifestyle, preferred_people, dream_job, occupation], (err) => {
    if (err) return res.status(500).json({ error: "Error saving questionnaire: " + err.message });
    res.json({ message: "Profile saved successfully!" });
  });
});

// Match Friends
app.get("/match-friends", verifyToken, (req, res) => {
  const userId = req.user.id;

  db.query("SELECT * FROM user_profiles WHERE user_id = ?", [userId], (err, currentUserResult) => {
    if (err || currentUserResult.length === 0) {
      return res.status(400).json({ error: "Your profile is incomplete." });
    }

    const currentUser = currentUserResult[0];
    const normalize = (str) => str.trim().toLowerCase();
    const currentFreeTime = currentUser.free_time.split(",").map(normalize);

    db.query(
      `SELECT u.id, u.first_name, u.last_name, u.email, p.*
       FROM users u
       JOIN user_profiles p ON u.id = p.user_id
       WHERE u.id != ?`,
      [userId],
      (err, otherProfiles) => {
        if (err) return res.status(500).json({ error: "Error finding matches." });

        const matches = otherProfiles
          .map(profile => {
            const otherFreeTime = profile.free_time.split(",").map(normalize);
            const sharedTime = currentFreeTime.filter(time => otherFreeTime.includes(time));

            let score = 0;
            if (profile.age_group === currentUser.age_group) score++;
            if (profile.social_energy === currentUser.social_energy) score++;
            if (profile.preferred_people === currentUser.preferred_people) score++;
            score += sharedTime.length;

            return { ...profile, similarityScore: score };
          })
          .filter(match => match.similarityScore > 0)
          .sort((a, b) => b.similarityScore - a.similarityScore)
          .slice(0, 10);

        res.json({ matches });
      }
    );
  });
});

// View Own Profile
app.get("/me", verifyToken, (req, res) => {
  const userId = req.user.id;
  db.query("SELECT * FROM users WHERE id = ?", [userId], (err, results) => {
    if (err || results.length === 0) return res.status(404).json({ error: "User not found" });
    res.json(results[0]);
  });
});

// Update Email/Password
app.put("/update-profile", verifyToken, async (req, res) => {
  const userId = req.user.id;
  const { email, password } = req.body;

  if (!email && !password) return res.status(400).json({ error: "Nothing to update" });

  const updates = [];
  const params = [];

  if (email) {
    updates.push("email = ?");
    params.push(email);
  }

  if (password) {
    const hashed = await bcrypt.hash(password, 10);
    updates.push("password = ?");
    params.push(hashed);
  }

  params.push(userId);

  db.query(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params, (err) => {
    if (err) return res.status(500).json({ error: "Error updating profile: " + err.message });
    res.json({ message: "Profile updated successfully" });
  });
});

// Admin View All Users
app.get("/admin/view-users", verifyAdmin, (req, res) => {
  db.query("SELECT * FROM user_profiles", (err, results) => {
    if (err) return res.status(500).json({ error: "Error fetching user profiles" });
    res.json(results);
  });
});

// Admin Delete User
app.delete("/admin/delete-user/:id", verifyAdmin, (req, res) => {
  const userId = req.params.id;
  db.query("DELETE FROM users WHERE id = ?", [userId], (err) => {
    if (err) return res.status(500).json({ error: "Error deleting user: " + err.message });
    res.json({ message: "User deleted successfully" });
  });
});

// Start server
app.listen(port, () => {
  console.log(`🚀 Server running at http://localhost:${port}`);
});

