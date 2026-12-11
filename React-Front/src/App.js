//React-Front/src/App.js
import React, { useState, useEffect } from "react";
import { Routes, Route, BrowserRouter, Navigate } from "react-router-dom";

// Page components
import AccessibilityMenu from "./components/AccessibilityMenu";
import LandingPage from "./pages/landingPage/LandingPage.jsx";
import Calendar from "./pages/mainPage/MainPage.jsx";
import Error404 from "./pages/error404/Error404.jsx";

function App() {
  // Logged-in user email
  const [userEmail, setUserEmail] = useState(null);

  // Used for session check state
  const [loading, setLoading] = useState(true);

  // Check if the user has an active session
  useEffect(() => {
    fetch("http://localhost:8801/api/auth/getSession", {
      credentials: "include", // Send cookies with request
    })
      .then((res) => res.json())
      .then((data) => {
        // If a session is active, store the user's email
        if (data.success) {
          setUserEmail(data.userEmail);
        } 
      })
      .catch((err) => console.error("Session check failed:", err))
      .finally(() => setLoading(false)); // Stop loading either way
  }, []);

  const isLoggin = Boolean(userEmail); // Boolean: is the user logged in

  return (
    <BrowserRouter>
      <div className="App">
        {loading ? (
          // While checking session, show loading message
          <div style={{ textAlign: "center", marginTop: "50px" }}>
            <h2>Loading...</h2>
          </div>
        ) : (
          <Routes>
            {/* Landing page (login/signup) */}
            <Route
              path="/"
              element={<LandingPage setIsLoggin={setUserEmail} />}
            />

            {/* 404- Any non-existent route */}
            <Route path="*" element={<Error404 />} />

            {/* Calendar page - requires login */}
            <Route
              path="/calendar"
              element={
                isLoggin ? (
                  <Calendar
                    isLoggin={isLoggin}
                    setIsLoggin={setUserEmail}
                    userEmail={userEmail}
                  />
                ) : (
                  // Redirect to login if not logged in
                  <Navigate to="/" />
                )
              }
            />
          </Routes>
        )}
      </div>
      <AccessibilityMenu />
    </BrowserRouter>
  );
}

export default App;
