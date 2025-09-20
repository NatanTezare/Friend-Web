// Redirect to a different page 
function redirectTo(url) {
  window.location.href = url;
}

// Decode JWT token to get user info (e.g., role)
function getUserFromToken() {
  const token = localStorage.getItem("token");
  if (!token) return null;

  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload;
  } catch (e) {
    console.error("Invalid token", e);
    return null;
  }
}

// Protect admin page
function protectAdminPage() {
  const user = getUserFromToken();
  if (!user || user.role !== "admin") {
    alert("Access denied. Admins only.");
    redirectTo("index.html");
  }
}

// Protect user page
function protectUserPage() {
  const user = getUserFromToken();
  if (!user) {
    alert("You need to be logged in.");
    redirectTo("index.html");
  }
}

// Handle registration form submission
async function register(event) {
  event.preventDefault();
  
  const form = event.target;
  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Registering...";

  // Validate input fields
  if (!form.first_name.value || !form.last_name.value || !form.email.value || !form.password.value) {
    alert("Please fill in all fields.");
    submitButton.disabled = false;
    submitButton.textContent = "Register";
    return;
  }

  const data = {
    first_name: form.first_name.value,
    last_name: form.last_name.value,
    email: form.email.value,
    password: form.password.value,
  };

  try {
    const res = await fetch("http://localhost:3000/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (res.ok) {
      alert("✅ Registration successful!");
      form.reset();
      redirectTo("login.html");
    } else {
      alert("❌ Error: " + (result.error || "Unknown error occurred."));
    }
  } catch (err) {
    console.error("Registration failed:", err);
    alert("❌ Something went wrong. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Register";
  }
}

// Handle login form submission
async function login(event) {
  event.preventDefault();
  
  const form = event.target;
  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Logging in...";

  const email = form.email.value;
  const password = form.password.value;

  if (!email || !password) {
    alert("Please enter both email and password.");
    submitButton.disabled = false;
    submitButton.textContent = "Login";
    return;
  }

  const data = { email, password };

  try {
    const res = await fetch("http://localhost:3000/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (res.ok) {
      localStorage.setItem("token", result.token);
      alert("✅ Login successful!");
      redirectTo("dashboard.html");
    } else {
      alert("❌ Error: " + (result.error || "Invalid credentials"));
    }
  } catch (err) {
    console.error("Login failed:", err);
    alert("❌ Something went wrong. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Login";
  }
}

// Submit the questionnaire data to the server
async function submitQuestionnaire(event) {
  event.preventDefault();

  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please log in to submit the questionnaire.");
    return;
  }

  const form = event.target;
  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";

  // Collect selected free time activities
  const freeTimeSelections = Array.from(
    form.querySelectorAll('input[name="free_time"]:checked')
  ).map(cb => cb.value);

  // Basic field validation
  if (
    !form.first_name.value ||
    !form.last_name.value ||
    !form.age.value ||
    !form.gender.value ||
    !form.preferred_people.value ||
    !form.dream_job.value ||
    !form.occupation.value ||
    freeTimeSelections.length === 0 ||
    !form.querySelector('input[name="social_energy"]:checked') ||
    !form.querySelector('input[name="lifestyle"]:checked')
  ) {
    alert("Please fill in all fields and select at least one free time activity.");
    submitButton.disabled = false;
    submitButton.textContent = "Submit";
    return;
  }

  // Create the data object to be sent
  const data = {
    first_name: form.first_name.value,
    last_name: form.last_name.value,
    age_group: form.age.value,
    gender: form.gender.value,
    social_energy: form.querySelector('input[name="social_energy"]:checked')?.value,
    free_time: freeTimeSelections,
    lifestyle: form.querySelector('input[name="lifestyle"]:checked')?.value,
    preferred_people: form.preferred_people.value,
    dream_job: form.dream_job.value,
    occupation: form.occupation.value,
  };

  try {
    const res = await fetch("http://localhost:3000/submit-questionnaire", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    const result = await res.json();

    if (res.ok) {
      alert("✅ Thank you! Your profile was submitted successfully.");
      form.reset();
      redirectTo("dashboard.html");
    } else {
      alert("❌ Error: " + (result.error || "Unknown error occurred."));
    }
  } catch (err) {
    console.error("Failed to submit:", err);
    alert("❌ Something went wrong. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Submit";
  }
}
async function adminLogin(event) {
  event.preventDefault();

  const form = event.target;
  const email = form.email.value;
  const password = form.password.value;

  try {
    const res = await fetch("http://localhost:3000/admin-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const result = await res.json();
    if (res.ok) {
      localStorage.setItem("token", result.token);
      alert("✅ Admin login successful!");
      redirectTo("admin-dashboard.html"); // Make sure this page exists
    } else {
      alert("❌ Error: " + (result.error || "Invalid login"));
    }
  } catch (err) {
    console.error("Login error:", err);
    alert("❌ Something went wrong");
  }
}

