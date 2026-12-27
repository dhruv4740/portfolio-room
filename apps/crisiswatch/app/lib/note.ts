// Short toast for controls that have no backend in this demo.
export function notInDemo(message = "Not part of this demo") {
  document.getElementById("demo-note")?.remove();
  const el = document.createElement("div");
  el.id = "demo-note";
  el.setAttribute("role", "status");
  el.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:100;max-width:90vw;padding:8px 16px;border-radius:8px;background:#1f2937;color:#f3f4f6;font-size:14px;border:1px solid rgba(255,255,255,.2);text-align:center";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}
