(function () {
  "use strict";

  const STORAGE_KEY = "billsOrganiser.bills";
  const EARNINGS_STORAGE_KEY = "billsOrganiser.earnings";

  /** @type {Array<{id:string,name:string,amount:number,category:string,paid:boolean,notes:string}>} */
  let bills = loadBills();

  let monthlyEarnings = loadEarnings();

  // ---------- Persistence ----------

  function loadBills() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveBills() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bills));
  }

  function loadEarnings() {
    const raw = parseFloat(localStorage.getItem(EARNINGS_STORAGE_KEY));
    return isNaN(raw) ? 0 : raw;
  }

  function saveEarnings() {
    localStorage.setItem(EARNINGS_STORAGE_KEY, String(monthlyEarnings));
  }

  // ---------- DOM refs ----------

  const monthlyEarningsInput = document.getElementById("monthlyEarnings");

  const summaryTotal = document.getElementById("summaryTotal");
  const summaryPaid = document.getElementById("summaryPaid");
  const summaryUnpaid = document.getElementById("summaryUnpaid");
  const summaryRemaining = document.getElementById("summaryRemaining");

  const filterSelect = document.getElementById("filterSelect");
  const sortSelect = document.getElementById("sortSelect");

  const billsTableBody = document.getElementById("billsTableBody");
  const emptyState = document.getElementById("emptyState");
  const billsTableWrapper = document.querySelector(".bills-table-wrapper");

  const addBillBtn = document.getElementById("addBillBtn");
  const exportCsvBtn = document.getElementById("exportCsvBtn");
  const clearAllBtn = document.getElementById("clearAllBtn");

  const modalOverlay = document.getElementById("modalOverlay");
  const modalTitle = document.getElementById("modalTitle");
  const modalCloseBtn = document.getElementById("modalCloseBtn");
  const cancelFormBtn = document.getElementById("cancelFormBtn");
  const billForm = document.getElementById("billForm");

  const billIdInput = document.getElementById("billId");
  const billNameInput = document.getElementById("billName");
  const billAmountInput = document.getElementById("billAmount");
  const billCategoryInput = document.getElementById("billCategory");
  const billPaidInput = document.getElementById("billPaid");
  const billNotesInput = document.getElementById("billNotes");

  const toast = document.getElementById("toast");

  // ---------- Helpers ----------

  function todayStr() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString().slice(0, 10);
  }

  function formatEuro(amount) {
    return "€" + amount.toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function genId() {
    return "b_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  }

  // ---------- Rendering ----------

  function getFilteredSortedBills() {
    const filter = filterSelect.value;
    let list = bills.slice();

    if (filter === "paid") {
      list = list.filter((b) => b.paid);
    } else if (filter === "unpaid") {
      list = list.filter((b) => !b.paid);
    }

    const [sortKey, sortDir] = sortSelect.value.split("-");
    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "amount") {
        cmp = a.amount - b.amount;
      } else if (sortKey === "category") {
        cmp = a.category.localeCompare(b.category);
      } else if (sortKey === "name") {
        cmp = a.name.localeCompare(b.name);
      }
      return sortDir === "desc" ? -cmp : cmp;
    });

    return list;
  }

  function render() {
    renderSummary();
    renderTable();
  }

  function renderSummary() {
    const total = bills.reduce((sum, b) => sum + b.amount, 0);
    const paid = bills.filter((b) => b.paid).reduce((sum, b) => sum + b.amount, 0);
    const unpaid = bills.filter((b) => !b.paid).reduce((sum, b) => sum + b.amount, 0);
    const remaining = monthlyEarnings - total;

    summaryTotal.textContent = formatEuro(total);
    summaryPaid.textContent = formatEuro(paid);
    summaryUnpaid.textContent = formatEuro(unpaid);

    summaryRemaining.textContent = formatEuro(remaining);
    summaryRemaining.classList.toggle("positive", remaining >= 0);
    summaryRemaining.classList.toggle("negative", remaining < 0);
  }

  function renderTable() {
    const list = getFilteredSortedBills();

    if (bills.length === 0) {
      emptyState.hidden = false;
      emptyState.querySelector("p").textContent = 'No bills yet. Click "Add Bill" to get started.';
      billsTableWrapper.hidden = true;
      billsTableBody.innerHTML = "";
      return;
    }

    if (list.length === 0) {
      emptyState.hidden = false;
      emptyState.querySelector("p").textContent = "No bills match the current filter.";
      billsTableWrapper.hidden = true;
      billsTableBody.innerHTML = "";
      return;
    }

    emptyState.hidden = true;
    billsTableWrapper.hidden = false;

    billsTableBody.innerHTML = list
      .map((bill) => {
        const statusClass = bill.paid ? "status-paid" : "status-unpaid";
        const statusText = bill.paid ? "Paid" : "Unpaid";

        return `
        <tr data-id="${bill.id}">
          <td data-label="Name">${escapeHtml(bill.name)}</td>
          <td data-label="Amount">${formatEuro(bill.amount)}</td>
          <td data-label="Category">${escapeHtml(bill.category)}</td>
          <td data-label="Status"><span class="status-badge ${statusClass}">${statusText}</span></td>
          <td data-label="Notes" class="notes-cell" title="${escapeHtml(bill.notes || "")}">${escapeHtml(bill.notes || "-")}</td>
          <td data-label="Actions">
            <div class="row-actions">
              ${!bill.paid ? `<button class="btn btn-secondary btn-small" data-action="mark-paid" data-id="${bill.id}">Mark Paid</button>` : ""}
              <button class="btn btn-secondary btn-small" data-action="edit" data-id="${bill.id}">Edit</button>
              <button class="btn btn-danger btn-small" data-action="delete" data-id="${bill.id}">Delete</button>
            </div>
          </td>
        </tr>
      `;
      })
      .join("");
  }

  // ---------- Budget panel ----------

  function initBudgetInputs() {
    monthlyEarningsInput.value = monthlyEarnings || "";
  }

  function handleBudgetChange() {
    const earnings = parseFloat(monthlyEarningsInput.value);
    monthlyEarnings = isNaN(earnings) || earnings < 0 ? 0 : earnings;
    saveEarnings();
    renderSummary();
  }

  // ---------- Modal / Form ----------

  function openModal(editBill) {
    billForm.reset();
    if (editBill) {
      modalTitle.textContent = "Edit Bill";
      billIdInput.value = editBill.id;
      billNameInput.value = editBill.name;
      billAmountInput.value = editBill.amount;
      billCategoryInput.value = editBill.category;
      billPaidInput.checked = editBill.paid;
      billNotesInput.value = editBill.notes || "";
    } else {
      modalTitle.textContent = "Add Bill";
      billIdInput.value = "";
    }
    modalOverlay.hidden = false;
    billNameInput.focus();
  }

  function closeModal() {
    modalOverlay.hidden = true;
  }

  function handleFormSubmit(e) {
    e.preventDefault();

    const name = billNameInput.value.trim();
    const amount = parseFloat(billAmountInput.value);
    const category = billCategoryInput.value;
    const paid = billPaidInput.checked;
    const notes = billNotesInput.value.trim();

    if (!name || isNaN(amount) || amount < 0) {
      showToast("Please fill in all required fields correctly.");
      return;
    }

    const id = billIdInput.value;

    if (id) {
      const bill = bills.find((b) => b.id === id);
      if (bill) {
        Object.assign(bill, { name, amount, category, paid, notes });
        showToast("Bill updated.");
      }
    } else {
      bills.push({ id: genId(), name, amount, category, paid, notes });
      showToast("Bill added.");
    }

    saveBills();
    render();
    closeModal();
  }

  // ---------- Row actions ----------

  function handleTableClick(e) {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const bill = bills.find((b) => b.id === id);
    if (!bill) return;

    if (action === "mark-paid") {
      bill.paid = true;
      saveBills();
      render();
      showToast(`"${bill.name}" marked as paid.`);
    } else if (action === "edit") {
      openModal(bill);
    } else if (action === "delete") {
      if (confirm(`Delete "${bill.name}"? This cannot be undone.`)) {
        bills = bills.filter((b) => b.id !== id);
        saveBills();
        render();
        showToast("Bill deleted.");
      }
    }
  }

  // ---------- CSV export ----------

  function exportCsv() {
    if (bills.length === 0) {
      showToast("No bills to export.");
      return;
    }

    const headers = ["Name", "Amount (EUR)", "Category", "Status", "Notes"];
    const rows = getFilteredSortedBills().map((b) => [
      b.name,
      b.amount.toFixed(2),
      b.category,
      b.paid ? "Paid" : "Unpaid",
      b.notes || "",
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(csvEscape).join(","))
      .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bills-export-${todayStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function csvEscape(value) {
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  // ---------- Clear all ----------

  function clearAllData() {
    if (bills.length === 0 && !monthlyEarnings) {
      showToast("There is no data to clear.");
      return;
    }
    if (confirm("Delete ALL bills and budget data? This cannot be undone.")) {
      bills = [];
      monthlyEarnings = 0;
      saveBills();
      saveEarnings();
      initBudgetInputs();
      render();
      showToast("All data cleared.");
    }
  }

  // ---------- Event wiring ----------

  addBillBtn.addEventListener("click", () => openModal(null));
  modalCloseBtn.addEventListener("click", closeModal);
  cancelFormBtn.addEventListener("click", closeModal);
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modalOverlay.hidden) closeModal();
  });

  billForm.addEventListener("submit", handleFormSubmit);
  billsTableBody.addEventListener("click", handleTableClick);

  filterSelect.addEventListener("change", renderTable);
  sortSelect.addEventListener("change", renderTable);

  monthlyEarningsInput.addEventListener("input", handleBudgetChange);

  exportCsvBtn.addEventListener("click", exportCsv);
  clearAllBtn.addEventListener("click", clearAllData);

  // ---------- Init ----------

  initBudgetInputs();
  render();
})();
