(function () {
  "use strict";
  var byId = function (id) { return document.getElementById(id); };
  var project = byId("project");
  var cost = byId("cost");
  var charge = byId("charge");
  var form = byId("expense-form");
  var createForm = byId("project-create");
  var data = { projects: [], expenses: [], selected: "" };
  var editing = null;
  var customCharge = false;
  var dirty = false;
  var revision = 0;
  var fileHandle = null;
  var folderHandle = null;
  var supportsFolder = window.isSecureContext && typeof window.showDirectoryPicker === "function";
  var supportsFileAccess = window.isSecureContext && typeof window.showOpenFilePicker === "function" && typeof window.showSaveFilePicker === "function";
  var financeDirty = false;
  var currentView = "expenses";
  var chargeOverride = false;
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
  function persist(next) {
    data = next;
    dirty = true;
    revision++;
    updateFileStatus();
    return true;
  }
  var fileName = "";
  function updateFileStatus() {
    byId("file-status").textContent = (fileName || "New session") + (financeDirty || dirty ? " · Unsaved changes" : fileName ? " · File ready" : " · No file loaded");
    byId("save-file").hidden = !fileHandle;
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
          notify("Expense deleted. Save the file to keep your changes.");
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
      notify("Project added. Save the file to keep your changes.");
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
      notify(wasEditing ? "Expense updated. Save the file to keep your changes." : "Expense added. Save the file to keep your changes.");
      byId("description").focus();
    }
  });

  byId("unlock-form").addEventListener("submit", function (event) {
    event.preventDefault();
    if (byId("password").value !== "AEK21") {
      byId("password-error").hidden = false;
      byId("password").select();
      return;
    }
    byId("password").value = "";
    byId("lock-screen").hidden = true;
    byId("app").hidden = false;
    byId("password-error").hidden = true;
  });

  var legacyColumns = ["record_type", "id", "project_id", "project_name", "date", "description", "category", "cost", "charge", "notes"];
  var columns = legacyColumns.concat(["total_charge", "taxes"]);
  function protectText(value) {
    value = String(value || "");
    return /^'|^\s*[=+\-@]|^[\t\r]/.test(value) ? "'" + value : value;
  }
  function restoreText(value) {
    return value.charAt(0) === "'" && /^'|^\s*[=+\-@]|^[\t\r]/.test(value.slice(1)) ? value.slice(1) : value;
  }
  function csvCell(value) {
    return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
  }
  function makeCsv() {
    var rows = [columns];
    data.projects.forEach(function (p) {
      rows.push(["project", p.id, "", protectText(p.name), "", "", "", "", "", "",
        p.totalCharge == null ? "" : (p.totalCharge / 100).toFixed(2), ((p.taxes || 0) / 100).toFixed(2)]);
    });
    data.expenses.forEach(function (e) {
      rows.push(["expense", e.id, e.projectId, "", e.date, protectText(e.description), e.category,
        (e.cost / 100).toFixed(2), (e.charge / 100).toFixed(2), protectText(e.notes), "", ""]);
    });
    return "\uFEFF" + rows.map(function (row) { return row.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }
  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    var rows = [], row = [], cell = "", quoted = false, closed = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { cell += '"'; i++; }
          else { quoted = false; closed = true; }
        } else cell += ch;
      } else if (ch === '"') {
        if (cell || closed) throw new Error("Invalid CSV quoting.");
        quoted = true;
      } else if (ch === ",") {
        row.push(cell); cell = ""; closed = false;
      } else if (ch === "\n" || ch === "\r") {
        row.push(cell); rows.push(row); row = []; cell = ""; closed = false;
        if (ch === "\r" && text.charAt(i + 1) === "\n") i++;
      } else {
        if (closed) throw new Error("Invalid CSV quoting.");
        cell += ch;
      }
    }
    if (quoted) throw new Error("Unclosed CSV field.");
    if (cell || row.length || closed) { row.push(cell); rows.push(row); }
    return rows;
  }
  function readData(text) {
    var rows = parseCsv(text);
    if (!rows.length) throw new Error("Use a CSV saved by VekApp.");
    var header = rows[0].join(",");
    var legacy = header === legacyColumns.join(",");
    if (!legacy && header !== columns.join(",")) throw new Error("Use a CSV saved by VekApp.");
    var result = { projects: [], expenses: [], selected: "" };
    var projectIds = Object.create(null), expenseIds = Object.create(null);
    var categories = ["Materials", "Labor", "Subcontractor", "Transport", "Equipment", "Other"];
    function amount(value) {
      if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Invalid amount.");
      var n = cents(value);
      if (!Number.isSafeInteger(n) || n > 100000000000) throw new Error("Invalid amount.");
      return n;
    }
    rows.slice(1).forEach(function (r) {
      if (r.length !== (legacy ? legacyColumns.length : columns.length) || !r[1] || !/^[a-zA-Z0-9-]+$/.test(r[1])) throw new Error("Invalid row.");
      if (r[0] === "project") {
        var name = restoreText(r[3]);
        if (!name.trim() || name.length > 100 || projectIds[r[1]]) throw new Error("Invalid project.");
        projectIds[r[1]] = true;
        result.projects.push({ id: r[1], name: name,
          totalCharge: !legacy && r[10] !== "" ? amount(r[10]) : null,
          taxes: !legacy && r[11] !== "" ? amount(r[11]) : 0 });
      } else if (r[0] === "expense") {
        var description = restoreText(r[5]);
        if (expenseIds[r[1]] || !description.trim() || description.length > 160 ||
            categories.indexOf(r[6]) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(r[4])) throw new Error("Invalid expense.");
        expenseIds[r[1]] = true;
        result.expenses.push({ id: r[1], projectId: r[2], date: r[4], description: description,
          category: r[6], cost: amount(r[7]), charge: amount(r[8]), notes: restoreText(r[9]) });
      } else throw new Error("Unknown record type.");
    });
    result.expenses.forEach(function (e) {
      if (!projectIds[e.projectId]) throw new Error("An expense refers to a missing project.");
    });
    if (result.projects.length) result.selected = result.projects[0].id;
    return result;
  }
  function loadFile(file, handle) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var next = readData(String(reader.result));
        if ((dirty || financeDirty || data.projects.length) && !window.confirm("Replace the current session with this CSV?")) return;
        data = next;
        dirty = false;
        financeDirty = false;
        revision++;
        fileName = file.name;
        fileHandle = handle;
        resetForm();
        showCreate(false);
        renderProjects();
        renderRecent();
        if (currentView === "pnl") renderPnl();
        updateFileStatus();
        notify("CSV loaded.");
      } catch (error) { notify("Could not load CSV. " + error.message, true); }
    };
    reader.onerror = function () { notify("Could not read the file.", true); };
    reader.readAsText(file, "UTF-8");
  }
  var pickerTypes = [{ description: "CSV files", accept: { "text/csv": [".csv"] } }];
  byId("load-csv").addEventListener("click", async function () {
    if (!supportsFileAccess) {
      byId("csv-file").click();
      return;
    }
    try {
      var handles = await window.showOpenFilePicker({ types: pickerTypes, multiple: false });
      loadFile(await handles[0].getFile(), handles[0]);
    } catch (error) {
      if (error.name !== "AbortError") notify("Could not open the file. " + error.message, true);
    }
  });
  byId("csv-file").addEventListener("change", function (event) {
    var file = event.target.files[0];
    event.target.value = "";
    if (file) loadFile(file, null);
  });
  function csvBlob() {
    return new Blob([makeCsv()], { type: "text/csv;charset=utf-8" });
  }
  async function writeFile(handle) {
    if (financeDirty) { notify("Enter valid P&L amounts before saving.", true); return false; }
    var savedRevision = revision;
    var stream = await handle.createWritable();
    try {
      await stream.write(csvBlob());
      await stream.close();
    } catch (error) {
      try { await stream.abort(); } catch (ignored) {}
      throw error;
    }
    fileHandle = handle;
    fileName = handle.name;
    if (revision === savedRevision && !financeDirty) dirty = false;
    updateFileStatus();
    notify("CSV saved.");
    return true;
  }
  byId("choose-folder").addEventListener("click", async function () {
    if (!supportsFolder) {
      notify("Folder access requires a supported desktop browser, such as Chrome or Edge, over HTTPS.", true);
      return;
    }
    try {
      var folder = await window.showDirectoryPicker({ mode: "readwrite" });
      folderHandle = folder;
      byId("folder-name").textContent = "Folder: " + folder.name;
      byId("folder-filename").value = fileName || "vekapp-expenses-" + today() + ".csv";
      var select = byId("folder-existing");
      select.textContent = "";
      var placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Choose a file";
      select.appendChild(placeholder);
      byId("folder-panel").hidden = false;
      var iterator = folder.values();
      var step;
      while (!(step = await iterator.next()).done) {
        var entry = step.value;
        if (entry.kind === "file" && /\.csv$/i.test(entry.name)) {
          var option = document.createElement("option");
          option.value = entry.name;
          option.textContent = entry.name;
          select.appendChild(option);
        }
      }
      byId("folder-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (error) {
      if (error.name !== "AbortError") notify("Could not open the folder. " + error.message, true);
    }
  });
  byId("folder-existing").addEventListener("change", function (event) {
    if (event.target.value) byId("folder-filename").value = event.target.value;
  });
  byId("close-folder").addEventListener("click", function () {
    byId("folder-panel").hidden = true;
    folderHandle = null;
  });
  byId("save-folder").addEventListener("click", async function () {
    if (!folderHandle) return;
    if (financeDirty) { notify("Enter valid P&L amounts before saving.", true); return; }
    var name = byId("folder-filename").value.trim();
    if (!name || name === "." || name === ".." || /[\\/:*?"<>|]/.test(name)) {
      notify("Enter a valid filename without a folder path.", true);
      return;
    }
    if (!/\.csv$/i.test(name)) name += ".csv";
    try {
      var handle = null;
      try { handle = await folderHandle.getFileHandle(name); }
      catch (error) { if (error.name !== "NotFoundError") throw error; }
      if (handle && !window.confirm('Overwrite "' + name + '" in "' + folderHandle.name + '" with the current session?')) return;
      if (!handle) handle = await folderHandle.getFileHandle(name, { create: true });
      if (await writeFile(handle)) {
        byId("folder-panel").hidden = true;
        folderHandle = null;
      }
    } catch (error) {
      if (error.name !== "AbortError") notify("Could not save to the folder. " + error.message, true);
    }
  });
  byId("save-file").addEventListener("click", async function () {
    if (!fileHandle || financeDirty) { if (financeDirty) notify("Enter valid P&L amounts before saving.", true); return; }
    try { await writeFile(fileHandle); }
    catch (error) { if (error.name !== "AbortError") notify("Could not save the file. Use Save As to choose a location.", true); }
  });
  byId("save-csv").addEventListener("click", async function () {
    if (financeDirty) { notify("Enter valid P&L amounts before saving.", true); return; }
    var suggestedName = fileName || "vekapp-expenses-" + today() + ".csv";
    if (supportsFileAccess) {
      try {
        var handle = await window.showSaveFilePicker({ suggestedName: suggestedName, types: pickerTypes });
        await writeFile(handle);
      } catch (error) {
        if (error.name !== "AbortError") notify("Could not save the file. " + error.message, true);
      }
      return;
    }
    var name = window.prompt("Save CSV as", suggestedName);
    if (!name || !name.trim()) return;
    name = name.trim().replace(/[\\/:*?"<>|]/g, "_");
    if (!/\.csv$/i.test(name)) name += ".csv";
    var url = URL.createObjectURL(csvBlob());
    var link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    dirty = false;
    fileName = name;
    fileHandle = null;
    updateFileStatus();
    notify("Download started. Keep the CSV file to reopen this session.");
  });
  window.addEventListener("beforeunload", function (event) {
    if (dirty || financeDirty) { event.preventDefault(); event.returnValue = ""; }
  });


  function selectedProject() {
    return data.projects.filter(function (p) { return p.id === data.selected; })[0];
  }
  function projectExpenses() {
    return data.expenses.filter(function (e) { return e.projectId === data.selected; });
  }
  function expenseChargeTotal() {
    return projectExpenses().reduce(function (sum, e) { return sum + e.charge; }, 0);
  }
  function discardFinance() {
    if (!financeDirty) return true;
    if (!window.confirm("Discard unsaved P&L changes?")) return false;
    financeDirty = false;
    updateFileStatus();
    return true;
  }
  function showView(view) {
    if (view === currentView) return true;
    if (!discardFinance()) return false;
    currentView = view;
    byId("expenses-view").hidden = view !== "expenses";
    byId("pnl-view").hidden = view !== "pnl";
    byId("page-title").textContent = view === "pnl" ? "Project P&L" : "Expenses";
    ["expenses", "pnl"].forEach(function (name) {
      var tab = byId("show-" + name);
      tab.classList.toggle("active", name === view);
      if (name === view) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
    if (view === "pnl") renderPnl();
    else renderRecent();
    window.scrollTo(0, 0);
    return true;
  }
  function updateProfit() {
    var costTotal = projectExpenses().reduce(function (sum, e) { return sum + e.cost; }, 0);
    var chargeInput = byId("total-charge");
    var taxInput = byId("tax-amount");
    var chargeValid = chargeInput.value !== "" && chargeInput.validity.valid;
    var taxValid = taxInput.value !== "" && taxInput.validity.valid;
    var gross = chargeValid ? cents(chargeInput.value) - costTotal : null;
    byId("total-cost").textContent = euros(costTotal);
    byId("gross-profit").textContent = gross === null ? "—" : euros(gross);
    byId("net-profit").textContent = gross === null || !taxValid ? "—" : euros(gross - cents(taxInput.value));
    byId("profit-basis").textContent = "Charge less costs, before taxes.";
    byId("charge-status").textContent = chargeOverride ? "Custom total charge" : "From expense charges";
    byId("reset-total-charge").hidden = !chargeOverride;
  }
  function renderPnl() {
    var selector = byId("pnl-project");
    selector.textContent = "";
    data.projects.forEach(function (p) {
      var option = document.createElement("option");
      option.value = p.id;
      option.textContent = p.name;
      selector.appendChild(option);
    });
    var p = selectedProject();
    selector.disabled = !p;
    if (p) selector.value = p.id;
    byId("pnl-empty").hidden = Boolean(p);
    byId("pnl-content").hidden = !p;
    financeDirty = false;
    if (!p) return;
    chargeOverride = p.totalCharge != null;
    byId("total-charge").value = ((chargeOverride ? p.totalCharge : expenseChargeTotal()) / 100).toFixed(2);
    byId("tax-amount").value = ((p.taxes || 0) / 100).toFixed(2);
    var container = byId("cost-categories");
    container.textContent = "";
    var entries = projectExpenses();
    if (!entries.length) container.appendChild(element("div", "empty", "No costs recorded yet."));
    ["Materials", "Labor", "Subcontractor", "Transport", "Equipment", "Other"].forEach(function (category) {
      var items = entries.filter(function (e) { return e.category === category; });
      if (!items.length) return;
      var details = element("details", "cost-category");
      var summary = element("summary", "");
      summary.appendChild(element("span", "", category));
      summary.appendChild(element("span", "category-sum", euros(items.reduce(function (sum, e) { return sum + e.cost; }, 0))));
      details.appendChild(summary);
      items.forEach(function (entry) {
        var row = element("div", "cost-item");
        row.appendChild(element("span", "cost-item-name", entry.description));
        var right = element("div", "entry-right");
        right.appendChild(element("div", "entry-price", euros(entry.cost)));
        var actions = element("div", "entry-actions");
        var edit = element("button", "link-button", "Edit");
        edit.type = "button";
        edit.addEventListener("click", function () {
          if (showView("expenses")) startEdit(entry);
        });
        var remove = element("button", "link-button", "Delete");
        remove.type = "button";
        remove.addEventListener("click", function () {
          if (financeDirty) { notify("Save or discard P&L changes before deleting a cost.", true); return; }
          if (!window.confirm("Delete this expense?")) return;
          var next = copyData();
          next.expenses = next.expenses.filter(function (e) { return e.id !== entry.id; });
          persist(next);
          renderRecent();
          renderPnl();
          notify("Expense deleted. Save the file to keep your changes.");
        });
        actions.appendChild(edit);
        actions.appendChild(remove);
        right.appendChild(actions);
        row.appendChild(right);
        details.appendChild(row);
      });
      container.appendChild(details);
    });
    updateProfit();
  }
  function updateFinanceSession() {
    var p = selectedProject();
    var chargeInput = byId("total-charge");
    var taxInput = byId("tax-amount");
    financeDirty = !chargeInput.value || !chargeInput.validity.valid || !taxInput.value || !taxInput.validity.valid;
    if (p && !financeDirty) {
      var next = copyData();
      next.projects = next.projects.map(function (item) {
        if (item.id !== p.id) return item;
        return { id: item.id, name: item.name, totalCharge: chargeOverride ? cents(chargeInput.value) : null,
          taxes: cents(taxInput.value) };
      });
      persist(next);
    }
    updateFileStatus();
    updateProfit();
  }
  byId("show-expenses").addEventListener("click", function () { showView("expenses"); });
  byId("show-pnl").addEventListener("click", function () { showView("pnl"); });
  byId("pnl-project").addEventListener("change", function (event) {
    var nextId = event.target.value;
    if (!discardFinance()) { event.target.value = data.selected; return; }
    data.selected = nextId;
    renderProjects();
    renderRecent();
    renderPnl();
  });
  byId("total-charge").addEventListener("input", function () {
    chargeOverride = true;
    updateFinanceSession();
  });
  byId("tax-amount").addEventListener("input", updateFinanceSession);
  byId("reset-total-charge").addEventListener("click", function () {
    chargeOverride = false;
    byId("total-charge").value = (expenseChargeTotal() / 100).toFixed(2);
    updateFinanceSession();
  });
  byId("finance-form").addEventListener("submit", function (event) { event.preventDefault(); });

  if (!supportsFolder) {
    byId("choose-folder").disabled = true;
    byId("choose-folder").title = "Folder access is unavailable in this browser.";
    if (supportsFileAccess) {
      byId("file-mode").textContent = "Folder access is unavailable in this browser. Use Save As to choose a file location.";
      byId("file-mode").hidden = false;
    }
  }
  if (!supportsFileAccess) {
    byId("save-csv").textContent = "Download copy";
    byId("file-mode").hidden = false;
  }
  resetForm();
  renderProjects();
  renderRecent();
})();
