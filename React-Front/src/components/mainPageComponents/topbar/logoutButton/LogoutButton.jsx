import React from "react";
import { useNavigate } from "react-router-dom";
import styles from "./logoutButton.module.css"; 

export default function LogoutButton({ setIsLoggin }) {
  const [error, setError] = React.useState("");
  const navigate = useNavigate();

  const handleLogout = async () => {
    setError("");
    try {
      const res = await fetch("http://localhost:8801/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      const data = await res.json();

      if (data.success) {
        setIsLoggin(null); // Logout successful
        navigate("/"); // Redirect to home page
      } else {
        setError("Could not log out. Please try again.");
      }
    } catch {
      setError("Could not log out. Please try again.");
    }
  };

  return (
    <>
    {error && <span role="alert">{error}</span>}
    <button onClick={handleLogout} className={styles.logoutButton}>
      Logout
    </button>
    </>
  );
}
