(() => {
  "use strict";
  const API = "https://br-aged-snow-bictwk13-crembedapi.compute.c-5.ap-southeast-1.aws.neon.tech";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const toast = (message) => {
    const node = $("#toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 3200);
  };
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const state = { user: null, currentTemplateId: null, templates: [], filter: "all", query: "", pendingImport: null, fields: [], buttons: [], reportingTemplateId: null };

  async function api(path, options = {}) {
    const response = await fetch(API + path, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(data?.error?.message || "The request could not be completed.");
      error.status = response.status;
      error.code = data?.error?.code;
      throw error;
    }
    return data;
  }
  const contentFromEditor = () => ({
    title: $("#embedTitle").value.trim(),
    description: $("#embedDescription").value,
    footer: $("#embedFooter").value,
    color: $("#embedColor").value,
    author: $("#embedAuthor").value.trim(),
    url: $("#embedUrl").value.trim(),
    fields: state.fields.map((field) => ({ ...field })),
    buttons: state.buttons.map((button) => ({ ...button }))
  });
  function updatePreview() {
    $("#previewTitle").textContent = $("#embedTitle").value || "Untitled embed";
    $("#previewDescription").textContent = $("#embedDescription").value || "Your description will appear here.";
    $("#previewFooter").textContent = $("#embedFooter").value || "";
    $("#previewAccent").style.background = $("#embedColor").value;
    $("#colorValue").textContent = $("#embedColor").value.toUpperCase();
    $("#previewAuthor").textContent = $("#embedAuthor").value.trim();
    $("#previewAuthor").hidden = !$("#embedAuthor").value.trim();
    $("#previewFields").innerHTML = state.fields.filter((field) => field.name.trim() && field.value.trim()).map((field) =>
      '<div class="embed-field' + (field.inline ? ' inline' : '') + '"><b>' + escapeHTML(field.name) + '</b><span>' + escapeHTML(field.value) + '</span></div>'
    ).join("");
    $("#previewButtons").innerHTML = state.buttons.filter((button) => button.label.trim() && safeHttps(button.url)).map((button) =>
      '<a class="embed-button" href="' + escapeHTML(safeHttps(button.url)) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(button.label) + '</a>'
    ).join("");
  }
  function safeHttps(value) {
    try {
      const parsed = new URL(String(value || "").trim());
      return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : "";
    } catch { return ""; }
  }
  function renderFieldEditor() {
    const host = $("#embedFields");
    host.innerHTML = state.fields.map((field, index) =>
      '<div class="dynamic-item" data-field-index="' + index + '">' +
      '<div class="dynamic-item-top"><strong>Field ' + (index + 1) + '</strong><button class="remove-item" type="button" data-remove-field="' + index + '">Remove</button></div>' +
      '<div class="dynamic-grid"><div><label class="field-label">Name</label><input class="field" data-field-name="' + index + '" maxlength="256" value="' + escapeHTML(field.name) + '" placeholder="Field name"></div>' +
      '<div><label class="field-label">Value</label><textarea class="field" data-field-value="' + index + '" maxlength="1024" rows="2" placeholder="Field value">' + escapeHTML(field.value) + '</textarea></div></div>' +
      '<label class="inline-toggle"><input type="checkbox" data-field-inline="' + index + '"' + (field.inline ? ' checked' : '') + '> Display inline</label></div>'
    ).join("");
    $("[data-field-name]", host).forEach((input) => input.addEventListener("input", () => { state.fields[Number(input.dataset.fieldName)].name = input.value; updatePreview(); }));
    $("[data-field-value]", host).forEach((input) => input.addEventListener("input", () => { state.fields[Number(input.dataset.fieldValue)].value = input.value; updatePreview(); }));
    $("[data-field-inline]", host).forEach((input) => input.addEventListener("change", () => { state.fields[Number(input.dataset.fieldInline)].inline = input.checked; updatePreview(); }));
    $("[data-remove-field]", host).forEach((button) => button.addEventListener("click", () => { state.fields.splice(Number(button.dataset.removeField), 1); renderFieldEditor(); updatePreview(); }));
    $("#addEmbedField").disabled = state.fields.length >= 25;
  }
  function renderButtonEditor() {
    const host = $("#embedButtons");
    host.innerHTML = state.buttons.map((button, index) =>
      '<div class="dynamic-item" data-button-index="' + index + '">' +
      '<div class="dynamic-item-top"><strong>Link button ' + (index + 1) + '</strong><button class="remove-item" type="button" data-remove-button="' + index + '">Remove</button></div>' +
      '<label class="field-label">Button label</label><input class="field" data-button-label="' + index + '" maxlength="80" value="' + escapeHTML(button.label) + '" placeholder="Visit website">' +
      '<label class="field-label">HTTPS destination</label><input class="field" data-button-url="' + index + '" type="url" maxlength="2048" value="' + escapeHTML(button.url) + '" placeholder="https://example.com"></div>'
    ).join("");
    $("[data-button-label]", host).forEach((input) => input.addEventListener("input", () => { state.buttons[Number(input.dataset.buttonLabel)].label = input.value; updatePreview(); }));
    $("[data-button-url]", host).forEach((input) => input.addEventListener("input", () => { state.buttons[Number(input.dataset.buttonUrl)].url = input.value; updatePreview(); }));
    $("[data-remove-button]", host).forEach((button) => button.addEventListener("click", () => { state.buttons.splice(Number(button.dataset.removeButton), 1); renderButtonEditor(); updatePreview(); }));
    $("#addEmbedButton").disabled = state.buttons.length >= 5;
  }
  $("#addEmbedField").addEventListener("click", () => {
    if (state.fields.length >= 25) return;
    state.fields.push({ name: "", value: "", inline: false });
    renderFieldEditor(); updatePreview();
  });
  $("#addEmbedButton").addEventListener("click", () => {
    if (state.buttons.length >= 5) return;
    state.buttons.push({ label: "", url: "" });
    renderButtonEditor(); updatePreview();
  });
  ["embedAuthor", "embedUrl"].forEach((id) => $("#" + id).addEventListener("input", updatePreview));
  function discordPayload() {
    const content = contentFromEditor();
    const embed = {};
    if (content.title) embed.title = content.title;
    if (content.description) embed.description = content.description;
    if (content.author) embed.author = { name: content.author };
    if (safeHttps(content.url)) embed.url = safeHttps(content.url);
    if (content.footer) embed.footer = { text: content.footer };
    if (content.color) embed.color = parseInt(content.color.slice(1), 16);
    if (content.fields.length) embed.fields = content.fields.filter((field) => field.name.trim() && field.value.trim());
    const payload = { embeds: [embed] };
    const buttons = content.buttons.filter((button) => button.label.trim() && safeHttps(button.url));
    if (buttons.length) payload.components = [{ type: 1, components: buttons.map((button) => ({ type: 2, style: 5, label: button.label.trim(), url: safeHttps(button.url) })) }];
    return payload;
  }
  $("#copyJson").addEventListener("click", async () => {
    const output = JSON.stringify(discordPayload(), null, 2);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(output);
      else {
        const temporary = document.createElement("textarea");
        temporary.value = output; document.body.appendChild(temporary); temporary.select();
        document.execCommand("copy"); temporary.remove();
      }
      toast("Discord JSON copied to clipboard.");
    } catch { toast("Couldn't access the clipboard. Try again from a secure browser context."); }
  });

  function showView(name) {
    const views = ["dashboard", "studio", "community", "import", "my-templates"];
    if (!views.includes(name)) name = "dashboard";
    $$(".view").forEach((view) => view.classList.toggle("active", view.id === "view-" + name));
    $$("[data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
    if (name === "studio") updatePreview();
    if (name === "community") refreshCommunity();
    if (name === "my-templates") refreshLibrary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  $$("[data-view]").forEach((button) => button.addEventListener("click", () => showView(button.dataset.view)));
  ["embedTitle", "embedDescription", "embedFooter", "embedColor"].forEach((id) => $("#" + id).addEventListener("input", updatePreview));
  $$(".variable").forEach((button) => button.addEventListener("click", () => {
    const field = $("#embedDescription"), token = button.dataset.variable;
    const start = field.selectionStart, end = field.selectionEnd;
    field.setRangeText(token, start, end, "end");
    field.focus();
    updatePreview();
  }));

  const starters = {
    welcome: { name: "Midnight Welcome", category: "welcome", title: "Welcome to the server!", description: "Hey {user}, welcome to {server}! We're glad you're here. Take a look around and make yourself at home.", footer: "Powered by Kona", color: "#9B83FF" },
    announcement: { name: "Signal Boost", category: "announcement", title: "A little announcement", description: "Hey {server}! We have something new to share with everyone. Stay tuned for the details.", footer: "Announcements · {server}", color: "#D58BC9" },
    ticket: { name: "Support Desk", category: "support", title: "Need a hand?", description: "Our support team is here for you, {user}. Open a ticket and tell us how we can help.", footer: "Support team · {server}", color: "#72C8BD" }
  };
  function loadEditor(template, id = null) {
    const content = template.content || template;
    $("#templateName").value = template.title || template.name || content.title || "Untitled template";
    $("#templateCategory").value = template.category || "other";
    $("#templateVisibility").value = template.visibility || "private";
    $("#showCreator").checked = template.show_creator !== false;
    $("#embedTitle").value = content.title || "";
    $("#embedDescription").value = content.description || "";
    $("#embedFooter").value = content.footer || "";
    $("#embedColor").value = /^#[0-9a-f]{6}$/i.test(content.color || "") ? content.color : "#9B83FF";
    $("#embedAuthor").value = content.author || "";
    $("#embedUrl").value = content.url || "";
    state.fields = Array.isArray(content.fields) ? content.fields.map((field) => ({ name: field.name || "", value: field.value || "", inline: field.inline === true })) : [];
    state.buttons = Array.isArray(content.buttons) ? content.buttons.map((button) => ({ label: button.label || "", url: button.url || "" })) : [];
    renderFieldEditor(); renderButtonEditor();
    state.currentTemplateId = id || template.id || null;
    updatePreview();
  }
  $$(".template-card").forEach((card) => card.addEventListener("click", () => {
    const item = starters[card.dataset.template] || starters.welcome;
    loadEditor(item);
    showView("studio");
    toast(item.name + " starter loaded. Save it to your library when signed in.");
  }));

  async function refreshMe() {
    try {
      const result = await api("/api/me");
      state.user = result.user;
      const button = $("#creatorProfile");
      const status = $("#accountStatus");
      $("#accountDangerZone").hidden = !state.user;
      if (state.user) {
        status.textContent = "Creator: " + (state.user.global_name || state.user.username);
        button.textContent = "Change name";
        button.dataset.mode = "rename";
      } else {
        status.textContent = "Choose a display name to get started";
        button.textContent = "Set display name";
        button.dataset.mode = "create";
      }
    } catch {
      state.user = null;
      $("#accountStatus").textContent = "Account connection unavailable";
    }
  }
  async function setGuestName() {
    const current = state.user?.username || "";
    const name = window.prompt("Choose your creator name (2–32 characters):", current);
    if (name === null) return;
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 32) {
      toast("Your display name must be 2–32 characters.");
      return;
    }
    try {
      const result = await api("/auth/guest", { method: "POST", body: JSON.stringify({ name: clean }) });
      state.user = result.user;
      await refreshMe();
      await refreshLibrary();
      toast("Your creator name is ready.");
    } catch (error) { toast(error.message); }
  }
  async function accountAction() {
    return setGuestName();
  }
  $("#creatorProfile").addEventListener("click", accountAction);
  $("#libraryLogin").addEventListener("click", setGuestName);
  $("#deleteAccount").addEventListener("click", async () => {
    if (!state.user) return;
    const confirmed = window.confirm("Delete your Nights account and all original templates? Imported copies owned by other users remain, but your creator attribution is removed. This cannot be undone.");
    if (!confirmed) return;
    try {
      await api("/api/account", { method: "DELETE", body: "{}" });
      state.user = null;
      state.currentTemplateId = null;
      localStorage.removeItem("nights-crembed-draft");
      localStorage.removeItem("nights-pending-import");
      await refreshMe();
      await refreshLibrary();
      showView("dashboard");
      toast("Your Nights account and original templates were deleted.");
    } catch (error) { toast(error.message); }
  });

  function cardMarkup(template) {
    const category = escapeHTML(template.category || "other");
    const title = escapeHTML(template.title || "Untitled template");
    const creator = template.creator ? "@" + escapeHTML(template.creator) : "Community creator";
    const code = escapeHTML(template.share_code || "PRIVATE");
    const id = escapeHTML(template.id);
    const color = escapeHTML(template.content?.color || "#9B83FF");
    const creatorLine = "Kona - embed made by <strong>" + creator + "</strong>";
    return '<article class="community-card" data-category="' + category + '" data-name="' + title.toLowerCase() + '">' +
      '<div class="community-art" style="background:linear-gradient(135deg,' + color + '33,#171522 78%)">' +
      '<span class="art-tag">' + category.toUpperCase() + '</span><div class="art-lines"><i></i><i></i><i></i></div><div class="art-chip">✦</div></div>' +
      '<div class="community-card-body"><div><b>' + title + '</b><small>' + creatorLine + '</small></div><button class="like-button" type="button" data-like-id="' + id + '" aria-pressed="false">♡ ' + Number(template.likes || 0) + '</button></div>' +
      '<div class="community-card-foot"><span class="code-label">' + code + '</span><button class="small-import" data-import-id="' + id + '">Import ↗</button><button class="report-button" type="button" data-report-id="' + id + '">Report</button></div></article>';
  }
  async function refreshCommunity() {
    const grid = $("#communityGrid");
    if (!grid) return;
    grid.innerHTML = '<div class="empty-state"><h2>Loading templates…</h2></div>';
    const params = new URLSearchParams();
    if (state.filter !== "all") params.set("category", state.filter);
    if (state.query) params.set("q", state.query);
    try {
      const result = await api("/api/templates?" + params.toString());
      state.templates = result.templates || [];
      grid.innerHTML = state.templates.length
        ? state.templates.map(cardMarkup).join("")
        : '<div class="empty-state"><div class="empty-icon">✳</div><h2>The gallery is getting ready.</h2><p>There are no public templates here yet. Create an embed and publish it to be the first.</p><button class="outline-button" data-view="studio">Create a template ↗</button></div>';
      $$("[data-import-id]", grid).forEach((button) => button.addEventListener("click", () => importTemplate(button.dataset.importId)));
      $$("[data-like-id]", grid).forEach((button) => button.addEventListener("click", async () => {
        if (!state.user) { toast("Choose a display name to like templates."); return setGuestName(); }
        try {
          const result = await api("/api/templates/" + encodeURIComponent(button.dataset.likeId) + "/like", { method: "POST", body: "{}" });
          button.textContent = (result.liked ? "♥ " : "♡ ") + result.likes;
          button.setAttribute("aria-pressed", String(result.liked));
        } catch (error) { toast(error.message); }
      }));
      $$("[data-report-id]", grid).forEach((button) => button.addEventListener("click", () => {
        if (!state.user) { toast("Choose a display name to report a template."); return setGuestName(); }
        state.reportingTemplateId = button.dataset.reportId;
        $("#reportDialog").showModal();
      }));
      $$("[data-view]", grid).forEach((button) => button.addEventListener("click", () => showView(button.dataset.view)));
    } catch (error) {
      grid.innerHTML = '<div class="empty-state"><h2>Gallery unavailable.</h2><p>' + escapeHTML(error.message) + '</p><button class="outline-button" id="retryGallery">Try again</button></div>';
      $("#retryGallery")?.addEventListener("click", refreshCommunity);
    }
  }
  async function refreshLibrary() {
    const grid = $("#myTemplatesList"), empty = $("#libraryEmpty");
    if (!grid) return;
    if (!state.user) {
      grid.innerHTML = "";
      empty.hidden = false;
      return;
    }
    grid.innerHTML = '<div class="empty-state"><h2>Loading your templates…</h2></div>';
    try {
      const result = await api("/api/templates/mine");
      const items = result.templates || [];
      empty.hidden = items.length > 0;
      grid.innerHTML = items.map((template) => {
        const title = escapeHTML(template.title);
        const category = escapeHTML(template.category);
        const visibility = escapeHTML(template.visibility);
        const id = escapeHTML(template.id);
        const code = template.share_code ? '<small class="code-label">' + escapeHTML(template.share_code) + '</small>' : '<small class="code-label">PRIVATE</small>';
        return '<article class="community-card"><div class="community-art" style="background:linear-gradient(135deg,' + escapeHTML(template.content?.color || "#9B83FF") + '33,#171522 78%)"><span class="art-tag">' + category.toUpperCase() + ' · ' + visibility.toUpperCase() + '</span><div class="art-lines"><i></i><i></i></div></div><div class="community-card-body"><div><b>' + title + '</b><small>' + code + '</small></div></div><div class="community-card-foot"><button class="small-import" data-edit-id="' + id + '">Edit</button><button class="small-import" data-delete-id="' + id + '">Delete</button></div></article>';
      }).join("");
      $$("[data-edit-id]", grid).forEach((button) => button.addEventListener("click", () => editTemplate(button.dataset.editId)));
      $$("[data-delete-id]", grid).forEach((button) => button.addEventListener("click", () => deleteTemplate(button.dataset.deleteId)));
    } catch (error) {
      grid.innerHTML = '<div class="empty-state"><h2>Library unavailable.</h2><p>' + escapeHTML(error.message) + '</p></div>';
    }
  }
  async function editTemplate(id) {
    try {
      const result = await api("/api/templates/" + encodeURIComponent(id));
      loadEditor(result.template, result.template.id);
      showView("studio");
    } catch (error) { toast(error.message); }
  }
  async function deleteTemplate(id) {
    if (!window.confirm("Delete this template? This cannot be undone.")) return;
    try {
      await api("/api/templates/" + encodeURIComponent(id), { method: "DELETE" });
      toast("Template deleted.");
      refreshLibrary();
    } catch (error) { toast(error.message); }
  }
  async function saveTemplate(visibility) {
    if (!state.user) {
      toast("Choose a display name before saving templates.");
      return null;
    }
    const body = {
      title: $("#templateName").value.trim() || $("#embedTitle").value.trim() || "Untitled template",
      category: $("#templateCategory").value,
      visibility,
      show_creator: $("#showCreator").checked,
      content: contentFromEditor()
    };
    const path = state.currentTemplateId ? "/api/templates/" + encodeURIComponent(state.currentTemplateId) : "/api/templates";
    const result = await api(path, { method: state.currentTemplateId ? "PATCH" : "POST", body: JSON.stringify(body) });
    state.currentTemplateId = result.template.id;
    $("#templateVisibility").value = visibility;
    return result.template;
  }
  $("#saveDraft").addEventListener("click", async () => {
    if (!state.user) {
      try {
        localStorage.setItem("nights-crembed-draft", JSON.stringify({
          name: $("#templateName").value, category: $("#templateCategory").value,
          title: $("#embedTitle").value, description: $("#embedDescription").value,
          footer: $("#embedFooter").value, color: $("#embedColor").value,
          author: $("#embedAuthor").value, url: $("#embedUrl").value,
          fields: state.fields, buttons: state.buttons
        }));
        toast("Draft saved in this browser. Choose a display name to sync it to your library.");
      } catch { toast("Browser storage is unavailable."); }
      return;
    }
    try {
      const template = await saveTemplate("private");
      toast("Draft saved to your Nights library.");
      if (template) refreshLibrary();
    } catch (error) { toast(error.message); }
  });
  $("#publishTemplate").addEventListener("click", async () => {
    if (!state.user) { toast("Choose a display name before publishing."); return setGuestName(); }
    try {
      const visibility = $("#templateVisibility").value === "private" ? "public" : $("#templateVisibility").value;
      const template = await saveTemplate(visibility);
      toast(visibility === "public" ? "Published! Share code: " + template.share_code : "Template saved. Share code: " + template.share_code);
      refreshCommunity();
    } catch (error) { toast(error.message); }
  });
  $("#resetEditor").addEventListener("click", () => {
    loadEditor(starters.welcome);
    toast("Editor reset.");
  });

  async function importCode(code) {
    const normalized = String(code || "").trim().toUpperCase();
    if (!/^NIGHT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/.test(normalized)) {
      $("#importMessage").textContent = "Enter a valid Nights code.";
      $("#importMessage").style.color = "#f0a5ae";
      return;
    }
    try {
      const preview = await api("/api/templates/code?code=" + encodeURIComponent(normalized));
      if (!state.user) {
        state.pendingImport = normalized;
        localStorage.setItem("nights-pending-import", normalized);
        $("#importMessage").textContent = "Found " + preview.template.title + ". Choose a display name to create your own editable copy.";
        $("#importMessage").style.color = "#d6c5ff";
        toast("Template found. Sign in to import it.");
        return;
      }
      const result = await api("/api/templates/code/" + encodeURIComponent(normalized) + "/import", { method: "POST", body: "{}" });
      loadEditor(result.template, result.template.id);
      $("#importMessage").textContent = "Imported " + preview.template.title + " as an independent copy.";
      $("#importMessage").style.color = "#9ce5ce";
      showView("studio");
      toast("Template imported to your library.");
    } catch (error) {
      $("#importMessage").textContent = error.message;
      $("#importMessage").style.color = "#f0a5ae";
    }
  }
  async function importTemplate(id) {
    if (!state.user) {
      toast("Choose a display name to import community templates.");
      return setGuestName();
    }
    try {
      const result = await api("/api/templates/" + encodeURIComponent(id) + "/import", { method: "POST", body: "{}" });
      loadEditor(result.template, result.template.id);
      showView("studio");
      toast("Independent copy added to your library.");
    } catch (error) { toast(error.message); }
  }
  $("#importForm").addEventListener("submit", (event) => {
    event.preventDefault();
    importCode($("#templateCode").value);
  });
  $$(".filter-pill").forEach((button) => button.addEventListener("click", () => {
    $$(".filter-pill").forEach((pill) => pill.classList.toggle("selected", pill === button));
    state.filter = button.dataset.filter;
    refreshCommunity();
  }));
  $("#templateSearch").addEventListener("input", () => {
    state.query = $("#templateSearch").value.trim();
    refreshCommunity();
  });

  $("#cancelReport").addEventListener("click", () => $("#reportDialog").close());
  $("#reportForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.reportingTemplateId) return;
    const body = { reason: $("#reportReason").value, details: $("#reportDetails").value.trim() };
    try {
      await api("/api/templates/" + encodeURIComponent(state.reportingTemplateId) + "/report", { method: "POST", body: JSON.stringify(body) });
      $("#reportDialog").close();
      $("#reportDetails").value = "";
      state.reportingTemplateId = null;
      toast("Report submitted. Thank you for helping keep Nights safe.");
    } catch (error) { toast(error.message); }
  });

  function processOAuthReturn() {
    const params = new URLSearchParams(window.location.search);
    const auth = params.get("auth");
    if (!auth) return;
    history.replaceState({}, "", window.location.pathname);
    if (auth === "success") toast("Discord account connected.");
    else toast("Discord sign-in could not be completed (" + auth.replace(/[^a-z_]/g, "") + ").");
  }
  async function init() {
    try {
      const saved = JSON.parse(localStorage.getItem("nights-crembed-draft") || "null");
      if (saved) {
        $("#templateName").value = saved.name || "Untitled template";
        $("#templateCategory").value = saved.category || "other";
        $("#embedTitle").value = saved.title || "";
        $("#embedDescription").value = saved.description || "";
        $("#embedFooter").value = saved.footer || "";
        $("#embedColor").value = saved.color || "#9B83FF";
        $("#embedAuthor").value = saved.author || "";
        $("#embedUrl").value = saved.url || "";
        state.fields = Array.isArray(saved.fields) ? saved.fields : [];
        state.buttons = Array.isArray(saved.buttons) ? saved.buttons : [];
        renderFieldEditor(); renderButtonEditor();
      }
    } catch {}
    processOAuthReturn();
    await refreshMe();
    renderFieldEditor(); renderButtonEditor();
    updatePreview();
    if (state.user) {
      const pending = localStorage.getItem("nights-pending-import");
      if (pending) {
        localStorage.removeItem("nights-pending-import");
        await importCode(pending);
      }
    }
  }
  init();
})();