//components/mainPageComponents/sidebar/categories/Categories.jsx
import React, { useState } from "react";
import SingleCategory from "./singleCategory/SingleCategory";
import styles from "./categories.module.css";

export default function Categories({
  userCategories = [],
  fetchCategories,
  userEmail,
}) {
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState("#dddddd");

  const [error, setError] = useState("");
  const handleAdd = async () => {
    setError("");
    const trimmed = newCategoryName.trim();
    if (
      !trimmed ||
      userCategories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())
    ) return setError(trimmed ? "Category name already exists." : "Enter a category name.");

    const newCategory = {
      category_name: trimmed,
      category_color: newCategoryColor,
    };

    try {
      const response = await fetch("http://localhost:8801/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(newCategory),
      });

      if (!response.ok) throw new Error((await response.json()).message || "Could not save category changes.");
      setError("");
      await fetchCategories();

      setNewCategoryName("");
      setNewCategoryColor("#dddddd");
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (categoryId) => {
    try {
      const response = await fetch(`http://localhost:8801/api/categories/${categoryId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) throw new Error((await response.json()).message || "Could not save category changes.");
      setError("");
      await fetchCategories();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEdit = async (categoryId, newName) => {
    const current = userCategories.find((c) => c.category_id === categoryId);
    if (!current) return;

    const trimmed = (newName || "").trim();
    if (!trimmed) return;
    
    // prevent duplicates (case-insensitive)
    const dup = userCategories.some(
      (c) =>
        c.category_id !== categoryId &&
        c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (dup) throw new Error("Category name already exists");


    try {
      const response = await fetch("http://localhost:8801/api/categories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          category_id: categoryId,
          new_name: trimmed,
          new_color: current.color,
          user_email: userEmail,
        }),
      });

      if (!response.ok) throw new Error((await response.json()).message || "Could not save category changes.");
      setError("");
      await fetchCategories();
    } catch (err) {
      console.error("Error editing category:", err);
      throw err; // bubble up so the row can show an inline error
    }
  };

  const handleColorChange = async (categoryId, newColor) => {
    const current = userCategories.find((c) => c.category_id === categoryId);
    if (!current) return;

    try {
      const response = await fetch("http://localhost:8801/api/categories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          category_id: categoryId,
          new_name: current.name,
          new_color: newColor,
          user_email: userEmail,
        }),
      });

      if (!response.ok) throw new Error((await response.json()).message || "Could not save category changes.");
      setError("");
      await fetchCategories();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className={styles.wrapper}>
      <ul className={styles.labelList}>
        {userCategories.map((category) => (
          <SingleCategory
            key={category.category_id}
            id={category.category_id}
            name={category.name}
            color={category.color}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onColorChange={handleColorChange}
          />
        ))}
      </ul>

      {error && <p role="alert">{error}</p>}
      <div className={styles.addForm}>
        <input
          type="text"
          aria-label="New category name" placeholder="Add new category"
          value={newCategoryName}
          onChange={(e) => setNewCategoryName(e.target.value)}
        />
        <input
          aria-label="New category color" type="color"
          value={newCategoryColor}
          onChange={(e) => setNewCategoryColor(e.target.value)}
        />
        <button onClick={handleAdd}>Add</button>
      </div>
    </div>
  );
}
