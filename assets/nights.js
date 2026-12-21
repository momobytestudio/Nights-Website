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
  const state = { user: null, currentTemplateId: null, templates: [], filter: "all", query: "", pendingImport: null };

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
    color: $("#embedColor").value
  });
  function updatePreview() {
    $("#previewTitle").textContent = $("#embedTitle").value || "Untitled embed";
    $("#previewDescription").textContent = $("#embedDescription").value || "Your description will appear here.";
    $("#previewFooter").textContent = $("#embedFooter").value || "";
    $("#previewAccent").style.background = $("#embedColor").value;
    $("#colorValue").textContent = $("#embedColor").value.toUpperCase();
  }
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
      const button = $("#discordLogin");
      const status = $("#accountStatus");
      if (state.user) {
        status.textContent = "Signed in as " + (state.user.global_name || state.user.username);
        button.textContent = "Sign out";
        button.dataset.mode = "logout";
      } else {
        status.textContent = "Discord account required";
        button.innerHTML = '<span class="discord-glyph">◉</span> Login with Discord';
        button.dataset.mode = "login";
      }
    } catch {
      state.user = null;
      $("#accountStatus").textContent = "Account connection unavailable";
    }
  }
  async function startLogin() {
    try {
      const status = await api("/auth/status");
      if (!status.configured) {
        toast("Discord sign-in is not configured yet. The editor still works locally.");
        return;
      }
      window.location.assign(API + "/auth/discord");
    } catch (error) { toast(error.message); }
  }
  async function accountAction() {
    if (!state.user) return startLogin();
    try {
      await api("/auth/logout", { method: "POST", body: "{}" });
      state.user = null;
      state.currentTemplateId = null;
      await refreshMe();
      toast("You have been signed out.");
      showView("dashboard");
    } catch (error) { toast(error.message); }
  }
  $("#discordLogin").addEventListener("click", accountAction);
  $("#libraryLogin").addEventListener("click", startLogin);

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
      '<div class="community-card-body"><div><b>' + title + '</b><small>' + creatorLine + '</small></div><span class="likes">♡ ' + Number(template.likes || 0) + '</span></div>' +
      '<div class="community-card-foot"><span class="code-label">' + code + '</span><button class="small-import" data-import-id="' + id + '">Import ↗</button></div></article>';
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
      toast("Sign in with Discord to sync templates to your library.");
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
          footer: $("#embedFooter").value, color: $("#embedColor").value
        }));
        toast("Draft saved in this browser. Sign in later to sync it.");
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
    if (!state.user) { toast("Sign in with Discord before publishing."); return startLogin(); }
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
        $("#importMessage").textContent = "Found " + preview.template.title + ". Sign in with Discord to create your own editable copy.";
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
      toast("Sign in with Discord to import community templates.");
      return startLogin();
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
  $("#tryDemoCode").addEventListener("click", () => {
    $("#templateCode").value = "NIGHT-7K2P";
    importCode("NIGHT-7K2P");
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
      if (saved && !$("#embedTitle").value) {
        $("#templateName").value = saved.name || "Untitled template";
        $("#templateCategory").value = saved.category || "other";
        $("#embedTitle").value = saved.title || "";
        $("#embedDescription").value = saved.description || "";
        $("#embedFooter").value = saved.footer || "";
        $("#embedColor").value = saved.color || "#9B83FF";
      }
    } catch {}
    processOAuthReturn();
    await refreshMe();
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