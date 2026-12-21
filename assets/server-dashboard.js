(() => {
  "use strict";
  const API = "https://br-aged-snow-bictwk13-crembedapi.compute.c-5.ap-southeast-1.aws.neon.tech";
  const $ = (selector, root = document) => root.querySelector(selector);
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const types = {
    welcome: "Welcome message",
    goodbye: "Goodbye message",
    boost: "Boost announcement",
    ticket: "Ticket panel",
    reaction_roles: "Reaction-role panel"
  };
  const state = { guilds: [], selectedGuild: null, configs: new Map() };
  async function api(path, options = {}) {
    const response = await fetch(API + path, {
      ...options, credentials: "include",
      headers: { ...(options.body ? { "content-type": "application/json" } : {}), ...(options.headers || {}) }
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) throw new Error(data?.error?.message || "The request could not be completed.");
    return data;
  }
  function notice(message, error = false) {
    const node = $("#serverConnectNote");
    node.textContent = message;
    node.classList.toggle("error", error);
  }
  function renderGuilds() {
    const host = $("#serverGrid");
    host.innerHTML = state.guilds.map((guild) => {
      const icon = guild.icon
        ? '<img src="https://cdn.discordapp.com/icons/' + encodeURIComponent(guild.id) + '/' + encodeURIComponent(guild.icon) + '.png?size=96" alt="" loading="lazy">'
        : '<span class="server-placeholder">' + escapeHTML((guild.name || "?").slice(0, 1).toUpperCase()) + "</span>";
      return '<button class="server-card" type="button" data-guild-id="' + escapeHTML(guild.id) + '">' +
        icon + '<span class="server-card-copy"><b>' + escapeHTML(guild.name) + '</b><small>' +
        (guild.kona_installed ? "Kona installed · " : "Kona not detected · ") +
        (guild.owner ? "Server owner" : "Manage Server permission") + '</small></span><span class="server-card-arrow">→</span></button>';
    }).join("");
    host.querySelectorAll("[data-guild-id]").forEach((button) => button.addEventListener("click", () => {
      const guild = state.guilds.find((item) => item.id === button.dataset.guildId);
      if (guild) selectGuild(guild);
    }));
  }
  async function loadGuilds() {
    try {
      const result = await api("/api/guilds");
      state.guilds = Array.isArray(result.guilds) ? result.guilds : [];
      renderGuilds();
      notice(state.guilds.length
        ? "Showing servers where your Discord account has Manage Server or Administrator permission. Select one to configure Kona."
        : "No manageable servers were returned. Check your Discord permissions, then refresh.");
    } catch (error) {
      state.guilds = [];
      renderGuilds();
      notice(error.message + " Connect Discord to continue.", true);
      $("#serverGrid").innerHTML = '<div class="server-empty"><b>Discord connection needed</b><p>Sign in with Discord to securely load your manageable servers.</p><button class="solid-button" id="connectDiscordAgain" type="button">Connect Discord</button></div>';
      $("#connectDiscordAgain").addEventListener("click", () => { window.location.assign(API + "/auth/discord"); });
    }
  }
  async function selectGuild(guild) {
    if (!guild.kona_installed) {
      notice("Kona is not detected in " + guild.name + ". Invite Kona to that server, then refresh the server list.", true);
      return;
    }
    state.selectedGuild = guild;
    $("#selectedServerName").textContent = guild.name;
    $("#serverGrid").hidden = true;
    $("#serverEditor").hidden = false;
    await loadMessageConfig();
  }

  function updateServerPreview() {
    $("#serverPreviewContent").textContent = $("#serverMessageContent").value;
    $("#serverPreviewTitle").textContent = $("#serverEmbedTitle").value || "Your embed title";
    $("#serverPreviewDescription").textContent = $("#serverEmbedDescription").value || "Your embed description will appear here.";
    $("#serverPreviewFooter").textContent = $("#serverEmbedFooter").value;
    $("#serverPreviewAccent").style.background = $("#serverEmbedColor").value;
    const imageUrl = $("#serverEmbedImage").value.trim() || $("#serverEmbedThumbnail").value.trim();
    const image = $("#serverPreviewImage");
    if (imageUrl && /^https:\/\//i.test(imageUrl)) {
      image.src = imageUrl;
      image.hidden = false;
    } else {
      image.removeAttribute("src");
      image.hidden = true;
    }
  }
\n  async function loadMessageConfig() {
    const guild = state.selectedGuild;
    if (!guild) return;
    const type = $("#serverMessageType").value;
    $("#serverSaveStatus").textContent = "Loading…";
    try {
      const result = await api("/api/guilds/" + encodeURIComponent(guild.id) + "/messages/" + type);
      const config = result.config || {};
      const embed = config.embed || {};
      $("#serverMessageContent").value = config.content || "";
      $("#serverChannelId").value = config.channel_id || "";
      $("#serverMessageEnabled").checked = config.enabled !== false;
      $("#serverEmbedTitle").value = embed.title || "";
      $("#serverEmbedDescription").value = embed.description || "";
      $("#serverEmbedColor").value = /^#[0-9a-f]{6}$/i.test(embed.color || "") ? embed.color : "#9B83FF";
      $("#serverEmbedFooter").value = embed.footer || "";
      $("#serverEmbedImage").value = embed.image || "";
      $("#serverEmbedThumbnail").value = embed.thumbnail || "";
      $("#serverEmbedTimestamp").checked = embed.timestamp === true;
      updateServerPreview();
      $("#serverSaveStatus").textContent = result.version ? "Saved · version " + result.version : "Not customized yet";
    } catch (error) {
      $("#serverSaveStatus").textContent = error.message;
    }
  }
  $("#refreshServers").addEventListener("click", loadGuilds);
  $("#backToServers").addEventListener("click", () => {
    state.selectedGuild = null;
    $("#serverEditor").hidden = true;
    $("#serverGrid").hidden = false;
  });
  $("#serverMessageType").addEventListener("change", loadMessageConfig);
  ["serverMessageContent", "serverEmbedTitle", "serverEmbedDescription", "serverEmbedFooter", "serverEmbedColor", "serverEmbedImage", "serverEmbedThumbnail"].forEach((id) => {
    $("#" + id).addEventListener("input", updateServerPreview);
  });
  $("#serverMessageForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const guild = state.selectedGuild;
    if (!guild) return;
    const type = $("#serverMessageType").value;
    const channelId = $("#serverChannelId").value.trim();
    if (channelId && !/^\d{17,20}$/.test(channelId)) {
      $("#serverSaveStatus").textContent = "Enter a valid Discord channel ID.";
      return;
    }
    const title = $("#serverEmbedTitle").value.trim();
    const description = $("#serverEmbedDescription").value;
    if (!title && !description.trim()) {
      $("#serverSaveStatus").textContent = "Add an embed title or description before saving.";
      return;
    }
    const payload = {
      enabled: $("#serverMessageEnabled").checked,
      channel_id: channelId || null,
      content: $("#serverMessageContent").value,
      embed: {
        title,
        description,
        footer: $("#serverEmbedFooter").value,
        color: $("#serverEmbedColor").value,
        image: $("#serverEmbedImage").value.trim(),
        thumbnail: $("#serverEmbedThumbnail").value.trim(),
        timestamp: $("#serverEmbedTimestamp").checked,
        author: "", url: "", fields: [], buttons: []
      }
    };
    $("#serverSaveStatus").textContent = "Saving…";
    try {
      const result = await api("/api/guilds/" + encodeURIComponent(guild.id) + "/messages/" + type, {
        method: "PUT", body: JSON.stringify(payload)
      });
      $("#serverSaveStatus").textContent = "Saved · version " + result.version;
    } catch (error) {
      $("#serverSaveStatus").textContent = error.message;
    }
  });
  document.querySelectorAll('[data-view="servers"]').forEach((button) => button.addEventListener("click", loadGuilds));
  const query = new URLSearchParams(window.location.search);
  if (query.get("view") === "servers") {
    const button = document.querySelector('[data-view="servers"]');
    if (button) button.click();
  }
  if (query.has("oauth")) {
    if (query.get("oauth") === "success") notice("Discord connected. Your manageable servers are ready.");
    else notice("Discord sign-in could not be completed. Please try again.", true);
    history.replaceState({}, "", window.location.pathname + (query.get("view") === "servers" ? "?view=servers" : ""));
  }
})();
