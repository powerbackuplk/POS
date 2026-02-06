# Project Plan: Wooden Gift Shop POS System (Local-First)

## 1. Project Overview
A lightweight, browser-based Point of Sale (POS) system designed for a wooden gift item shop. The system supports both retail and wholesale transactions, manages inventory, and stores data locally using IndexedDB (via Dexie.js).

---

## 2. Business Requirements (Functional)

### A. Inventory Management
* **Product Entry:** Add new products with:
    * Product Name/Code
    * Retail Price
    * Wholesale Price
    * Current Stock Quantity
* **Stock Update:** Ability to edit stock levels when new items arrive.
* **Low Stock Alerts:** Highlight items that are running out (e.g., less than 5 items).

### B. Sales & Billing
* **Dual Pricing:** Switch between "Retail" and "Wholesale" prices for each transaction.
* **Cart System:** Search for items, add to cart, and adjust quantities.
* **Discounting:** Apply a flat discount or percentage to the total bill.
* **Receipt Generation:** A printable layout for the customer (Browser Print).

### C. Dashboard & Reporting
* **Daily Sales:** View total revenue for the day.
* **Transaction History:** A list of past bills with the ability to view details.

---

## 3. Technical Requirements (The Stack)

* **Frontend:** HTML5, JavaScript (ES6+).
* **Styling:** Tailwind CSS (via CDN for simplicity) for a modern, responsive UI.
* **Database:** **Dexie.js** (A wrapper for IndexedDB). This ensures data persists in the browser even if the page is refreshed or closed.
* **Icons:** Lucide-icons or FontAwesome.
* **Hosting:** Can be run locally by opening `index.html` or hosted for free on GitHub Pages.

---

## 4. Database Schema (Dexie.js)

Define a database named `GiftShopDB` with the following stores:
1.  **products:** `++id, name, code, retailPrice, wholesalePrice, stock`
2.  **sales:** `++id, date, items, total, discount, type (Retail/Wholesale)`

---

## 5. UI/UX Design Instructions

### Main Navigation
* **Dashboard:** High-level stats (Today's sales, Low stock).
* **New Sale:** The primary interface for billing.
* **Inventory:** Table view to manage products.
* **Reports:** History of all sales.

### Sales Interface Layout
* **Left Side (Product Selection):** Search bar and a grid/list of products.
* **Right Side (Cart):** Items added, Price toggle (Retail/Wholesale), Total calculation, and "Checkout" button.

---

## 6. Implementation Steps (Roadmap)

1.  **Step 1: Setup HTML Structure:** Create a basic boilerplate with Tailwind CSS linked.
2.  **Step 2: Initialize Dexie.js:** Set up the database and create functions to `Add`, `Get`, and `Update` products.
3.  **Step 3: Inventory UI:** Build the form to add products and a table to show them.
4.  **Step 4: POS Logic:** * Create a function to add items to a "Cart" array.
    * Calculate totals based on the selected price type (Retail/Wholesale).
5.  **Step 5: Checkout Process:** * On checkout, subtract the quantity from the `products` store.
    * Save the transaction to the `sales` store.
6.  **Step 6: Print Receipt:** Use CSS `@media print` to hide UI elements and show only the bill layout when printing.

---

## 7. Key Considerations for Developer
* **Validation:** Ensure stock doesn't go below zero.
* **Data Safety:** Add a button to "Export Data" as a JSON file so the user can keep a backup.
* **Search:** Implement a simple filter to search items by name or code.