document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("gameCanvas");
  const statusBadge = document.getElementById("gameStatus");
  const toggleBtn = document.getElementById("toggleBtn");
  const resetBtn = document.getElementById("resetBtn");

  function syncUI(state) {
    if (statusBadge) {
      statusBadge.dataset.state = state;
      statusBadge.textContent = state.charAt(0).toUpperCase() + state.slice(1);
    }

    if (toggleBtn) {
      if (state === GAME_CONFIG.STATES.RUNNING) {
        toggleBtn.textContent = "Pause";
      } else if (state === GAME_CONFIG.STATES.PAUSED) {
        toggleBtn.textContent = "Resume";
      } else {
        toggleBtn.textContent = "Start";
      }
    }
  }

  const game = new Game(canvas, GAME_CONFIG, {
    onStateChange: syncUI,
  });

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      game.toggleStartPause();
      toggleBtn.blur();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      game.reset();
      resetBtn.blur();
    });
  }

  game.init();
  window.game = game;
});
