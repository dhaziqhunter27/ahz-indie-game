* {
  box-sizing: border-box;
  user-select: none;
  -webkit-user-select: none;
}

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  font-family: 'Inter', sans-serif;
  background: #e8e2d9;
}

#game-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

.glass-panel {
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: 0 10px 30px rgba(45, 35, 28, 0.12);
}

.btn-primary {
  background: linear-gradient(135deg, #2d6a4f, #40916c);
  box-shadow: 0 6px 20px rgba(45, 106, 79, 0.35);
  transition: transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
}

.btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@keyframes floatUp {
  0% { transform: translate(-50%, -50%) scale(0.8); opacity: 0; }
  20% { transform: translate(-50%, -80%) scale(1.15); opacity: 1; }
  100% { transform: translate(-50%, -180%) scale(0.95); opacity: 0; }
}

.floating-text {
  position: fixed;
  pointer-events: none;
  font-weight: 800;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  animation: floatUp 1.2s ease-out forwards;
  z-index: 30;
}

.modal-backdrop {
  background: rgba(28, 25, 23, 0.42);
  backdrop-filter: blur(4px);
}