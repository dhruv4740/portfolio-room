// Short toast for controls that have no backend in this demo.
export function notInDemo(message = 'Not part of this demo') {
  document.getElementById('demo-note')?.remove();
  const el = document.createElement('div');
  el.id = 'demo-note';
  el.setAttribute('role', 'status');
  el.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 rounded-lg bg-gray-800 text-gray-100 text-sm border border-cyber-primary/40 shadow-lg max-w-[90vw] text-center';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}
