(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const TYPES = [
    { name: "Fish", emoji: "🐟", color: "#ef6b62" },
    { name: "Star", emoji: "⭐", color: "#efa92f" },
    { name: "Crab", emoji: "🦀", color: "#e86b80" },
    { name: "Hook", emoji: "🪝", color: "#51ae8b" },
    { name: "Shell", emoji: "🐚", color: "#e2a0c8" },
    { name: "Jelly", emoji: "🪼", color: "#a68de9" },
    { name: "Whale", emoji: "🐳", color: "#5babe4" },
    { name: "Octopus", emoji: "🐙", color: "#e783a5" },
    { name: "Turtle", emoji: "🐢", color: "#63b58b" },
    { name: "Dolphin", emoji: "🐬", color: "#67c8d9" },
    { name: "Puffer", emoji: "🐡", color: "#f3a35c" },
    { name: "Coral", emoji: "🪸", color: "#e77c70" },
    { name: "Pearl", emoji: "🔮", color: "#a7a7e8" }
  ];
  const AVATARS = ["🧑‍🎣", "🐸", "🦊", "🐼"];
  const MIN_CPU_PAUSE = 1100;

  let cpuCount = 1;
  let difficulty = "easy";
  let players = [];
  let deck = [];
  let books = [];
  let history = [];
  let turn = 0;
  let selectedCard = -1;
  let selectedTarget = 1;
  let busy = false;
  let gameOver = false;
  let gameToken = 0;

  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const shuffle = (array) => {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  };

  function setStatus(message) {
    const status = $("status-message");
    status.textContent = message;
    status.classList.remove("pop");
    // Reflow restarts the animation even when the same message appears twice.
    void status.offsetWidth;
    status.classList.add("pop");
  }

  function createDeck() {
    const cards = [];
    TYPES.forEach((type, rank) => {
      for (let suit = 0; suit < 4; suit++) {
        cards.push({ rank, suit, id: `${rank}-${suit}` });
      }
    });
    return shuffle(cards);
  }

  function getOtherPlayers(from) {
    return players.map((_, index) => index)
      .filter(index => index !== from && players[index].hand.length > 0);
  }

  function drawCard(player) {
    if (!deck.length) return null;
    const card = deck.pop();
    player.hand.push(card);
    return card;
  }

  function collectBook(player, rank) {
    if (player.hand.filter(card => card.rank === rank).length !== 4) return false;
    player.hand = player.hand.filter(card => card.rank !== rank);
    player.books.push(rank);
    books.push({ player: player.name, rank });
    return true;
  }

  function render() {
    $("status-pill").textContent = gameOver
      ? "GAME OVER"
      : turn === 0 ? "YOUR TURN" : `${players[turn]?.name.toUpperCase() || "CPU"}'S TURN`;

    $("deck-count").textContent = `${deck.length} cards`;
    $("book-count").textContent = `${books.length} sets`;
    $("hand-count").textContent = `(${players[0]?.hand.length || 0})`;
    $("deck-visual").style.opacity = deck.length ? "1" : ".3";
    $("book-visual").textContent = books.length ? "📚" : "＋";

    $("opponents").innerHTML = players.slice(1).map((player, offset) => {
      const index = offset + 1;
      const isTarget = selectedTarget === index;
      return `
        <div class="seat ${turn === index ? "active" : ""}">
          <div class="avatar">${AVATARS[index]}</div>
          <div class="seat-name">${player.name}</div>
          <div class="seat-info">${player.hand.length} cards · ${player.books.length} sets</div>
          <button class="opponent-button ${isTarget ? "selected" : ""}"
            data-target="${index}"
            ${busy || turn !== 0 || player.hand.length === 0 || gameOver ? "disabled" : ""}>
            ${isTarget ? "✓ SELECTED" : "SELECT OPPONENT"}
          </button>
        </div>`;
    }).join("");

    $("hand").innerHTML = players[0].hand.map((card, index) => {
      const type = TYPES[card.rank];
      return `
        <button class="card ${selectedCard === index ? "selected" : ""}"
          data-card="${index}" aria-label="Select ${type.name}">
          <span class="corner" style="color:${type.color}">${type.name}</span>
          <span class="symbol">${type.emoji}</span>
          <span class="rank">${type.name.toUpperCase()}</span>
          <span class="mini">${type.emoji}</span>
        </button>`;
    }).join("");

    $("hand-hint").textContent = turn === 0
      ? "Select a card and an opponent"
      : "Wait for your turn...";

    const canAsk = !busy && !gameOver && turn === 0 &&
      selectedCard >= 0 && selectedCard < players[0].hand.length &&
      selectedTarget > 0 && players[selectedTarget]?.hand.length > 0;
    $("ask-button").disabled = !canAsk;
    $("ask-button").textContent = selectedTarget > 0
      ? `ASK ${players[selectedTarget]?.name.toUpperCase() || "OPPONENT"}`
      : "SELECT AN OPPONENT";

    $("books-list").innerHTML = books.map(book =>
      `<span class="book-chip">${TYPES[book.rank].emoji} ${TYPES[book.rank].name} · ${book.player}</span>`
    ).join("");

    $("scores").innerHTML = players.map((player, index) =>
      `<span class="score-chip">${AVATARS[index]} ${player.name}: ${player.books.length} sets</span>`
    ).join("");
  }

  function showPopup(title, emoji, message, buttonText, callback) {
    const host = $("modal-host");
    host.hidden = false;
    host.innerHTML = `
      <div class="overlay">
        <div class="popup" role="dialog" aria-modal="true">
          <div class="big">${emoji}</div>
          <h2>${title}</h2>
          <p>${message}</p>
          <button class="primary-button" id="popup-button">${buttonText}</button>
        </div>
      </div>`;
    $("popup-button").addEventListener("click", () => {
      host.hidden = true;
      host.innerHTML = "";
      if (callback) callback();
    });
  }

  function endIfFinished() {
    const allBooksMade = books.length === 13;
    const noCardsLeftToPlay = deck.length === 0 &&
      players.some(player => player.hand.length === 0);
    if (!allBooksMade && !noCardsLeftToPlay) return false;

    gameOver = true;
    busy = true;
    render();

    const highScore = Math.max(...players.map(player => player.books.length));
    const winners = players.filter(player => player.books.length === highScore)
      .map(player => player.name);
    const title = winners.length > 1 ? "IT'S A TIE!" : "GAME OVER!";
    const message = `${winners.join(" & ")} ${winners.length > 1 ? "share" : "wins"} with ${highScore} completed sets!`;

    showPopup(title, "🏆", message, "PLAY AGAIN", startGame);
    return true;
  }

  function selectNextTurn() {
    turn = (turn + 1) % players.length;
    selectedCard = -1;
    selectedTarget = turn === 0 ? (getOtherPlayers(0)[0] ?? 1) : 0;
    render();
    if (!endIfFinished() && turn !== 0) runCpuTurn();
  }

  function askHuman() {
    if (busy || turn !== 0 || selectedCard < 0) return;
    const card = players[0].hand[selectedCard];
    const target = players[selectedTarget];
    if (!card || !target || target.hand.length === 0) return;

    busy = true;
    const rank = card.rank;
    const matches = target.hand.filter(item => item.rank === rank);
    history.push({ from: 0, to: selectedTarget, rank, success: matches.length > 0 });

    if (matches.length) {
      players[0].hand.push(...matches);
      target.hand = target.hand.filter(item => item.rank !== rank);
      const madeBook = collectBook(players[0], rank);
      setStatus(madeBook
        ? `Four ${TYPES[rank].name}s! You completed a set!`
        : `Great catch! ${target.name} had ${matches.length} ${TYPES[rank].name} card${matches.length === 1 ? "" : "s"}.`);
      selectedCard = players[0].hand.findIndex(item => item.rank === rank);
      render();
      if (endIfFinished()) return;

      showPopup(madeBook ? "FOUR OF A KIND!" : "NICE CATCH!",
        madeBook ? "🏆" : "🐟",
        `You collected ${matches.length} ${TYPES[rank].name} card${matches.length === 1 ? "" : "s"} from ${target.name}. You get another turn!`,
        "KEEP GOING", () => {
          busy = false;
          render();
          setStatus("Your turn! Choose another card to ask for.");
        });
      return;
    }

    const drawn = drawCard(players[0]);
    setStatus(`${target.name} doesn't have ${TYPES[rank].name}. GO FISH!`);
    render();
    showPopup("GO FISH!", "🎣",
      drawn
        ? `No ${TYPES[rank].name} cards in ${target.name}'s hand. You drew a card!`
        : `No ${TYPES[rank].name} cards, and the draw pile is empty.`,
      "CONTINUE", () => {
        busy = false;
        if (drawn && drawn.rank === rank) {
          selectedCard = players[0].hand.length - 1;
          render();
          setStatus(`Lucky draw! You drew the ${TYPES[rank].name} you asked for. Go again!`);
          return;
        }
        selectNextTurn();
      });
  }

  function chooseCpuMove(cpuIndex) {
    const player = players[cpuIndex];
    const targets = getOtherPlayers(cpuIndex);
    if (!targets.length || !player.hand.length) return null;

    const counts = {};
    player.hand.forEach(card => counts[card.rank] = (counts[card.rank] || 0) + 1);
    let ranks = Object.keys(counts).map(Number);

    if (difficulty === "easy") {
      ranks = shuffle(ranks);
    } else {
      ranks.sort((a, b) => counts[b] - counts[a]);
    }

    let bestMove = null;
    let bestScore = -Infinity;

    for (const rank of ranks) {
      for (const target of targets) {
        const known = player.knowledge[target][rank];
        if (difficulty === "hard" && known === false) continue;

        let score = counts[rank] * 2 + Math.random() * .25;
        if (difficulty === "medium") {
          score += history.filter(move => move.to === target &&
            move.rank === rank && move.success).length * .5;
        }
        if (difficulty === "hard") {
          score += known === true ? 10 : 0;
          score += history.filter(move => move.to === target &&
            move.rank === rank && move.success).length;
          score -= history.filter(move => move.to === target &&
            move.rank === rank && !move.success).length * 2;
        }
        if (score > bestScore) {
          bestScore = score;
          bestMove = { rank, target };
        }
      }
    }

    // A hard CPU can still make a legal move if all its remembered guesses are ruled out.
    if (!bestMove) {
      const rank = ranks[0];
      bestMove = { rank, target: targets[Math.floor(Math.random() * targets.length)] };
    }
    return bestMove;
  }

  async function runCpuTurn() {
    const token = gameToken;
    if (gameOver || turn === 0 || busy) return;
    busy = true;
    render();

    // Give the player a readable pause before the CPU begins its turn.
    await sleep(MIN_CPU_PAUSE);
    if (token !== gameToken || gameOver) return;

    const cpuIndex = turn;
    const cpu = players[cpuIndex];

    if (!cpu.hand.length) {
      const card = drawCard(cpu);
      if (!card) {
        busy = false;
        selectNextTurn();
        return;
      }
      setStatus(`${cpu.name} draws a card from the pile.`);
      render();
      await sleep(MIN_CPU_PAUSE);
      if (token !== gameToken || gameOver) return;
    }

    const move = chooseCpuMove(cpuIndex);
    if (!move) {
      busy = false;
      selectNextTurn();
      return;
    }

    const target = players[move.target];
    const rank = move.rank;
    setStatus(`${cpu.name} asks ${target.name} for ${TYPES[rank].name}s...`);
    render();

    // Keep the ask visible for at least a full second before revealing the result.
    await sleep(MIN_CPU_PAUSE);
    if (token !== gameToken || gameOver) return;

    const matches = target.hand.filter(card => card.rank === rank);
    history.push({ from: cpuIndex, to: move.target, rank, success: matches.length > 0 });

    if (matches.length) {
      cpu.hand.push(...matches);
      target.hand = target.hand.filter(card => card.rank !== rank);
      cpu.knowledge[move.target][rank] = false;
      const madeBook = collectBook(cpu, rank);
      setStatus(madeBook
        ? `${cpu.name} completed a ${TYPES[rank].name} set!`
        : `${cpu.name} got ${matches.length} ${TYPES[rank].name} card${matches.length === 1 ? "" : "s"} from ${target.name}.`);
      render();

      // Separate the result from the CPU's next action so it can be followed.
      await sleep(MIN_CPU_PAUSE);
      if (token !== gameToken || gameOver) return;
      if (endIfFinished()) return;
      busy = false;
      render();
      runCpuTurn(); // Successful ask earns another turn.
      return;
    }

    cpu.knowledge[move.target][rank] = false;
    const drawn = drawCard(cpu);
    setStatus(`${cpu.name} got no ${TYPES[rank].name}s. GO FISH!`);
    render();

    // The Go Fish result remains on screen before the draw/turn transition.
    await sleep(MIN_CPU_PAUSE);
    if (token !== gameToken || gameOver) return;

    if (drawn && drawn.rank === rank) {
      setStatus(`${cpu.name} drew the ${TYPES[rank].name} they wanted!`);
      render();
      await sleep(MIN_CPU_PAUSE);
      if (token !== gameToken || gameOver) return;
      busy = false;
      render();
      runCpuTurn();
      return;
    }

    busy = false;
    selectNextTurn();
  }

  function startGame() {
    gameToken++;
    books = [];
    history = [];
    deck = createDeck();
    turn = 0;
    selectedCard = 0;
    selectedTarget = 1;
    busy = false;
    gameOver = false;

    players = Array.from({ length: cpuCount + 1 }, (_, index) => ({
      name: index === 0 ? "You" : `CPU ${index}`,
      hand: [],
      books: [],
      // Knowledge is private to each CPU: null = unknown, false = failed ask, true = known to hold.
      knowledge: Array.from({ length: cpuCount + 1 }, () => ({}))
    }));

    const startingHandSize = players.length === 4 ? 5 : 7;
    for (let round = 0; round < startingHandSize; round++) {
      players.forEach(player => player.hand.push(deck.pop()));
    }

    players.forEach(player => {
      for (let rank = 0; rank < TYPES.length; rank++) collectBook(player, rank);
    });

    $("setup").hidden = true;
    $("game").hidden = false;
    $("modal-host").hidden = true;
    setStatus("Your turn! Select a card and an opponent.");
    render();
    endIfFinished();
  }

  $("cpu-choices").addEventListener("click", event => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    cpuCount = Number(button.dataset.value);
    $("cpu-choices").querySelectorAll(".choice").forEach(item =>
      item.classList.toggle("active", item === button));
  });

  $("difficulty-choices").addEventListener("click", event => {
    const button = event.target.closest("[data-value]");
    if (!button) return;
    difficulty = button.dataset.value;
    $("difficulty-choices").querySelectorAll(".choice").forEach(item =>
      item.classList.toggle("active", item === button));
    $("difficulty-description").textContent = {
      easy: "Easy: relaxed opponents who make mostly random choices.",
      medium: "Medium: opponents favor ranks they hold more of and learn from public moves.",
      hard: "Hard: opponents use hand counts and remember which cards other players have failed to collect."
    }[difficulty];
  });

  $("start-button").addEventListener("click", startGame);
  $("hand").addEventListener("click", event => {
    const button = event.target.closest("[data-card]");
    if (!button || busy || turn !== 0) return;
    selectedCard = Number(button.dataset.card);
    render();
  });
  $("opponents").addEventListener("click", event => {
    const button = event.target.closest("[data-target]");
    if (!button || busy || turn !== 0) return;
    selectedTarget = Number(button.dataset.target);
    render();
  });
  $("ask-button").addEventListener("click", askHuman);
  $("new-game-button").addEventListener("click", () => {
    if (busy) return;
    showPopup("NEW GAME?", "🃏",
      "Start a fresh game with the same opponents and difficulty?",
      "DEAL AGAIN", startGame);
  });
})();