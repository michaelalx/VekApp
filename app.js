(function () {
  "use strict";
  var key = "job-ledger-v1";
  var byId = function (id) { return document.getElementById(id); };
  var project = byId("project");
  var cost = byId("cost");
  var charge = byId("charge");
  var form = byId("expense-form");
  var createForm = byId("project-create");
  var data = { projects: [], expenses: [], selected: "" };
  var editing = null;
  var customCharge = false;
  var storageAvailable = true;
  var messageTimer;

  function id() {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 11);
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function cents(value) { return Math.round(Number(value) * 100); }
  function euros(value) { return (value / 100).toLocaleString("en-IE", { style: "currency", currency: "EUR" }); }
  function notify(message, error) {
    var el = byId("message");
    el.textContent = message;
    el.className = "message" + (error ? " error" : "");
    el.hidden = false;
    clearTimeout(messageTimer);
    if (!error) messageTimer = setTimeout(function () { el.hidden = true; }, 3500);
  }
  try {
    var saved = localStorage.getItem(key);
    if (saved) {
      var parsed = JSON.parse(saved);
      if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.expenses)) throw new Error("Invalid saved data");
      data = parsed;
    }
  } catch (error) {
    storageAvailable = false;
    notify("Saved data could not be opened. No changes will be saved.", true);
  }
  function persist(next) {
    if (!storageAvailable) return false;
    try {
      localStorage.setItem(key, JSON.stringify(next));
      data = next;
      return true;
    } catch (error) {
      notify("Could not save on this device. Check browser storage settings.", true);
      return false;
    }
  }
  function copyData() {
    return { projects: data.projects.slice(), expenses: data.expenses.slice(), selected: data.selected };
  }
  function renderProjects() {
    project.textContent = "";
    if (!data.projects.length) {
      var empty = document.createElement("option");
      empty.value = "";
      empty.textContent = "No projects yet";
      project.appendChild(empty);
    } else {
      data.projects.forEach(function (p) {
        var option = document.createElement("option");
        option.value = p.id;
        option.textContent = p.name;
        project.appendChild(option);
      });
      if (!data.projects.some(function (p) { return p.id === data.selected; })) data.selected = data.projects[0].id;
      project.value = data.selected;
    }
  }
  function element(tag, className, text) {
    var el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function renderRecent() {
    var list = byId("recent-list");
    var entries = data.expenses.filter(function (e) { return e.projectId === project.value; }).slice().reverse();
    byId("entry-count").textContent = entries.length + (entries.length === 1 ? " entry" : " entries");
    list.textContent = "";
    if (!entries.length) {
      list.appendChild(element("div", "empty", project.value ? "No expenses yet. Add the first one above." : "Create a project to start recording expenses."));
      return;
    }
    entries.forEach(function (entry) {
      var row = element("div", "entry");
      var left = element("div", "");
      left.appendChild(element("div", "entry-name", entry.description));
      left.appendChild(element("div", "entry-meta", entry.category + " · " + entry.date + " · Cost " + euros(entry.cost)));
      var right = element("div", "entry-right");
      right.appendChild(element("div", "entry-price", euros(entry.charge)));
      right.appendChild(element("div", "entry-meta", "Client charge"));
      var actions = element("div", "entry-actions");
      var edit = element("button", "link-button", "Edit");
      edit.type = "button";
      edit.addEventListener("click", function () { startEdit(entry); });
      var remove = element("button", "link-button", "Delete");
      remove.type = "button";
      remove.addEventListener("click", function () {
        if (!window.confirm("Delete this expense?")) return;
        var next = copyData();
        next.expenses = next.expenses.filter(function (e) { return e.id !== entry.id; });
        if (persist(next)) {
          if (editing === entry.id) resetForm();
          renderRecent();
          notify("Expense deleted.");
        }
      });
      actions.appendChild(edit);
      actions.appendChild(remove);
      right.appendChild(actions);
      row.appendChild(left);
      row.appendChild(right);
      list.appendChild(row);
    });
  }
  function updatePricing() {
    byId("pricing-status").textContent = customCharge ? "Custom charge" : "Default markup +15%";
    byId("reset-charge").hidden = !customCharge;
  }
  function calculateCharge() {
    charge.value = cost.value === "" ? "" : (Math.round(cents(cost.value) * 1.15) / 100).toFixed(2);
  }
  function resetForm() {
    editing = null;
    customCharge = false;
    form.reset();
    byId("date").value = today();
    byId("save-expense").textContent = "Save expense";
    byId("cancel-edit").hidden = true;
    updatePricing();
  }
  function startEdit(entry) {
    editing = entry.id;
    byId("description").value = entry.description;
    byId("category").value = entry.category;
    byId("date").value = entry.date;
    cost.value = (entry.cost / 100).toFixed(2);
    charge.value = (entry.charge / 100).toFixed(2);
    byId("notes").value = entry.notes || "";
    customCharge = entry.charge !== Math.round(entry.cost * 1.15);
    byId("save-expense").textContent = "Save changes";
    byId("cancel-edit").hidden = false;
    updatePricing();
    byId("description").focus();
    form.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function showCreate(show) {
    createForm.hidden = !show;
    byId("new-project").setAttribute("aria-expanded", String(show));
    if (show) byId("project-name").focus();
    else createForm.reset();
  }
  byId("new-project").addEventListener("click", function () { showCreate(createForm.hidden); });
  byId("cancel-project").addEventListener("click", function () { showCreate(false); });
  createForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var name = byId("project-name").value.trim();
    if (!name) return;
    if (data.projects.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })) {
      notify("A project with this name already exists.", true);
      return;
    }
    var next = copyData();
    var p = { id: id(), name: name };
    next.projects.push(p);
    next.selected = p.id;
    if (persist(next)) {
      showCreate(false);
      if (editing) resetForm();
      renderProjects();
      renderRecent();
      notify("Project created.");
      byId("description").focus();
    }
  });
  project.addEventListener("change", function () {
    var next = copyData();
    next.selected = project.value;
    if (!persist(next)) project.value = data.selected;
    if (editing) resetForm();
    renderRecent();
  });
  cost.addEventListener("input", function () { if (!customCharge) calculateCharge(); });
  charge.addEventListener("input", function () { customCharge = true; updatePricing(); });
  byId("reset-charge").addEventListener("click", function () {
    customCharge = false;
    calculateCharge();
    updatePricing();
  });
  byId("cancel-edit").addEventListener("click", resetForm);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!project.value) {
      showCreate(true);
      notify("Create a project first.", true);
      return;
    }
    var description = byId("description").value.trim();
    if (!description) { byId("description").focus(); return; }
    var costCents = cents(cost.value);
    var chargeCents = cents(charge.value);
    if (!Number.isSafeInteger(costCents) || !Number.isSafeInteger(chargeCents) || costCents < 0 || chargeCents < 0) {
      notify("Enter valid amounts.", true);
      return;
    }
    var entry = {
      id: editing || id(), projectId: project.value, description: description,
      category: byId("category").value, date: byId("date").value,
      cost: costCents, charge: chargeCents, notes: byId("notes").value.trim()
    };
    var next = copyData();
    if (editing) {
      next.expenses = next.expenses.map(function (e) { return e.id === editing ? entry : e; });
    } else next.expenses.push(entry);
    if (persist(next)) {
      var wasEditing = Boolean(editing);
      resetForm();
      renderRecent();
      notify(wasEditing ? "Expense updated." : "Expense saved.");
      byId("description").focus();
    }
  });
  resetForm();
  renderProjects();
  renderRecent();
})();
