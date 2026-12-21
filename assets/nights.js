(() => {
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
  const toast = (message) => {
    const node = $("#toast"); node.textContent = message; node.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove("show"), 3000);
  };
  const templates = {
    "NIGHT-7K2P": {name:"Midnight Welcome", creator:"NightsTeam", title:"Welcome to the server!", description:"Hey {user}, welcome to {server}! We're glad you're here. Take a look around and make yourself at home.", footer:"Powered by Kona", color:"#9b83ff", category:"welcome"},
    "NIGHT-4M8Q": {name:"Signal Boost", creator:"MomoByte", title:"A little announcement", description:"Hey {server}! We have something new to share with everyone. Stay tuned for the details.", footer:"Announcements · {server}", color:"#d58bc9", category:"announcement"},
    "NIGHT-2R6W": {name:"Support Desk", creator:"NightsTeam", title:"Need a hand?", description:"Our support team is here for you, {user}. Open a ticket and tell us how we can help.", footer:"Support team · {server}", color:"#72c8bd", category:"support"}
  };
  const views = ["dashboard","studio","community","import","my-templates"];
  function showView(name) {
    if (!views.includes(name)) name="dashboard";
    $$(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+name));
    $$("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
    if(name==="studio") updatePreview();
    window.scrollTo({top:0,behavior:"smooth"});
  }
  $$("[data-view]").forEach(button=>button.addEventListener("click",()=>showView(button.dataset.view)));
  function updatePreview() {
    $("#previewTitle").textContent=$("#embedTitle").value || "Untitled embed";
    $("#previewDescription").textContent=$("#embedDescription").value || "Your description will appear here.";
    $("#previewFooter").textContent=$("#embedFooter").value || "";
    $("#previewAccent").style.background=$("#embedColor").value;
    $("#colorValue").textContent=$("#embedColor").value.toUpperCase();
  }
  ["embedTitle","embedDescription","embedFooter","embedColor"].forEach(id=>$("#"+id).addEventListener("input",updatePreview));
  $$(".variable").forEach(button=>button.addEventListener("click",()=>{
    const field=$("#embedDescription"), token=button.dataset.variable, start=field.selectionStart, end=field.selectionEnd;
    field.setRangeText(token,start,end,"end"); field.focus(); updatePreview();
  }));
  function loadTemplate(code) {
    const item=templates[code.trim().toUpperCase()];
    if(!item) { $("#importMessage").textContent="We couldn't find that code. Check it and try again."; $("#importMessage").style.color="#f0a5ae"; return false; }
    $("#embedTitle").value=item.title; $("#embedDescription").value=item.description; $("#embedFooter").value=item.footer; $("#embedColor").value=item.color;
    updatePreview(); $("#importMessage").textContent=item.name+" loaded — made by @"+item.creator+". Your editable copy is ready."; $("#importMessage").style.color="#9ce5ce";
    showView("studio"); toast(item.name+" imported as your own editable copy.");
    return true;
  }
  $("#importForm").addEventListener("submit",e=>{e.preventDefault();loadTemplate($("#templateCode").value);});
  $("#tryDemoCode").addEventListener("click",()=>{$("#templateCode").value="NIGHT-7K2P";loadTemplate("NIGHT-7K2P");});
  $$("[data-import]").forEach(button=>button.addEventListener("click",()=>{const code=button.dataset.import;$("#templateCode").value=code;loadTemplate(code);}));
  $$(".template-card").forEach(card=>card.addEventListener("click",()=>{const key=card.dataset.template;const code=key==="welcome"?"NIGHT-7K2P":key==="announcement"?"NIGHT-4M8Q":"NIGHT-2R6W";loadTemplate(code);}));
  $("#saveDraft").addEventListener("click",()=>{
    const draft={title:$("#embedTitle").value,description:$("#embedDescription").value,footer:$("#embedFooter").value,color:$("#embedColor").value};
    try{localStorage.setItem("nights-crembed-draft",JSON.stringify(draft));toast("Draft saved in this browser.");}catch{toast("Browser storage is unavailable.");}
  });
  $("#resetEditor").addEventListener("click",()=>{ $("#embedTitle").value="Welcome to the server!";$("#embedDescription").value="Hey {user}, welcome to {server}! We're glad you're here.";$("#embedFooter").value="Powered by Kona";$("#embedColor").value="#9b83ff";updatePreview();toast("Editor reset.");});
  $("#publishTemplate").addEventListener("click",()=>toast("Discord sign-in and publishing will be enabled when the secure Nights backend is connected."));
  $("#discordLogin").addEventListener("click",()=>toast("Discord OAuth is not connected yet. No account has been signed in."));
  $("#libraryLogin").addEventListener("click",()=>toast("Discord OAuth is not connected yet. Your library will sync after sign-in is configured."));
  $$(".filter-pill").forEach(button=>button.addEventListener("click",()=>{
    $$(".filter-pill").forEach(p=>p.classList.toggle("selected",p===button));
    const filter=button.dataset.filter;
    $$(".community-card").forEach(card=>card.hidden=filter!=="all"&&card.dataset.category!==filter);
  }));
  $("#templateSearch").addEventListener("input",()=>{
    const query=$("#templateSearch").value.toLowerCase();
    $$(".community-card").forEach(card=>card.hidden=!card.dataset.name.includes(query)&&!card.dataset.category.includes(query));
  });
  try { const saved=JSON.parse(localStorage.getItem("nights-crembed-draft")||"null"); if(saved){$("#embedTitle").value=saved.title||"";$("#embedDescription").value=saved.description||"";$("#embedFooter").value=saved.footer||"";$("#embedColor").value=saved.color||"#9b83ff";} } catch {}
  updatePreview();
})();