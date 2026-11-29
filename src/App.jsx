import { useState, useEffect, useCallback, useRef } from "react";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const API = "https://onechat-backend-production.up.railway.app/api";

// ─── API HELPER ──────────────────────────────────────────────────────────────
const api = async (path, options = {}) => {
  const token = localStorage.getItem("oc_token");
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
};

// ─── STYLES ──────────────────────────────────────────────────────────────────
const S = {
  root: { display:"flex", flexDirection:"column", height:"100vh", background:"#0d0d12", color:"#e2e2f0", fontFamily:"'DM Sans','Segoe UI',sans-serif", overflow:"hidden" },
  topbar: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"0 20px", height:50, background:"#13131a", borderBottom:"1px solid #1e1e2e", flexShrink:0, zIndex:20 },
  card: { background:"#16161f", border:"1px solid #1e1e2e", borderRadius:12 },
  badge: (c) => ({ background:c+"22", color:c, border:`1px solid ${c}44`, borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600, whiteSpace:"nowrap" }),
  btn: (c="#6c4fd8") => ({ background:c, border:"none", borderRadius:8, padding:"7px 16px", color:"#fff", cursor:"pointer", fontSize:13, fontWeight:600, display:"flex", alignItems:"center", gap:6 }),
  btnOutline: { background:"transparent", border:"1px solid #2a2a3e", borderRadius:8, padding:"6px 14px", color:"#a0a0c0", cursor:"pointer", fontSize:13 },
  input: { background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:8, padding:"8px 12px", color:"#e2e2f0", fontSize:13, outline:"none", width:"100%", fontFamily:"inherit" },
};

// ─── SPINNER ─────────────────────────────────────────────────────────────────
const Spinner = ({ size = 20 }) => (
  <div style={{ width:size, height:size, border:`2px solid #2a2a3e`, borderTop:`2px solid #a78bfa`, borderRadius:"50%", animation:"spin 0.8s linear infinite", flexShrink:0 }}/>
);

// ─── NODE AVATAR ─────────────────────────────────────────────────────────────
// Shows the node's Revolt server icon, falling back to the node's first letter
// when there's no icon, the lookup fails, or the image fails to load.
const nodeIconCache = new Map(); // nodeId -> Promise<string|null>, shared by every avatar
const fetchNodeIcon = (nodeId) => {
  if (!nodeIconCache.has(nodeId)) {
    nodeIconCache.set(nodeId, api(`/nodes/${nodeId}/revolt-icon`)
      .then(d => d.icon_url || null)
      .catch(() => { nodeIconCache.delete(nodeId); return null; })); // retry on next mount
  }
  return nodeIconCache.get(nodeId);
};

const NodeAvatar = ({ node, size = 26, radius = 7, fontSize = 12, style = {} }) => {
  const nodeId = node?.id;
  // State is tagged with the node/url it belongs to, so switching nodes never shows a stale icon.
  const [icon, setIcon] = useState({ nodeId:null, url:null });
  const [loadedUrl, setLoadedUrl] = useState(null);
  const [failedUrl, setFailedUrl] = useState(null);
  useEffect(() => {
    if (!nodeId) return;
    let alive = true;
    fetchNodeIcon(nodeId).then(url => { if (alive) setIcon({ nodeId, url }); });
    return () => { alive = false; };
  }, [nodeId]);
  const url = icon.nodeId === nodeId ? icon.url : null;
  const letter = (node?.name || "").trim().charAt(0).toUpperCase() || "?";
  const showImg = url && loadedUrl === url && failedUrl !== url;
  return (
    <div style={{ width:size, height:size, borderRadius:radius, display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontSize, flexShrink:0, overflow:"hidden", ...style }}>
      {url && failedUrl !== url && (
        <img src={url} alt={node?.name || ""} onLoad={() => setLoadedUrl(url)} onError={() => setFailedUrl(url)}
          style={{ width:"100%", height:"100%", objectFit:"cover", display:showImg ? "block" : "none" }}/>
      )}
      {!showImg && letter}
    </div>
  );
};

// ─── NODE DRAG-TO-REORDER ────────────────────────────────────────────────────
// Native HTML5 drag-and-drop over a node list. onReorder receives the new array.
const useNodeDrag = (nodes, onReorder) => {
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const indexOf = (id) => nodes.findIndex(n => n.id === id);
  const reset = () => { setDragId(null); setOverId(null); };

  const itemProps = (node) => !onReorder ? {} : {
    draggable: true,
    title: "Drag to reorder",
    onDragStart: e => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", node.id); // required for Firefox to start a drag
      setDragId(node.id);
    },
    onDragOver: e => {
      if (!dragId) return; // ignore drags that didn't start from this list
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (overId !== node.id) setOverId(node.id);
    },
    onDrop: e => {
      e.preventDefault();
      const from = indexOf(dragId), to = indexOf(node.id);
      if (from >= 0 && to >= 0 && from !== to) {
        const next = [...nodes];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        onReorder(next);
      }
      reset();
    },
    onDragEnd: reset,
  };

  // Where the dragged node will land relative to this one: a line above or below it.
  const dropEdge = (node) => {
    if (!dragId || overId !== node.id || dragId === node.id) return null;
    return indexOf(dragId) < indexOf(node.id) ? "bottom" : "top";
  };
  const dragStyle = (node) => {
    const edge = dropEdge(node);
    return {
      opacity: dragId === node.id ? 0.4 : 1,
      boxShadow: edge === "top" ? "inset 0 2px 0 #a78bfa" : edge === "bottom" ? "inset 0 -2px 0 #a78bfa" : "none",
    };
  };
  return { itemProps, dragStyle };
};

// ─── LOGIN PAGE ───────────────────────────────────────────────────────────────
const LoginPage = ({ onLogin }) => {
  const [form, setForm] = useState({ username:"", password:"" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const data = await api("/auth/login", { method:"POST", body: form });
      localStorage.setItem("oc_token", data.token);
      onLogin(data.user);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ display:"flex", height:"100vh", background:"#080810", fontFamily:"'DM Sans','Segoe UI',sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700;800&display=swap');
        * { box-sizing:border-box; margin:0; padding:0; }
        @keyframes spin { to { transform:rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        input::placeholder { color:#3a3a6a; }
        .login-input:focus { border-color:#7c5af0 !important; outline:none; }
      `}</style>
      <div style={{ flex:1, background:"linear-gradient(135deg,#080810,#0e0e1a,#0d0820)", display:"flex", flexDirection:"column", justifyContent:"space-between", padding:"40px 48px", position:"relative", overflow:"hidden" }}>
        <div style={{ position:"absolute", top:"40%", left:"40%", transform:"translate(-50%,-50%)", width:500, height:500, background:"radial-gradient(circle,rgba(124,90,240,0.1),transparent 70%)", pointerEvents:"none" }}/>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <a href="/landing.html" style={{ display:"flex", alignItems:"center", gap:10, textDecoration:"none" }}>
            <img src="/logo.png" alt="BoostChat" style={{ width:36, height:36, borderRadius:9 }}/>
            <span style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:19, color:"#e8e8f5" }}>Boost<span style={{ color:"#7c5af0" }}>Chat</span></span>
          </a>
          <a href="/landing.html" style={{ display:"flex", alignItems:"center", gap:6, color:"#6060a0", fontSize:13, textDecoration:"none", border:"1px solid #1e1e35", borderRadius:8, padding:"6px 14px" }}>← Back to site</a>
        </div>
        <div style={{ position:"relative", zIndex:1 }}>
          <div style={{ display:"inline-flex", alignItems:"center", gap:8, background:"rgba(124,90,240,0.1)", border:"1px solid rgba(124,90,240,0.25)", borderRadius:100, padding:"5px 14px", fontSize:11, fontWeight:700, color:"#a78bfa", letterSpacing:0.5, marginBottom:28 }}>
            <span style={{ width:6, height:6, borderRadius:"50%", background:"#3ecfb2", boxShadow:"0 0 8px #3ecfb2", animation:"pulse 2s infinite", display:"inline-block" }}></span>
            PRIVATE · INVITE ONLY
          </div>
          <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"clamp(36px,4vw,58px)", fontWeight:800, letterSpacing:"-1.5px", lineHeight:1.1, marginBottom:16, color:"#e8e8f5" }}>
            Your business.<br/>
            <span style={{ background:"linear-gradient(135deg,#7c5af0,#3ecfb2)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>Fully wired.</span>
          </h1>
          <p style={{ color:"#6060a0", fontSize:15, lineHeight:1.7, maxWidth:380, marginBottom:32 }}>Sign in to access your BoostChat dashboard and manage your operations in real time.</p>
          <a href="https://t.me/yeyeyewepaid" target="_blank" style={{ display:"inline-flex", alignItems:"center", gap:8, background:"#0088cc", color:"#fff", borderRadius:10, padding:"12px 24px", fontSize:14, fontWeight:700, textDecoration:"none" }}>✈ Contact on Telegram</a>
        </div>
        <div style={{ display:"flex", gap:16 }}>
          {[["⚡","Real-time","Operations"],["🔒","100%","Private"],["24/7","Always","Online"]].map(([icon,val,label],i) => (
            <div key={i} style={{ flex:1, background:"rgba(255,255,255,0.03)", border:"1px solid #1e1e35", borderRadius:12, padding:"14px 16px" }}>
              <div style={{ fontSize:18, marginBottom:6 }}>{icon}</div>
              <div style={{ fontFamily:"'Syne',sans-serif", fontSize:18, fontWeight:800, color:"#e8e8f5" }}>{val}</div>
              <div style={{ fontSize:11, color:"#5050a0", marginTop:2 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ width:460, background:"#0e0e1a", display:"flex", flexDirection:"column", justifyContent:"center", padding:"48px", borderLeft:"1px solid #1e1e35" }}>
        <div style={{ marginBottom:36 }}>
          <h2 style={{ fontFamily:"'Syne',sans-serif", fontSize:28, fontWeight:800, marginBottom:6, color:"#e8e8f5", letterSpacing:"-0.5px" }}>Welcome back</h2>
          <p style={{ color:"#5050a0", fontSize:14 }}>Sign in to your BoostChat account.</p>
        </div>
        <form onSubmit={handleLogin}>
          <div style={{ marginBottom:14 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#6060a0", marginBottom:6 }}>USERNAME OR EMAIL</label>
            <input className="login-input" value={form.username} onChange={e=>setForm({...form,username:e.target.value})} placeholder="Enter your username..."
              style={{ width:"100%", background:"#12121f", border:`1px solid ${error?"#e05050":"#1e1e35"}`, borderRadius:10, padding:"12px 16px", color:"#e8e8f5", fontSize:14, fontFamily:"inherit" }} autoComplete="username"/>
          </div>
          <div style={{ marginBottom:20 }}>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#6060a0", marginBottom:6 }}>PASSWORD</label>
            <input className="login-input" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder="Enter your password..."
              style={{ width:"100%", background:"#12121f", border:"1px solid #1e1e35", borderRadius:10, padding:"12px 16px", color:"#e8e8f5", fontSize:14, fontFamily:"inherit" }} autoComplete="current-password"/>
          </div>
          {error && <div style={{ background:"rgba(224,80,80,0.1)", border:"1px solid rgba(224,80,80,0.25)", borderRadius:10, padding:"10px 14px", fontSize:13, color:"#f87171", marginBottom:16 }}>⚠ {error}</div>}
          <button type="submit" disabled={loading} style={{ width:"100%", background:"#7c5af0", border:"none", borderRadius:10, padding:"13px", color:"#fff", fontSize:15, fontWeight:700, cursor:"pointer", fontFamily:"inherit", display:"flex", alignItems:"center", justifyContent:"center", gap:8, boxShadow:"0 8px 24px rgba(124,90,240,0.3)" }}>
            {loading ? <div style={{ width:18, height:18, border:"2px solid #ffffff44", borderTop:"2px solid #fff", borderRadius:"50%", animation:"spin 0.8s linear infinite" }}/> : null}
            {loading ? "Signing in..." : "Sign in →"}
          </button>
        </form>
        <div style={{ textAlign:"center", marginTop:24, fontSize:12, color:"#3a3a6a" }}>
          Don't have access?{" "}
          <a href="https://t.me/yeyeyewepaid" target="_blank" style={{ color:"#7c5af0", textDecoration:"none", fontWeight:600 }}>Contact us on Telegram</a>
        </div>
      </div>
    </div>
  );
};

// ─── MINI CHART ──────────────────────────────────────────────────────────────
const MiniChart = ({ data = [], color = "#6c4fd8", valueKey = "revenue" }) => {
  if (!data.length) return <div style={{ height:160, display:"flex", alignItems:"center", justifyContent:"center", color:"#3a3a5a", fontSize:12 }}>No data yet</div>;
  const max = Math.max(...data.map(d => d[valueKey] || 0), 1);
  const w = 600, h = 160;
  const pts = data.map((d,i) => `${(i/(data.length-1||1))*w},${h-(d[valueKey]/max)*(h-10)-5}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width:"100%", height:160 }} preserveAspectRatio="none">
      <defs>
        <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35"/>
          <stop offset="100%" stopColor={color} stopOpacity="0.02"/>
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${pts.join(" ")} ${w},${h}`} fill="url(#cg)"/>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round"/>
    </svg>
  );
};

// ─── TOP BAR ─────────────────────────────────────────────────────────────────
const fmtNotifDate = (d) => new Date(d).toLocaleString([], { month:"short", day:"numeric", year:"numeric", hour:"numeric", minute:"2-digit" });

const TopBar = ({ user, onLogout, showNotifs, setShowNotifs, setPage, setSelectedNode, showUserMenu, setShowUserMenu, notifications = [], unreadCount = 0 }) => (
  <div style={S.topbar}>
    <div style={{ display:"flex", alignItems:"center", gap:10, cursor:"pointer" }} onClick={() => { setPage("hub"); setSelectedNode(null); }}>
      <img src="/logo.png" alt="BoostChat" style={{ width:30, height:30, borderRadius:8 }}/>
      <span style={{ fontWeight:800, fontSize:15, background:"linear-gradient(90deg,#a78bfa,#60a5fa)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent" }}>BoostChat</span>
    </div>
    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
      <div style={{ position:"relative" }}>
        <button onClick={e=>{ e.stopPropagation(); setShowNotifs(v=>!v); }} style={{ ...S.btnOutline, padding:"5px 10px", position:"relative" }}>
          🔔
          {unreadCount > 0 && (
            <span style={{ position:"absolute", top:-5, right:-5, background:"#e05050", borderRadius:9, minWidth:17, height:17, padding:"0 4px", boxSizing:"border-box", fontSize:9, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:700 }}>{unreadCount > 9 ? "9+" : unreadCount}</span>
          )}
        </button>
        {showNotifs && (
          <div style={{ position:"absolute", right:0, top:42, width:320, ...S.card, zIndex:100, boxShadow:"0 20px 60px #00000090" }} onClick={e=>e.stopPropagation()}>
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #1e1e2e", fontWeight:700, fontSize:13 }}>Notifications</div>
            {notifications.length === 0 ? (
              <div style={{ padding:"20px", textAlign:"center", color:"#5050a0", fontSize:13 }}>No new notifications</div>
            ) : (
              <div style={{ maxHeight:360, overflowY:"auto" }}>
                {notifications.slice(0, 5).map(n => (
                  <div key={n.id} style={{ padding:"12px 16px", borderBottom:"1px solid #1e1e2e" }}>
                    <div style={{ fontSize:13, color:"#d0d0e8", whiteSpace:"pre-wrap", wordBreak:"break-word", lineHeight:1.45 }}>{n.message}</div>
                    <div style={{ fontSize:10, color:"#5050a0", marginTop:6 }}>{fmtNotifDate(n.created_at)}</div>
                  </div>
                ))}
              </div>
            )}
            <button onClick={() => { setShowNotifs(false); setPage("notifications"); setSelectedNode(null); }}
              style={{ width:"100%", padding:"10px 16px", background:"transparent", border:"none", color:"#a78bfa", fontSize:12, fontWeight:700, cursor:"pointer" }}>View all →</button>
          </div>
        )}
      </div>
      <div style={{ position:"relative" }}>
        <div onClick={e => { e.stopPropagation(); setShowUserMenu(v => !v); }}
          style={{ display:"flex", alignItems:"center", gap:8, background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:8, padding:"4px 12px", cursor:"pointer", fontSize:13 }}>
          <div style={{ width:24, height:24, borderRadius:"50%", background:"linear-gradient(135deg,#6c4fd8,#4a90e2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800 }}>
            {user?.username?.[0]?.toUpperCase() || "U"}
          </div>
          {user?.username || "User"} ▾
        </div>
        {showUserMenu && (
          <div style={{ position:"absolute", right:0, top:42, ...S.card, zIndex:100, boxShadow:"0 20px 60px #00000090", minWidth:160, overflow:"hidden" }} onClick={e=>e.stopPropagation()}>
            <button onClick={() => { setShowUserMenu(false); onLogout(); }}
              style={{ width:"100%", padding:"10px 16px", background:"transparent", border:"none", color:"#f87171", cursor:"pointer", fontSize:13, textAlign:"left", fontWeight:600, display:"flex", alignItems:"center", gap:8 }}>
              🚪 Logout
            </button>
          </div>
        )}
      </div>
    </div>
  </div>
);

// ─── SIDEBAR ─────────────────────────────────────────────────────────────────
const Sidebar = ({ page, setPage, nodes, nodesLoading, selectedNode, setSelectedNode, collapsed, setCollapsed, isSuperadmin, onReorderNodes }) => {
  const nodeDrag = useNodeDrag(nodes, onReorderNodes);
  const profilePages = ["settings","notifications"];
  const isProfilePage = profilePages.includes(page);
  const [profileOpen, setProfileOpen] = useState(isProfilePage);

  return (
    <div style={{ width:collapsed?52:220, background:"#13131a", borderRight:"1px solid #1e1e2e", display:"flex", flexDirection:"column", transition:"width 0.2s", flexShrink:0, overflow:"hidden" }}>
      
      <div style={{ padding:"8px 6px", flex:1, overflowY:"auto" }}>
        {!collapsed && <div style={{ fontSize:10, color:"#3a3a5a", padding:"4px 8px 4px", textTransform:"uppercase", letterSpacing:1.2 }}>Navigation</div>}
        {[{id:"hub",label:"Hub",icon:"⊞"},{id:"bots",label:"Bots",icon:"🤖"},{id:"nodes",label:"Nodes",icon:"⬡"},...(isSuperadmin?[{id:"superadmin",label:"Superadmin",icon:"👑"},{id:"system-logs",label:"System Logs",icon:"📡"}]:[])].map(item => (
          <button key={item.id} onClick={() => { setPage(item.id); setSelectedNode(null); }}
            style={{ width:"100%", display:"flex", alignItems:"center", gap:8, padding:"8px 10px", borderRadius:8, border:"none",
              background:page===item.id?"#6c4fd822":"transparent", color:page===item.id?"#a78bfa":"#c0c0e0",
              cursor:"pointer", fontSize:13, fontWeight:page===item.id?700:400, marginBottom:2, justifyContent:collapsed?"center":"flex-start" }}>
            <span style={{ fontSize:15 }}>{item.icon}</span>
            {!collapsed && <span style={{ flex:1, textAlign:"left" }}>{item.label}</span>}
          </button>
        ))}

        {!collapsed && (
          <>
            <div style={{ fontSize:10, color:"#3a3a5a", padding:"12px 8px 4px", textTransform:"uppercase", letterSpacing:1.2 }}>Nodes</div>
            {nodesLoading ? (
              <div style={{ padding:"8px 10px", display:"flex", alignItems:"center", gap:8 }}><Spinner size={14}/><span style={{ fontSize:12, color:"#6060a0" }}>Loading...</span></div>
            ) : nodes.length === 0 ? (
              <div style={{ padding:"8px 10px", fontSize:12, color:"#4040a0" }}>No nodes yet</div>
            ) : nodes.map(node => {
              const isOpen = selectedNode?.id === node.id;
              return (
                <div key={node.id} {...nodeDrag.itemProps(node)} style={{ borderRadius:8, ...nodeDrag.dragStyle(node) }}>
                  <button onClick={() => { setSelectedNode(isOpen?null:node); setPage(isOpen?"nodes":"node-detail"); }}
                    style={{ width:"100%", display:"flex", alignItems:"center", gap:8, padding:"7px 10px", borderRadius:8, border:"none",
                      background:isOpen?"#6c4fd822":"transparent", color:isOpen?"#a78bfa":"#c0c0e0", cursor:"pointer", fontSize:13, marginBottom:2 }}>
                    <NodeAvatar node={node} size={26} radius={7} fontSize={12}
                      style={{ background:isOpen?"#6c4fd833":"#1e1e2e", border:isOpen?"1px solid #6c4fd855":"1px solid #2a2a3e", color:isOpen?"#a78bfa":"#c0c0e0" }}/>
                    <span style={{ flex:1, textAlign:"left" }}>{node.name}</span>
                    <span style={{ color:"#6060a0", fontSize:11 }}>{isOpen?"▼":"›"}</span>
                  </button>
                  {isOpen && (
                    <div style={{ marginLeft:12, marginBottom:4, borderLeft:"1px solid #2a2a3e", paddingLeft:12 }}>
                      {[["settings","Settings"],["customers","Customers"],["tickets","Tickets"],["analytics","Analytics"],["reports","Reports"],["logs","Logs"]].map(([sub,label]) => (
                        <button key={sub} onClick={() => setPage(sub==="settings"?"node-detail":sub)}
                          style={{ width:"100%", display:"flex", alignItems:"center", gap:6, padding:"6px 8px", borderRadius:6, border:"none",
                            background:"transparent", color:page===(sub==="settings"?"node-detail":sub)?"#a78bfa":"#8080a0", cursor:"pointer", fontSize:12, marginBottom:1 }}>
                          <span style={{ width:5, height:5, borderRadius:"50%", background:page===(sub==="settings"?"node-detail":sub)?"#a78bfa":"#4040a0", flexShrink:0, display:"inline-block" }}></span>
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <div style={{ fontSize:10, color:"#3a3a5a", padding:"12px 8px 4px", textTransform:"uppercase", letterSpacing:1.2 }}>Account</div>
            <button onClick={() => setProfileOpen(!profileOpen)}
              style={{ width:"100%", display:"flex", alignItems:"center", gap:8, padding:"8px 10px", borderRadius:8, border:"none",
                background:isProfilePage?"#6c4fd822":"transparent", color:isProfilePage?"#a78bfa":"#c0c0e0", cursor:"pointer", fontSize:13, marginBottom:2 }}>
              <span style={{ fontSize:15 }}>👤</span>
              <span style={{ flex:1, textAlign:"left" }}>Profile</span>
              <span style={{ color:"#6060a0", fontSize:11 }}>{profileOpen?"▼":"›"}</span>
            </button>
            {profileOpen && (
              <div style={{ marginLeft:12, marginBottom:4, borderLeft:"1px solid #2a2a3e", paddingLeft:12 }}>
                {["settings","notifications"].map(sub => (
                  <button key={sub} onClick={() => { setPage(sub); setSelectedNode(null); }}
                    style={{ width:"100%", display:"flex", alignItems:"center", gap:6, padding:"6px 8px", borderRadius:6, border:"none",
                      background:"transparent", color:page===sub?"#a78bfa":"#8080a0", cursor:"pointer", fontSize:12, marginBottom:1 }}>
                    <span style={{ width:5, height:5, borderRadius:"50%", background:page===sub?"#a78bfa":"#4040a0", flexShrink:0, display:"inline-block" }}></span>
                    <span style={{ textTransform:"capitalize" }}>{sub}</span>
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => { localStorage.removeItem("oc_token"); window.location.reload(); }}
              style={{ width:"100%", display:"flex", alignItems:"center", gap:8, padding:"8px 10px", borderRadius:8, border:"none", background:"transparent", color:"#c0c0e0", cursor:"pointer", fontSize:13, marginBottom:2 }}>
              <span style={{ fontSize:15 }}>🚪</span>
              <span style={{ flex:1, textAlign:"left" }}>Sign-out</span>
            </button>
          </>
        )}
      </div>
      <button onClick={() => setCollapsed(!collapsed)} style={{ margin:"8px 6px 10px", padding:"8px", borderRadius:8, border:"none", background:"#1e1e2e", color:"#6060a0", cursor:"pointer", fontSize:14 }}>
        {collapsed?"»":"«"}
      </button>
    </div>
  );
};

// ─── HUB PAGE ────────────────────────────────────────────────────────────────
const HubPage = ({ user, nodes, setPage, setSelectedNode, onReorderNodes }) => {
  const [stats, setStats] = useState(null);
  const nodeDrag = useNodeDrag(nodes, onReorderNodes);
  const [toast, setToast] = useState(true);
  useEffect(() => {
    setTimeout(() => setToast(false), 4000);
    const load = async () => {
      // One server-side sum across every node the user owns or works on, with
      // "today" bounded in the viewer's local timezone (not UTC).
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
      try {
        const data = await api(`/analytics/summary/today?tz=${encodeURIComponent(tz)}`);
        setStats({ revenue:data.revenue, paidTickets:data.paid_tickets, activeUsers:data.active_users });
      } catch {
        setStats({ error:true });
      }
    };
    load();
  }, [nodes]);

  return (
    <div>
      <h1 style={{ margin:"0 0 4px", fontSize:24, fontWeight:800 }}>Dashboard</h1>
      <p style={{ margin:"0 0 24px", color:"#6060a0", fontSize:13 }}>View your analytics and statistics for your bots and webapps.</p>
      <div style={{ display:"grid", gridTemplateColumns:"1.4fr 1fr", gap:20, marginBottom:24 }}>
        <div style={{ ...S.card, padding:"32px 28px", background:"linear-gradient(135deg,#1a1030,#1e1535 60%,#0d1525)", position:"relative", overflow:"hidden" }}>
          <div style={{ position:"absolute", right:24, top:"50%", transform:"translateY(-50%)", fontSize:90, opacity:0.1 }}>⚡</div>
          <div style={{ fontSize:10, textTransform:"uppercase", letterSpacing:2, color:"#a78bfa66", marginBottom:10, fontWeight:700 }}>WELCOME BACK</div>
          <div style={{ fontSize:30, fontWeight:900, color:"#a78bfa", marginBottom:10 }}>{user?.username?.toUpperCase()}!</div>
          <p style={{ margin:"0 0 20px", color:"#8080a0", fontSize:13, lineHeight:1.6, maxWidth:300 }}>We are happy to see you again. Your dashboard is ready.</p>
          <button onClick={() => setPage("nodes")} style={{ ...S.btn(), fontSize:13 }}>Go to your nodes →</button>
        </div>
        <div style={{ ...S.card, padding:"28px", background:"linear-gradient(135deg,#0d1a10,#122010)", position:"relative", overflow:"hidden" }}>
          <div style={{ position:"absolute", right:20, top:20, fontSize:70, opacity:0.06, fontWeight:900 }}>$</div>
          <div style={{ fontSize:10, textTransform:"uppercase", letterSpacing:2, color:"#34d39866", marginBottom:8, fontWeight:700 }}>TODAY'S REVENUE</div>
          <div style={{ fontSize:40, fontWeight:900, color:"#34d398", marginBottom:8 }}>
            {!stats ? <Spinner/> : stats.error ? "—" : `$${stats.revenue.toFixed(2)}`}
          </div>
          <div style={{ fontSize:12, color:"#5060a0", lineHeight:1.6 }}>Live data from all your active nodes.</div>
        </div>
      </div>
      <div style={{ display:"flex", gap:16, marginBottom:24 }}>
        {[
          { label:"TODAY'S ACTIVE USERS", value:stats?.activeUsers??"—", icon:"👥", color:"#f59e0b" },
          { label:"TODAY'S PAID TICKETS", value:stats?.paidTickets??"—", icon:"🎫", color:"#60a5fa" },
          { label:"ACTIVE NODES", value:nodes.length, icon:"⬡", color:"#a78bfa" },
        ].map((s,i) => (
          <div key={i} style={{ ...S.card, padding:"20px 24px", flex:1, position:"relative", overflow:"hidden" }}>
            <div style={{ position:"absolute", right:16, top:16, fontSize:44, opacity:0.12 }}>{s.icon}</div>
            <div style={{ fontSize:10, textTransform:"uppercase", letterSpacing:1.5, color:s.color+"88", marginBottom:8, fontWeight:700 }}>{s.label}</div>
            <div style={{ fontSize:32, fontWeight:900, color:s.color }}>{s.value}</div>
          </div>
        ))}
      </div>
      <div style={S.card}>
        <div style={{ padding:"14px 18px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", gap:8 }}>
          <span>⬡</span><span style={{ fontWeight:700, fontSize:13 }}>Your Nodes</span>
        </div>
        {nodes.length===0 ? (
          <div style={{ padding:"32px", textAlign:"center", color:"#4040a0" }}>
            <div style={{ fontSize:32, marginBottom:12 }}>⬡</div>
            <div style={{ fontSize:14, fontWeight:700, marginBottom:8 }}>No nodes yet</div>
            <button onClick={() => setPage("nodes")} style={{ ...S.btn(), margin:"0 auto" }}>+ Create Node</button>
          </div>
        ) : nodes.map(node => (
          <div key={node.id} onClick={() => { setSelectedNode(node); setPage("node-detail"); }} {...nodeDrag.itemProps(node)}
            style={{ padding:"12px 18px", borderBottom:"1px solid #1a1a2a", display:"flex", alignItems:"center", gap:12, cursor:"pointer", ...nodeDrag.dragStyle(node) }}>
            {onReorderNodes && <span aria-hidden="true" style={{ color:"#3a3a5a", fontSize:14, cursor:"grab", userSelect:"none", marginLeft:-6 }}>⠿</span>}
            <NodeAvatar node={node} size={34} radius={9} fontSize={14} style={{ background:"#1e1e2e", border:"1px solid #2a2a3e" }}/>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:700 }}>{node.name}</div>
              <div style={{ fontSize:11, color:"#5050a0" }}>{node.type} · {node.timezone}</div>
            </div>
            <span style={{ background:"#34d39822", color:"#34d398", border:"1px solid #34d39844", borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600 }}>{node.status}</span>
          </div>
        ))}
        <div style={{ padding:"12px 18px" }}>
          <button onClick={() => setPage("nodes")} style={{ ...S.btn(), fontSize:12 }}>+ Add new node</button>
        </div>
      </div>
      {toast && (
        <div style={{ position:"fixed", bottom:24, right:24, background:"#22c55e", color:"#fff", borderRadius:10, padding:"12px 20px", fontWeight:700, fontSize:13, display:"flex", alignItems:"center", gap:8, boxShadow:"0 8px 30px #22c55e44", zIndex:999 }}>
          ✓ Successfully signed in.
        </div>
      )}
    </div>
  );
};

// ─── BOTS PAGE ────────────────────────────────────────────────────────────────
const BotsPage = ({ nodes, refreshNodes }) => {
  const [allBots, setAllBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ node_id:"", platform:"telegram", token:"", bot_name:"" });
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let bots = [];
      for (const node of nodes) {
        const data = await api(`/nodes/${node.id}`);
        (data.bots||[]).forEach(b => bots.push({ ...b, nodeName:node.name, nodeId:node.id }));
      }
      setAllBots(bots);
    } catch {}
    finally { setLoading(false); }
  }, [nodes]);

  useEffect(() => { load(); }, [load]);

  const telegramBots = allBots.filter(b => b.platform==="telegram");
  const boostBots = allBots.filter(b => b.platform==="revolt" || b.platform==="boostchat");

  const addBot = async () => {
    if (!form.token || !form.node_id) return;
    setAdding(true);
    try {
      await api(`/nodes/${form.node_id}/bots`, { method:"POST", body: form });
      setShowForm(false);
      setForm({ node_id:"", platform:"telegram", token:"", bot_name:"" });
      load();
    } catch (err) { alert(err.message); }
    finally { setAdding(false); }
  };

  const removeBot = async (nodeId, botId) => {
    if (!confirm("Remove this bot?")) return;
    try {
      await api(`/nodes/${nodeId}/bots/${botId}`, { method:"DELETE" });
      load();
    } catch (err) { alert(err.message); }
  };

  const BotSection = ({ title, icon, color, bots, platform }) => (
    <div style={{ ...S.card, marginBottom:24 }}>
      <div style={{ padding:"14px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <span style={{ width:22, height:22, borderRadius:6, background:color+"22", border:`1px solid ${color}44`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, color }}>{icon}</span>
          <span style={{ fontWeight:700, fontSize:14 }}>{title}</span>
        </div>
        <button onClick={() => { setForm({...form, platform}); setShowForm(true); }} style={{ ...S.btn("#1e1e2e"), border:"1px solid #2a2a3e", color:"#a0a0c0", fontSize:12 }}>+ Add bot</button>
      </div>

      <div style={{ padding:"16px 20px 6px" }}>
        <div style={{ fontSize:13, fontWeight:700, marginBottom:4 }}>Your connected {title}</div>
        <p style={{ fontSize:12, color:"#6060a0", marginBottom:16, lineHeight:1.6 }}>
          {platform==="telegram"
            ? "Telegram bots are third-party applications that run inside Telegram. Users can interact with bots by sending them messages, commands, and inline requests."
            : "BoostChat bots power your internal worker chat system. Workers receive and reply to customer tickets directly through the BoostChat interface."}
        </p>

        {loading ? <div style={{ display:"flex", gap:10, padding:"12px 0", color:"#6060a0" }}><Spinner size={14}/> Loading...</div>
        : bots.length === 0 ? (
          <div style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:10, padding:"16px 20px", display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
            <div>
              <div style={{ fontSize:13, color:"#6060a0" }}>No bot(s) have been added yet.</div>
              <div style={{ fontSize:12, color:"#4040a0" }}>Once you add a new bot, it will show up here.</div>
            </div>
            <button onClick={() => { setForm({...form,platform}); setShowForm(true); }} style={{ ...S.btn(), fontSize:12 }}>Add a new bot</button>
          </div>
        ) : bots.map(bot => (
          <div key={bot.id} style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:10, padding:"14px 20px", display:"flex", alignItems:"center", gap:12, marginBottom:8 }}>
            <div style={{ width:32, height:32, borderRadius:8, background:color+"22", display:"flex", alignItems:"center", justifyContent:"center", color, fontSize:16, fontWeight:900 }}>{icon}</div>
            <div style={{ flex:1 }}>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontSize:13, fontWeight:700 }}>{bot.bot_name || "Unnamed bot"}</span>
                <span style={{ background:"#34d39822", color:"#34d398", border:"1px solid #34d39844", borderRadius:4, padding:"1px 8px", fontSize:10, fontWeight:700 }}>TOKEN VALID</span>
              </div>
              <div style={{ fontSize:11, color:"#5050a0" }}>This bot was added on {new Date(bot.created_at).toLocaleDateString()} · Node: {bot.nodeName}</div>
            </div>
            <button style={{ ...S.btn("#1e1e2e"), border:"1px solid #2a2a3e", color:"#60a5fa", fontSize:12 }}>✦ Edit</button>
            <button onClick={() => removeBot(bot.nodeId, bot.id)} style={{ ...S.btn("#e05050"), fontSize:12 }}>✕ Remove</button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <h1 style={{ margin:"0 0 4px", fontSize:24, fontWeight:800 }}>Bots</h1>
      <p style={{ margin:"0 0 24px", color:"#6060a0", fontSize:13 }}>Manage the different bots connected to your account.</p>

      <div style={{ ...S.card, marginBottom:24, background:"linear-gradient(135deg,#1a1a28,#1e1e30)", padding:"20px 24px" }}>
        <h3 style={{ fontWeight:800, fontSize:16, marginBottom:8 }}>Just getting started?</h3>
        <p style={{ fontSize:13, color:"#8080a0", lineHeight:1.7, maxWidth:700 }}>
          Bots are the foundation of your service, enabling seamless communication across various platform APIs.
          Connect your Telegram bots to start receiving customer tickets, and add a BoostChat bot to power your internal worker chat.
        </p>
      </div>

      <BotSection title="Telegram bots" icon="✈" color="#60a5fa" bots={telegramBots} platform="telegram"/>
      <BotSection title="BoostChat bots" icon="⚡" color="#a78bfa" bots={boostBots} platform="boostchat"/>

      {showForm && (
        <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setShowForm(false)}>
          <div style={{ ...S.card, padding:"28px", width:500, boxShadow:"0 20px 60px #00000090" }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ margin:"0 0 4px", fontSize:16, fontWeight:700 }}>Add a new bot</h3>
            <p style={{ margin:"0 0 20px", color:"#6060a0", fontSize:13 }}>Connect a bot to one of your nodes.</p>
            <div style={{ marginBottom:14 }}>
              <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Node</label>
              <select style={S.input} value={form.node_id} onChange={e=>setForm({...form,node_id:e.target.value})}>
                <option value="">Select a node...</option>
                {nodes.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
              </select>
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Platform</label>
              <select style={S.input} value={form.platform} onChange={e=>setForm({...form,platform:e.target.value})}>
                <option value="telegram">Telegram</option>
                <option value="boostchat">BoostChat</option>
              </select>
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Bot Token</label>
              <input style={S.input} placeholder="Paste bot token..." value={form.token} onChange={e=>setForm({...form,token:e.target.value})}/>
            </div>
            <div style={{ marginBottom:20 }}>
              <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Bot Name</label>
              <input style={S.input} placeholder="e.g. Sam Tele" value={form.bot_name} onChange={e=>setForm({...form,bot_name:e.target.value})}/>
            </div>
            <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
              <button style={S.btnOutline} onClick={() => setShowForm(false)}>Cancel</button>
              <button style={S.btn()} disabled={adding} onClick={addBot}>
                {adding ? <Spinner size={14}/> : null}
                {adding ? "Adding..." : "Add Bot"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── NODES PAGE ───────────────────────────────────────────────────────────────
const NodesPage = ({ nodes, nodesLoading, refreshNodes, setSelectedNode, setPage }) => {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name:"", timezone:"America/New_York", domain:"" });
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const createNode = async () => {
    if (!form.name) return setError("Node name is required");
    setCreating(true); setError("");
    try {
      await api("/nodes", { method:"POST", body:form });
      setForm({ name:"", timezone:"America/New_York", domain:"" });
      setShowForm(false);
      refreshNodes();
    } catch (err) { setError(err.message); }
    finally { setCreating(false); }
  };

  const deleteNode = async (id) => {
    if (!confirm("Delete this node?")) return;
    try { await api(`/nodes/${id}`, { method:"DELETE" }); refreshNodes(); }
    catch (err) { alert(err.message); }
  };

  return (
    <div>
      <h1 style={{ margin:"0 0 4px", fontSize:24, fontWeight:800 }}>Nodes</h1>
      <p style={{ margin:"0 0 24px", color:"#6060a0", fontSize:13 }}>Manage your own nodes or create new ones with ease!</p>
      <div style={{ ...S.card, marginBottom:24 }}>
        <div onClick={() => setShowForm(!showForm)} style={{ padding:"16px 20px", display:"flex", alignItems:"center", gap:10, cursor:"pointer", borderBottom:showForm?"1px solid #1e1e2e":"none" }}>
          <span style={{ color:"#a78bfa" }}>+</span>
          <span style={{ fontWeight:700, fontSize:14 }}>Add a new node</span>
          <span style={{ marginLeft:"auto", color:"#6060a0" }}>{showForm?"▲":"▼"}</span>
        </div>
        {showForm && (
          <div style={{ padding:"20px" }}>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:16 }}>
              <div>
                <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Node name *</label>
                <input style={S.input} placeholder="e.g. Sam" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/>
              </div>
              <div>
                <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Timezone</label>
                <input style={S.input} value={form.timezone} onChange={e=>setForm({...form,timezone:e.target.value})}/>
              </div>
              <div>
                <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:5, fontWeight:600 }}>Business domain (optional)</label>
                <input style={S.input} placeholder="mydomain.com" value={form.domain} onChange={e=>setForm({...form,domain:e.target.value})}/>
              </div>
            </div>
            {error && <div style={{ color:"#f87171", fontSize:12, marginBottom:12 }}>⚠ {error}</div>}
            <button onClick={createNode} disabled={creating} style={{ ...S.btn(), fontSize:13 }}>
              {creating ? <Spinner size={14}/> : null}
              {creating ? "Creating..." : "+ Create business node"}
            </button>
          </div>
        )}
      </div>
      {nodesLoading ? <div style={{ display:"flex", gap:12, padding:"32px", color:"#6060a0" }}><Spinner/> Loading...</div>
      : nodes.length===0 ? (
        <div style={{ ...S.card, padding:"48px", textAlign:"center", color:"#4040a0" }}>
          <div style={{ fontSize:32, marginBottom:12 }}>⬡</div>
          <div style={{ fontSize:14, fontWeight:700, marginBottom:6 }}>No nodes yet</div>
        </div>
      ) : nodes.map(node => (
        <div key={node.id} style={{ ...S.card, marginBottom:16 }}>
          <div style={{ padding:"14px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontWeight:700, fontSize:13 }}>{node.name}</span>
            <span style={{ background:"#34d39822", color:"#34d398", border:"1px solid #34d39844", borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600 }}>{node.status}</span>
          </div>
          <div style={{ padding:"20px" }}>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:16 }}>
              {[["Node name",node.name],["Type",node.type],["Timezone",node.timezone],["Created",new Date(node.created_at).toLocaleDateString()]].map(([k,v]) => (
                <div key={k} style={{ fontSize:12 }}><span style={{ color:"#6060a0" }}>⊙ {k} </span><span>{v}</span></div>
              ))}
            </div>
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={() => { setSelectedNode(node); setPage("node-detail"); }} style={{ ...S.btn("#4a90e2"), fontSize:12 }}>✏ Manage</button>
              <button onClick={() => deleteNode(node.id)} style={{ ...S.btn("#e05050"), fontSize:12 }}>✕ Delete</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};


// ─── TELEGRAM SETTINGS TAB ───────────────────────────────────────────────────
const TelegramSettingsTab = ({ node }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [commands, setCommands] = useState([]);
  const [services, setServices] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [newCmd, setNewCmd] = useState({ cmd:"", desc:"", message_content:"", attached_services:[] });
  const [newService, setNewService] = useState({ name:"", open_message_content:"", attached_questions:[] });
  const [newQuestion, setNewQuestion] = useState({ question:"", question_type:"text", options:[] });
  const [expandedCmd, setExpandedCmd] = useState(null);
  const [expandedSvc, setExpandedSvc] = useState(null);
  const [dragSvc, setDragSvc] = useState(null);
  const [expandedQ, setExpandedQ] = useState(null);
  const [dragQ, setDragQ] = useState(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api(`/nodes/${node.id}/settings`);
      setCommands(data.commands || []);
      setServices(data.services || []);
      setQuestions(data.questions || []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadSettings(); }, [node.id]);

  const saveAll = async () => {
    setSaving(true); setError(""); setSuccess("");
    try {
      await api(`/nodes/${node.id}/settings`, {
        method: "PUT",
        body: { commands, services, questions }
      });
      setSuccess("Settings saved!");
      setTimeout(() => setSuccess(""), 3000);
      await loadSettings();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const addCommand = () => {
    if (!newCmd.cmd) return;
    setCommands([...commands, { ...newCmd, id: Date.now().toString() }]);
    setNewCmd({ cmd:"", desc:"", message_content:"", attached_services:[] });
  };

  const addService = () => {
    if (!newService.name) return;
    setServices([...services, { ...newService, id: Date.now().toString() }]);
    setNewService({ name:"", open_message_content:"", attached_questions:[] });
  };

  const addQuestion = () => {
    if (!newQuestion.question) return;
    setQuestions([...questions, { ...newQuestion, id: Date.now().toString() }]);
    setNewQuestion({ question:"", question_type:"text", options:[] });
  };

  const toggleServiceOnCommand = (cmdId, svcName) => {
    setCommands(commands.map(c => {
      if (c.id !== cmdId && c.cmd !== cmdId) return c;
      const attached = c.attached_services || [];
      return { ...c, attached_services: attached.includes(svcName)
        ? attached.filter(s => s !== svcName)
        : [...attached, svcName] };
    }));
  };

  const toggleQuestionOnService = (svcId, qId) => {
    setServices(services.map(s => {
      if (s.id !== svcId) return s;
      const attached = s.attached_questions || [];
      return { ...s, attached_questions: attached.includes(qId)
        ? attached.filter(q => q !== qId)
        : [...attached, qId] };
    }));
  };

  if (loading) return <div style={{ padding:"32px", display:"flex", gap:12, color:"#6060a0" }}><Spinner size={14}/> Loading settings...</div>;

  // Drag helpers
  const onDragStartSvc = (e, name) => { setDragSvc(name); e.dataTransfer.effectAllowed = "move"; };
  const onDragStartQ = (e, qId) => { setDragQ(qId); e.dataTransfer.effectAllowed = "move"; };

  return (
    <div>
      {error && <div style={{ background:"#e0505022", border:"1px solid #e0505044", borderRadius:8, padding:"10px 14px", color:"#f87171", fontSize:13, marginBottom:16 }}>⚠ {error}</div>}
      {success && <div style={{ background:"#34d39822", border:"1px solid #34d39844", borderRadius:8, padding:"10px 14px", color:"#34d398", fontSize:13, marginBottom:16 }}>✓ {success}</div>}

      {/* ── COMMANDS ── */}
      <div style={{ ...S.card, marginBottom:16 }}>
        <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e" }}>
          <div style={{ fontWeight:700, fontSize:13, color:"#60a5fa" }}>Commands</div>
          <div style={{ fontSize:12, color:"#6060a0", marginTop:2 }}>Configure your bot commands. The /start command shows the service menu.</div>
        </div>
        <div style={{ padding:"16px 20px" }}>
          {commands.map((c, i) => (
            <div key={c.id || i} style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:8, padding:"10px 16px", marginBottom:8 }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:expandedCmd===i?8:0 }}>
                <div>
                  <span style={{ color:"#60a5fa", fontWeight:700, fontSize:13 }}>{c.cmd}</span>
                  <span style={{ color:"#6060a0", fontSize:12, marginLeft:8 }}>{c.desc}</span>
                </div>
                <div style={{ display:"flex", gap:6 }}>
                  <button onClick={() => setExpandedCmd(expandedCmd===i?null:i)} style={{ ...S.btnOutline, fontSize:11, padding:"3px 10px" }}>
                    {expandedCmd===i?"▲":"▼"}
                  </button>
                  <button onClick={() => { if(window.confirm("Delete this command?")) setCommands(commands.filter((_,j)=>j!==i)); }} style={{ ...S.btnOutline, fontSize:11, padding:"3px 10px", color:"#e05050", borderColor:"#e0505044" }}>✕</button>
                </div>
              </div>
              {expandedCmd===i && (
                <div style={{ marginTop:8 }}>
                  <div style={{ fontSize:11, color:"#6060a0", marginBottom:6, fontWeight:600 }}>Welcome message</div>
                  <textarea value={c.message_content||""} onChange={e => setCommands(commands.map((cmd,j)=>j===i?{...cmd,message_content:e.target.value}:cmd))}
                    style={{ ...S.input, minHeight:60, resize:"vertical", fontSize:12, marginBottom:10 }} placeholder="Message shown when customer uses this command..."/>
                  <div style={{ fontSize:11, color:"#6060a0", marginBottom:6, fontWeight:600 }}>Command image (sent before message)</div>
                  {c.message_image && (
                    <div style={{ marginBottom:8, position:"relative", display:"inline-block" }}>
                      <img src={c.message_image} alt="Command" style={{ maxWidth:180, maxHeight:120, borderRadius:8, border:"1px solid #2a2a3e", display:"block" }}/>
                      <button onClick={() => { if(window.confirm("Remove this image?")) setCommands(commands.map((cmd,j)=>j===i?{...cmd,message_image:null}:cmd)); }}
                        style={{ position:"absolute", top:-6, right:-6, background:"#e05050", border:"none", borderRadius:"50%", width:20, height:20, color:"#fff", cursor:"pointer", fontSize:11 }}>✕</button>
                    </div>
                  )}
                  <label style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", background:"#1a1a28", border:"1px dashed #2a2a3e", borderRadius:8, padding:"8px 14px", fontSize:12, color:"#6060a0", marginBottom:10, width:"fit-content" }}>
                    📷 {c.message_image ? "Change image" : "Upload image"}
                    <input type="file" accept="image/*" style={{ display:"none" }} onChange={e => {
                      const file = e.target.files[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = ev => setCommands(commands.map((cmd,j)=>j===i?{...cmd,message_image:ev.target.result}:cmd));
                      reader.readAsDataURL(file);
                    }}/>
                  </label>
                  {c.cmd === '/start' && (
                    <>
                      <div style={{ fontSize:11, color:"#6060a0", marginBottom:8, fontWeight:600 }}>Attached services — click to toggle, drag to reorder (2 per row in bot)</div>
                      <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:10 }}>
                        {services.map(s => (
                          <button key={s.id||s.name} onClick={() => toggleServiceOnCommand(c.id||c.cmd, s.name)}
                            style={{ padding:"3px 10px", borderRadius:6, border:"1px solid",
                              borderColor:(c.attached_services||[]).includes(s.name)?"#60a5fa44":"#2a2a3e",
                              background:(c.attached_services||[]).includes(s.name)?"#60a5fa22":"transparent",
                              color:(c.attached_services||[]).includes(s.name)?"#60a5fa":"#8080a0",
                              cursor:"pointer", fontSize:11 }}>
                            {(c.attached_services||[]).includes(s.name)?"✓ ":"+ "}{s.name}
                          </button>
                        ))}
                        {services.length===0 && <span style={{ fontSize:11, color:"#4040a0" }}>Add services first</span>}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
          <div style={{ display:"flex", gap:8, marginTop:8 }}>
            <input style={{ ...S.input, flex:"0 0 120px" }} placeholder="/command" value={newCmd.cmd} onChange={e=>setNewCmd({...newCmd,cmd:e.target.value})}/>
            <input style={{ ...S.input, flex:1 }} placeholder="Description" value={newCmd.desc} onChange={e=>setNewCmd({...newCmd,desc:e.target.value})}/>
            <button onClick={addCommand} style={{ ...S.btn(), fontSize:12, whiteSpace:"nowrap" }}>+ Add</button>
          </div>
        </div>
      </div>

      {/* ── SERVICES ── */}
      <div style={{ ...S.card, marginBottom:16 }}>
        <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e" }}>
          <div style={{ fontWeight:700, fontSize:13, color:"#34d398" }}>Services</div>
          <div style={{ fontSize:12, color:"#6060a0", marginTop:2 }}>Services appear as buttons when customers use /start. Attach questions to each service.</div>
        </div>
        <div style={{ padding:"16px 20px" }}>
          {/* GRID PREVIEW + EDITOR */}
          <div style={{ background:"#0d0d18", border:"1px solid #2a2a3e", borderRadius:8, padding:14, marginBottom:14 }}>
            <div style={{ fontSize:11, color:"#6060a0", fontWeight:700, marginBottom:8, display:"flex", alignItems:"center", gap:8 }}>
              📱 BOT LAYOUT PREVIEW
              <span style={{ color:"#4040a0", fontWeight:400 }}>— drag to reorder, toggle full-width with ⬌</span>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:6 }}>
              {services.map((s, i) => (
                <div
                  key={s.id||i}
                  draggable
                  onDragStart={e => { e.dataTransfer.effectAllowed = "move"; setDragSvc(i); }}
                  onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
                  onDrop={e => {
                    e.preventDefault();
                    if (dragSvc === null || dragSvc === i) return;
                    const newServices = [...services];
                    const [moved] = newServices.splice(dragSvc, 1);
                    newServices.splice(i, 0, moved);
                    setServices(newServices);
                    setDragSvc(null);
                  }}
                  onDragEnd={() => setDragSvc(null)}
                  style={{
                    gridColumn: s.show_button_new_row ? "1 / -1" : "auto",
                    background: s.is_service_open === false ? "#2a1a1a" : (dragSvc===i ? "#1f3a2e" : "#1a1a28"),
                    border: `1px solid ${dragSvc===i ? "#34d398" : (s.is_service_open === false ? "#e0505044" : "#2a2a3e")}`,
                    borderRadius:6,
                    padding:"10px 12px",
                    cursor:"grab",
                    fontSize:12,
                    fontWeight:600,
                    opacity: s.is_service_open === false ? 0.6 : 1,
                    display:"flex",
                    alignItems:"center",
                    justifyContent:"space-between",
                    gap:6,
                    userSelect:"none",
                    minHeight:32
                  }}
                >
                  <span style={{ color:"#6060a0", fontSize:11 }}>⋮⋮</span>
                  <span style={{ flex:1, textAlign:"center", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                    {s.name}
                  </span>
                  <div style={{ display:"flex", gap:3, alignItems:"center" }}>
                    {/* FULL-WIDTH TOGGLE */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setServices(services.map((sv,j)=>j===i?{...sv,show_button_new_row:!sv.show_button_new_row}:sv)); }}
                      style={{ background:"transparent", border:"1px solid #2a2a3e", borderRadius:4, padding:"2px 6px", cursor:"pointer", fontSize:10, color: s.show_button_new_row?"#60a5fa":"#6060a0" }}
                      title={s.show_button_new_row?"Make half-width":"Make full-width"}
                    >
                      {s.show_button_new_row ? "⬌" : "⬍"}
                    </button>
                    {/* ON/OFF */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setServices(services.map((sv,j)=>j===i?{...sv,is_service_open:sv.is_service_open===false?true:false}:sv)); }}
                      style={{
                        background: s.is_service_open === false ? "#e0505022" : "#34d39822",
                        border: `1px solid ${s.is_service_open === false ? "#e0505044" : "#34d39844"}`,
                        borderRadius:4,
                        padding:"2px 6px",
                        cursor:"pointer",
                        fontSize:10,
                        color: s.is_service_open === false ? "#e05050" : "#34d398"
                      }}
                      title={s.is_service_open === false ? "Enable" : "Disable"}
                    >
                      {s.is_service_open === false ? "OFF" : "ON"}
                    </button>
                    {/* PING OWNER */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setServices(services.map((sv,j)=>j===i?{...sv,alert_owner:!sv.alert_owner}:sv)); }}
                      style={{
                        display:"flex", alignItems:"center", gap:4,
                        background: s.alert_owner ? "#60a5fa22" : "#1a1a28",
                        border: `1px solid ${s.alert_owner ? "#60a5fa" : "#3a3a4e"}`,
                        borderRadius:10,
                        padding:"2px 6px 2px 4px",
                        cursor:"pointer",
                        fontSize:9,
                        fontWeight:700,
                        color: s.alert_owner ? "#60a5fa" : "#6060a0"
                      }}
                      title={s.alert_owner ? "Ping owner: ON — click to turn off" : "Ping owner: OFF — click to turn on"}
                    >
                      <span style={{
                        position:"relative", width:18, height:10, borderRadius:6, flexShrink:0,
                        background: s.alert_owner ? "#60a5fa" : "#3a3a4e",
                        transition:"background 0.15s"
                      }}>
                        <span style={{
                          position:"absolute", top:1, left: s.alert_owner ? 9 : 1,
                          width:8, height:8, borderRadius:"50%", background:"#fff",
                          transition:"left 0.15s", boxShadow:"0 1px 2px #0006"
                        }}/>
                      </span>
                      {s.alert_owner ? "🔔 ON" : "🔕 OFF"}
                    </button>
                    {/* EXPAND */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setExpandedSvc(expandedSvc===i?null:i); }}
                      style={{ background:"transparent", border:"1px solid #2a2a3e", borderRadius:4, padding:"2px 6px", cursor:"pointer", fontSize:10, color:"#8080a0" }}
                      title="Edit details"
                    >
                      ✎
                    </button>
                    {/* DELETE */}
                    <button
                      onClick={(e) => { e.stopPropagation(); if(window.confirm("Delete this service?")) setServices(services.filter((_,j)=>j!==i)); }}
                      style={{ background:"transparent", border:"1px solid #e0505044", borderRadius:4, padding:"2px 6px", cursor:"pointer", fontSize:10, color:"#e05050" }}
                      title="Delete"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* EXPANDED EDITOR (when ✎ clicked) */}
          {services.map((s, i) => expandedSvc === i && (
            <div key={`edit-${s.id||i}`} style={{ background:"#1a1a28", border:"1px solid #34d398", borderRadius:8, padding:"14px 18px", marginBottom:12 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
                <span style={{ fontWeight:700, fontSize:13, color:"#34d398" }}>✎ Editing: {s.name}</span>
                <button onClick={() => setExpandedSvc(null)} style={{ ...S.btnOutline, fontSize:11, padding:"3px 10px" }}>Close ▲</button>
              </div>
              <div style={{ fontSize:11, color:"#6060a0", marginBottom:6, fontWeight:600 }}>Service name</div>
              <input
                style={{ ...S.input, fontSize:12, marginBottom:10 }}
                value={s.name}
                onChange={e => setServices(services.map((sv,j)=>j===i?{...sv,name:e.target.value}:sv))}
              />
              <div style={{ fontSize:11, color:"#6060a0", marginBottom:6, fontWeight:600 }}>Open message (shown when customer selects this service)</div>
              <textarea value={s.open_message_content||""} onChange={e => setServices(services.map((sv,j)=>j===i?{...sv,open_message_content:e.target.value}:sv))}
                style={{ ...S.input, minHeight:50, resize:"vertical", fontSize:12, marginBottom:10 }} placeholder="e.g. Thanks for choosing this service! Please answer the following questions..."/>
              <div style={{ fontSize:11, color:"#6060a0", marginBottom:6, fontWeight:600 }}>Attached questions — click to toggle</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:8 }}>
                {questions.map(q => (
                  <button key={q.id||q.question} onClick={() => toggleQuestionOnService(s.id||s.name, q.id)}
                    style={{ padding:"3px 10px", borderRadius:6, border:"1px solid",
                      borderColor:(s.attached_questions||[]).includes(q.id)?"#34d39844":"#2a2a3e",
                      background:(s.attached_questions||[]).includes(q.id)?"#34d39822":"transparent",
                      color:(s.attached_questions||[]).includes(q.id)?"#34d398":"#8080a0",
                      cursor:"pointer", fontSize:11 }}>
                    {(s.attached_questions||[]).includes(q.id)?"✓ ":"+ "}{q.question?.slice(0,28)}{(q.question?.length||0)>28?"...":""}
                  </button>
                ))}
                {questions.length===0 && <span style={{ fontSize:11, color:"#4040a0" }}>Add questions below first</span>}
              </div>
            </div>
          ))}
              <div style={{ display:"flex", gap:8, marginTop:8 }}>
            <input style={{ ...S.input, flex:1 }} placeholder="Service name e.g. 🍔 5Guys" value={newService.name} onChange={e=>setNewService({...newService,name:e.target.value})}/>
            <button onClick={addService} style={{ ...S.btn(), fontSize:12, whiteSpace:"nowrap" }}>+ Add</button>
          </div>
        </div>
      </div>

      {/* ── QUESTIONS ── */}
      <div style={{ ...S.card, marginBottom:16 }}>
        <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e" }}>
          <div style={{ fontWeight:700, fontSize:13, color:"#a78bfa" }}>Questions</div>
          <div style={{ fontSize:12, color:"#6060a0", marginTop:2 }}>Create questions customers must answer when creating a ticket. Attach them to services above.</div>
        </div>
        <div style={{ padding:"16px 20px" }}>
          {questions.map((q, i) => (
            <div key={q.id||i} style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:8, padding:"10px 16px", marginBottom:8 }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <span style={{ fontSize:13, color:"#e2e2f0" }}>{q.question}</span>
                  <span style={{ marginLeft:8, background:"#a78bfa22", color:"#a78bfa", border:"1px solid #a78bfa44", borderRadius:4, padding:"1px 7px", fontSize:10, fontWeight:600 }}>{q.question_type||"text"}</span>
                  {q.message_content && (
                    <div style={{ fontSize:11, color:"#6060a0", marginTop:3, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      💬 {q.message_content}
                    </div>
                  )}
                </div>
                <div style={{ display:"flex", gap:6, flexShrink:0, marginLeft:8 }}>
                  <button onClick={() => setExpandedQ(expandedQ===i?null:i)} style={{ ...S.btnOutline, fontSize:11, padding:"3px 10px" }}>
                    {expandedQ===i?"▲":"✏"}
                  </button>
                  <button onClick={() => { if(window.confirm("Delete this question?")) setQuestions(questions.filter((_,j)=>j!==i)); }} style={{ ...S.btnOutline, fontSize:11, padding:"3px 10px", color:"#e05050", borderColor:"#e0505044" }}>✕</button>
                </div>
              </div>
              {expandedQ===i && (
                <div style={{ marginTop:10, borderTop:"1px solid #2a2a3e", paddingTop:10 }}>
                  <div style={{ marginBottom:10 }}>
                    <div style={{ fontSize:11, color:"#6060a0", marginBottom:5, fontWeight:600 }}>Question name / label</div>
                    <input style={{ ...S.input, fontSize:12 }} value={q.question||""}
                      onChange={e => setQuestions(questions.map((qq,j)=>j===i?{...qq,question:e.target.value}:qq))}
                      placeholder="Internal label e.g. OrderName"/>
                  </div>
                  <div style={{ marginBottom:10 }}>
                    <div style={{ fontSize:11, color:"#6060a0", marginBottom:5, fontWeight:600 }}>Message sent to customer</div>
                    <textarea style={{ ...S.input, minHeight:60, resize:"vertical", fontSize:12 }}
                      value={q.message_content||""}
                      onChange={e => setQuestions(questions.map((qq,j)=>j===i?{...qq,message_content:e.target.value}:qq))}
                      placeholder="e.g. What name would you like on the order? 👤"/>
                  </div>
                  <div>
                    <div style={{ fontSize:11, color:"#6060a0", marginBottom:5, fontWeight:600 }}>Question type</div>
                    <select style={{ ...S.input, fontSize:12 }} value={q.question_type||"text"}
                      onChange={e => setQuestions(questions.map((qq,j)=>j===i?{...qq,question_type:e.target.value}:qq))}>
                      <option value="text">Text</option>
                      <option value="photo">Photo</option>
                      <option value="number">Number</option>
                      <option value="inline_preset_buttons">Buttons</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          ))}
          <div style={{ display:"flex", gap:8, marginTop:8 }}>
            <input style={{ ...S.input, flex:1 }} placeholder="Question label e.g. OrderName" value={newQuestion.question} onChange={e=>setNewQuestion({...newQuestion,question:e.target.value})}/>
            <select style={{ ...S.input, flex:"0 0 130px" }} value={newQuestion.question_type} onChange={e=>setNewQuestion({...newQuestion,question_type:e.target.value})}>
              <option value="text">Text</option>
              <option value="photo">Photo</option>
              <option value="number">Number</option>
              <option value="inline_preset_buttons">Buttons</option>
            </select>
            <button onClick={addQuestion} style={{ ...S.btn(), fontSize:12, whiteSpace:"nowrap" }}>+ Add</button>
          </div>
        </div>
      </div>

      {/* Save button */}
      <button onClick={saveAll} disabled={saving} style={{ ...S.btn(), fontSize:13, padding:"10px 24px" }}>
        {saving ? <><Spinner size={14}/> Saving...</> : "💾 Save All Settings"}
      </button>
    </div>
  )
};

// ─── REVOLT SETTINGS TAB ────────────────────────────────────────────────────
const RevoltSettingsTab = ({ node }) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchingCategories, setFetchingCategories] = useState(false);
  const [settingUpRoles, setSettingUpRoles] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [revoltGuildId, setRevoltGuildId] = useState("");
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [expandedService, setExpandedService] = useState(null);
  const [serviceCategories, setServiceCategories] = useState({});
  const [ticketNaming, setTicketNaming] = useState({});
  const [enforcedClaiming, setEnforcedClaiming] = useState({});
  const [serviceStatus, setServiceStatus] = useState({});

  useEffect(() => { loadSettings(); }, [node.id]);

  useEffect(() => {
    if (revoltGuildId && revoltGuildId.length > 5) {
      fetchCategories(revoltGuildId);
    }
  }, [revoltGuildId]);

  const loadSettings = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api(`/nodes/${node.id}/settings`);
      const loadedServices = data.services || [];
      setServices(loadedServices);

      const config = data.config || {};
      setRevoltGuildId(config.revolt_guild_id || "");

      const cats = {};
      const naming = {};
      const claiming = {};
      const status = {};

      loadedServices.forEach(service => {
        cats[service.id] = {
          open: service.open_category || "",
          claimed: service.claimed_category || "",
          closed: service.closed_category || ""
        };
        naming[service.id] = {
          opened: service.ticket_opened_format || "ticket-{count}",
          claimed: service.ticket_claimed_format || "claimed-{nickname}-{count}",
          closed: service.ticket_closed_format || "closed-{count}"
        };
        claiming[service.id] = {
          enabled: service.enforced_claiming_enabled || false,
          maxTickets: service.max_claims_per_contractor || 0,
          timeout: service.claim_timeout_seconds || 0
        };
        status[service.id] = {
          isOpen: service.is_service_open !== false,
          isQueueFull: service.is_queue_full || false,
          isQueueOnBreak: service.is_queue_on_break || false
        };
      });

      setServiceCategories(cats);
      setTicketNaming(naming);
      setEnforcedClaiming(claiming);
      setServiceStatus(status);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async (guildId) => {
    const id = guildId || revoltGuildId;
    if (!id) return;
    setFetchingCategories(true);
    try {
      const data = await api(`/nodes/${node.id}/revolt-categories?guild_id=${id}`);
      const cats = (data.categories || []).map(cat => ({
        id: cat.id,
        name: cat.title || cat.name || cat.id
      }));
      setCategories(cats);
    } catch (err) {
      setError(err.message || "Failed to fetch categories");
    } finally {
      setFetchingCategories(false);
    }
  };
 const autoMatchCategories = () => {
    if (categories.length === 0) {
      alert("No categories loaded. Make sure your Guild ID is correct.");
      return;
    }
    if (services.length === 0) {
      alert("No services to match.");
      return;
    }

    // Forgiving normalization: trim + lowercase
    const normalize = (s) => (s || "").trim().toLowerCase();
    
    // For closed: strip trailing ❌ then normalize
    const normalizeClosed = (s) => normalize((s || "").replace(/❌\s*$/, ""));

    let matchedOpen = 0;
    let matchedClosed = 0;
    let unmatched = [];

    const newServiceCategories = { ...serviceCategories };

    services.forEach(service => {
      const serviceNameNorm = normalize(service.name);
      
      // Find OPEN category - exact normalized match (no ❌ in category)
      const openCategory = categories.find(cat => {
        const t = cat.title || cat.name || "";
        return !t.includes("❌") && normalize(t) === serviceNameNorm;
      });
      
      const closedCategory = categories.find(cat => {
        const t = cat.title || cat.name || "";
        return t.includes("❌") && normalizeClosed(t) === serviceNameNorm;
      });

      if (openCategory) matchedOpen++;
      if (closedCategory) matchedClosed++;
      if (!openCategory && !closedCategory) unmatched.push(service.name);

      newServiceCategories[service.id] = {
        ...newServiceCategories[service.id],
        open: openCategory?.id || newServiceCategories[service.id]?.open || "",
        claimed: openCategory?.id || newServiceCategories[service.id]?.claimed || "", // Same as open
        closed: closedCategory?.id || newServiceCategories[service.id]?.closed || ""
      };
    });

    setServiceCategories(newServiceCategories);

    // Show summary
    let msg = `🪄 Auto-Match Results:\n\n`;
    msg += `✅ Matched ${matchedOpen}/${services.length} open categories\n`;
    msg += `✅ Matched ${matchedClosed}/${services.length} closed categories\n`;
    if (unmatched.length > 0) {
      msg += `\n⚠️ Could not match these services:\n${unmatched.slice(0, 10).map(n => `• ${n}`).join("\n")}`;
      if (unmatched.length > 10) msg += `\n...and ${unmatched.length - 10} more`;
    }
    msg += `\n\n💡 Click "Save All Settings" to apply changes.`;
    alert(msg);
  };

  
  const saveSettings = async () => {
    if (!revoltGuildId) { setError("Guild ID is required"); return; }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updatedServices = services.map(s => ({
        ...s,
        // Store category ID (not name) for reliable routing
        open_category: serviceCategories[s.id]?.open || "",
        claimed_category: serviceCategories[s.id]?.claimed || "",
        closed_category: serviceCategories[s.id]?.closed || "",
        ticket_opened_format: ticketNaming[s.id]?.opened || "ticket-{count}",
        ticket_claimed_format: ticketNaming[s.id]?.claimed || "claimed-{nickname}-{count}",
        ticket_closed_format: ticketNaming[s.id]?.closed || "closed-{count}",
        enforced_claiming_enabled: enforcedClaiming[s.id]?.enabled || false,
        max_claims_per_contractor: enforcedClaiming[s.id]?.maxTickets || 0,
        claim_timeout_seconds: enforcedClaiming[s.id]?.timeout || 0,
        is_service_open: serviceStatus[s.id]?.isOpen !== false,
        is_queue_full: serviceStatus[s.id]?.isQueueFull || false,
        is_queue_on_break: serviceStatus[s.id]?.isQueueOnBreak || false
      }));

      await api(`/nodes/${node.id}/settings`, {
        method: "PUT",
        body: {
          services: updatedServices,
          revolt_guild_id: revoltGuildId
        }
      });

      setSuccess("✅ Settings saved!");
      setTimeout(() => setSuccess(""), 3000);
      await loadSettings();
    } catch (err) {
      setError(err.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  // Helper — find category name by ID for display
  const getCatName = (id) => {
    if (!id) return "";
    const cat = categories.find(c => c.id === id);
    return cat ? cat.name : id;
  };

  if (loading) return <div style={{ color: "#6060a0" }}>Loading settings...</div>;

  return (
    <div>
      {error && (
        <div style={{ background: "#e05050", color: "#fff", padding: "12px 16px", borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
          ❌ {error}
        </div>
      )}
      {success && (
        <div style={{ background: "#34d398", color: "#fff", padding: "12px 16px", borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
          {success}
        </div>
      )}

      {/* Guild ID */}
      <div style={{ ...S.card, marginBottom: 20 }}>
        <div style={{ padding: "12px 20px", borderBottom: "1px solid #1e1e2e", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#f87171" }}>⚡</span>
          <span style={{ fontWeight: 700, fontSize: 13 }}>Revolt Server Configuration</span>
          {fetchingCategories && <span style={{ fontSize: 11, color: "#6060a0", marginLeft: "auto" }}>Loading categories...</span>}
          {!fetchingCategories && categories.length > 0 && (
            <>
              <span style={{ fontSize: 11, color: "#34d398", marginLeft: "auto" }}>✓ {categories.length} categories loaded</span>
              <button
                onClick={autoMatchCategories}
                style={{ ...S.btn("#a78bfa"), fontSize: 11, padding: "5px 12px", marginLeft: 8 }}
                title="Auto-match categories to services by name (forgiving: ignores case + spaces)"
              >
                🪄 Auto-Match Categories
              </button>
            </>
          )}
          {!fetchingCategories && categories.length === 0 && revoltGuildId && (
            <span style={{ fontSize: 11, color: "#f59e0b", marginLeft: "auto" }}>⚠ No categories yet — click button to create →</span>
          )}
          {!fetchingCategories && revoltGuildId && (
            <button
              disabled={settingUpRoles}
              onClick={async () => {
                if (settingUpRoles) return;
                if (!confirm("This will create Revolt roles + categories for all services. Existing matches will be linked. Proceed?")) return;
                setSettingUpRoles(true);
                try {
                  const data = await api(`/nodes/${node.id}/setup-roles`, { method: "POST" });
                  alert(`✅ Setup complete!\n\nRoles created: ${data.roles_created}\nRoles linked: ${data.roles_linked}\n\nOpen categories created: ${data.open_categories_created}\nOpen categories linked: ${data.open_categories_linked}\n\nClosed categories created: ${data.closed_categories_created}\nClosed categories linked: ${data.closed_categories_linked}\n\nFailed: ${data.failed}\nTotal services: ${data.total_services}`);
                  loadSettings();
                  fetchCategories(revoltGuildId);
                } catch (err) { alert("Error: " + err.message); } finally { setSettingUpRoles(false); }
              }}
              style={{ ...S.btn("#34d398"), fontSize: 11, padding: "5px 12px", marginLeft: 8, opacity: settingUpRoles ? 0.6 : 1, cursor: settingUpRoles ? "not-allowed" : "pointer" }}
              title="Auto-create Revolt roles + categories for all services"
            >
              🛡️ {settingUpRoles ? "Running…" : categories.length > 0 ? "Setup Roles + Categories" : "Create Roles + Categories"}
            </button>
          )}
        </div>
        <div style={{ padding: "20px" }}>
          <label style={{ fontSize: 12, color: "#6060a0", display: "block", marginBottom: 6, fontWeight: 700 }}>Guild ID</label>
          <input
            style={S.input}
            value={revoltGuildId}
            onChange={e => setRevoltGuildId(e.target.value)}
            placeholder="Enter your Revolt server/guild ID..."
          />
          <div style={{ fontSize: 11, color: "#4040a0", marginTop: 4 }}>
            Categories load automatically once a valid Guild ID is entered.
          </div>
        </div>
      </div>

      {/* Services */}
      {services.length === 0 ? (
        <div style={{ ...S.card, padding: 20, textAlign: "center", color: "#6060a0" }}>
          No services created yet. Create services in the Telegram tab first.
        </div>
      ) : services.map(service => (
        <div key={service.id} style={{ ...S.card, marginBottom: 12 }}>
          <div
            onClick={() => setExpandedService(expandedService === service.id ? null : service.id)}
            style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: 12, cursor: "pointer", borderBottom: expandedService === service.id ? "1px solid #1e1e2e" : "none" }}
          >
            <span>{expandedService === service.id ? "▼" : "▶"}</span>
            <span style={{ fontWeight: 700, fontSize: 13, flex: 1 }}>{service.name}</span>
            {serviceCategories[service.id]?.open ? (
              <span style={{ fontSize: 11, color: "#34d398" }}>
                ✓ {getCatName(serviceCategories[service.id].open)}
              </span>
            ) : (
              <span style={{ fontSize: 11, color: "#f59e0b" }}>⚠ Not configured</span>
            )}
          </div>

          {expandedService === service.id && (
            <div style={{ padding: "20px" }}>

              {/* Category Selection */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: "#a78bfa" }}>Category settings</div>
                {categories.length === 0 && (
                  <div style={{ fontSize: 12, color: "#f59e0b", marginBottom: 12 }}>
                    ⚠ Enter a valid Guild ID above to load categories.
                  </div>
                )}
                {[
                  { key: "open", label: "Open category" },
                  { key: "claimed", label: "Claimed category" },
                  { key: "closed", label: "Closed category" }
                ].map(({ key, label }) => (
                  <div key={key} style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 12, color: "#6060a0", display: "block", marginBottom: 6, fontWeight: 600 }}>{label}</label>
                    <select
                      style={S.input}
                      value={serviceCategories[service.id]?.[key] || ""}
                      onChange={e => setServiceCategories({
                        ...serviceCategories,
                        [service.id]: { ...serviceCategories[service.id], [key]: e.target.value }
                      })}
                    >
                      <option value="">Select category...</option>
                      {categories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Ticket Naming */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: "#a78bfa" }}>Ticket naming</div>
                <div style={{ fontSize: 12, color: "#6060a0", marginBottom: 12 }}>
                  Options: {"{nickname}"} = contractor name, {"{count}"} = ticket number
                </div>
                {[
                  { key: "opened", label: "Opened", placeholder: "ticket-{count}" },
                  { key: "claimed", label: "Claimed", placeholder: "claimed-{nickname}-{count}" },
                  { key: "closed", label: "Closed", placeholder: "closed-{count}" }
                ].map(({ key, label, placeholder }) => (
                  <div key={key} style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 12, color: "#6060a0", display: "block", marginBottom: 6, fontWeight: 600 }}>{label}</label>
                    <input
                      style={S.input}
                      placeholder={placeholder}
                      value={ticketNaming[service.id]?.[key] || ""}
                      onChange={e => setTicketNaming({
                        ...ticketNaming,
                        [service.id]: { ...ticketNaming[service.id], [key]: e.target.value }
                      })}
                    />
                  </div>
                ))}
              </div>

              {/* Enforced Claiming */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: "#a78bfa" }}>Enforced claiming</div>
                <label style={{ fontSize: 12, color: "#6060a0", fontWeight: 600, marginBottom: 8, display: "block" }}>
                  <input
                    type="checkbox"
                    checked={enforcedClaiming[service.id]?.enabled || false}
                    onChange={e => setEnforcedClaiming({
                      ...enforcedClaiming,
                      [service.id]: { ...enforcedClaiming[service.id], enabled: e.target.checked }
                    })}
                    style={{ marginRight: 8 }}
                  />
                  Enabled?
                </label>
                {[
                  { key: "maxTickets", label: "Max tickets per contractor" },
                  { key: "timeout", label: "Timeout (seconds)" }
                ].map(({ key, label }) => (
                  <div key={key} style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 12, color: "#6060a0", display: "block", marginBottom: 6, fontWeight: 600 }}>{label}</label>
                    <input
                      type="number"
                      style={S.input}
                      value={enforcedClaiming[service.id]?.[key] || 0}
                      onChange={e => setEnforcedClaiming({
                        ...enforcedClaiming,
                        [service.id]: { ...enforcedClaiming[service.id], [key]: parseInt(e.target.value) || 0 }
                      })}
                    />
                  </div>
                ))}
              </div>

              {/* Service Status */}
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: "#a78bfa" }}>Service status</div>
                {[
                  { key: "isOpen", label: "Service open?" },
                  { key: "isQueueFull", label: "Queue full?" },
                  { key: "isQueueOnBreak", label: "Queue on break?" }
                ].map(({ key, label }) => (
                  <label key={key} style={{ fontSize: 12, color: "#6060a0", fontWeight: 600, marginBottom: 8, display: "block" }}>
                    <input
                      type="checkbox"
                      checked={key === "isOpen" ? serviceStatus[service.id]?.isOpen !== false : serviceStatus[service.id]?.[key] || false}
                      onChange={e => setServiceStatus({
                        ...serviceStatus,
                        [service.id]: { ...serviceStatus[service.id], [key]: e.target.checked }
                      })}
                      style={{ marginRight: 8 }}
                    />
                    {label}
                  </label>
                ))}
              </div>

            </div>
          )}
        </div>
      ))}

      {/* Save Button */}
      <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
        <button onClick={saveSettings} disabled={saving} style={{ ...S.btn("#34d398"), fontSize: 13, padding: "10px 20px" }}>
          {saving ? "💾 Saving..." : "✅ Save All Settings"}
        </button>
        <button onClick={loadSettings} style={{ ...S.btnOutline, fontSize: 13, padding: "10px 20px" }}>
          ↻ Reload
        </button>
      </div>
    </div>
  );
};

// ─── ACCOUNTING TAB ──────────────────────────────────────────────────────────
// ─── ACCOUNTING TAB ──────────────────────────────────────────────────────────
const AccountingTab = ({ node }) => {
  const [contractors, setContractors] = useState([]);
  const [members, setMembers] = useState([]);
  const [loadingContractors, setLoadingContractors] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [editingCut, setEditingCut] = useState({});
  const [pendingAdd, setPendingAdd] = useState({});
  const [cutModal, setCutModal] = useState(false);
  const [cutPct, setCutPct] = useState("10");

  const loadContractors = async () => {
    setLoadingContractors(true);
    try {
      const data = await api(`/nodes/${node.id}`);
      setContractors((data.workers || []).filter(w => w.revolt_id));
    } catch (err) { console.error(err); }
    finally { setLoadingContractors(false); }
  };

  useEffect(() => { loadContractors(); }, [node.id]);

  const loadMembers = async () => {
    setLoadingMembers(true);
    try {
      const data = await api(`/nodes/${node.id}/revolt-members`);
      setMembers(data.members || []);
      setMembersLoaded(true);
    } catch (err) { alert("Error: " + err.message); }
    finally { setLoadingMembers(false); }
  };

  const addContractor = async (member) => {
    const cut = parseFloat(pendingAdd[member.revolt_id] || 10);
    try {
      await api(`/nodes/${node.id}/contractors`, { method:"POST", body:{ revolt_id:member.revolt_id, username:member.username, cut_percentage:cut } });
      setPendingAdd(p => { const n={...p}; delete n[member.revolt_id]; return n; });
      loadContractors(); loadMembers();
    } catch (err) { alert(err.message); }
  };

  const removeContractor = async (userId) => {
    if (!confirm("Remove this contractor? Their analytics history will be preserved.")) return;
    try {
      await api(`/nodes/${node.id}/contractors/${userId}`, { method:"DELETE" });
      loadContractors(); loadMembers();
    } catch (err) { alert(err.message); }
  };

  const updateCut = async (userId, cut) => {
    try {
      await api(`/nodes/${node.id}/contractors/${userId}`, { method:"PUT", body:{ cut_percentage:parseFloat(cut) } });
      setEditingCut(p => { const n={...p}; delete n[userId]; return n; });
      loadContractors();
    } catch (err) { alert(err.message); }
  };

  const contractorIds = new Set(contractors.map(c => c.revolt_id).filter(Boolean));
  const nonContractors = members.filter(m => !contractorIds.has(m.revolt_id));

  return (
    <div>
      {/* Current contractors */}
      <div style={{ ...S.card, marginBottom:16 }}>
        <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <span style={{ color:"#34d398" }}>💰</span>
            <span style={{ fontWeight:700, fontSize:13 }}>Current Contractors ({contractors.length})</span>
          </div>
          <button onClick={() => setCutModal(true)} style={{ ...S.btnOutline, fontSize:11, padding:"4px 12px" }}>⚙ Default cut %</button>
        </div>
        <div style={{ padding:"16px 20px" }}>
          {loadingContractors ? (
            <div style={{ display:"flex", gap:10, color:"#6060a0", fontSize:13 }}><Spinner size={14}/> Loading...</div>
          ) : contractors.length === 0 ? (
            <div style={{ color:"#4040a0", fontSize:13, textAlign:"center", padding:"20px 0" }}>No contractors yet. Add from Revolt server below.</div>
          ) : contractors.map(w => (
            <div key={w.id} style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:10, padding:"12px 16px", display:"flex", alignItems:"center", gap:12, marginBottom:8 }}>
              <div style={{ width:34, height:34, borderRadius:"50%", background:"linear-gradient(135deg,#6c4fd8,#4a90e2)", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700, fontSize:14 }}>
                {w.username[0].toUpperCase()}
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>{w.username}</div>
                <div style={{ fontSize:11, color:"#6060a0" }}>Revolt worker</div>
              </div>
              {editingCut[w.id] !== undefined ? (
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <input type="number" value={editingCut[w.id]}
                    onChange={e => setEditingCut(p => ({...p, [w.id]:e.target.value}))}
                    style={{ ...S.input, width:60, padding:"4px 8px", fontSize:12 }}/>
                  <span style={{ fontSize:12, color:"#6060a0" }}>%</span>
                  <button onClick={() => updateCut(w.id, editingCut[w.id])} style={{ ...S.btn("#34d398"), fontSize:11, padding:"4px 10px" }}>✓</button>
                  <button onClick={() => setEditingCut(p => { const n={...p}; delete n[w.id]; return n; })} style={{ ...S.btnOutline, fontSize:11, padding:"4px 10px" }}>✕</button>
                </div>
              ) : (
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <span style={{ background:"#34d39822", color:"#34d398", border:"1px solid #34d39844", borderRadius:6, padding:"2px 10px", fontSize:12, fontWeight:700 }}>{w.cut_percentage}%</span>
                  <button onClick={() => setEditingCut(p => ({...p, [w.id]:String(w.cut_percentage)}))} style={{ ...S.btnOutline, fontSize:11, padding:"4px 10px" }}>Edit</button>
                  <button onClick={() => removeContractor(w.id)} style={{ ...S.btn("#e05050"), fontSize:11, padding:"4px 10px" }}>Remove</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Add from Revolt server */}
      <div style={{ ...S.card, marginBottom:16 }}>
        <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <span style={{ color:"#f87171" }}>⚡</span>
            <span style={{ fontWeight:700, fontSize:13 }}>Add from Revolt Server</span>
          </div>
          {membersLoaded && (
            <button onClick={loadMembers} disabled={loadingMembers} style={{ ...S.btnOutline, fontSize:11, padding:"4px 12px", display:"flex", alignItems:"center", gap:6 }}>
              {loadingMembers ? <Spinner size={12}/> : "↻"} Refresh
            </button>
          )}
        </div>
        <div style={{ padding:"16px 20px" }}>
          {!membersLoaded ? (
            <div style={{ textAlign:"center", padding:"24px 0" }}>
              <p style={{ color:"#6060a0", fontSize:13, marginBottom:14 }}>Load all members from your Revolt server to add them as contractors.</p>
              <button onClick={loadMembers} disabled={loadingMembers} style={{ ...S.btn(), fontSize:13, margin:"0 auto" }}>
                {loadingMembers ? <><Spinner size={14}/> Loading members...</> : "⚡ Load Revolt Members"}
              </button>
            </div>
          ) : loadingMembers ? (
            <div style={{ display:"flex", gap:10, color:"#6060a0", fontSize:13 }}><Spinner size={14}/> Refreshing...</div>
          ) : nonContractors.length === 0 ? (
            <div style={{ color:"#4040a0", fontSize:13, textAlign:"center", padding:"16px 0" }}>All server members are already contractors.</div>
          ) : nonContractors.map(m => (
            <div key={m.revolt_id} style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:10, padding:"10px 16px", display:"flex", alignItems:"center", gap:12, marginBottom:8 }}>
              <div style={{ width:30, height:30, borderRadius:"50%", background:"#2a2a4e", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700, fontSize:12, color:"#a78bfa" }}>
                {m.username[0]?.toUpperCase()||"?"}
              </div>
              <span style={{ flex:1, fontSize:13, fontWeight:600 }}>{m.username}</span>
              {pendingAdd[m.revolt_id] !== undefined ? (
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <input type="number" value={pendingAdd[m.revolt_id]}
                    onChange={e => setPendingAdd(p => ({...p, [m.revolt_id]:e.target.value}))}
                    style={{ ...S.input, width:60, padding:"4px 8px", fontSize:12 }}
                    placeholder="10"/>
                  <span style={{ fontSize:12, color:"#6060a0" }}>%</span>
                  <button onClick={() => addContractor(m)} style={{ ...S.btn("#34d398"), fontSize:11, padding:"4px 12px" }}>✓ Add</button>
                  <button onClick={() => setPendingAdd(p => { const n={...p}; delete n[m.revolt_id]; return n; })} style={{ ...S.btnOutline, fontSize:11, padding:"4px 10px" }}>✕</button>
                </div>
              ) : (
                <button onClick={() => setPendingAdd(p => ({...p, [m.revolt_id]:"10"}))} style={{ ...S.btn(), fontSize:11, padding:"5px 14px" }}>+ Add</button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Default cut modal */}
      {cutModal && (
        <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setCutModal(false)}>
          <div style={{ ...S.card, padding:"28px", width:380 }} onClick={e=>e.stopPropagation()}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
              <h3 style={{ fontSize:16, fontWeight:700 }}>Default cut percentage</h3>
              <button style={{ ...S.btnOutline, padding:"4px 10px" }} onClick={() => setCutModal(false)}>✕</button>
            </div>
            <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:6 }}>New contractors will default to this cut %</label>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:24 }}>
              <input style={S.input} value={cutPct} onChange={e=>setCutPct(e.target.value)} type="number"/>
              <span style={{ color:"#6060a0", fontSize:13 }}>%</span>
            </div>
            <div style={{ display:"flex", gap:10 }}>
              <button style={{ ...S.btn("#34d398"), flex:1, justifyContent:"center" }} onClick={() => setCutModal(false)}>Save</button>
              <button style={S.btnOutline} onClick={() => setCutModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── RESTART MENU ────────────────────────────────────────────────────────────
const RestartMenu = ({ nodeId }) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(null);

  const restart = async (platform) => {
    setLoading(platform); setOpen(false);
    try {
      const res = await api(`/nodes/${nodeId}/restart-bot?platform=${platform}`, { method: "POST" });
      alert(`✅ ${res.message || platform + " bot restarted!"}`);
    } catch (err) { alert("❌ " + err.message); }
    finally { setLoading(null); }
  };

  return (
    <div style={{ position:"relative" }}>
      <button onClick={() => setOpen(v=>!v)} disabled={!!loading}
        style={{ ...S.btn("#e05050"), fontSize:12, opacity: loading ? 0.6 : 1 }}>
        {loading ? <Spinner size={12}/> : "↻"} {loading ? `Restarting ${loading}...` : "Restart bot processes ▾"}
      </button>
      {open && (
        <div style={{ position:"absolute", right:0, top:36, background:"#16161f", border:"1px solid #2a2a3e", borderRadius:10, zIndex:50, boxShadow:"0 8px 24px #00000090", minWidth:200, overflow:"hidden" }}
          onClick={e=>e.stopPropagation()}>
          <button onClick={() => restart("telegram")}
            style={{ width:"100%", padding:"11px 16px", background:"transparent", border:"none", color:"#60a5fa", cursor:"pointer", fontSize:13, textAlign:"left", borderBottom:"1px solid #1e1e2e", fontWeight:600, display:"flex", alignItems:"center", gap:8 }}>
            ✈ Restart Telegram bot
          </button>
          <button onClick={() => restart("revolt")}
            style={{ width:"100%", padding:"11px 16px", background:"transparent", border:"none", color:"#f87171", cursor:"pointer", fontSize:13, textAlign:"left", fontWeight:600, display:"flex", alignItems:"center", gap:8 }}>
            ⚡ Restart Revolt bot
          </button>
        </div>
      )}
    </div>
  );
};

// ─── NODE DETAIL ─────────────────────────────────────────────────────────────
const NodeDetailPage = ({ node, setPage, refreshNodes, initialTab }) => {
  const [tab, setTab] = useState(initialTab || "Node Overview");
  const [duplicateModal, setDuplicateModal] = useState(false);
  const [duplicateName, setDuplicateName] = useState("");
  const [duplicating, setDuplicating] = useState(false);
  const [duplicateError, setDuplicateError] = useState("");
  const [inviteModal, setInviteModal] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nodeData, setNodeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cutModal, setCutModal] = useState(false);
  const [cutPct, setCutPct] = useState("10");
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");

  // Telegram tab state
  const [commands, setCommands] = useState([{ cmd:"/start", desc:"Start a brand new conversation with us #1" }]);
  const [newCmd, setNewCmd] = useState({ cmd:"", desc:"" });
  const [services, setServices] = useState([]);
  const [newService, setNewService] = useState("");
  const [questions, setQuestions] = useState([]);
  const [newQuestion, setNewQuestion] = useState("");

  // Bot form
  const [botForm, setBotForm] = useState({ platform:"telegram", token:"", bot_name:"" });
  const [addingBot, setAddingBot] = useState(false);
  const [showBotForm, setShowBotForm] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try { const data = await api(`/nodes/${node.id}`); setNodeData(data); }
      catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
  }, [node.id]);

  const addBot = async () => {
    if (!botForm.token) return;
    setAddingBot(true);
    try {
      await api(`/nodes/${node.id}/bots`, { method:"POST", body:botForm });
      setBotForm({ platform:"telegram", token:"", bot_name:"" });
      setShowBotForm(false);
      const data = await api(`/nodes/${node.id}`);
      setNodeData(data);
    } catch (err) { alert(err.message); }
    finally { setAddingBot(false); }
  };

  const handleDuplicate = async () => {
    if (!duplicateName.trim()) { setDuplicateError("Node name is required"); return; }
    setDuplicating(true); setDuplicateError("");
    try {
      const data = await api(`/nodes/${node.id}/duplicate`, { method: "POST", body: { new_name: duplicateName.trim() } });
      alert(`✅ Node duplicated! Created: ${data.new_node.name}`);
      setDuplicateModal(false); setDuplicateName(""); refreshNodes();
    } catch (err) { setDuplicateError(err.message); }
    finally { setDuplicating(false); }
  };

  const generateInvite = async () => {
    setGenerating(true); setInviteUrl(""); setCopied(false);
    try {
      const data = await api(`/invites`, { method: "POST", body: { source_node_id: node.id } });
      setInviteUrl(data.url);
    } catch (err) { alert("Error: " + err.message); }
    finally { setGenerating(false); }
  };

  const copyInviteUrl = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const removeBot = async (botId) => {
    if (!confirm("Remove this bot?")) return;
    try {
      await api(`/nodes/${node.id}/bots/${botId}`, { method:"DELETE" });
      const data = await api(`/nodes/${node.id}`);
      setNodeData(data);
    } catch (err) { alert(err.message); }
  };
 
  const tabs = ["Node Overview","Telegram","BoostChat","Webapp","Accounting"];
  const tabColors = { "Node Overview":"#a78bfa", "Telegram":"#60a5fa", "BoostChat":"#f87171", "Webapp":"#c084fc", "Accounting":"#34d398" };

  const SectionCard = ({ icon, title, children, color="#a78bfa" }) => (
    <div style={{ ...S.card, marginBottom:16 }}>
      <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", gap:8 }}>
        <span style={{ color }}>{icon}</span>
        <span style={{ fontWeight:700, fontSize:13 }}>{title}</span>
      </div>
      <div style={{ padding:"20px" }}>{children}</div>
    </div>
  );

  const SettingRow = ({ icon, title, desc, color="#a78bfa" }) => (
    <div style={{ display:"flex", alignItems:"center", padding:"12px 16px", background:"#1a1a28", borderRadius:8, marginBottom:8, border:"1px solid #2a2a3e" }}>
      <span style={{ marginRight:12, fontSize:16 }}>{icon}</span>
      <div style={{ flex:1 }}>
        <div style={{ fontSize:13, fontWeight:600, color }}>{title}</div>
        <div style={{ fontSize:12, color:"#6060a0", marginTop:2 }}>{desc}</div>
      </div>
      <button style={{ ...S.btnOutline, fontSize:11, padding:"4px 12px" }}>···</button>
    </div>
  );

  return (
    <div>
      <div style={{ display:"flex", gap:6, marginBottom:4, color:"#6060a0", fontSize:13 }}>
        <span onClick={() => setPage("nodes")} style={{ cursor:"pointer", color:"#a78bfa" }}>Nodes</span> / <span>{node.name}</span>
      </div>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
        <div style={{ display:"flex", alignItems:"center", gap:14 }}>
          <NodeAvatar node={node} size={48} radius={12} fontSize={20} style={{ background:"#1e1e2e", border:"1px solid #2a2a3e", color:"#a78bfa" }}/>
          <div>
            <h1 style={{ margin:"0 0 4px", fontSize:22, fontWeight:800 }}>{node.name}</h1>
            <p style={{ margin:0, color:"#6060a0", fontSize:13 }}>Manage, customize and configure your BoostChat node.</p>
          </div>
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <button onClick={() => { setInviteModal(true); setInviteUrl(""); }}
            style={{ ...S.btn("#a78bfa"), fontSize:12 }}>📨 Invite Customer</button>
          <button onClick={() => { setDuplicateName(node.name + " Copy"); setDuplicateModal(true); }}
            style={{ ...S.btn("#60a5fa"), fontSize:12 }}>📋 Duplicate</button>
        <RestartMenu nodeId={node.id}/>
      </div>
      </div>

      <div style={{ display:"flex", gap:2, marginBottom:20, borderBottom:"1px solid #1e1e2e" }}>
        {tabs.map(t => (
          <button key={t} onClick={() => { setTab(t); window.location.hash = 'node-detail:' + node.id + ':' + encodeURIComponent(t); }}
            style={{ padding:"8px 16px", border:"none", background:"transparent",
              color:tab===t?(tabColors[t]||"#a78bfa"):"#6060a0", cursor:"pointer", fontSize:13, fontWeight:700,
              borderBottom:tab===t?`2px solid ${tabColors[t]||"#a78bfa"}`:"2px solid transparent", marginBottom:-1, display:"flex", alignItems:"center", gap:6 }}>
            {{"Node Overview":"⬡","Telegram":"✈","BoostChat":"⚡","Webapp":"🌐","Accounting":"💰"}[t]} {t}
          </button>
        ))}
      </div>

      {loading ? <div style={{ display:"flex", gap:12, padding:"32px", color:"#6060a0" }}><Spinner/> Loading...</div> : (
        <>
          {/* ── NODE OVERVIEW ── */}
          {tab==="Node Overview" && (
            <div style={{ display:"grid", gridTemplateColumns:"1fr 320px", gap:16 }}>
              <div>
                {nodeData?.bots?.filter(b=>b.platform==="revolt"||b.platform==="boostchat").map(bot => (
                  <SectionCard key={bot.id} icon="⚡" title="BoostChat bot" color="#f87171">
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                      {[["Bot name",bot.bot_name],["Status","Active"],["Platform ID",bot.id?.slice(0,16)+"..."],["Bot Username",bot.bot_name]].map(([k,v]) => (
                        <div key={k} style={{ fontSize:13 }}>
                          <div style={{ color:"#6060a0", fontSize:11, marginBottom:2 }}>⊙ {k}</div>
                          <div style={{ color:k==="Status"?"#34d398":"#e2e2f0" }}>{v||"—"}</div>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                ))}
                {nodeData?.bots?.filter(b=>b.platform==="telegram").map(bot => (
                  <SectionCard key={bot.id} icon="✈" title="Telegram bot" color="#60a5fa">
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                      {[["Bot name",bot.bot_name],["Status","Active"],["Platform ID",bot.id?.slice(0,16)+"..."],["Platform name","—"],["Platform username",bot.bot_name]].map(([k,v]) => (
                        <div key={k} style={{ fontSize:13 }}>
                          <div style={{ color:"#6060a0", fontSize:11, marginBottom:2 }}>⊙ {k}</div>
                          <div style={{ color:k==="Status"?"#34d398":"#e2e2f0" }}>{v||"—"}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop:14 }}>
                      <button onClick={async () => {
                      try {
                        await api(`/nodes/${node.id}/restart-bot?platform=telegram`, { method:"POST" });
                        alert("✅ Telegram bot restarted successfully!");
                      } catch (err) { alert("❌ " + err.message); }
                    }} style={{ ...S.btn("#e05050"), fontSize:12 }}>↻ Restart Telegram bot</button>
                    </div>
                  </SectionCard>
                ))}
                {(!nodeData?.bots?.length) && (
                  <div style={{ ...S.card, padding:"32px", textAlign:"center", color:"#4040a0", fontSize:13 }}>No bots connected. Add bots from the Bots page.</div>
                )}
              </div>
              <div style={S.card}>
                <div style={{ padding:"14px 18px", borderBottom:"1px solid #1e1e2e", fontWeight:700, fontSize:13 }}>Node info</div>
                <div style={{ padding:"16px 18px" }}>
                  {/* Node name with rename */}
                  <div style={{ fontSize:13, marginBottom:10 }}>
                    <div style={{ color:"#6060a0", fontSize:11, marginBottom:2 }}>⊙ Node name</div>
                    {editingName ? (
                      <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                        <input
                          autoFocus
                          value={newName}
                          onChange={e => setNewName(e.target.value)}
                          onKeyDown={async e => {
                            if (e.key === "Enter") {
                              try {
                                await api(`/nodes/${node.id}`, { method:"PUT", body:{ name: newName.trim() } });
                                setNodeData({ ...nodeData, node: { ...nodeData.node, name: newName.trim() } });
                                setEditingName(false);
                                if (refreshNodes) refreshNodes();
                              } catch (err) { alert(err.message); }
                            } else if (e.key === "Escape") setEditingName(false);
                          }}
                          style={{ ...S.input, fontSize:13, padding:"4px 8px", flex:1 }}
                        />
                        <button
                          onClick={async () => {
                            try {
                              await api(`/nodes/${node.id}`, { method:"PUT", body:{ name: newName.trim() } });
                              setNodeData({ ...nodeData, node: { ...nodeData.node, name: newName.trim() } });
                              setEditingName(false);
                              if (refreshNodes) refreshNodes();
                            } catch (err) { alert(err.message); }
                          }}
                          style={{ ...S.btn("#34d398"), fontSize:11, padding:"4px 10px" }}
                        >✓</button>
                        <button onClick={() => setEditingName(false)} style={{ ...S.btnOutline, fontSize:11, padding:"4px 10px" }}>✕</button>
                      </div>
                    ) : (
                      <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                        <span>{nodeData?.node?.name || "—"}</span>
                        <button
                          onClick={() => { setNewName(nodeData?.node?.name || ""); setEditingName(true); }}
                          style={{ ...S.btnOutline, fontSize:10, padding:"2px 8px" }}
                        >✎ Rename</button>
                      </div>
                    )}
                  </div>
                  {[["Timezone",nodeData?.node?.timezone],["Type",nodeData?.node?.type],["Status",nodeData?.node?.status],["Creation",nodeData?.node?.created_at?`Created ${new Date(nodeData.node.created_at).toLocaleDateString()}`:"—"]].map(([k,v]) => (
                    <div key={k} style={{ fontSize:13, marginBottom:10 }}>
                      <div style={{ color:"#6060a0", fontSize:11, marginBottom:2 }}>⊙ {k}</div>
                      <div style={{ color:v==="active"?"#34d398":"#e2e2f0" }}>{v||"—"}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── TELEGRAM ── */}
                    {tab==="Telegram" && (
            <div>
              <TelegramSettingsTab node={node}/>
            </div>
          )}
          {tab==="BoostChat" && (
            <div>
              <RevoltSettingsTab node={node}/>
            </div>
          )}
          {tab==="Webapp" && (
            <div style={{ ...S.card, padding:"48px", textAlign:"center", color:"#4040a0" }}>
              <div style={{ fontSize:32, marginBottom:12 }}>🌐</div>
              <div style={{ fontSize:14, fontWeight:700, marginBottom:6 }}>Webapp integration</div>
              <div style={{ fontSize:13 }}>Web app settings coming soon.</div>
            </div>
          )}

          {/* ── ACCOUNTING ── */}
          {tab==="Accounting" && <AccountingTab node={node}/>}
        </>
      )}
      
      {/* Duplicate Modal */}
      {duplicateModal && (
        <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setDuplicateModal(false)}>
          <div style={{ ...S.card, padding:"28px", width:480 }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ fontSize:16, fontWeight:700, marginBottom:20 }}>📋 Duplicate Node</h3>
            <div style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:8, padding:"12px", marginBottom:16, fontSize:11, color:"#6060a0" }}>
              <div style={{ marginBottom:8 }}>✅ Copies: Services, Questions, Commands, Revolt Config</div>
              <div style={{ color:"#f59e0b" }}>⚠ Does NOT copy: Bots, Tickets, Customers</div>
            </div>
            <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:6 }}>New Node Name</label>
            <input style={S.input} value={duplicateName} onChange={e => setDuplicateName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleDuplicate()} autoFocus/>
            {duplicateError && <div style={{ color:"#f87171", fontSize:12, marginTop:8 }}>⚠ {duplicateError}</div>}
            <div style={{ display:"flex", gap:10, marginTop:20, justifyContent:"flex-end" }}>
              <button style={S.btnOutline} onClick={() => setDuplicateModal(false)}>Cancel</button>
              <button style={{ ...S.btn("#60a5fa"), opacity: duplicating ? 0.6 : 1 }} disabled={duplicating} onClick={handleDuplicate}>
                {duplicating ? <><Spinner size={14}/> Duplicating...</> : "Duplicate"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Invite Customer Modal */}
      {inviteModal && (
        <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setInviteModal(false)}>
          <div style={{ ...S.card, padding:"28px", width:520 }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ fontSize:16, fontWeight:700, marginBottom:6 }}>📨 Invite a Customer</h3>
            <p style={{ fontSize:12, color:"#6060a0", marginBottom:16 }}>Generate a single-use link. When the customer signs up, they'll get their own copy of <span style={{ color:"#a78bfa", fontWeight:700 }}>{node.name}</span>.</p>
            <div style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:8, padding:"12px", marginBottom:16, fontSize:11, color:"#6060a0" }}>
              <div style={{ marginBottom:6 }}>✅ Customer becomes the OWNER of their own copy</div>
              <div style={{ marginBottom:6 }}>✅ Services, Questions, Commands all pre-configured</div>
              <div style={{ color:"#f59e0b" }}>🔒 Link is single-use — works once only</div>
            </div>
            {!inviteUrl ? (
              <button onClick={generateInvite} disabled={generating}
                style={{ ...S.btn("#a78bfa"), width:"100%", justifyContent:"center", padding:"12px", fontSize:13, opacity: generating ? 0.6 : 1 }}>
                {generating ? <><Spinner size={14}/> Generating...</> : "🔗 Generate Invite Link"}
              </button>
            ) : (
              <>
                <label style={{ display:"block", fontSize:11, color:"#6060a0", fontWeight:700, marginBottom:6, letterSpacing:0.8 }}>YOUR INVITE LINK</label>
                <div style={{ display:"flex", gap:8, marginBottom:16 }}>
                  <input readOnly value={inviteUrl} style={{ ...S.input, fontSize:11, fontFamily:"monospace" }} onClick={e => e.target.select()}/>
                  <button onClick={copyInviteUrl} style={{ ...S.btn(copied?"#34d398":"#7c5af0"), fontSize:12, whiteSpace:"nowrap" }}>
                    {copied ? "✓ Copied!" : "📋 Copy"}
                  </button>
                </div>
                <div style={{ background:"#34d39811", border:"1px solid #34d39833", borderRadius:8, padding:"10px 14px", fontSize:11, color:"#34d398", marginBottom:16 }}>
                  ✓ Send this link to your customer. They'll create an account and get their own node.
                </div>
                <button onClick={generateInvite} style={{ ...S.btnOutline, fontSize:12 }}>↻ Generate New Link</button>
              </>
            )}
            <div style={{ display:"flex", justifyContent:"flex-end", marginTop:20 }}>
              <button style={S.btnOutline} onClick={() => setInviteModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Cut % Modal */}
      {cutModal && (
        <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setCutModal(false)}>
          <div style={{ ...S.card, padding:"28px", width:420 }} onClick={e=>e.stopPropagation()}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
              <h3 style={{ fontSize:16, fontWeight:700 }}>Change default cut percentage</h3>
              <button style={{ ...S.btnOutline, padding:"4px 10px" }} onClick={() => setCutModal(false)}>✕</button>
            </div>
            <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:6 }}>Cut percentage</label>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:24 }}>
              <span style={{ background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:"8px 0 0 8px", padding:"8px 12px", color:"#6060a0", fontSize:13 }}>#</span>
              <input style={{ ...S.input, borderRadius:"0 8px 8px 0", borderLeft:"none" }} value={cutPct} onChange={e=>setCutPct(e.target.value)}/>
            </div>
            <div style={{ display:"flex", gap:10 }}>
              <button style={{ ...S.btn("#34d398"), flex:1, justifyContent:"center" }}>Update cut percentage</button>
              <button style={{ ...S.btn("#f59e0b"), flex:1, justifyContent:"center" }}>Overwrite all contractors</button>
              <button style={S.btnOutline} onClick={() => setCutModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── CUSTOMERS PAGE ───────────────────────────────────────────────────────────
const CustomersPage = ({ selectedNode }) => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 50;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedNode) params.append("node_id", selectedNode.id);
      if (tab === "banned") params.append("banned", "true");
      if (search) params.append("search", search);
      params.append("page", page);
      params.append("limit", limit);
      const data = await api(`/customers?${params}`);
      setCustomers(data.customers || []);
      setTotal(data.total || 0);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [selectedNode, tab, search, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [tab, search, selectedNode]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <h1 style={{ margin:"0 0 4px", fontSize:24, fontWeight:800 }}>Customers</h1>
      <p style={{ margin:"0 0 20px", color:"#6060a0", fontSize:13 }}>
        {selectedNode ? `Showing customers from node: ${selectedNode.name}` : "Showing all customers across all nodes."}
      </p>
      <div style={S.card}>
        <div style={{ padding:"12px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
          <div style={{ display:"flex", gap:4 }}>
            {[["all","All"],["banned","Banned"]].map(([id,label]) => (
              <button key={id} onClick={() => setTab(id)}
                style={{ padding:"6px 16px", borderRadius:8, border:"none",
                  background:tab===id?"#6c4fd822":"transparent",
                  color:tab===id?"#a78bfa":"#6060a0", cursor:"pointer", fontSize:13, fontWeight:tab===id?700:400 }}>
                {label}
              </button>
            ))}
          </div>
          <span style={{ fontSize:12, color:"#6060a0" }}>{total} total</span>
        </div>
        <div style={{ padding:"10px 20px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", gap:10 }}>
          <span style={{ color:"#6060a0" }}>🔍</span>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by username, name or Telegram ID..."
            style={{ ...S.input, border:"none", background:"transparent", padding:"4px 0" }}/>
        </div>
        {loading
          ? <div style={{ padding:"32px", display:"flex", alignItems:"center", gap:12, color:"#6060a0" }}><Spinner/> Loading...</div>
          : customers.length === 0
            ? <div style={{ padding:"32px", textAlign:"center", color:"#4040a0", fontSize:13 }}>No customers yet.</div>
            : (
              <div style={{ overflowX:"auto" }}>
                <table style={{ width:"100%", borderCollapse:"collapse", minWidth:650 }}>
                  <thead>
                    <tr style={{ borderBottom:"1px solid #1e1e2e" }}>
                      {["Telegram ID","Username","Display Name","Tickets","Paid","Revenue"].map(h => (
                        <th key={h} style={{ padding:"10px 16px", textAlign:"left", fontSize:10, color:"#6060a0", fontWeight:700, textTransform:"uppercase", letterSpacing:0.8 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c,i) => (
                      <tr key={c.id}
                        style={{ borderBottom:"1px solid #1a1a2a", background:i%2===0?"transparent":"#ffffff03" }}
                        onMouseEnter={e => e.currentTarget.style.background="#1a1a28"}
                        onMouseLeave={e => e.currentTarget.style.background=i%2===0?"transparent":"#ffffff03"}>
                        <td style={{ padding:"10px 16px" }}>
                          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                            <div style={{ width:28, height:28, borderRadius:7, background:"#6c4fd822", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>💬</div>
                            <span style={{ fontSize:12, color:"#6060a0", fontFamily:"monospace" }}>{c.telegram_id}</span>
                          </div>
                        </td>
                        <td style={{ padding:"10px 16px", fontSize:13 }}>
                          {c.username
                            ? <span style={{ color:"#60a5fa" }}>⊙ {c.username}</span>
                            : <span style={{ color:"#3a3a6a" }}>⊘ No username</span>}
                        </td>
                        <td style={{ padding:"10px 16px", fontSize:13 }}>{c.display_name || "—"}</td>
                        <td style={{ padding:"10px 16px" }}>
                          <span style={{ background:"#60a5fa22", color:"#60a5fa", border:"1px solid #60a5fa44", borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600 }}>
                            # {c.total_tickets||0}
                          </span>
                        </td>
                        <td style={{ padding:"10px 16px" }}>
                          <span style={{ background:"#f59e0b22", color:"#f59e0b", border:"1px solid #f59e0b44", borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600 }}>
                            # {c.paid_tickets||0}
                          </span>
                        </td>
                        <td style={{ padding:"10px 16px" }}>
                          <span style={{ background:"#34d39822", color:"#34d398", border:"1px solid #34d39844", borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600 }}>
                            $ {parseFloat(c.total_revenue||0).toFixed(2)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        <div style={{ padding:"10px 20px", borderTop:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between", fontSize:12, color:"#6060a0" }}>
          <span>Page {page} of {totalPages||1} · {total} customers</span>
          <div style={{ display:"flex", gap:4 }}>
            <button onClick={() => setPage(p => Math.max(1,p-1))} disabled={page===1}
              style={{ ...S.btnOutline, padding:"4px 10px", fontSize:12, opacity:page===1?0.4:1 }}>‹ Prev</button>
            <button onClick={() => setPage(p => Math.min(totalPages,p+1))} disabled={page>=totalPages}
              style={{ ...S.btnOutline, padding:"4px 10px", fontSize:12, opacity:page>=totalPages?0.4:1 }}>Next ›</button>
          </div>
        </div>
      </div>
    </div>
  );
};
// ─── TICKETS PAGE ─────────────────────────────────────────────────────────────
// ─── TICKET DETAIL PANEL ─────────────────────────────────────────────────────
const TicketDetailPanel = ({ ticket, onClose }) => {
  const [detail, setDetail] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [summarizing, setSummarizing] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await api(`/tickets/${ticket.id}`);
        setDetail(data);
        // Load question answers
        const ans = await api(`/tickets/${ticket.id}/answers`).catch(() => ({ answers: [] }));
        setAnswers(ans.answers || []);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
  }, [ticket.id]);

  const summarize = async () => {
    if (!detail?.messages?.length) return;
    setSummarizing(true);
    try {
      const conversation = detail.messages.map(m =>
        `${m.sender_name || m.sender_type}: ${m.content || '[media]'}`
      ).join('\n');
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 300,
          messages: [{ role: 'user', content: `Summarize this customer support conversation in 2-3 sentences. Focus on what the customer needed, what the worker did, and the outcome:

${conversation}` }]
        })
      });
      const data = await res.json();
      setSummary(data.content?.[0]?.text || 'Could not generate summary.');
    } catch (err) { setSummary('Could not generate summary.'); }
    finally { setSummarizing(false); }
  };

  const [deleteMenu, setDeleteMenu] = useState(false);

  const handleSoftDelete = async () => {
    if (!window.confirm("Archive this ticket? It will be hidden but data is kept.")) return;
    try { await api(`/tickets/${ticket.id}`, { method:"DELETE" }); onClose(); }
    catch (err) { alert(err.message); }
  };

  const handleHardDelete = async () => {
    if (!window.confirm("Permanently delete this ticket? Removes it from analytics too. Cannot be undone.")) return;
    try { await api(`/tickets/${ticket.id}/hard`, { method:"DELETE" }); onClose(); }
    catch (err) { alert(err.message); }
  };

  const sc = { open:"#f59e0b", pending:"#f59e0b", in_progress:"#60a5fa", paid:"#34d398", closed:"#6060a0", cancelled:"#e05050" };
  const statusColor = sc[ticket.status] || "#6060a0";
  const hasPaid = parseFloat(ticket.amount_paid || 0) > 0;

  const formatTime = (d) => new Date(d).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  const formatDate = (d) => new Date(d).toLocaleDateString([], { month:'short', day:'numeric', year:'numeric' });

  return (
    <div style={{ width:440, borderLeft:"1px solid #1e1e2e", background:"#0f0f17", display:"flex", flexDirection:"column", flexShrink:0, overflow:"hidden" }}>
      {/* Header */}
      <div style={{ padding:"12px 16px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", gap:10, flexShrink:0 }}>
        <div style={{ width:32, height:32, borderRadius:"50%", background:"linear-gradient(135deg,#6c4fd8,#4a90e2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:13, fontWeight:800, flexShrink:0 }}>
          {(ticket.customer_username || ticket.customer_display || "?")[0].toUpperCase()}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:13, fontWeight:700, color:"#60a5fa", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
            {ticket.customer_username ? `@${ticket.customer_username}` : ticket.customer_display || "Unknown"}
          </div>
          <div style={{ fontSize:10, color:"#5a5a80" }}>
            {ticket.telegram_id || ticket.customer_telegram_id || ""} · #{ticket.ticket_number}
          </div>
        </div>
        <span style={{ background:statusColor+"22", color:statusColor, border:`1px solid ${statusColor}44`, borderRadius:4, padding:"2px 8px", fontSize:10, fontWeight:700 }}>
          {ticket.status}
        </span>
        <div style={{ position:"relative" }}>
          <button onClick={() => setDeleteMenu(v=>!v)} style={{ background:"#e0505022", border:"1px solid #e0505044", borderRadius:6, padding:"3px 8px", color:"#f87171", cursor:"pointer", fontSize:11, fontWeight:700 }}>🗑</button>
          {deleteMenu && (
            <div style={{ position:"absolute", right:0, top:32, background:"#16161f", border:"1px solid #2a2a3e", borderRadius:8, zIndex:50, boxShadow:"0 8px 24px #00000090", minWidth:180 }} onClick={e=>e.stopPropagation()}>
              <button onClick={() => { setDeleteMenu(false); handleSoftDelete(); }} style={{ width:"100%", padding:"10px 14px", background:"transparent", border:"none", color:"#f59e0b", cursor:"pointer", fontSize:12, textAlign:"left", borderBottom:"1px solid #1e1e2e", fontWeight:600 }}>📦 Archive (keeps analytics)</button>
              <button onClick={() => { setDeleteMenu(false); handleHardDelete(); }} style={{ width:"100%", padding:"10px 14px", background:"transparent", border:"none", color:"#f87171", cursor:"pointer", fontSize:12, textAlign:"left", fontWeight:600 }}>🗑 Permanently Delete</button>
            </div>
          )}
        </div>
        <button onClick={onClose} style={{ background:"transparent", border:"none", color:"#6060a0", cursor:"pointer", fontSize:18, lineHeight:1, padding:"2px 4px" }}>✕</button>
      </div>

      <div style={{ flex:1, overflowY:"auto" }}>
        {loading ? (
          <div style={{ padding:"32px", display:"flex", alignItems:"center", gap:10, color:"#6060a0" }}><Spinner size={16}/> Loading...</div>
        ) : (
          <>
            {/* AI Summary */}
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #1e1e2e" }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
                <span style={{ fontSize:11, fontWeight:700, color:"#a78bfa" }}>✦ AI Summarization</span>
                <button onClick={summarize} disabled={summarizing}
                  style={{ background:"#6c4fd822", border:"1px solid #6c4fd844", borderRadius:6, padding:"2px 10px", color:"#a78bfa", cursor:"pointer", fontSize:10, fontWeight:600 }}>
                  {summarizing ? "Generating..." : "Generate"}
                </button>
              </div>
              {summary ? (
                <div style={{ fontSize:12, color:"#c0c0e0", lineHeight:1.6, background:"#1a1a2e", borderRadius:8, padding:"10px 12px", border:"1px solid #2a2a4e" }}>
                  {summary}
                </div>
              ) : (
                <div style={{ fontSize:11, color:"#4a4a70", fontStyle:"italic" }}>Click Generate to summarize this conversation with AI.</div>
              )}
            </div>

            {/* Payment info */}
            {hasPaid && (
              <div style={{ padding:"10px 16px", borderBottom:"1px solid #1e1e2e", background:"rgba(52,211,152,0.05)" }}>
                <div style={{ fontSize:11, fontWeight:700, color:"#34d398", marginBottom:4 }}>💰 Payment Recorded</div>
                <div style={{ fontSize:12, color:"#c0c0e0" }}>
                  ${parseFloat(ticket.amount_paid).toFixed(2)} · marked by {ticket.worker_username || "worker"} · {ticket.closed_at ? formatDate(ticket.closed_at) : "—"}
                </div>
              </div>
            )}

            {/* Question answers */}
            {answers.length > 0 && (
              <div style={{ padding:"10px 16px", borderBottom:"1px solid #1e1e2e" }}>
                <div style={{ fontSize:11, fontWeight:700, color:"#6060a0", marginBottom:8 }}>Question Data ({answers.length})</div>
                {answers.map((a, i) => (
                  <div key={i} style={{ marginBottom:6 }}>
                    <div style={{ fontSize:10, color:"#5a5a80", fontWeight:600 }}>{i+1}. {a.question}</div>
                    <div style={{ fontSize:12, color:"#c0c0e0", marginTop:2, paddingLeft:8 }}>
                      {a.media_url
                        ? <a href={a.media_url} target="_blank"><img src={a.media_url} alt="answer photo" style={{ maxWidth:"100%", maxHeight:180, borderRadius:8, display:"block", marginTop:4, cursor:"pointer", border:"1px solid #2a2a3e" }}/></a>
                        : a.customer_answer || "—"}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Chat log */}
            <div style={{ padding:"10px 16px" }}>
              <div style={{ fontSize:11, fontWeight:700, color:"#6060a0", marginBottom:12 }}>
                START OF THE CONVERSATION
              </div>
              {!detail?.messages?.length ? (
                <div style={{ fontSize:12, color:"#4a4a70", textAlign:"center", padding:"20px 0" }}>No messages yet.</div>
              ) : (
                detail.messages.map((m, i) => {
                  const isWorker = m.sender_type === 'worker';
                  const isCustomer = m.sender_type === 'customer';
                  const prevMsg = detail.messages[i - 1];
                  const showDate = !prevMsg || formatDate(m.created_at) !== formatDate(prevMsg.created_at);
                  return (
                    <div key={m.id || i}>
                      {showDate && (
                        <div style={{ textAlign:"center", fontSize:10, color:"#4a4a70", margin:"12px 0 8px", fontWeight:600 }}>
                          {formatDate(m.created_at)}
                        </div>
                      )}
                      <div style={{ display:"flex", gap:8, marginBottom:8, flexDirection:isWorker?"row-reverse":"row" }}>
                        <div style={{ width:24, height:24, borderRadius:"50%", background:isWorker?"#6c4fd8":"#2a2a4e", display:"flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:800, flexShrink:0, marginTop:2 }}>
                          {(m.sender_name || m.sender_type || "?")[0].toUpperCase()}
                        </div>
                        <div style={{ maxWidth:"75%", minWidth:0 }}>
                          <div style={{ fontSize:10, color:"#5a5a80", marginBottom:2, textAlign:isWorker?"right":"left" }}>
                            {m.sender_name || (isWorker ? "Worker" : "Customer")}
                          </div>
                          <div style={{ background:isWorker?"#2a1a4e":"#1a1a28", border:isWorker?"1px solid #3a2a5e":"1px solid #2a2a3e", borderRadius:isWorker?"12px 12px 2px 12px":"12px 12px 12px 2px", padding:"7px 10px", fontSize:12, color:"#e0e0f0", lineHeight:1.5, wordBreak:"break-word" }}>
                            {(() => {
                              const isMediaUrl = (s) => s && typeof s === 'string' && s.startsWith('http') && (s.includes('/media/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(s));
                              const mediaUrl = isMediaUrl(m.content) ? m.content : m.media_url;
                              if (mediaUrl) return <a href={mediaUrl} target="_blank"><img src={mediaUrl} alt="media" style={{ maxWidth:"100%", maxHeight:240, borderRadius:8, display:"block", cursor:"pointer", border:"1px solid #2a2a3e" }}/></a>;
                              return m.content || "—";
                            })()}
                          </div>
                          <div style={{ fontSize:9, color:"#4a4a70", marginTop:2, textAlign:isWorker?"right":"left" }}>
                            {formatTime(m.created_at)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div style={{ textAlign:"center", fontSize:10, color:"#4a4a70", marginTop:12, fontWeight:600 }}>
                END OF THE CONVERSATION
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const TicketsPage = ({ selectedNode }) => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ all:0, open:0, closed:0, paid:0 });
  const [page, setPage] = useState(1);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const limit = 50;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedNode) params.append("node_id", selectedNode.id);
      if (filter !== "all") params.append("status", filter);
      params.append("limit", limit);
      params.append("page", page);
      const data = await api(`/tickets?${params}`);
      setTickets(data.tickets || []);
      setTotal(data.total || 0);
      if (data.counts) setCounts(data.counts);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [selectedNode, filter, page]);

  useEffect(() => { load(); }, [load]);

  const filtered = tickets.filter(t =>
    [t.customer_username, t.customer_display, t.service_name, t.worker_username].some(v => v?.toLowerCase().includes(search.toLowerCase()))
  );

  const statusColor = (s) => ({ open:"#f59e0b", pending:"#f59e0b", in_progress:"#60a5fa", paid:"#34d398", closed:"#6060a0", cancelled:"#e05050", deleted:"#e05050" }[s] || "#6060a0");
  const statusLabel = (s) => ({ open:"Open", pending:"Pending", in_progress:"Active", paid:"Paid", closed:"Closed", cancelled:"Cancelled", deleted:"Deleted" }[s] || s);
  const timeAgo = (date) => {
    const s = Math.floor((new Date() - new Date(date)) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s/60)}m ago`;
    if (s < 86400) return `${Math.floor(s/3600)}h ago`;
    return `${Math.floor(s/86400)}d ago`;
  };

  const totalPages = Math.ceil(total / limit);

  const filterItems = [
    ["all","All","#a78bfa", null],
    ["open","Open","#60a5fa", counts.open],
    ["closed","Closed","#e05050", counts.closed],
    ["paid","Paid","#34d398", counts.paid],
    ["cancelled","Cancelled","#f59e0b", null],
  ];

  return (
    <div style={{ display:"flex", height:"100%", overflow:"hidden" }}>
      {/* Left filter sidebar */}
      <div style={{ width:150, background:"#13131a", borderRight:"1px solid #1e1e2e", padding:"10px 6px", flexShrink:0, display:"flex", flexDirection:"column", gap:2 }}>
        <div style={{ fontSize:9, color:"#3a3a5a", textTransform:"uppercase", letterSpacing:1.2, marginBottom:8, padding:"0 8px" }}>
          {selectedNode ? selectedNode.name.toUpperCase() : "ALL NODES"}
        </div>
        {filterItems.map(([id, label, color, count]) => (
          <button key={id} onClick={() => { setFilter(id); setPage(1); }}
            style={{ width:"100%", display:"flex", alignItems:"center", gap:8, padding:"6px 10px", borderRadius:6, border:"none",
              background:filter===id?"rgba(108,79,216,0.15)":"transparent",
              color:filter===id?"#a78bfa":"#9090b8", cursor:"pointer", fontSize:12,
              fontWeight:filter===id?700:400, transition:"all 0.15s" }}>
            {id === "all"
              ? <span style={{ fontSize:13, lineHeight:1 }}>≡</span>
              : <span style={{ width:7, height:7, borderRadius:"50%", background:color, flexShrink:0, display:"inline-block" }}/>}
            <span style={{ flex:1, textAlign:"left" }}>{label}</span>
            {count != null && (
              <span style={{ fontSize:10, fontWeight:700, color, background:color+"22", border:`1px solid ${color}44`, borderRadius:4, padding:"0px 5px", lineHeight:"16px" }}>
                {count >= 1000 ? `${(count/1000).toFixed(1)}k` : count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Main content */}
      <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden", minWidth:0 }}>
        {/* Toolbar */}
        <div style={{ padding:"8px 14px", borderBottom:"1px solid #1e1e2e", display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search tickets..."
            style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:6, padding:"5px 10px", color:"#e2e2f0", fontSize:12, outline:"none", flex:1, maxWidth:280 }}/>
          <span style={{ fontSize:11, color:"#6060a0", whiteSpace:"nowrap" }}>{total} total</span>
          <button onClick={load} style={{ ...S.btnOutline, fontSize:11, padding:"4px 10px", marginLeft:"auto" }}>↻</button>
        </div>

        {/* Table */}
        <div style={{ overflowY:"auto", flex:1 }}>
          {loading ? (
            <div style={{ padding:"32px", display:"flex", alignItems:"center", gap:12, color:"#6060a0" }}><Spinner/> Loading...</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding:"48px", textAlign:"center", color:"#4040a0" }}>
              <div style={{ fontSize:28, marginBottom:10 }}>🎫</div>
              <div style={{ fontSize:14, fontWeight:700, marginBottom:6 }}>No tickets</div>
              <div style={{ fontSize:13 }}>Tickets will appear here when customers message your bot.</div>
            </div>
          ) : (
            <table style={{ width:"100%", borderCollapse:"collapse", tableLayout:"fixed" }}>
              <colgroup>
                <col style={{ width:28 }}/>
                <col style={{ width:"22%" }}/>
                <col style={{ width:"18%" }}/>
                <col style={{ width:"14%" }}/>
                <col style={{ width:"18%" }}/>
                <col style={{ width:"12%" }}/>
                <col style={{ width:"12%" }}/>
              </colgroup>
              <thead style={{ position:"sticky", top:0, background:"#13131a", zIndex:5 }}>
                <tr style={{ borderBottom:"1px solid #1e1e2e" }}>
                  <th style={{ padding:"8px 8px" }}></th>
                  <th style={{ padding:"8px 12px", textAlign:"left", fontSize:10, color:"#6060a0", fontWeight:700 }}>CUSTOMER</th>
                  <th style={{ padding:"8px 12px", textAlign:"left", fontSize:10, color:"#6060a0", fontWeight:700 }}>SERVICE</th>
                  <th style={{ padding:"8px 12px", textAlign:"left", fontSize:10, color:"#6060a0", fontWeight:700 }}>STATUS</th>
                  <th style={{ padding:"8px 12px", textAlign:"left", fontSize:10, color:"#6060a0", fontWeight:700 }}>WORKER</th>
                  <th style={{ padding:"8px 12px", textAlign:"left", fontSize:10, color:"#6060a0", fontWeight:700 }}>PAID</th>
                  <th style={{ padding:"8px 12px", textAlign:"right", fontSize:10, color:"#6060a0", fontWeight:700 }}>TIME</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => {
                  const sc = statusColor(t.status);
                  const hasPaid = parseFloat(t.amount_paid || 0) > 0;
                  const isSelected = selectedTicket?.id === t.id;
                  return (
                    <tr key={t.id}
                      onClick={() => setSelectedTicket(isSelected ? null : t)}
                      style={{ borderBottom:"1px solid #1a1a2a", cursor:"pointer",
                        background: isSelected ? "#1e1a3e" : hasPaid ? "rgba(52,211,152,0.04)" : "transparent" }}
                      onMouseEnter={e => e.currentTarget.style.background = isSelected ? "#1e1a3e" : hasPaid ? "rgba(52,211,152,0.08)" : "#1a1a28"}
                      onMouseLeave={e => e.currentTarget.style.background = isSelected ? "#1e1a3e" : hasPaid ? "rgba(52,211,152,0.04)" : "transparent"}>
                      <td style={{ padding:"8px 8px", textAlign:"center" }}>
                        <div style={{ width:7, height:7, borderRadius:"50%", background:sc, margin:"0 auto" }}/>
                      </td>
                      <td style={{ padding:"8px 12px" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                          <div style={{ width:24, height:24, borderRadius:"50%", background:"#2a2a4e", display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:700, flexShrink:0 }}>
                            {(t.customer_username || t.customer_display || "?")[0].toUpperCase()}
                          </div>
                          <span style={{ fontSize:12, color:"#60a5fa", fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                            {t.customer_username ? `@${t.customer_username}` : t.customer_display || "Unknown"}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding:"8px 12px" }}>
                        <span style={{ fontSize:12, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", display:"block" }}>
                          {t.service_name || "—"}
                        </span>
                      </td>
                      <td style={{ padding:"8px 12px" }}>
                        <span style={{ background:sc+"22", color:sc, border:`1px solid ${sc}44`, borderRadius:4, padding:"2px 7px", fontSize:10, fontWeight:700, whiteSpace:"nowrap" }}>
                          {statusLabel(t.status)}
                        </span>
                      </td>
                      <td style={{ padding:"8px 12px" }}>
                        {t.worker_username
                          ? <span style={{ fontSize:12, color:"#a78bfa", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", display:"block" }}>{t.worker_username}</span>
                          : <span style={{ color:"#3a3a6a", fontSize:11 }}>—</span>}
                      </td>
                      <td style={{ padding:"8px 12px" }}>
                        {hasPaid
                          ? <span style={{ background:"#34d39822", color:"#34d398", border:"1px solid #34d39844", borderRadius:4, padding:"2px 7px", fontSize:10, fontWeight:700 }}>
                              ${parseFloat(t.amount_paid).toFixed(2)}
                            </span>
                          : <span style={{ color:"#3a3a6a", fontSize:11 }}>—</span>}
                      </td>
                      <td style={{ padding:"8px 12px", fontSize:11, color:"#6060a0", textAlign:"right", whiteSpace:"nowrap" }}>
                        {timeAgo(t.updated_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        <div style={{ padding:"8px 16px", borderTop:"1px solid #1e1e2e", display:"flex", alignItems:"center", justifyContent:"space-between", fontSize:11, color:"#6060a0", flexShrink:0 }}>
          <span>{filtered.length} shown / {total} total</span>
          <div style={{ display:"flex", gap:4 }}>
            <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page===1}
              style={{ ...S.btnOutline, padding:"3px 8px", fontSize:11, opacity:page===1?0.4:1 }}>‹</button>
            <span style={{ padding:"3px 8px", fontSize:11, color:"#a0a0c0" }}>Page {page} of {totalPages||1}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p+1))} disabled={page>=totalPages}
              style={{ ...S.btnOutline, padding:"3px 8px", fontSize:11, opacity:page>=totalPages?0.4:1 }}>›</button>
          </div>
        </div>
      </div>

      {/* Ticket detail panel */}
      {selectedTicket && (
        <TicketDetailPanel ticket={selectedTicket} onClose={() => { setSelectedTicket(null); load(); }}/>
      )}
    </div>
  );
};

// ─── INTERACTIVE CHART ───────────────────────────────────────────────────────
const InteractiveChart = ({ data = [], height = 260 }) => {
  const [hover, setHover] = useState(null);

  if (!data.length) return (
    <div style={{ height, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:10 }}>
      <div style={{ fontSize:28, opacity:0.2 }}>📊</div>
      <div style={{ fontSize:12, color:"#3a3a6a", fontWeight:600 }}>No data for this period</div>
    </div>
  );

  const maxRev = Math.max(...data.map(d => parseFloat(d.revenue)||0), 1);
  const mag = Math.pow(10, Math.floor(Math.log10(maxRev)));
  const yMax = Math.ceil(maxRev / mag) * mag;

  // Y ticks — 5 steps
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({
    pct: t,
    label: yMax * t >= 1000 ? `$${((yMax*t)/1000).toFixed(1)}k` : `$${(yMax*t).toFixed(0)}`
  }));

  // SVG coordinate helpers — pure chart area, no text inside SVG
  const W = 1000, H = height;
  const toX = (i) => (i / Math.max(data.length - 1, 1)) * W;
  const toY = (val) => H - Math.max(0, Math.min(1, (parseFloat(val)||0) / yMax)) * H;

  const smooth = (pts) => pts.map((p, i) => {
    if (i === 0) return `M${p.x},${p.y}`;
    const prev = pts[i - 1];
    const cpx = (prev.x + p.x) / 2;
    return `C${cpx},${prev.y} ${cpx},${p.y} ${p.x},${p.y}`;
  }).join(' ');

  const revPts = data.map((d, i) => ({ x: toX(i), y: toY(d.revenue), d }));
  const proPts = data.map((d, i) => ({ x: toX(i), y: toY(d.profit || 0), d }));
  const revPath = smooth(revPts);
  const proPath = smooth(proPts);
  const revFill = `${revPath} L${W},${H} L0,${H} Z`;

  // X axis labels — max 7
  const xStep = Math.max(1, Math.floor(data.length / 6));
  const xLabels = data.map((d, i) => ({ i, d })).filter(({ i }) => i % xStep === 0 || i === data.length - 1);

  const hoverPt = hover ? revPts.find(p => p.d.date === hover.date) : null;
  const hoverPro = hover ? proPts.find(p => p.d.date === hover.date) : null;

  return (
    <div style={{ display:"flex", gap:0 }}>
      {/* Y-axis labels — HTML, never distorted */}
      <div style={{ width:44, flexShrink:0, height, position:"relative", marginRight:8 }}>
        {yTicks.map((t, i) => (
          <div key={i} style={{
            position:"absolute",
            right:0,
            bottom:`${t.pct * 100}%`,
            transform:"translateY(50%)",
            fontSize:10,
            color:"#4a4a6a",
            fontWeight:600,
            whiteSpace:"nowrap",
            lineHeight:1
          }}>{t.label}</div>
        ))}
      </div>

      {/* Chart area */}
      <div style={{ flex:1, position:"relative" }}>
        {/* Grid lines — HTML, perfectly sharp */}
        <div style={{ position:"absolute", inset:0, pointerEvents:"none" }}>
          {yTicks.map((t, i) => (
            <div key={i} style={{
              position:"absolute",
              left:0, right:0,
              bottom:`${t.pct * 100}%`,
              height:1,
              background: t.pct === 0 ? "#2a2a3e" : "#1a1a2a"
            }}/>
          ))}
        </div>

        {/* SVG — only lines and fills, no text, preserveAspectRatio none is fine now */}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width:"100%", height, display:"block", position:"relative", zIndex:1 }}
          preserveAspectRatio="none"
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="rg3" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.2"/>
              <stop offset="100%" stopColor="#818cf8" stopOpacity="0"/>
            </linearGradient>
          </defs>

          {/* Fill */}
          <path d={revFill} fill="url(#rg3)"/>

          {/* Revenue line */}
          <path d={revPath} fill="none" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>

          {/* Profit line */}
          <path d={proPath} fill="none" stroke="#34d398" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="6 4"/>

          {/* Hover zones */}
          {revPts.map((p, i) => {
            const x0 = i === 0 ? 0 : (revPts[i - 1].x + p.x) / 2;
            const x1 = i === revPts.length - 1 ? W : (p.x + (revPts[i + 1]?.x || p.x)) / 2;
            return (
              <rect key={i} x={x0} y={0} width={x1 - x0} height={H}
                fill="transparent" style={{ cursor:"crosshair" }}
                onMouseEnter={() => setHover({ ...p.d, pct: p.x / W * 100 })}/>
            );
          })}

          {/* Hover crosshair + dots */}
          {hoverPt && (
            <g>
              <line x1={hoverPt.x} y1={0} x2={hoverPt.x} y2={H} stroke="#2a2a4e" strokeWidth="1" strokeDasharray="4 3"/>
              <circle cx={hoverPt.x} cy={hoverPt.y} r="5" fill="#818cf8" stroke="#0d0d12" strokeWidth="2.5"/>
              <circle cx={hoverPt.x} cy={hoverPt.y} r="2.5" fill="#fff"/>
              {hoverPro && <circle cx={hoverPro.x} cy={hoverPro.y} r="4" fill="#34d398" stroke="#0d0d12" strokeWidth="2"/>}
            </g>
          )}
        </svg>

        {/* X-axis labels — HTML, never distorted */}
        <div style={{ display:"flex", justifyContent:"space-between", paddingTop:6, position:"relative" }}>
          {xLabels.map(({ i, d }) => (
            <div key={i} style={{
              fontSize:10,
              color:"#4a4a6a",
              fontWeight:500,
              textAlign:"center",
              whiteSpace:"nowrap",
              position:"absolute",
              left:`${toX(i) / W * 100}%`,
              transform:"translateX(-50%)"
            }}>
              {new Date(d.date).toLocaleDateString([], { month:'short', day:'numeric' })}
            </div>
          ))}
        </div>
        <div style={{ height:20 }}/>{/* spacer for x labels */}

        {/* Tooltip */}
        {hover && (
          <div style={{
            position:"absolute",
            top:8,
            left:`${Math.min(Math.max(hover.pct, 8), 70)}%`,
            transform:"translateX(-50%)",
            background:"rgba(12,12,20,0.97)",
            backdropFilter:"blur(16px)",
            border:"1px solid #2a2a42",
            borderRadius:10,
            padding:"10px 14px",
            pointerEvents:"none",
            whiteSpace:"nowrap",
            zIndex:30,
            boxShadow:"0 12px 40px rgba(0,0,0,0.7)"
          }}>
            <div style={{ fontSize:10, color:"#5a5a80", fontWeight:600, marginBottom:8, textTransform:"uppercase", letterSpacing:0.8 }}>
              {new Date(hover.date).toLocaleDateString([], { weekday:'short', month:'short', day:'numeric' })}
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:5 }}>
              <div style={{ width:7, height:7, borderRadius:"50%", background:"#818cf8", flexShrink:0 }}/>
              <span style={{ fontSize:11, color:"#7070a0" }}>Revenue</span>
              <span style={{ fontSize:13, fontWeight:800, color:"#a5b4fc", marginLeft:"auto", paddingLeft:16 }}>${parseFloat(hover.revenue||0).toFixed(2)}</span>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ width:7, height:7, borderRadius:"50%", background:"#34d398", flexShrink:0 }}/>
              <span style={{ fontSize:11, color:"#7070a0" }}>Profit</span>
              <span style={{ fontSize:13, fontWeight:800, color:"#34d398", marginLeft:"auto", paddingLeft:16 }}>${parseFloat(hover.profit||0).toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── DATE RANGE PICKER ────────────────────────────────────────────────────────
const DateRangePicker = ({ startDate, endDate, onChange }) => {
  const [open, setOpen] = useState(false);
  const [tempStart, setTempStart] = useState(startDate);
  const [tempEnd, setTempEnd] = useState(endDate);
  const [viewMonth, setViewMonth] = useState(new Date(startDate));
  const fmt = (d) => d ? new Date(d).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'}) : '—';
  const presets = [
    { label:'Today', start:new Date(new Date().setHours(0,0,0,0)), end:new Date() },
    { label:'Yesterday', start:new Date(new Date().setDate(new Date().getDate()-1)), end:new Date(new Date().setDate(new Date().getDate()-1)) },
    { label:'Last 7 Days', start:new Date(new Date().setDate(new Date().getDate()-7)), end:new Date() },
    { label:'Last 30 Days', start:new Date(new Date().setDate(new Date().getDate()-30)), end:new Date() },
    { label:'This Month', start:new Date(new Date().getFullYear(),new Date().getMonth(),1), end:new Date(new Date().getFullYear(),new Date().getMonth()+1,0) },
    { label:'Last Month', start:new Date(new Date().getFullYear(),new Date().getMonth()-1,1), end:new Date(new Date().getFullYear(),new Date().getMonth(),0) },
    { label:'Last 3 Months', start:new Date(new Date().getFullYear(),new Date().getMonth()-3,1), end:new Date() },
    { label:'Last 6 Months', start:new Date(new Date().getFullYear(),new Date().getMonth()-6,1), end:new Date() },
  ];
  const daysInMonth = (y,m) => new Date(y,m+1,0).getDate();
  const firstDayOfMonth = (y,m) => new Date(y,m,1).getDay();
  const isSame = (a,b) => a && b && new Date(a).toDateString()===new Date(b).toDateString();
  const isBetween = (d,s,e) => s && e && new Date(d)>=new Date(s) && new Date(d)<=new Date(e);
  const renderCal = (year, month) => {
    const days = daysInMonth(year,month), first = firstDayOfMonth(year,month), cells = [];
    for(let i=0;i<first;i++) cells.push(null);
    for(let d=1;d<=days;d++) cells.push(new Date(year,month,d));
    return cells;
  };
  const vm2 = new Date(viewMonth.getFullYear(), viewMonth.getMonth()+1, 1);
  return (
    <div style={{ position:"relative" }}>
      <button onClick={() => setOpen(!open)}
        style={{ display:"flex", alignItems:"center", gap:8, background:"#1e1e2e", border:"1px solid #2a2a3e",
          borderRadius:8, padding:"6px 14px", color:"#a78bfa", cursor:"pointer", fontSize:12, fontWeight:600 }}>
        📅 {fmt(startDate)} — {fmt(endDate)} ▾
      </button>
      {open && (
        <div style={{ position:"absolute", top:40, right:0, background:"#16161f", border:"1px solid #2a2a3e",
          borderRadius:12, zIndex:200, boxShadow:"0 20px 60px #00000090", display:"flex", minWidth:620 }}
          onClick={e=>e.stopPropagation()}>
          <div style={{ width:140, borderRight:"1px solid #1e1e2e", padding:"12px 8px" }}>
            {presets.map(p => (
              <button key={p.label} onClick={() => { setTempStart(p.start); setTempEnd(p.end); setViewMonth(new Date(p.start)); }}
                style={{ width:"100%", textAlign:"left", background:"transparent", border:"none",
                  cursor:"pointer", padding:"6px 10px", borderRadius:6, fontSize:12,
                  fontWeight:fmt(tempStart)===fmt(p.start)?700:400,
                  color:fmt(tempStart)===fmt(p.start)?"#a78bfa":"#c0c0e0" }}>
                {p.label}
              </button>
            ))}
          </div>
          <div style={{ padding:"16px", flex:1 }}>
            <div style={{ display:"flex", gap:24 }}>
              {[viewMonth, vm2].map((vm,ci) => {
                const y=vm.getFullYear(), m=vm.getMonth(), cells=renderCal(y,m);
                return (
                  <div key={ci} style={{ flex:1 }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
                      {ci===0 ? <button onClick={() => setViewMonth(new Date(y,m-1,1))} style={{ background:"transparent", border:"none", color:"#6060a0", cursor:"pointer", fontSize:16 }}>‹</button> : <div/>}
                      <span style={{ fontSize:13, fontWeight:700, color:"#e2e2f0" }}>{vm.toLocaleDateString([],{month:'long'})} {y}</span>
                      {ci===1 ? <button onClick={() => setViewMonth(new Date(y,m+1,1))} style={{ background:"transparent", border:"none", color:"#6060a0", cursor:"pointer", fontSize:16 }}>›</button> : <div/>}
                    </div>
                    <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2, marginBottom:4 }}>
                      {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => <div key={d} style={{ textAlign:"center", fontSize:10, color:"#5a5a80", padding:"2px 0" }}>{d}</div>)}
                    </div>
                    <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2 }}>
                      {cells.map((d,i) => {
                        if(!d) return <div key={i}/>;
                        const isStart=isSame(d,tempStart), isEnd=isSame(d,tempEnd), inRange=isBetween(d,tempStart,tempEnd);
                        return (
                          <button key={i} onClick={() => {
                            if(!tempStart||(tempStart&&tempEnd)){setTempStart(d);setTempEnd(null);}
                            else if(d<tempStart){setTempEnd(tempStart);setTempStart(d);}
                            else{setTempEnd(d);}
                          }}
                            style={{ padding:"5px 0", textAlign:"center", borderRadius:6, border:"none", cursor:"pointer", fontSize:12,
                              fontWeight:isStart||isEnd?700:400,
                              background:isStart||isEnd?"#7c5af0":inRange?"#7c5af022":"transparent",
                              color:isStart||isEnd?"#fff":inRange?"#a78bfa":"#c0c0e0" }}>
                            {d.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ display:"flex", justifyContent:"flex-end", gap:8, marginTop:16, paddingTop:12, borderTop:"1px solid #1e1e2e" }}>
              <button onClick={() => { setTempStart(startDate); setTempEnd(endDate); setOpen(false); }} style={{ ...S.btnOutline, fontSize:12 }}>Cancel</button>
              <button onClick={() => { setTempStart(null); setTempEnd(null); }} style={{ background:"#e05050", border:"none", borderRadius:8, padding:"6px 14px", color:"#fff", cursor:"pointer", fontSize:12 }}>Clear 🗑</button>
              <button onClick={() => { if(tempStart&&tempEnd){ onChange(tempStart,tempEnd); setOpen(false); } }} style={{ ...S.btn(), fontSize:12 }}>Apply</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── ANALYTICS PAGE ───────────────────────────────────────────────────────────
const AnalyticsPage = ({ selectedNode, nodes }) => {
  const now = new Date();
  const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const defaultEnd = new Date(now.getFullYear(), now.getMonth()+1, 0);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [svcPage, setSvcPage] = useState(1);
  const [ctrPage, setCtrPage] = useState(1);
  const [activeTab, setActiveTab] = useState("overview");
  const perPage = 8;
  const targetNode = selectedNode || nodes[0];

  const load = useCallback(async () => {
    if (!targetNode) return;
    setLoading(true);
    try {
      const s = startDate.toISOString().split('T')[0];
      const e = endDate.toISOString().split('T')[0];
      const res = await api(`/analytics/${targetNode.id}?start=${s}&end=${e}`);
      setData(res);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [targetNode, startDate, endDate]);

  useEffect(() => { load(); }, [load]);

  // ── Extract Payout ──
  // Local-date YYYY-MM-DD (avoids toISOString shifting the day across timezones)
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutStart, setPayoutStart] = useState(() => { const d = new Date(); d.setDate(d.getDate()-6); return ymd(d); });
  const [payoutEnd, setPayoutEnd] = useState(() => ymd(new Date()));
  const [payoutRows, setPayoutRows] = useState(null);
  const [payoutLoading, setPayoutLoading] = useState(false);
  const [payoutError, setPayoutError] = useState("");
  const [payoutCopied, setPayoutCopied] = useState(false);

  const loadPayout = async () => {
    if (!targetNode) return;
    if (!payoutStart || !payoutEnd || payoutStart > payoutEnd) { setPayoutError("Pick a valid start and end date."); setPayoutRows(null); return; }
    setPayoutLoading(true); setPayoutError(""); setPayoutCopied(false);
    try {
      const res = await api(`/analytics/${targetNode.id}?start=${payoutStart}&end=${payoutEnd}`);
      // Same profit value the Analytics → Contractors table shows: revenue × cut%
      const rows = (res.workers || []).map(w => ({
        name: w.username,
        profit: parseFloat(w.revenue||0)*(parseFloat(w.cut_percentage||0)/100),
      })).sort((a,b) => b.profit - a.profit);
      setPayoutRows(rows);
    } catch (err) { setPayoutError(err.message || "Failed to load payout"); setPayoutRows(null); }
    finally { setPayoutLoading(false); }
  };

  useEffect(() => { if (payoutOpen) loadPayout(); }, [payoutOpen, payoutStart, payoutEnd, targetNode?.id]);

  const payoutText = (payoutRows || []).map(r => `${r.name} $${r.profit.toFixed(2)}`).join("\n");

  const copyPayout = async () => {
    try { await navigator.clipboard.writeText(payoutText); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = payoutText; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); document.body.removeChild(ta);
    }
    setPayoutCopied(true); setTimeout(() => setPayoutCopied(false), 2000);
  };

  const downloadPayout = () => {
    const blob = new Blob([payoutText + "\n"], { type:"text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `payout_${payoutStart}_to_${payoutEnd}.txt`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!targetNode) return (
    <div style={{ padding:"80px", textAlign:"center", color:"#4040a0" }}>
      <div style={{ fontSize:48, marginBottom:16, opacity:0.3 }}>⬡</div>
      <div style={{ fontSize:16, fontWeight:700 }}>No nodes yet</div>
    </div>
  );

  const ov = data?.overview || {};
  const services = data?.services || [];
  const workers = data?.workers || [];
  const daily = data?.daily || [];
  const topCustomers = data?.top_customers || [];
  const totalRevenue = parseFloat(ov.total_revenue||0);
  const totalPaidTickets = parseInt(ov.paid_tickets||0);
  const totalProfits = workers.reduce((sum,w) => sum + (parseFloat(w.revenue||0)*(parseFloat(w.cut_percentage||0)/100)), 0);
  const avgRevPerCustomer = ov.unique_customers ? (totalRevenue/parseInt(ov.unique_customers)) : 0;
  const retentionRate = ov.paid_tickets && ov.total_tickets ? ((parseInt(ov.paid_tickets)/parseInt(ov.total_tickets))*100) : 0;
  const dailyWithProfit = daily.map(d => ({ ...d, profit: parseFloat(d.revenue||0) * (totalProfits/(totalRevenue||1)) }));
  const svcPages = Math.ceil(services.length/perPage);
  const ctrPages = Math.ceil(workers.length/perPage);

  const Chip = ({ value, color }) => (
    <span style={{ background:color+"1a", color, border:`1px solid ${color}33`, borderRadius:6, padding:"3px 9px", fontSize:11, fontWeight:700, whiteSpace:"nowrap", letterSpacing:0.3 }}>{value}</span>
  );

  const Pg = ({ page, pages, setPage }) => {
    if (pages <= 1) return null;
    return (
      <div style={{ display:"flex", gap:3 }}>
        <button onClick={() => setPage(p=>Math.max(1,p-1))} disabled={page===1} style={{ background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:5, padding:"2px 8px", color:"#9090b8", cursor:"pointer", fontSize:12, opacity:page===1?0.4:1 }}>‹</button>
        <span style={{ padding:"2px 10px", fontSize:11, color:"#6060a0", background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:5 }}>{page}/{pages}</span>
        <button onClick={() => setPage(p=>Math.min(pages,p+1))} disabled={page>=pages} style={{ background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:5, padding:"2px 8px", color:"#9090b8", cursor:"pointer", fontSize:12, opacity:page>=pages?0.4:1 }}>›</button>
      </div>
    );
  };

  // Stat card with subtle inner glow
  const StatCard = ({ label, value, sub, color, icon, accent }) => (
    <div style={{ flex:1, minWidth:0, background:`linear-gradient(135deg, ${color}0d 0%, #16161f 60%)`, border:`1px solid ${color}22`, borderRadius:16, padding:"22px 24px", position:"relative", overflow:"hidden" }}>
      <div style={{ position:"absolute", inset:0, background:`radial-gradient(ellipse at top right, ${color}18, transparent 65%)`, pointerEvents:"none" }}/>
      <div style={{ position:"absolute", right:20, top:18, fontSize:36, opacity:0.15 }}>{icon}</div>
      <div style={{ fontSize:10, color:color+"99", fontWeight:700, letterSpacing:1.5, textTransform:"uppercase", marginBottom:12 }}>{label}</div>
      <div style={{ fontSize:32, fontWeight:900, color, lineHeight:1, marginBottom:6, letterSpacing:"-0.5px" }}>{value}</div>
      {sub && <div style={{ fontSize:11, color:"#5050a0", marginTop:4 }}>{sub}</div>}
    </div>
  );

  const tabs = [
    { id:"overview", label:"Overview" },
    { id:"services", label:"Services" },
    { id:"contractors", label:"Contractors" },
    { id:"customers", label:"Top Customers" },
  ];

  return (
    <div style={{ height:"100%", overflow:"auto", background:"#0d0d12" }}>
      <style>{`
        @keyframes fadeIn { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:none; } }
        .ana-row:hover { background:#13131f !important; }
        .ana-row:hover td { color:#e2e2f0 !important; }
      `}</style>

      {/* Sticky header */}
      <div style={{ padding:"14px 24px", borderBottom:"1px solid #1a1a2a", display:"flex", alignItems:"center", gap:14, position:"sticky", top:0, background:"rgba(13,13,18,0.97)", backdropFilter:"blur(12px)", zIndex:10, flexWrap:"wrap" }}>
        <div>
          <div style={{ fontSize:18, fontWeight:800, color:"#e2e2f0", letterSpacing:"-0.3px" }}>Analytics</div>
          <div style={{ fontSize:11, color:"#4a4a70", marginTop:1 }}>{targetNode.name} · {nodes.length} node{nodes.length!==1?"s":""}</div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:10 }}>
          <DateRangePicker startDate={startDate} endDate={endDate} onChange={(s,e) => { setStartDate(s); setEndDate(e); setSvcPage(1); setCtrPage(1); }}/>
          <button onClick={load} style={{ background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:8, padding:"6px 12px", color:"#8080b0", cursor:"pointer", fontSize:13 }}>↻</button>
        </div>
      </div>

      {loading ? (
        <div style={{ padding:"80px", display:"flex", flexDirection:"column", alignItems:"center", gap:16, color:"#6060a0" }}>
          <Spinner size={32}/>
          <div style={{ fontSize:13 }}>Loading analytics...</div>
        </div>
      ) : (
        <div style={{ padding:"24px", animation:"fadeIn 0.3s ease" }}>

          {/* Hero stats */}
          <div style={{ display:"flex", gap:14, marginBottom:24 }}>
            <StatCard label="Total Revenue" value={`$${totalRevenue.toFixed(2)}`} sub={`${totalPaidTickets} paid tickets`} color="#818cf8" icon="💰"/>
            <StatCard label="Net Profits" value={`$${totalProfits.toFixed(2)}`} sub={workers.length > 0 ? `${workers.length} contractor${workers.length!==1?"s":""}` : "No contractors yet"} color="#34d398" icon="📈"/>
            <StatCard label="Avg / Customer" value={`$${avgRevPerCustomer.toFixed(0)}`} sub={`${ov.unique_customers||0} unique customers`} color="#f59e0b" icon="👥"/>
            <StatCard label="Retention Rate" value={`${retentionRate.toFixed(0)}%`} sub={`${ov.returning_customers||0} returning`} color="#e879f9" icon="🔄"/>
          </div>

          {/* Chart card */}
          <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:16, marginBottom:24, overflow:"hidden" }}>
            {/* Chart header */}
            <div style={{ padding:"16px 22px", borderBottom:"1px solid #1a1a28", display:"flex", alignItems:"center", gap:16 }}>
              <div>
                <div style={{ fontSize:14, fontWeight:700, color:"#e2e2f0" }}>Revenue & Profit</div>
                <div style={{ fontSize:11, color:"#4a4a70", marginTop:2 }}>Daily breakdown for selected period</div>
              </div>
              <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:20 }}>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <div style={{ width:24, height:3, borderRadius:2, background:"linear-gradient(90deg,#818cf8,#60a5fa)" }}/>
                  <span style={{ fontSize:11, color:"#6060a0" }}>Revenue</span>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <div style={{ width:24, height:2, borderRadius:2, borderTop:"2px dashed #34d398" }}/>
                  <span style={{ fontSize:11, color:"#6060a0" }}>Profit</span>
                </div>
                <div style={{ background:"#818cf811", border:"1px solid #818cf822", borderRadius:8, padding:"4px 12px" }}>
                  <span style={{ fontSize:13, fontWeight:800, color:"#a5b4fc" }}>${totalRevenue.toFixed(2)}</span>
                </div>
              </div>
            </div>
            <div style={{ padding:"16px 18px 8px" }}>
              <InteractiveChart data={dailyWithProfit} height={260}/>
            </div>
          </div>

          {/* Tab nav */}
          <div style={{ display:"flex", gap:2, marginBottom:20, background:"#13131a", border:"1px solid #1e1e2e", borderRadius:12, padding:4, width:"fit-content" }}>
            {tabs.map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id)}
                style={{ padding:"7px 18px", borderRadius:9, border:"none", cursor:"pointer", fontSize:12, fontWeight:600, transition:"all 0.15s",
                  background:activeTab===t.id?"#6c4fd8":"transparent",
                  color:activeTab===t.id?"#fff":"#6060a0" }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Overview tab */}
          {activeTab === "overview" && (
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16 }}>
              {/* Services mini */}
              <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:14, overflow:"hidden" }}>
                <div style={{ padding:"14px 18px", borderBottom:"1px solid #1a1a28", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <div style={{ width:28, height:28, borderRadius:8, background:"#60a5fa18", border:"1px solid #60a5fa22", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>🛎</div>
                    <span style={{ fontWeight:700, fontSize:13 }}>Top Services</span>
                  </div>
                  <span style={{ fontSize:11, color:"#4a4a70" }}>{services.length} total</span>
                </div>
                {!services.length ? (
                  <div style={{ padding:"32px", textAlign:"center", color:"#3a3a6a", fontSize:12 }}>No service data yet.</div>
                ) : services.slice(0,5).map((s,i) => {
                  const pct = totalRevenue > 0 ? (parseFloat(s.revenue)/totalRevenue*100) : 0;
                  return (
                    <div key={i} className="ana-row" style={{ padding:"11px 18px", borderBottom:"1px solid #0f0f18", transition:"background 0.15s" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6 }}>
                        <span style={{ fontSize:12, fontWeight:600, flex:1, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{s.service_name}</span>
                        <span style={{ fontSize:12, color:"#34d398", fontWeight:700 }}>${parseFloat(s.revenue).toFixed(2)}</span>
                        <span style={{ fontSize:11, color:"#60a5fa", background:"#60a5fa15", borderRadius:5, padding:"1px 7px" }}>#{s.tickets}</span>
                      </div>
                      <div style={{ height:3, background:"#1e1e2e", borderRadius:3, overflow:"hidden" }}>
                        <div style={{ width:`${pct}%`, height:"100%", background:"linear-gradient(90deg,#818cf8,#60a5fa)", borderRadius:3, transition:"width 0.5s ease" }}/>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Contractors mini + top customers */}
              <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
                <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:14, overflow:"hidden", flex:1 }}>
                  <div style={{ padding:"14px 18px", borderBottom:"1px solid #1a1a28", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ width:28, height:28, borderRadius:8, background:"#a78bfa18", border:"1px solid #a78bfa22", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>👤</div>
                      <span style={{ fontWeight:700, fontSize:13 }}>Contractors</span>
                    </div>
                    <span style={{ fontSize:11, color:"#4a4a70" }}>{workers.length} total</span>
                  </div>
                  {!workers.length ? (
                    <div style={{ padding:"24px", textAlign:"center", color:"#3a3a6a", fontSize:12 }}>No contractor data yet.</div>
                  ) : workers.slice(0,4).map((w,i) => {
                    const profit = parseFloat(w.revenue||0)*(parseFloat(w.cut_percentage||0)/100);
                    const pct = totalRevenue > 0 ? (parseFloat(w.revenue)/totalRevenue*100) : 0;
                    return (
                      <div key={i} className="ana-row" style={{ padding:"11px 18px", borderBottom:"1px solid #0f0f18", transition:"background 0.15s" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:5 }}>
                          <div style={{ width:26, height:26, borderRadius:"50%", background:`linear-gradient(135deg,#6c4fd8,#4a90e2)`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, flexShrink:0 }}>
                            {w.username[0].toUpperCase()}
                          </div>
                          <span style={{ fontSize:12, fontWeight:600, flex:1 }}>{w.username}</span>
                          <span style={{ fontSize:11, color:"#e05050", background:"#e0505015", borderRadius:5, padding:"1px 7px" }}>{w.cut_percentage}%</span>
                          <span style={{ fontSize:12, color:"#34d398", fontWeight:700 }}>${profit.toFixed(2)}</span>
                        </div>
                        <div style={{ height:3, background:"#1e1e2e", borderRadius:3, overflow:"hidden" }}>
                          <div style={{ width:`${pct}%`, height:"100%", background:"linear-gradient(90deg,#34d398,#059669)", borderRadius:3 }}/>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Top customers mini */}
                <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:14, overflow:"hidden" }}>
                  <div style={{ padding:"14px 18px", borderBottom:"1px solid #1a1a28" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ width:28, height:28, borderRadius:8, background:"#f59e0b18", border:"1px solid #f59e0b22", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>🏆</div>
                      <span style={{ fontWeight:700, fontSize:13 }}>Top Customers</span>
                    </div>
                  </div>
                  {!topCustomers.length ? (
                    <div style={{ padding:"24px", textAlign:"center", color:"#3a3a6a", fontSize:12 }}>No customer data yet.</div>
                  ) : topCustomers.slice(0,3).map((c,i) => (
                    <div key={i} className="ana-row" style={{ padding:"10px 18px", borderBottom:"1px solid #0f0f18", display:"flex", alignItems:"center", gap:10, transition:"background 0.15s" }}>
                      <div style={{ width:22, height:22, borderRadius:6, background:["#f59e0b22","#9ca3af22","#cd7c0022"][i]||"#2a2a3e", display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:900, color:["#f59e0b","#9ca3af","#cd7c00"][i]||"#6060a0" }}>{i+1}</div>
                      <span style={{ fontSize:12, color:"#a5b4fc", flex:1, fontWeight:500 }}>{c.username ? `@${c.username}` : c.display_name || "Unknown"}</span>
                      <span style={{ fontSize:11, color:"#6060a0" }}>#{c.tickets||0} tickets</span>
                      <span style={{ fontSize:12, color:"#34d398", fontWeight:700 }}>${parseFloat(c.revenue||0).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Services tab */}
          {activeTab === "services" && (
            <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:14, overflow:"hidden" }}>
              <div style={{ padding:"14px 20px", borderBottom:"1px solid #1a1a28", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                <div style={{ fontWeight:700, fontSize:14 }}>All Services</div>
                <span style={{ fontSize:11, color:"#4a4a70" }}>{services.length} services</span>
              </div>
              <table style={{ width:"100%", borderCollapse:"collapse" }}>
                <thead>
                  <tr style={{ background:"#0f0f18" }}>
                    {["Service","Tickets","Revenue","Profit (est.)","Share"].map(h => (
                      <th key={h} style={{ padding:"10px 16px", textAlign:h==="Service"?"left":"center", fontSize:10, color:"#4a4a70", fontWeight:700, textTransform:"uppercase", letterSpacing:0.8 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {!services.slice((svcPage-1)*perPage, svcPage*perPage).length ? (
                    <tr><td colSpan={5} style={{ padding:"32px", textAlign:"center", color:"#3a3a6a", fontSize:13 }}>No service data yet.</td></tr>
                  ) : services.slice((svcPage-1)*perPage, svcPage*perPage).map((s,i) => {
                    const pct = totalRevenue > 0 ? (parseFloat(s.revenue)/totalRevenue*100) : 0;
                    return (
                      <tr key={i} className="ana-row" style={{ borderBottom:"1px solid #0f0f18", transition:"background 0.15s" }}>
                        <td style={{ padding:"12px 16px", fontSize:12, fontWeight:600, color:"#d0d0e8" }}>{s.service_name}</td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`#${s.tickets}`} color="#60a5fa"/></td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`$${parseFloat(s.revenue).toFixed(2)}`} color="#34d398"/></td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`$${(parseFloat(s.revenue)*0.1).toFixed(2)}`} color="#f59e0b"/></td>
                        <td style={{ padding:"10px 16px" }}>
                          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                            <div style={{ flex:1, height:4, background:"#1e1e2e", borderRadius:4, overflow:"hidden" }}>
                              <div style={{ width:`${pct}%`, height:"100%", background:"linear-gradient(90deg,#818cf8,#60a5fa)", borderRadius:4 }}/>
                            </div>
                            <span style={{ fontSize:10, color:"#6060a0", minWidth:32, textAlign:"right" }}>{pct.toFixed(0)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ padding:"12px 16px", borderTop:"1px solid #1a1a28", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <span style={{ fontSize:11, color:"#4a4a70" }}>{services.length} total</span>
                <Pg page={svcPage} pages={svcPages} setPage={setSvcPage}/>
              </div>
            </div>
          )}

          {/* Contractors tab */}
          {activeTab === "contractors" && (
            <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:14, overflow:"hidden" }}>
              <div style={{ padding:"14px 20px", borderBottom:"1px solid #1a1a28", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                <div style={{ fontWeight:700, fontSize:14 }}>All Contractors</div>
                <span style={{ fontSize:11, color:"#4a4a70" }}>{workers.length} contractors</span>
              </div>
              <table style={{ width:"100%", borderCollapse:"collapse" }}>
                <thead>
                  <tr style={{ background:"#0f0f18" }}>
                    {["Contractor","Cut","Tickets","Revenue","Profit","Share"].map(h => (
                      <th key={h} style={{ padding:"10px 16px", textAlign:h==="Contractor"?"left":"center", fontSize:10, color:"#4a4a70", fontWeight:700, textTransform:"uppercase", letterSpacing:0.8 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {!workers.slice((ctrPage-1)*perPage, ctrPage*perPage).length ? (
                    <tr><td colSpan={6} style={{ padding:"32px", textAlign:"center", color:"#3a3a6a", fontSize:13 }}>No contractor data yet.</td></tr>
                  ) : workers.slice((ctrPage-1)*perPage, ctrPage*perPage).map((w,i) => {
                    const profit = parseFloat(w.revenue||0)*(parseFloat(w.cut_percentage||0)/100);
                    const pct = totalRevenue > 0 ? (parseFloat(w.revenue)/totalRevenue*100) : 0;
                    return (
                      <tr key={i} className="ana-row" style={{ borderBottom:"1px solid #0f0f18", transition:"background 0.15s" }}>
                        <td style={{ padding:"12px 16px" }}>
                          <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                            <div style={{ width:30, height:30, borderRadius:"50%", background:"linear-gradient(135deg,#6c4fd8,#4a90e2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:800 }}>{w.username[0].toUpperCase()}</div>
                            <span style={{ fontSize:12, fontWeight:600, color:"#d0d0e8" }}>{w.username}</span>
                          </div>
                        </td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`${w.cut_percentage||0}%`} color="#e05050"/></td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`#${w.tickets}`} color="#60a5fa"/></td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`$${parseFloat(w.revenue).toFixed(2)}`} color="#818cf8"/></td>
                        <td style={{ padding:"10px 8px", textAlign:"center" }}><Chip value={`$${profit.toFixed(2)}`} color="#34d398"/></td>
                        <td style={{ padding:"10px 16px" }}>
                          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                            <div style={{ flex:1, height:4, background:"#1e1e2e", borderRadius:4, overflow:"hidden" }}>
                              <div style={{ width:`${pct}%`, height:"100%", background:"linear-gradient(90deg,#34d398,#059669)", borderRadius:4 }}/>
                            </div>
                            <span style={{ fontSize:10, color:"#6060a0", minWidth:32, textAlign:"right" }}>{pct.toFixed(0)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ padding:"12px 16px", borderTop:"1px solid #1a1a28", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <span style={{ fontSize:11, color:"#4a4a70" }}>{workers.length} total</span>
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <Pg page={ctrPage} pages={ctrPages} setPage={setCtrPage}/>
                  <button onClick={() => setPayoutOpen(true)} style={{ ...S.btn("#34d398"), fontSize:12, padding:"6px 14px" }}>💸 Extract Payout</button>
                </div>
              </div>
            </div>
          )}

          {/* Extract Payout modal */}
          {payoutOpen && (
            <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setPayoutOpen(false)}>
              <div style={{ ...S.card, padding:"24px", width:440, maxWidth:"92vw" }} onClick={e=>e.stopPropagation()}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
                  <h3 style={{ fontSize:16, fontWeight:700 }}>Extract Payout</h3>
                  <button style={{ ...S.btnOutline, padding:"4px 10px" }} onClick={() => setPayoutOpen(false)}>✕</button>
                </div>
                <div style={{ display:"flex", gap:10, marginBottom:14 }}>
                  <div style={{ flex:1 }}>
                    <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:6 }}>Start</label>
                    <input type="date" value={payoutStart} onChange={e=>setPayoutStart(e.target.value)} style={S.input}/>
                  </div>
                  <div style={{ flex:1 }}>
                    <label style={{ display:"block", fontSize:12, color:"#8080a0", marginBottom:6 }}>End</label>
                    <input type="date" value={payoutEnd} onChange={e=>setPayoutEnd(e.target.value)} style={S.input}/>
                  </div>
                </div>
                {payoutLoading ? (
                  <div style={{ display:"flex", gap:10, color:"#6060a0", fontSize:13, padding:"16px 0" }}><Spinner size={14}/> Loading...</div>
                ) : payoutError ? (
                  <div style={{ color:"#e05050", fontSize:13, padding:"16px 0" }}>{payoutError}</div>
                ) : !payoutRows?.length ? (
                  <div style={{ color:"#4040a0", fontSize:13, textAlign:"center", padding:"16px 0" }}>No contractor activity in this range.</div>
                ) : (
                  <pre style={{ background:"#0f0f18", border:"1px solid #2a2a3e", borderRadius:8, padding:"12px 14px", fontSize:13, color:"#e2e2f0", fontFamily:"ui-monospace, Menlo, Consolas, monospace", whiteSpace:"pre-wrap", maxHeight:300, overflow:"auto", margin:0 }}>{payoutText}</pre>
                )}
                <div style={{ display:"flex", gap:10, marginTop:16 }}>
                  <button onClick={copyPayout} disabled={!payoutRows?.length || payoutLoading} style={{ ...S.btn("#34d398"), flex:1, justifyContent:"center", opacity:(!payoutRows?.length || payoutLoading)?0.5:1 }}>{payoutCopied ? "✓ Copied" : "Copy to clipboard"}</button>
                  <button onClick={downloadPayout} disabled={!payoutRows?.length || payoutLoading} style={{ ...S.btnOutline, opacity:(!payoutRows?.length || payoutLoading)?0.5:1 }}>Download .txt</button>
                </div>
              </div>
            </div>
          )}

          {/* Top customers tab */}
          {activeTab === "customers" && (
            <div style={{ background:"#13131a", border:"1px solid #1e1e2e", borderRadius:14, overflow:"hidden" }}>
              <div style={{ padding:"14px 20px", borderBottom:"1px solid #1a1a28" }}>
                <div style={{ fontWeight:700, fontSize:14 }}>Top Customers by Revenue</div>
              </div>
              {!topCustomers.length ? (
                <div style={{ padding:"48px", textAlign:"center", color:"#3a3a6a", fontSize:13 }}>No customer data yet.</div>
              ) : topCustomers.slice(0,10).map((c,i) => {
                const maxRev = parseFloat(topCustomers[0]?.revenue||1);
                const pct = maxRev > 0 ? (parseFloat(c.revenue||0)/maxRev*100) : 0;
                const medals = ["🥇","🥈","🥉"];
                return (
                  <div key={i} className="ana-row" style={{ padding:"14px 20px", borderBottom:"1px solid #0f0f18", display:"flex", alignItems:"center", gap:14, transition:"background 0.15s" }}>
                    <div style={{ width:32, textAlign:"center", fontSize:i<3?20:13, fontWeight:700, color:"#6060a0" }}>{medals[i]||`#${i+1}`}</div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:13, fontWeight:600, color:"#c0c0e0", marginBottom:6 }}>{c.username ? `@${c.username}` : c.display_name || "Unknown"}</div>
                      <div style={{ height:4, background:"#1e1e2e", borderRadius:4, overflow:"hidden" }}>
                        <div style={{ width:`${pct}%`, height:"100%", background:"linear-gradient(90deg,#818cf8,#60a5fa)", borderRadius:4, transition:"width 0.5s ease" }}/>
                      </div>
                    </div>
                    <div style={{ textAlign:"right", flexShrink:0 }}>
                      <div style={{ fontSize:14, fontWeight:800, color:"#a5b4fc" }}>${parseFloat(c.revenue||0).toFixed(2)}</div>
                      <div style={{ fontSize:11, color:"#4a4a70", marginTop:2 }}>{c.tickets||0} tickets</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── NOTIFICATIONS PAGE ──────────────────────────────────────────────────────
// Platform-wide update messages (sent via onechat-backend/scripts/send-notification.js)
const NotificationsPage = ({ notifications, loading, onRefresh }) => {
  useEffect(() => { onRefresh(); }, [onRefresh]);
  return (
    <div style={{ padding:"32px", maxWidth:760 }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
        <h1 style={{ fontSize:24, fontWeight:800 }}>Notifications</h1>
        <button onClick={onRefresh} disabled={loading} style={{ ...S.btnOutline, fontSize:12, padding:"5px 12px", display:"flex", alignItems:"center", gap:6 }}>
          {loading ? <Spinner size={12}/> : "↻"} Refresh
        </button>
      </div>
      {loading && notifications.length === 0 ? (
        <div style={{ display:"flex", gap:10, color:"#6060a0", fontSize:13 }}><Spinner size={14}/> Loading...</div>
      ) : notifications.length === 0 ? (
        <div style={{ ...S.card, padding:"48px", textAlign:"center", color:"#4040a0" }}>No notifications yet.</div>
      ) : notifications.map(n => (
        <div key={n.id} style={{ ...S.card, padding:"16px 20px", marginBottom:10 }}>
          <div style={{ fontSize:14, color:"#d0d0e8", whiteSpace:"pre-wrap", wordBreak:"break-word", lineHeight:1.5 }}>{n.message}</div>
          <div style={{ fontSize:11, color:"#5050a0", marginTop:10 }}>{fmtNotifDate(n.created_at)}</div>
        </div>
      ))}
    </div>
  );
};

// ─── SETTINGS PAGE ────────────────────────────────────────────────────────────
const SettingsPage = ({ user, onUpdate }) => {
  const [editField, setEditField] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [editValue2, setEditValue2] = useState(""); // for password confirm
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  const openEdit = (field, current = "") => {
    setEditField(field);
    setEditValue(current);
    setEditValue2("");
    setSaveError("");
    setSaveSuccess("");
  };

  const handleSave = async () => {
    setSaving(true); setSaveError(""); setSaveSuccess("");
    try {
      let body = {};
      if (editField === "Username") {
        if (!editValue.trim()) { setSaveError("Username cannot be empty."); setSaving(false); return; }
        body = { username: editValue.trim() };
      } else if (editField === "Email") {
        if (!editValue.trim()) { setSaveError("Email cannot be empty."); setSaving(false); return; }
        body = { email: editValue.trim() };
      } else if (editField === "Password") {
        if (!editValue) { setSaveError("Current password is required."); setSaving(false); return; }
        if (!editValue2 || editValue2.length < 6) { setSaveError("New password must be at least 6 characters."); setSaving(false); return; }
        body = { current_password: editValue, new_password: editValue2 };
      }
      const data = await api("/auth/profile", { method: "PUT", body });
      if (data.user) onUpdate(data.user);
      setSaveSuccess("Saved successfully!");
      setTimeout(() => { setEditField(null); setSaveSuccess(""); }, 1200);
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const Row = ({ label, value, desc, onManage, manageColor, editCurrent }) => (
    <div style={{ display:"flex", alignItems:"center", padding:"16px 20px", background:"#1a1a28", borderRadius:10, marginBottom:8, border:"1px solid #2a2a3e" }}>
      {desc && <div style={{ width:36, height:36, borderRadius:"50%", background:"linear-gradient(135deg,#6c4fd8,#4a90e2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, marginRight:14, flexShrink:0 }}>⚡</div>}
      <div style={{ flex:1 }}>
        <div style={{ fontSize:13, fontWeight:700 }}>{label}</div>
        {value && <div style={{ fontSize:12, color:"#6060a0", marginTop:2 }}>{value}</div>}
        {desc && <div style={{ fontSize:12, color:"#6060a0", marginTop:2 }}>{desc}</div>}
      </div>
      {onManage
        ? <button style={{ ...S.btn(manageColor||"#f59e0b"), fontSize:12, padding:"6px 16px" }}>Manage</button>
        : <button style={{ ...S.btnOutline, fontSize:12, padding:"6px 16px" }} onClick={() => openEdit(label, editCurrent||"")}>Edit</button>}
    </div>
  );

  const isPassword = editField === "Password";

  return (
    <div>
      <div style={{ display:"flex", gap:6, marginBottom:4, color:"#6060a0", fontSize:13 }}>
        <span style={{ color:"#a78bfa" }}>BoostChat</span> / <span style={{ color:"#a78bfa" }}>Profile</span> / <span>Settings</span>
      </div>
      <h1 style={{ margin:"0 0 4px", fontSize:24, fontWeight:800 }}>Settings</h1>
      <p style={{ margin:"0 0 24px", color:"#6060a0", fontSize:13 }}>Modify account information, and change critical settings for your account.</p>
      <div style={{ ...S.card, marginBottom:28, overflow:"hidden", position:"relative", height:190 }}>
        <div style={{ position:"absolute", inset:0, background:"linear-gradient(135deg,#1a1035,#2d1b60,#0d1525)" }}/>
        <img src="/logo.png" alt="BoostChat" style={{ width:76, height:76, borderRadius:20, border:"3px solid #ffffff18" }}/>
        <div style={{ position:"relative", zIndex:1, padding:"28px", display:"flex", alignItems:"center", gap:20 }}>
          <div style={{ width:76, height:76, borderRadius:20, background:"linear-gradient(135deg,#6c4fd8,#4a90e2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:36, fontWeight:900, border:"3px solid #ffffff18" }}>
            {user?.username?.[0]?.toUpperCase()||"U"}
          </div>
          <div>
            <div style={{ fontSize:22, fontWeight:800 }}>{user?.username}</div>
            <div style={{ fontSize:13, color:"#8080b0", marginTop:4, textTransform:"capitalize" }}>{user?.role} Account</div>
          </div>
        </div>
      </div>
      <div style={{ marginBottom:28 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6 }}>
          <span style={{ color:"#a78bfa" }}>⚙</span>
          <h2 style={{ fontSize:18, fontWeight:800 }}>General</h2>
        </div>
        <p style={{ color:"#6060a0", fontSize:13, marginBottom:16 }}>View and update your general account information.</p>
        <Row label="Username" value={user?.username} editCurrent={user?.username}/>
        <Row label="Email" value={user?.email||"Not set"} editCurrent={user?.email||""}/>
        <Row label="Avatar" desc="Upload a custom avatar."/>
        <Row label="Banner" desc="Upload a custom banner for the sidebar."/>
      </div>
      <div style={{ marginBottom:28 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6 }}>
          <span style={{ color:"#f59e0b" }}>🔒</span>
          <h2 style={{ fontSize:18, fontWeight:800 }}>Password and security</h2>
        </div>
        <p style={{ color:"#6060a0", fontSize:13, marginBottom:16 }}>Change your password and update your security methods.</p>
        <Row label="Password" value="••••••••••••••••••••"/>
        <Row label="Two-factor authentication" desc="Adds an extra layer of security to your account." onManage={() => {}} manageColor="#f59e0b"/>
      </div>

      {editField && (
        <div style={{ position:"fixed", inset:0, background:"#00000088", display:"flex", alignItems:"center", justifyContent:"center", zIndex:200 }} onClick={() => setEditField(null)}>
          <div style={{ ...S.card, padding:"28px", width:440 }} onClick={e=>e.stopPropagation()}>
            <h3 style={{ margin:"0 0 4px", fontSize:16, fontWeight:700 }}>Edit {editField}</h3>
            <p style={{ margin:"0 0 18px", color:"#6060a0", fontSize:13 }}>
              {isPassword ? "Enter your current password, then your new password." : `Update your ${editField.toLowerCase()}.`}
            </p>

            {isPassword ? (
              <>
                <label style={{ display:"block", fontSize:11, color:"#6060a0", fontWeight:700, marginBottom:5, textTransform:"uppercase", letterSpacing:0.8 }}>Current password</label>
                <input type="password" style={{ ...S.input, marginBottom:12 }} placeholder="Your current password..."
                  value={editValue} onChange={e => setEditValue(e.target.value)}/>
                <label style={{ display:"block", fontSize:11, color:"#6060a0", fontWeight:700, marginBottom:5, textTransform:"uppercase", letterSpacing:0.8 }}>New password</label>
                <input type="password" style={{ ...S.input, marginBottom:16 }} placeholder="New password (min 6 chars)..."
                  value={editValue2} onChange={e => setEditValue2(e.target.value)}/>
              </>
            ) : (
              <>
                <label style={{ display:"block", fontSize:11, color:"#6060a0", fontWeight:700, marginBottom:5, textTransform:"uppercase", letterSpacing:0.8 }}>New {editField.toLowerCase()}</label>
                <input style={{ ...S.input, marginBottom:16 }} placeholder={`Enter new ${editField.toLowerCase()}...`}
                  value={editValue} onChange={e => setEditValue(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleSave()}/>
              </>
            )}

            {saveError && <div style={{ background:"#e0505018", border:"1px solid #e0505044", borderRadius:8, padding:"8px 12px", color:"#f87171", fontSize:12, marginBottom:12 }}>⚠ {saveError}</div>}
            {saveSuccess && <div style={{ background:"#34d39818", border:"1px solid #34d39844", borderRadius:8, padding:"8px 12px", color:"#34d398", fontSize:12, marginBottom:12 }}>✓ {saveSuccess}</div>}

            <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
              <button style={S.btnOutline} onClick={() => setEditField(null)}>Cancel</button>
              <button style={{ ...S.btn(), opacity: saving ? 0.7 : 1 }} onClick={handleSave} disabled={saving}>
                {saving ? <><Spinner size={13}/> Saving...</> : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
// ─── JOIN PAGE (Invite Acceptance) ────────────────────────────────────────────
const JoinPage = ({ token }) => {
  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ username:"", email:"", password:"" });
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const validateInvite = async () => {
      try {
        const data = await api(`/invites/${token}`);
        setInvite(data);
      } catch (err) { setError(err.message); }
      finally { setLoading(false); }
    };
    validateInvite();
  }, [token]);

  const handleAccept = async (e) => {
    e.preventDefault();
    if (!form.username || !form.password) { setError("Username and password required"); return; }
    if (form.password.length < 6) { setError("Password must be at least 6 characters"); return; }
    setSubmitting(true); setError("");
    try {
      const data = await api(`/invites/${token}/accept`, { method:"POST", body:form });
      localStorage.setItem("oc_token", data.token);
      setSuccess(true);
      setTimeout(() => { window.location.href = "/"; }, 1500);
    } catch (err) { setError(err.message); setSubmitting(false); }
  };

  if (loading) return (
    <div style={{ ...S.root, alignItems:"center", justifyContent:"center" }}>
      <style>{`@keyframes spin { to { transform:rotate(360deg); } } * { box-sizing:border-box; margin:0; padding:0; }`}</style>
      <Spinner size={32}/>
    </div>
  );

  if (error && !invite) return (
    <div style={{ ...S.root, alignItems:"center", justifyContent:"center", padding:20 }}>
      <style>{`* { box-sizing:border-box; margin:0; padding:0; }`}</style>
      <div style={{ ...S.card, padding:"40px", maxWidth:440, width:"100%", textAlign:"center" }}>
        <div style={{ fontSize:48, marginBottom:16 }}>⚠</div>
        <h2 style={{ fontSize:20, fontWeight:800, marginBottom:8, color:"#f87171" }}>Invalid Invite</h2>
        <p style={{ color:"#6060a0", fontSize:14, marginBottom:20 }}>{error}</p>
        <a href="/" style={{ ...S.btn(), display:"inline-flex", textDecoration:"none" }}>← Back to Login</a>
      </div>
    </div>
  );

  if (success) return (
    <div style={{ ...S.root, alignItems:"center", justifyContent:"center", padding:20 }}>
      <style>{`* { box-sizing:border-box; margin:0; padding:0; }`}</style>
      <div style={{ ...S.card, padding:"40px", maxWidth:440, width:"100%", textAlign:"center" }}>
        <div style={{ fontSize:64, marginBottom:16 }}>🎉</div>
        <h2 style={{ fontSize:22, fontWeight:800, marginBottom:8, color:"#34d398" }}>Welcome aboard!</h2>
        <p style={{ color:"#6060a0", fontSize:14 }}>Your account has been created. Redirecting...</p>
      </div>
    </div>
  );

  return (
    <div style={{ display:"flex", height:"100vh", background:"#080810", fontFamily:"'DM Sans','Segoe UI',sans-serif", alignItems:"center", justifyContent:"center", padding:20 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600;700;800&display=swap');
        * { box-sizing:border-box; margin:0; padding:0; }
        @keyframes spin { to { transform:rotate(360deg); } }
        input::placeholder { color:#3a3a6a; }
      `}</style>
      <div style={{ ...S.card, padding:"40px", maxWidth:480, width:"100%" }}>
        <div style={{ textAlign:"center", marginBottom:28 }}>
          <img src="/logo.png" alt="BoostChat" style={{ width:60, height:60, borderRadius:14, margin:"0 auto 16px", display:"block" }}/>
          <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:24, fontWeight:800, marginBottom:8, color:"#e8e8f5" }}>You've been invited!</h1>
          <p style={{ color:"#8080a0", fontSize:14, lineHeight:1.6 }}>
            <span style={{ color:"#a78bfa", fontWeight:700 }}>{invite.inviter_username}</span> invited you to BoostChat
          </p>
        </div>
        <div style={{ background:"#1a1a28", border:"1px solid #2a2a3e", borderRadius:10, padding:"14px 16px", marginBottom:24 }}>
          <div style={{ fontSize:11, color:"#6060a0", fontWeight:700, marginBottom:6 }}>YOU'LL GET YOUR OWN COPY OF</div>
          <div style={{ fontSize:18, fontWeight:800, color:"#a78bfa" }}>📋 {invite.node_name}</div>
          <div style={{ fontSize:11, color:"#5060a0", marginTop:6, lineHeight:1.5 }}>
            ✅ All services, questions, and commands pre-configured<br/>
            ✅ You'll be the owner — add your own bots & start receiving tickets
          </div>
        </div>
        <form onSubmit={handleAccept}>
          <div style={{ marginBottom:14 }}>
            <label style={{ display:"block", fontSize:11, fontWeight:700, color:"#6060a0", marginBottom:6, letterSpacing:0.8 }}>USERNAME</label>
            <input style={S.input} value={form.username} onChange={e=>setForm({...form,username:e.target.value})} placeholder="Choose a username..." autoFocus/>
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={{ display:"block", fontSize:11, fontWeight:700, color:"#6060a0", marginBottom:6, letterSpacing:0.8 }}>EMAIL (optional)</label>
            <input style={S.input} type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="your@email.com"/>
          </div>
          <div style={{ marginBottom:20 }}>
            <label style={{ display:"block", fontSize:11, fontWeight:700, color:"#6060a0", marginBottom:6, letterSpacing:0.8 }}>PASSWORD</label>
            <input style={S.input} type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder="At least 6 characters..."/>
          </div>
          {error && <div style={{ background:"#e0505018", border:"1px solid #e0505044", borderRadius:8, padding:"10px 14px", color:"#f87171", fontSize:12, marginBottom:16 }}>⚠ {error}</div>}
          <button type="submit" disabled={submitting} style={{ ...S.btn("#7c5af0"), width:"100%", justifyContent:"center", padding:"12px", fontSize:14, opacity:submitting?0.6:1 }}>
            {submitting ? <><Spinner size={16}/> Creating account...</> : "Accept Invite & Create Account →"}
          </button>
        </form>
      </div>
    </div>
  );
};
// ─── LOGS: shared helpers ────────────────────────────────────────────────────
// `now` is passed in (state set when data arrives) so render stays pure.
const timeAgo = (iso, now) => {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString();
};
const dayLabel = (iso, now) => {
  const day = (t) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const diff = Math.round((day(now) - day(iso)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return new Date(iso).toLocaleDateString(undefined, { weekday:"long", month:"short", day:"numeric" });
};
const fullTime = (iso) => new Date(iso).toLocaleString();
const Chip = ({ active, onClick, children }) => (
  <button onClick={onClick} style={{ padding:"5px 12px", borderRadius:999, fontSize:12, fontWeight:600, cursor:"pointer",
    border:`1px solid ${active ? "#6c4fd8" : "#2a2a3e"}`, background:active ? "#6c4fd833" : "transparent", color:active ? "#c4b5fd" : "#8080a0" }}>{children}</button>
);
const Toggle = ({ on, onChange, disabled, label }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={() => !disabled && onChange(!on)} disabled={disabled}
    style={{ width:38, height:22, borderRadius:999, border:"none", padding:2, cursor:disabled ? "default" : "pointer", flexShrink:0,
      background:on ? "#6c4fd8" : "#2a2a3e", opacity:disabled ? 0.6 : 1, transition:"background .15s" }}>
    <span style={{ display:"block", width:18, height:18, borderRadius:"50%", background:"#fff", transform:`translateX(${on ? 16 : 0}px)`, transition:"transform .15s" }}/>
  </button>
);

// ─── NODE ACTIVITY LOG (client view: the node owner's own node) ──────────────
const CLIENT_EVENT_ICONS = {
  "ticket.created":"🎫", "ticket.claimed":"🙋", "ticket.closed":"🔒", "ticket.cancelled":"✖", "ticket.reopened":"🔓",
  "ticket.deleted":"🗑", "ticket.locked":"🔐", "ticket.unlocked":"🔓", "ticket.status_changed":"✏️",
  "payment.recorded":"💰", "customer.banned":"🔨", "customer.unbanned":"✅",
  "team.worker_added":"➕", "team.worker_removed":"➖", "team.cut_changed":"✂️",
};
const CLIENT_FILTERS = [["all","All activity"],["ticket","Tickets"],["payment","Payments"],["team","Team"],["moderation","Moderation"]];

const NodeLogsPage = ({ selectedNode, nodes }) => {
  const node = selectedNode || nodes[0];
  const nodeId = node?.id;
  const [category, setCategory] = useState("all");
  const [view, setView] = useState({ key:null, data:null, logs:[], page:1, error:null });
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageRef = useRef(1);
  const key = `${nodeId}|${category}`;

  useEffect(() => {
    if (!nodeId) return;
    let alive = true;
    api(`/logs/node/${nodeId}?category=${category}&page=1&limit=50`)
      .then(d => { if (!alive) return; pageRef.current = 1; setView({ key, data:d, logs:d.logs, page:1, error:null }); setNow(Date.now()); })
      .catch(err => { if (alive) setView({ key, data:null, logs:[], page:1, error:err.message }); });
    return () => { alive = false; };
  }, [nodeId, category, key, tick]);

  // Refresh every 30s while the user is on the first page
  useEffect(() => {
    const t = setInterval(() => { if (pageRef.current === 1 && document.visibilityState === "visible") setTick(x => x + 1); }, 30000);
    return () => clearInterval(t);
  }, []);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const d = await api(`/logs/node/${nodeId}?category=${category}&page=${view.page + 1}&limit=50`);
      pageRef.current = view.page + 1;
      setView(v => ({ ...v, logs:[...v.logs, ...d.logs], page:v.page + 1, data:{ ...v.data, has_more:d.has_more } }));
    } catch (err) { console.error(err); }
    finally { setLoadingMore(false); }
  };

  const setEnabled = async (enabled) => {
    setSaving(true);
    try { await api(`/logs/node/${nodeId}/settings`, { method:"PUT", body:{ enabled } }); setTick(x => x + 1); }
    catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  const wrap = (children) => <div style={{ flex:1, overflowY:"auto", padding:"28px 32px" }}>{children}</div>;
  if (!node) return wrap(<div style={{ ...S.card, padding:48, textAlign:"center", color:"#6060a0" }}>No nodes yet.</div>);

  const loading = view.key !== key;
  const data = view.key === key ? view.data : null;
  const notOwner = view.key === key && view.error === "Node not found";

  // Group into days for the timeline
  const groups = [];
  for (const e of view.key === key ? view.logs : []) {
    const label = dayLabel(e.created_at, now);
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, items:[] });
    groups[groups.length - 1].items.push(e);
  }

  return wrap(<>
    <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:16, flexWrap:"wrap", marginBottom:20 }}>
      <div>
        <h1 style={{ margin:"0 0 4px", fontSize:22, fontWeight:800 }}>Activity Log</h1>
        <p style={{ margin:0, color:"#6060a0", fontSize:13 }}>Tickets, payments and team actions on <span style={{ color:"#a78bfa", fontWeight:700 }}>{node.name}</span>.</p>
      </div>
      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
        {data?.can_configure && (
          <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, color:"#a0a0c0" }}>
            Show activity log
            <Toggle on={!!data.enabled} onChange={setEnabled} disabled={saving} label="Show activity log"/>
          </label>
        )}
        {data && <span style={{ fontSize:11, color:"#5050a0" }}>Updated {timeAgo(now, now)}</span>}
        <button onClick={() => setTick(x => x + 1)} style={{ ...S.btnOutline, fontSize:12 }}>↻ Refresh</button>
      </div>
    </div>

    {notOwner ? (
      <div style={{ ...S.card, padding:40, textAlign:"center", color:"#8080a0" }}>
        <div style={{ fontSize:28, marginBottom:10 }}>🔒</div>
        <div style={{ fontWeight:700, color:"#c0c0e0", marginBottom:4 }}>Only the node owner can view this activity log.</div>
      </div>
    ) : view.key === key && view.error ? (
      <div style={{ ...S.card, padding:24, color:"#f87171" }}>Couldn't load the activity log: {view.error}</div>
    ) : loading ? (
      <div style={{ display:"flex", gap:10, alignItems:"center", padding:32, color:"#6060a0" }}><Spinner/> Loading activity…</div>
    ) : !data.enabled && data.can_configure ? (
      <div style={{ ...S.card, padding:40, textAlign:"center" }}>
        <div style={{ fontSize:28, marginBottom:10, opacity:0.7 }}>🙈</div>
        <div style={{ fontWeight:700, fontSize:15, marginBottom:6 }}>The activity log is hidden for this node</div>
        <p style={{ margin:"0 auto 16px", maxWidth:420, color:"#7070a0", fontSize:13, lineHeight:1.6 }}>
          Activity is still being recorded in the background — turn the log back on any time to see everything, including what happened while it was hidden.
        </p>
        <button onClick={() => setEnabled(true)} disabled={saving} style={{ ...S.btn(), margin:"0 auto" }}>Show activity log</button>
      </div>
    ) : (
      <>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:16 }}>
          {CLIENT_FILTERS.map(([id, label]) => <Chip key={id} active={category === id} onClick={() => setCategory(id)}>{label}</Chip>)}
        </div>
        {!data.enabled && <div style={{ ...S.card, padding:"10px 14px", marginBottom:12, fontSize:12, color:"#f59e0b" }}>The owner has hidden this log — you're seeing it as an operator.</div>}
        {groups.length === 0 ? (
          <div style={{ ...S.card, padding:40, textAlign:"center", color:"#6060a0" }}>No activity yet{category !== "all" ? " in this category" : ""}.</div>
        ) : groups.map(g => (
          <div key={g.label} style={{ marginBottom:18 }}>
            <div style={{ fontSize:11, fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", color:"#5a5a80", margin:"0 0 8px 4px" }}>{g.label}</div>
            <div style={S.card}>
              {g.items.map((e, i) => {
                const showActor = e.actor_name && !e.message.includes(e.actor_name);
                return (
                  <div key={e.id} style={{ display:"flex", gap:12, padding:"12px 16px", borderTop:i ? "1px solid #1e1e2e" : "none", alignItems:"flex-start" }}>
                    <div aria-hidden="true" style={{ width:30, height:30, borderRadius:8, background:"#1e1e2e", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, flexShrink:0 }}>
                      {CLIENT_EVENT_ICONS[e.event] || "•"}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:13, color:"#e2e2f0", lineHeight:1.45 }}>{e.message}</div>
                      <div style={{ fontSize:11, color:"#6a6a90", marginTop:3, display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
                        {showActor && <span>by {e.actor_name}</span>}
                        {e.details?.via && <span>via {e.details.via}</span>}
                        {e.details?.approximate && <span title="Recorded before activity logging existed — the exact payment time isn't known" style={S.badge("#f59e0b")}>approx. time</span>}
                      </div>
                    </div>
                    <span title={fullTime(e.created_at)} style={{ fontSize:11, color:"#6a6a90", whiteSpace:"nowrap", flexShrink:0 }}>{timeAgo(e.created_at, now)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {data.has_more && (
          <button onClick={loadMore} disabled={loadingMore} style={{ ...S.btnOutline, display:"block", margin:"4px auto 0" }}>{loadingMore ? "Loading…" : "Load older activity"}</button>
        )}
        <p style={{ textAlign:"center", fontSize:11, color:"#4a4a70", marginTop:16 }}>Activity is kept for {data.retention_days} days.</p>
      </>
    )}
  </>);
};

// ─── SYSTEM LOGS (operator view: superadmins only) ───────────────────────────
const LEVEL_STYLE = {
  error: { color:"#f87171", icon:"⛔", label:"Error" },
  warn:  { color:"#f59e0b", icon:"⚠", label:"Warning" },
  info:  { color:"#60a5fa", icon:"ℹ", label:"Info" },
};
const OP_CATEGORIES = [["all","All"],["forward","Forwarding"],["permission","Permissions"],["channel_cap","Channel cap"],["bot","Bots"],["channel","Channels"],["ping","Pings"],["alert","Alerts"],["job","Checks"],["other","Other"]];
const OP_LEVELS = [["problems","Errors + warnings"],["error","Errors"],["warn","Warnings"],["info","Info"],["all","Everything"]];
// Status (never a series color) + icon + label, per the reserved-status rule
const channelStatus = (c) => c.count >= 195 ? { ...LEVEL_STYLE.error, label:"Critical" } : c.count >= 180 ? { ...LEVEL_STYLE.warn, label:"Near limit" } : { color:"#34d398", icon:"✓", label:"OK" };

const SystemLogsPage = () => {
  const [level, setLevel] = useState("problems");
  const [category, setCategory] = useState("all");
  const [nodeFilter, setNodeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [view, setView] = useState({ key:null, data:null, logs:[], page:1, error:null });
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageRef = useRef(1);
  const qs = `level=${level}&category=${category}${nodeFilter ? `&node_id=${nodeFilter}` : ""}${query ? `&q=${encodeURIComponent(query)}` : ""}`;

  useEffect(() => {
    let alive = true;
    api(`/logs/operator?${qs}&page=1&limit=50`)
      .then(d => { if (!alive) return; pageRef.current = 1; setView({ key:qs, data:d, logs:d.logs, page:1, error:null }); setNow(Date.now()); })
      .catch(err => { if (alive) setView({ key:qs, data:null, logs:[], page:1, error:err.message }); });
    return () => { alive = false; };
  }, [qs, tick]);

  useEffect(() => {
    const t = setInterval(() => { if (pageRef.current === 1 && document.visibilityState === "visible") setTick(x => x + 1); }, 30000);
    return () => clearInterval(t);
  }, []);
  // Debounce the search box
  useEffect(() => { const t = setTimeout(() => setQuery(search.trim()), 350); return () => clearTimeout(t); }, [search]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const d = await api(`/logs/operator?${qs}&page=${view.page + 1}&limit=50`);
      pageRef.current = view.page + 1;
      setView(v => ({ ...v, logs:[...v.logs, ...d.logs], page:v.page + 1, data:{ ...v.data, has_more:d.has_more } }));
    } catch (err) { console.error(err); }
    finally { setLoadingMore(false); }
  };

  const data = view.data;
  const loading = view.key !== qs;
  const summary = data?.summary;
  const topCategory = summary?.by_category?.[0];
  const catLabel = Object.fromEntries(OP_CATEGORIES);
  // Node options: whatever nodes appear in channel checks or the current results
  const nodeOptions = new Map();
  (data?.channel_counts || []).forEach(c => c.node_id && nodeOptions.set(c.node_id, c.node_name));
  (view.logs || []).forEach(l => l.node_id && nodeOptions.set(l.node_id, l.node_name));

  return (
    <div style={{ flex:1, overflowY:"auto", padding:"28px 32px" }}>
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:16, flexWrap:"wrap", marginBottom:20 }}>
        <div>
          <h1 style={{ margin:"0 0 4px", fontSize:22, fontWeight:800 }}>System Logs</h1>
          <p style={{ margin:0, color:"#6060a0", fontSize:13 }}>Failures across every node: forwarding, permissions, channel limits, bot connections. Repeats are grouped.</p>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          {data && <span style={{ fontSize:11, color:"#5050a0" }}>Updated {timeAgo(now, now)}</span>}
          <button onClick={() => setTick(x => x + 1)} style={{ ...S.btnOutline, fontSize:12 }}>↻ Refresh</button>
        </div>
      </div>

      {/* Headline numbers — stat tiles, not a chart */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(170px, 1fr))", gap:12, marginBottom:16 }}>
        {[
          { ...LEVEL_STYLE.error, label:"Errors · 24h", value:summary?.errors_24h },
          { ...LEVEL_STYLE.warn, label:"Warnings · 24h", value:summary?.warnings_24h },
          { label:"Nodes affected · 24h", value:summary?.nodes_affected_24h, icon:"⬡", color:"#a78bfa" },
          { label:"Top issue · 24h", value:topCategory ? (catLabel[topCategory.category] || topCategory.category) : "None", sub:topCategory ? `${topCategory.count} occurrence${topCategory.count === 1 ? "" : "s"}` : "All quiet", icon:"◎", color:"#a78bfa" },
        ].map(t => (
          <div key={t.label} style={{ ...S.card, padding:"14px 16px" }}>
            <div style={{ fontSize:10, textTransform:"uppercase", letterSpacing:1.4, color:"#6a6a90", fontWeight:700, display:"flex", alignItems:"center", gap:6 }}>
              <span aria-hidden="true" style={{ color:t.color }}>{t.icon}</span>{t.label}
            </div>
            <div style={{ fontSize:typeof t.value === "number" ? 28 : 18, fontWeight:800, color:"#e2e2f0", marginTop:6 }}>{t.value ?? "—"}</div>
            {t.sub && <div style={{ fontSize:11, color:"#6a6a90", marginTop:2 }}>{t.sub}</div>}
          </div>
        ))}
      </div>

      {/* Revolt channel usage per node (limit 200) */}
      <div style={{ ...S.card, padding:"14px 16px", marginBottom:20 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:10 }}>
          <div style={{ fontWeight:700, fontSize:13 }}>Revolt channel usage</div>
          <div style={{ fontSize:11, color:"#6a6a90" }}>Limit 200 per server · warn at 180 · checked hourly</div>
        </div>
        {!data?.channel_counts?.length ? (
          <div style={{ fontSize:12, color:"#6a6a90" }}>No reading yet — the first hourly check runs about 2 minutes after the backend starts.</div>
        ) : data.channel_counts.map(c => {
          const st = channelStatus(c);
          const pct = Math.min(100, (c.count / c.limit) * 100);
          return (
            <div key={c.guild_id} title={`${c.node_name}: ${c.count}/${c.limit} channels · checked ${fullTime(c.checked_at)}`}
              style={{ display:"grid", gridTemplateColumns:"minmax(110px,180px) 1fr auto", gap:12, alignItems:"center", padding:"6px 0" }}>
              <span style={{ fontSize:12, color:"#c0c0e0", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{c.node_name}</span>
              <div role="meter" aria-valuemin={0} aria-valuemax={c.limit} aria-valuenow={c.count} aria-label={`${c.node_name} channel usage`}
                style={{ height:8, borderRadius:4, background:"#22223a", overflow:"hidden" }}>
                <div style={{ width:`${pct}%`, height:"100%", background:st.color, borderRadius:4 }}/>
              </div>
              <span style={{ fontSize:12, color:"#c0c0e0", whiteSpace:"nowrap", minWidth:150, textAlign:"right" }}>
                {c.count}/{c.limit} <span style={{ color:"#8080a0" }}>· <span aria-hidden="true" style={{ color:st.color }}>{st.icon}</span> {st.label}</span>
              </span>
            </div>
          );
        })}
      </div>

      {/* Filters — one row above the list */}
      <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center", marginBottom:10 }}>
        <select value={level} onChange={e => setLevel(e.target.value)} style={{ ...S.input, width:"auto" }} aria-label="Severity">
          {OP_LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select value={nodeFilter} onChange={e => setNodeFilter(e.target.value)} style={{ ...S.input, width:"auto" }} aria-label="Node">
          <option value="">All nodes</option>
          {[...nodeOptions].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search messages…" style={{ ...S.input, width:220 }} aria-label="Search"/>
      </div>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:14 }}>
        {OP_CATEGORIES.map(([id, label]) => <Chip key={id} active={category === id} onClick={() => setCategory(id)}>{label}</Chip>)}
      </div>

      {view.key === qs && view.error ? (
        <div style={{ ...S.card, padding:24, color:"#f87171" }}>Couldn't load system logs: {view.error}</div>
      ) : loading ? (
        <div style={{ display:"flex", gap:10, alignItems:"center", padding:32, color:"#6060a0" }}><Spinner/> Loading…</div>
      ) : view.logs.length === 0 ? (
        <div style={{ ...S.card, padding:40, textAlign:"center", color:"#6a6a90" }}>✓ Nothing here — no matching events in the last {data.retention_days} days.</div>
      ) : (
        <div style={S.card}>
          {view.logs.map((e, i) => {
            const lv = LEVEL_STYLE[e.level] || LEVEL_STYLE.info;
            const isOpen = open === e.id;
            const { hint, ...rest } = e.details || {};
            return (
              <div key={e.id} style={{ borderTop:i ? "1px solid #1e1e2e" : "none", borderLeft:`3px solid ${lv.color}` }}>
                <button onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen}
                  style={{ width:"100%", textAlign:"left", background:"transparent", border:"none", color:"inherit", cursor:"pointer", padding:"12px 16px", display:"flex", gap:12, alignItems:"flex-start", fontFamily:"inherit" }}>
                  <span title={lv.label} style={{ ...S.badge(lv.color), flexShrink:0 }}><span aria-hidden="true">{lv.icon}</span> {lv.label}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, color:"#e2e2f0", lineHeight:1.45 }}>{e.message}</div>
                    <div style={{ fontSize:11, color:"#6a6a90", marginTop:4, display:"flex", gap:8, flexWrap:"wrap", alignItems:"center" }}>
                      <span style={S.badge("#8080a0")}>{catLabel[e.category] || e.category}</span>
                      <span>{e.node_name || "Platform"}</span>
                      {e.ticket_number && <span>ticket #{e.ticket_number}</span>}
                      {e.count > 1 && <span style={{ color:"#c0c0e0", fontWeight:700 }}>×{e.count} · first {timeAgo(e.created_at, now)}</span>}
                    </div>
                    {hint && <div style={{ fontSize:12, color:"#c4b5fd", marginTop:6, lineHeight:1.5 }}>💡 {hint}</div>}
                  </div>
                  <span title={fullTime(e.last_seen_at)} style={{ fontSize:11, color:"#6a6a90", whiteSpace:"nowrap", flexShrink:0 }}>{timeAgo(e.last_seen_at, now)} {isOpen ? "▾" : "▸"}</span>
                </button>
                {isOpen && (
                  <div style={{ padding:"0 16px 14px 16px", overflowX:"auto" }}>
                    <pre style={{ margin:0, fontSize:11, color:"#a0a0c0", background:"#0f0f18", border:"1px solid #1e1e2e", borderRadius:8, padding:12, whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
{JSON.stringify({ event:e.event, first_seen:e.created_at, last_seen:e.last_seen_at, count:e.count, ...rest }, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {data?.has_more && !loading && (
        <button onClick={loadMore} disabled={loadingMore} style={{ ...S.btnOutline, display:"block", margin:"12px auto 0" }}>{loadingMore ? "Loading…" : "Load more"}</button>
      )}
      {data && <p style={{ textAlign:"center", fontSize:11, color:"#4a4a70", marginTop:16 }}>Operator events are kept for {data.retention_days} days.</p>}
    </div>
  );
};

// ─── SUPERADMIN PAGE ──────────────────────────────────────────────────────────
function SuperadminPage() {
  const LAUNCH_DATE = new Date("2026-05-27");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState(LAUNCH_DATE);
  const [endDate, setEndDate] = useState(new Date());
  const [editingCut, setEditingCut] = useState(null);
  const [cutValue, setCutValue] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("your_cut_period");
  const [sortDir, setSortDir] = useState("desc");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = startDate.toISOString().split('T')[0];
      const e = endDate.toISOString().split('T')[0];
      const d = await api(`/admin/overview?start=${s}&end=${e}`);
      setData(d);
    } catch (err) { alert("Failed: " + err.message); }
    setLoading(false);
  }, [startDate, endDate]);

  useEffect(() => { load(); }, [load]);

  const saveCut = async (nodeId) => {
    try {
      await api(`/admin/nodes/${nodeId}/cut`, { method:"PATCH", body:{ cut_percent: parseFloat(cutValue) }});
      setEditingCut(null);
      load();
    } catch (err) { alert("Failed: " + err.message); }
  };

  const getHealth = (n) => {
    if (!n.last_ticket_at) return { label:"Inactive", color:"#6060a0", emoji:"💤" };
    const d = (Date.now() - new Date(n.last_ticket_at)) / 86400000;
    if (d < 1) return { label:"Active today", color:"#34d398", emoji:"🟢" };
    if (d < 7) return { label:"Active", color:"#34d398", emoji:"🟢" };
    if (d < 30) return { label:"Idle", color:"#f59e0b", emoji:"🟡" };
    return { label:"Dormant", color:"#e05050", emoji:"🔴" };
  };

  const exportCSV = () => {
    if (!data?.nodes?.length) return;
    const headers = ["Customer","Owner","Status","Tickets","Revenue","Cut %","My Cut","All-Time Rev","Last Activity"];
    const rows = data.nodes.map(n => {
      const h = getHealth(n);
      return [n.name, n.owner_username||"", h.label, n.tickets_period,
        parseFloat(n.revenue_period||0).toFixed(2), n.owner_cut_percent||0,
        parseFloat(n.your_cut_period||0).toFixed(2), parseFloat(n.revenue_total||0).toFixed(2),
        n.last_ticket_at ? new Date(n.last_ticket_at).toLocaleDateString() : "Never"];
    });
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type:"text/csv;charset=utf-8" }));
    a.download = `boostchat-customers-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const daysSinceLaunch = Math.floor((Date.now() - LAUNCH_DATE) / 86400000);

  const filtered = (data?.nodes || []).filter(n => {
    if (search) {
      const q = search.toLowerCase();
      if (!n.name.toLowerCase().includes(q) && !(n.owner_username||"").toLowerCase().includes(q)) return false;
    }
    if (statusFilter !== "all") {
      const h = getHealth(n);
      if (statusFilter === "active" && !h.label.includes("Active")) return false;
      if (statusFilter === "idle" && h.label !== "Idle") return false;
      if (statusFilter === "dormant" && h.label !== "Dormant") return false;
      if (statusFilter === "inactive" && h.label !== "Inactive") return false;
    }
    return true;
  }).sort((a,b) => {
    let av = a[sortBy], bv = b[sortBy];
    if (sortBy === "last_ticket_at") {
      av = av ? new Date(av).getTime() : 0;
      bv = bv ? new Date(bv).getTime() : 0;
    } else if (typeof av === "string" && typeof bv === "string") {
      return sortDir === "asc" ? (av||"").localeCompare(bv||"") : (bv||"").localeCompare(av||"");
    }
    av = parseFloat(av) || 0; bv = parseFloat(bv) || 0;
    return sortDir === "asc" ? av - bv : bv - av;
  });

  const setSort = (col) => {
    if (sortBy === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortBy(col); setSortDir("desc"); }
  };

  const SortH = ({ col, label, align="left" }) => (
    <th onClick={() => setSort(col)} style={{ textAlign:align, padding:12, fontSize:10, color:sortBy===col?"#a78bfa":"#6060a0", fontWeight:700, cursor:"pointer", userSelect:"none", letterSpacing:0.8, textTransform:"uppercase" }}>
      {label} {sortBy===col ? (sortDir==="asc"?"↑":"↓") : ""}
    </th>
  );

  const presets = [
    { label:"Today", start:new Date(new Date().setHours(0,0,0,0)), end:new Date() },
    { label:"Last 7d", start:new Date(Date.now() - 7*86400000), end:new Date() },
    { label:"Last 30d", start:new Date(Date.now() - 30*86400000), end:new Date() },
    { label:"Since launch", start:LAUNCH_DATE, end:new Date() },
  ];

  if (loading && !data) return <div style={{ padding:60, display:"flex", justifyContent:"center" }}><Spinner size={32}/></div>;
  if (!data) return <div style={{ padding:24, color:"#9090c0" }}>No data</div>;

  const stats = [
    { label:"Customers", value:data.total_customers, color:"#a78bfa", icon:"👥" },
    { label:"Tickets", value:data.totals.tickets_period, color:"#60a5fa", icon:"🎫" },
    { label:"Revenue", value:`$${parseFloat(data.totals.revenue_period).toFixed(2)}`, color:"#22c55e", icon:"💰" },
    { label:"My Cut", value:`$${parseFloat(data.totals.your_cut_period).toFixed(2)}`, color:"#fbbf24", icon:"✨" },
    { label:"All-Time Cut", value:`$${parseFloat(data.totals.your_cut_total).toFixed(2)}`, color:"#e879f9", icon:"🏆" },
  ];

  return (
    <div style={{ padding:24, maxWidth:1400, margin:"0 auto" }}>
      <style>{`.admin-row:hover{background:#1a1a2e!important} .preset-btn:hover{background:#2a2a3e!important;color:#a78bfa!important}`}</style>

      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}>
        <h1 style={{ fontSize:24, fontWeight:800 }}>👑 Superadmin</h1>
        <div style={{ fontSize:11, color:"#6060a0", background:"#16161f", border:"1px solid #2a2a3e", borderRadius:6, padding:"4px 10px" }}>
          🚀 Day {daysSinceLaunch >= 0 ? daysSinceLaunch + 1 : 0} since launch
        </div>
      </div>
      <p style={{ color:"#6060a0", fontSize:13, marginBottom:20 }}>Birds-eye view of every customer and your cut.</p>

      <div style={{ display:"grid", gridTemplateColumns:"repeat(5, 1fr)", gap:12, marginBottom:18 }}>
        {stats.map((s,i) => (
          <div key={i} style={{ ...S.card, padding:"16px 18px", background:`linear-gradient(135deg, ${s.color}0d, #16161f 70%)`, border:`1px solid ${s.color}22`, position:"relative", overflow:"hidden" }}>
            <div style={{ position:"absolute", right:14, top:14, fontSize:22, opacity:0.18 }}>{s.icon}</div>
            <div style={{ fontSize:10, color:s.color+"aa", fontWeight:700, letterSpacing:1.2, textTransform:"uppercase", marginBottom:8 }}>{s.label}</div>
            <div style={{ fontSize:22, fontWeight:900, color:s.color, lineHeight:1 }}>{s.value}</div>
          </div>
        ))}
      </div>

      <div style={{ ...S.card, padding:14, marginBottom:14, display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
        <span style={{ fontSize:12, color:"#6060a0", fontWeight:700 }}>📅 Period:</span>
        {presets.map(p => (
          <button key={p.label} className="preset-btn" onClick={() => { setStartDate(p.start); setEndDate(p.end); }}
            style={{ background:"#1e1e2e", border:"1px solid #2a2a3e", borderRadius:8, padding:"5px 12px", color:"#8080a0", cursor:"pointer", fontSize:11, fontWeight:600, transition:"all 0.15s" }}>
            {p.label}
          </button>
        ))}
        <div style={{ width:1, height:20, background:"#2a2a3e" }}/>
        <DateRangePicker startDate={startDate} endDate={endDate} onChange={(s,e) => { setStartDate(s); setEndDate(e); }}/>
        <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
          <button onClick={load} style={{ ...S.btnOutline, fontSize:11, padding:"5px 12px" }}>↻ Refresh</button>
          <button onClick={exportCSV} style={{ ...S.btn("#34d398"), fontSize:11, padding:"5px 12px" }}>⬇ CSV</button>
        </div>
      </div>

      <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:12, flexWrap:"wrap" }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 Search customers or owners..."
          style={{ ...S.input, maxWidth:280, fontSize:12, padding:"6px 12px" }}/>
        <div style={{ display:"flex", gap:4 }}>
          {[["all","All"],["active","🟢 Active"],["idle","🟡 Idle"],["dormant","🔴 Dormant"],["inactive","💤 Inactive"]].map(([s,label]) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              style={{ padding:"5px 10px", borderRadius:6, border:"1px solid #2a2a3e",
                background:statusFilter===s?"#6c4fd822":"transparent",
                color:statusFilter===s?"#a78bfa":"#8080a0", cursor:"pointer", fontSize:11, fontWeight:600 }}>
              {label}
            </button>
          ))}
        </div>
        <span style={{ marginLeft:"auto", fontSize:11, color:"#6060a0" }}>{filtered.length} of {data.nodes.length}</span>
      </div>

      <div style={{ ...S.card, overflow:"hidden" }}>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse" }}>
            <thead>
              <tr style={{ borderBottom:"1px solid #2a2a3e", background:"#0f0f18" }}>
                <SortH col="name" label="Customer"/>
                <SortH col="owner_username" label="Owner"/>
                <th style={{ textAlign:"left", padding:12, fontSize:10, color:"#6060a0", fontWeight:700, letterSpacing:0.8, textTransform:"uppercase" }}>Status</th>
                <SortH col="tickets_period" label="Tickets" align="right"/>
                <SortH col="revenue_period" label="Revenue" align="right"/>
                <SortH col="owner_cut_percent" label="Cut %" align="right"/>
                <SortH col="your_cut_period" label="My Cut" align="right"/>
                <SortH col="revenue_total" label="All-Time" align="right"/>
                <SortH col="last_ticket_at" label="Last Activity" align="right"/>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} style={{ padding:48, textAlign:"center", color:"#6060a0" }}>No customers match your filters</td></tr>
              ) : filtered.map((n,i) => {
                const h = getHealth(n);
                const daysSince = n.last_ticket_at ? Math.floor((Date.now() - new Date(n.last_ticket_at)) / 86400000) : null;
                const medal = i < 3 && sortBy === "your_cut_period" && sortDir === "desc" ? ["🥇","🥈","🥉"][i] : null;
                return (
                  <tr key={n.id} className="admin-row" style={{ borderBottom:"1px solid #1a1a2e", transition:"background 0.15s" }}>
                    <td style={{ padding:12, fontWeight:600 }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                        {medal && <span style={{ fontSize:14 }}>{medal}</span>}
                        <span>{n.name}</span>
                      </div>
                    </td>
                    <td style={{ padding:12, color:"#9090c0", fontSize:12 }}>{n.owner_username || "—"}</td>
                    <td style={{ padding:12 }}>
                      <span style={{ background:h.color+"22", color:h.color, border:`1px solid ${h.color}44`, borderRadius:6, padding:"2px 8px", fontSize:10, fontWeight:700, whiteSpace:"nowrap" }}>
                        {h.emoji} {h.label}
                      </span>
                    </td>
                    <td style={{ padding:12, textAlign:"right", color:"#60a5fa" }}>{n.tickets_period}</td>
                    <td style={{ padding:12, textAlign:"right", color:"#22c55e", fontWeight:600 }}>${parseFloat(n.revenue_period||0).toFixed(2)}</td>
                    <td style={{ padding:12, textAlign:"right" }}>
                      {editingCut === n.id ? (
                        <div style={{ display:"flex", gap:4, justifyContent:"flex-end" }}>
                          <input type="number" autoFocus value={cutValue} onChange={e => setCutValue(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && saveCut(n.id)}
                            style={{ ...S.input, width:60, padding:"4px 6px" }}/>
                          <button onClick={() => saveCut(n.id)} style={{ ...S.btn("#22c55e"), padding:"4px 8px", fontSize:11 }}>✓</button>
                          <button onClick={() => setEditingCut(null)} style={{ ...S.btnOutline, padding:"4px 8px", fontSize:11 }}>✕</button>
                        </div>
                      ) : (
                        <span onClick={() => { setEditingCut(n.id); setCutValue(n.owner_cut_percent || 10); }}
                          style={{ cursor:"pointer", color:"#a78bfa", padding:"2px 8px", borderRadius:4, background:"#a78bfa15", fontWeight:600 }}>
                          {parseFloat(n.owner_cut_percent || 0).toFixed(0)}% ✎
                        </span>
                      )}
                    </td>
                    <td style={{ padding:12, textAlign:"right", color:"#fbbf24", fontWeight:700 }}>${parseFloat(n.your_cut_period||0).toFixed(2)}</td>
                    <td style={{ padding:12, textAlign:"right", color:"#e879f9" }}>${parseFloat(n.revenue_total||0).toFixed(2)}</td>
                    <td style={{ padding:12, textAlign:"right", color:"#6060a0", fontSize:11 }}>
                      {n.last_ticket_at ? (
                        <div>
                          <div>{new Date(n.last_ticket_at).toLocaleDateString()}</div>
                          <div style={{ fontSize:10, color: daysSince > 30 ? "#e05050" : daysSince > 7 ? "#f59e0b" : "#34d398" }}>
                            {daysSince === 0 ? "today" : daysSince === 1 ? "1d ago" : `${daysSince}d ago`}
                          </div>
                        </div>
                      ) : "Never"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ marginTop:14, padding:12, ...S.card, display:"flex", justifyContent:"space-between", alignItems:"center", fontSize:11, color:"#6060a0" }}>
        <span>📊 Showing {filtered.length} of {data.nodes.length} customers</span>
        <span>📅 {startDate.toLocaleDateString()} → {endDate.toLocaleDateString()}</span>
      </div>
    </div>
  );
}
// ─── ROOT APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [user, setUser] = useState(null);
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const getInitialPage = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash.startsWith('node-detail:')) return 'node-detail';
    const validPages = ['hub','bots','nodes','node-detail','customers','tickets','analytics','settings','reports','logs','notifications','superadmin','system-logs'];
    return validPages.includes(hash) ? hash : 'hub';
  };
  const getInitialNodeId = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash.startsWith('node-detail:')) return hash.split(':')[1] || null;
    return null;
  };
  const getInitialNodeTab = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash.startsWith('node-detail:')) return decodeURIComponent(hash.split(':').slice(2).join(':') || 'Node Overview');
    return 'Node Overview';
  };

  const [page, setPageState] = useState(getInitialPage);
  const [initialNodeId] = useState(getInitialNodeId);
  const [initialNodeTab] = useState(getInitialNodeTab);
  const [selectedNode, setSelectedNode] = useState(null);

  const setPage = (newPage, nodeId, tab) => {
    setPageState(newPage);
    if (newPage === 'node-detail' && nodeId) {
      window.location.hash = 'node-detail:' + nodeId + ':' + encodeURIComponent(tab || 'Node Overview');
    } else {
      window.location.hash = newPage;
    }
  };
  const [nodes, setNodes] = useState([]);
  const [nodesLoading, setNodesLoading] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try { const data = await api("/notifications"); setNotifications(data.notifications || []); }
    catch (err) { console.error("Failed to load notifications:", err); }
    finally { setNotificationsLoading(false); }
  }, []);

  // Load on login, and refresh whenever the bell dropdown is opened
  useEffect(() => { if (user) loadNotifications(); }, [user, loadNotifications]);
  useEffect(() => { if (user && showNotifs) loadNotifications(); }, [user, showNotifs, loadNotifications]);

  // Unread tracking — browser-only (localStorage), per user, no DB table.
  // Stores the highest notification id this user has seen in this browser.
  const notifSeenKey = user?.id ? `oc_notif_seen_${user.id}` : null;
  const readSeenId = useCallback(() => (notifSeenKey && parseInt(localStorage.getItem(notifSeenKey) || "0", 10)) || 0, [notifSeenKey]);
  const [notifSeenId, setNotifSeenId] = useState(0);
  useEffect(() => { setNotifSeenId(readSeenId()); }, [readSeenId]);
  // Opening the bell (or the Notifications page) marks everything currently loaded as seen
  useEffect(() => {
    if (!notifSeenKey || !notifications.length || !(showNotifs || page === "notifications")) return;
    const maxId = Math.max(readSeenId(), ...notifications.map(n => n.id));
    localStorage.setItem(notifSeenKey, String(maxId));
    setNotifSeenId(maxId);
  }, [notifSeenKey, notifications, showNotifs, page, readSeenId]);
  const unreadNotifCount = notifications.filter(n => n.id > notifSeenId).length;

  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem("oc_token");
      if (!token) { setAuthChecked(true); return; }
      try { const data = await api("/auth/me"); setUser(data.user); }
      catch { localStorage.removeItem("oc_token"); }
      finally { setAuthChecked(true); }
    };
    checkAuth();
  }, []);

  useEffect(() => {
    if (!user) return;
    api("/admin/check").then(d => setIsSuperadmin(!!d.is_superadmin)).catch(() => {});
  }, [user]);

  const loadNodes = useCallback(async () => {
    if (!user) return;
    setNodesLoading(true);
    try { const data = await api("/nodes"); setNodes(data.nodes||[]); }
    catch (err) { console.error(err); }
    finally { setNodesLoading(false); }
  }, [user]);

  useEffect(() => { loadNodes(); }, [loadNodes]);

  // Per-user node order: update the view immediately, then save. Saves run one at a
  // time so rapid drags can't land out of order; a failed save restores the server's order.
  const orderSaveChain = useRef(Promise.resolve());
  const reorderNodes = useCallback((newNodes) => {
    setNodes(newNodes);
    const node_ids = newNodes.map(n => n.id);
    orderSaveChain.current = orderSaveChain.current
      .then(() => api("/nodes/order", { method:"PUT", body:{ node_ids } }))
      .catch(err => { console.error("Failed to save node order:", err); loadNodes(); });
  }, [loadNodes]);

  useEffect(() => {
    if (initialNodeId && nodes.length > 0 && !selectedNode) {
      const found = nodes.find(n => n.id === initialNodeId);
      if (found) setSelectedNode(found);
    }
  }, [nodes, initialNodeId]);

  const handleLogout = () => { localStorage.removeItem("oc_token"); setUser(null); setNodes([]); setPage("hub"); };

  const fullHeight = ["tickets","analytics","logs","system-logs"].includes(page);

  if (!authChecked) return (
    <div style={{ ...S.root, alignItems:"center", justifyContent:"center" }}>
      <style>{"* { box-sizing:border-box; } @keyframes spin { to { transform:rotate(360deg); } }"}</style>
      <Spinner size={32}/>
    </div>
  );

  if (!user) {
    const pathMatch = window.location.pathname.match(/^\/join\/(.+)$/);
    const joinToken = pathMatch ? pathMatch[1] : null;
    if (joinToken) return <JoinPage token={joinToken}/>;
    return <LoginPage onLogin={setUser}/>;
  }

  const renderPage = () => {
    switch(page) {
      case "hub": return <HubPage user={user} nodes={nodes} setPage={setPage} setSelectedNode={setSelectedNode} onReorderNodes={reorderNodes}/>;
      case "bots": return <BotsPage nodes={nodes} refreshNodes={loadNodes}/>;
      case "nodes": return <NodesPage nodes={nodes} nodesLoading={nodesLoading} refreshNodes={loadNodes} setSelectedNode={setSelectedNode} setPage={setPage}/>;
      case "node-detail": return selectedNode?<NodeDetailPage node={selectedNode} setPage={setPage} refreshNodes={loadNodes} initialTab={initialNodeTab}/>:null;
      case "customers": return <CustomersPage selectedNode={selectedNode}/>;
      case "tickets": return <TicketsPage selectedNode={selectedNode}/>;
      case "analytics": return <AnalyticsPage selectedNode={selectedNode} nodes={nodes}/>;
      case "settings": return <SettingsPage user={user} onUpdate={(u) => setUser(u)}/>;
      case "notifications": return <NotificationsPage notifications={notifications} loading={notificationsLoading} onRefresh={loadNotifications}/>;
      case "reports": return <div style={{ padding:"32px" }}><h1 style={{ fontSize:24, fontWeight:800, marginBottom:16 }}>Reports</h1><div style={{ ...S.card, padding:"48px", textAlign:"center", color:"#4040a0" }}>Report generation coming soon.</div></div>;
      case "logs": return <NodeLogsPage selectedNode={selectedNode} nodes={nodes}/>;
      case "system-logs": return isSuperadmin ? <SystemLogsPage/> : <div style={{ padding:"32px", color:"#9090c0" }}>Access denied.</div>;
      case "superadmin": return isSuperadmin ? <SuperadminPage/> : <div style={{ padding:"32px", color:"#9090c0" }}>Access denied.</div>;
      default: return <HubPage user={user} nodes={nodes} setPage={setPage} setSelectedNode={setSelectedNode} onReorderNodes={reorderNodes}/>;
    }
  };

  return (
    <div style={S.root} onClick={() => { showNotifs && setShowNotifs(false); showUserMenu && setShowUserMenu(false); }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800;900&display=swap');
        * { box-sizing:border-box; margin:0; padding:0; }
        ::-webkit-scrollbar { width:5px; height:5px; }
        ::-webkit-scrollbar-track { background:#0d0d12; }
        ::-webkit-scrollbar-thumb { background:#252535; border-radius:3px; }
        input::placeholder { color:#404060; }
        select { appearance:none; }
        select option { background:#16161f; color:#e2e2f0; }
        button { font-family:inherit; }
        @keyframes spin { to { transform:rotate(360deg); } }
      `}</style>
      <TopBar user={user} onLogout={handleLogout} showNotifs={showNotifs} setShowNotifs={setShowNotifs} setPage={setPage} setSelectedNode={setSelectedNode} showUserMenu={showUserMenu} setShowUserMenu={setShowUserMenu} notifications={notifications} unreadCount={unreadNotifCount}/>
      <div style={{ display:"flex", flex:1, overflow:"hidden" }}>
        <Sidebar page={page} setPage={setPage} nodes={nodes} nodesLoading={nodesLoading} selectedNode={selectedNode} setSelectedNode={setSelectedNode} collapsed={collapsed} setCollapsed={setCollapsed} isSuperadmin={isSuperadmin} onReorderNodes={reorderNodes}/>
        <div style={{ flex:1, overflowY:fullHeight?"hidden":"auto", padding:fullHeight?0:"28px 32px", background:"#0d0d12", display:fullHeight?"flex":"block", flexDirection:fullHeight?"column":undefined }}>
          {renderPage()}
        </div>
      </div>
    </div>
  );
}