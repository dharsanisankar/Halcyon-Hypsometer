document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("gameCanvas");
  const statusBadge = document.getElementById("gameStatus");
  const tideBtn = document.getElementById("tideBtn");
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

  function syncTideUI(mode) {
    if (tideBtn) {
      tideBtn.textContent = `Tide: ${mode.charAt(0).toUpperCase() + mode.slice(1)}`;
    }
  }

  const game = new Game(canvas, GAME_CONFIG, {
    onStateChange: syncUI,
    onTideChange: syncTideUI,
  });

  if (tideBtn) {
    tideBtn.addEventListener("click", () => {
      game.cycleTideMode();
      tideBtn.blur();
    });
  }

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
